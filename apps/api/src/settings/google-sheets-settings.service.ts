import { assertTenantAcceptingMutations, TenantLifecycleFrozenError, type PrismaClient, withTenantTransaction } from '@autosale/database';
import type { GoogleSheetsAdapter } from '@autosale/integrations';
import { defaultOrderFields, orderTemplateFields, itemTemplateFields, previousOrderTemplateFields, previousItemTemplateFields, exportLayoutSchema, sameHeaders, type ExportLayout } from '@autosale/contracts';
import { suggestFields, type OrderMapper } from './order-column-mapping.js';
import { BadRequestException, ConflictException, Logger } from '@nestjs/common';

import { NotificationService } from '../notifications/notifications.service.js';

const requiredHeaders = [...defaultOrderFields];
type Destination = { spreadsheetId: string; sheetName: string; headerRow: number };
type OAuthDestinationAccess = {
  verifySpreadsheet(tenantId: string, connectionId: string, spreadsheetId: string): Promise<{ canEdit?: boolean; tabs: Array<{ sheetId: number; title: string }> }>;
  sheetsForConnection(tenantId: string, connectionId: string): Promise<Pick<GoogleSheetsAdapter, 'readHeader' | 'initializeHeaderIfEmpty'> & Partial<Pick<GoogleSheetsAdapter, 'hasOrderData' | 'addOrderKey'>>>;
  convertExcel?(tenantId: string, connectionId: string, fileId: string): Promise<{ spreadsheetId: string; tabs: Array<{ sheetId: number; title: string }> }>;
};

export class GoogleSheetsSettingsService {
  private readonly logger = new Logger(GoogleSheetsSettingsService.name);
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sheets?: GoogleSheetsAdapter,
    private readonly config: { oauthRequired?: boolean } = {},
    private readonly oauth?: OAuthDestinationAccess,
    private readonly notifications?: NotificationService,
    private readonly mapper?: OrderMapper,
  ) {}

  async get(tenantId: string) {
    const row = await withTenantTransaction(this.prisma, tenantId, (transaction) =>
      transaction.googleSheetsDestination.findUnique({ where: { tenantId } }));
    return row ? this.map(row) : { spreadsheetId: null, sheetName: 'Orders', status: 'NOT_CONFIGURED', requiredHeaders, lastValidatedAt: null, errorSummary: null };
  }

  async update(tenantId: string, input: { spreadsheetId: string; sheetName: string }) {
    const credentialRef = await this.verifyOAuthBinding(tenantId, input.spreadsheetId, input.sheetName);
    const row = await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
      await assertTenantAcceptingMutations(transaction, tenantId, 'SHEETS_EXPORT');
      return transaction.googleSheetsDestination.upsert({
        where: { tenantId },
        create: { tenantId, ...input, credentialRef, requiredHeaders, status: 'PENDING' },
        update: { ...input, credentialRef, requiredHeaders, status: 'PENDING', lastValidatedAt: null, errorSummary: null },
      });
    });
    return this.map(row);
  }

  private async access(tenantId: string, input: Destination) {
    await withTenantTransaction(this.prisma, tenantId, tx => assertTenantAcceptingMutations(tx, tenantId, 'SHEETS_EXPORT'));
    const credentialRef = await this.verifyOAuthBinding(tenantId, input.spreadsheetId, input.sheetName);
    const sheets = credentialRef && this.oauth ? await this.oauth.sheetsForConnection(tenantId, credentialRef) : this.sheets;
    if (!sheets) throw new BadRequestException('Connect Google first');
    const headers = await sheets.readHeader(input);
    if (headers.length > 256 || headers.some(h => h.length > 256)) throw new BadRequestException('EXPORT_HEADER_LIMIT');
    return { credentialRef, sheets, headers };
  }

  async preview(tenantId: string, input: Destination & { useAI: boolean }) {
    const { headers, sheets } = await this.access(tenantId, input);
    if (!headers.some(h => h.trim())) {
      if (input.headerRow !== 1 || await sheets.hasOrderData?.(input)) throw new BadRequestException('EXPORT_HEADER_EMPTY');
      return { headers: [...orderTemplateFields], fields: [...orderTemplateFields], source: 'empty' };
    }
    const existing = await withTenantTransaction(this.prisma, tenantId, tx => tx.googleSheetsDestination.findUnique({ where: { tenantId } }));
    const saved = exportLayoutSchema.safeParse(existing?.requiredHeaders);
    if (existing?.spreadsheetId === input.spreadsheetId && existing.sheetName === input.sheetName &&
        saved.success && saved.data.headerRow === input.headerRow && sameHeaders(headers, saved.data.headers)) {
      return { headers, fields: saved.data.fields, rowMode: saved.data.rowMode ?? 'order', source: 'saved' };
    }
    const template = [orderTemplateFields, itemTemplateFields, previousOrderTemplateFields, previousItemTemplateFields, defaultOrderFields]
      .find(fields => sameHeaders(headers, fields));
    if (template) return { headers, fields: [...template], source: 'template' };
    let proposal;
    if (input.useAI && this.mapper && headers.length <= 128) {
      try { proposal = await this.mapper(tenantId, headers); }
      catch { this.logger.warn('order_export_column_suggestion_unavailable'); }
    }
    return { headers, fields: suggestFields(headers, proposal), source: proposal ? 'ai' : 'local' };
  }

  async confirm(tenantId: string, input: Destination & { layout: ExportLayout; addKey: boolean; initialize: boolean }) {
    const { layout, headerRow, spreadsheetId, sheetName, initialize, addKey } = input;
    const template = layout.rowMode === 'item' ? itemTemplateFields : orderTemplateFields;
    if (layout.headerRow !== headerRow || !layout.fields.some(f => f && f !== 'manager_note' && f !== 'order_id') ||
      (addKey && (layout.fields.at(-1) !== 'order_id' || layout.headers.at(-1) !== 'order_id')) ||
      (initialize && (addKey || !sameHeaders(layout.headers, template) ||
        !sameHeaders(layout.fields.map(v => v ?? ''), template) || headerRow !== 1))) throw new BadRequestException('Invalid layout');
    const { sheets, credentialRef, headers } = await this.access(tenantId, input);
    if (initialize) {
      if (headers.some(h => h.trim()) || await sheets.hasOrderData?.(input)) throw new ConflictException();
      await sheets.initializeHeaderIfEmpty({ spreadsheetId, sheetName, headers: [...template] });
    } else if (addKey) {
      if (!sameHeaders(headers, layout.headers.slice(0, -1)) || headers.includes('order_id') || !sheets.addOrderKey) throw new ConflictException();
      try { await sheets.addOrderKey({ spreadsheetId, sheetName, headerRow, column: layout.headers.length }); }
      catch { throw new BadRequestException('EXPORT_KEY_BLOCKED'); }
    } else if (!sameHeaders(headers, layout.headers)) throw new ConflictException();
    if ((initialize || addKey) && !sameHeaders(await sheets.readHeader(input), layout.headers)) throw new ConflictException();
    const data = { spreadsheetId, sheetName, credentialRef, requiredHeaders: layout, status: 'ACTIVE', lastValidatedAt: new Date(), errorSummary: null };
    const row = await withTenantTransaction(this.prisma, tenantId, async tx => {
      await assertTenantAcceptingMutations(tx, tenantId, 'SHEETS_EXPORT');
      return tx.googleSheetsDestination.upsert({ where: { tenantId }, create: { tenantId, ...data }, update: data });
    });
    return this.map(row);
  }

  async convertExcel(tenantId: string, fileId: string) {
    if (!this.oauth?.convertExcel) throw new BadRequestException('Connect Google first');
    const connection = await withTenantTransaction(this.prisma, tenantId, async tx => {
      await assertTenantAcceptingMutations(tx, tenantId, 'SHEETS_EXPORT');
      return tx.googleConnection.findUnique({ where: { tenantId }, select: { id: true, status: true } });
    });
    if (connection?.status !== 'ACTIVE') throw new BadRequestException('Connect Google first');
    return this.oauth.convertExcel(tenantId, connection.id, fileId);
  }

  async validate(tenantId: string, userId?: string) {
    await withTenantTransaction(this.prisma, tenantId, (transaction) => assertTenantAcceptingMutations(transaction, tenantId, 'SHEETS_EXPORT'));
    const destination = await withTenantTransaction(this.prisma, tenantId, (transaction) =>
      transaction.googleSheetsDestination.findUnique({ where: { tenantId } }));
    if (!destination) throw new BadRequestException('Google Sheets destination is not configured');
    try {
      const sheets = destination.credentialRef && this.oauth
        ? await this.oauth.sheetsForConnection(tenantId, destination.credentialRef)
        : this.sheets;
      if (!sheets) throw new BadRequestException('Google connection is not configured');
      const saved = exportLayoutSchema.safeParse(destination.requiredHeaders);
      let expected = saved.success ? saved.data.headers : requiredHeaders;
      const location = { spreadsheetId: destination.spreadsheetId, sheetName: destination.sheetName, headerRow: saved.success ? saved.data.headerRow : 1 };
      let header = await sheets.readHeader(location);
      let initialized = false;
      if (!saved.success && header.every((cell) => cell.trim().length === 0) && !await sheets.hasOrderData?.(location)) {
        initialized = await sheets.initializeHeaderIfEmpty({ spreadsheetId: destination.spreadsheetId, sheetName: destination.sheetName, headers: [...orderTemplateFields] });
        header = await sheets.readHeader({ spreadsheetId: destination.spreadsheetId, sheetName: destination.sheetName });
      }
      const template = !saved.success && [orderTemplateFields, previousOrderTemplateFields].find(fields => sameHeaders(header, fields));
      if (template) expected = [...template];
      const missingHeaders = expected.filter((name, i) => header[i] !== name);
      if (!sameHeaders(header, expected) && !missingHeaders.length) missingHeaders.push('EXPORT_HEADERS_CHANGED');
      const status = missingHeaders.length === 0 ? 'ACTIVE' : 'INVALID_HEADERS';
      await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
        await assertTenantAcceptingMutations(transaction, tenantId, 'SHEETS_EXPORT');
        return transaction.googleSheetsDestination.update({ where: { tenantId, updatedAt: destination.updatedAt }, data: {
          status, lastValidatedAt: new Date(), errorSummary: missingHeaders.length ? `Missing headers: ${missingHeaders.join(', ')}` : null,
          ...(template ? { requiredHeaders: { version: 1, headerRow: 1, headers: expected, fields: expected } } : {}),
          ...(saved.success && destination.status === status ? { updatedAt: destination.updatedAt } : {}),
        } });
      });
      if (initialized && userId) await this.notify({ tenantId, userId, type: 'SUCCESS', category: 'ORDER_SHEET_TEMPLATE_CREATED', title: 'Шаблон таблиці замовлень створено', actionUrl: '/settings?tab=data' });
      return { valid: missingHeaders.length === 0, missingHeaders, status, initialized };
    } catch (error) {
      if (error instanceof TenantLifecycleFrozenError) throw error;
      if (error instanceof BadRequestException) throw error;
      const summary = error instanceof Error ? error.message : 'Google Sheets validation failed';
      await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
        await assertTenantAcceptingMutations(transaction, tenantId, 'SHEETS_EXPORT');
        return transaction.googleSheetsDestination.update({ where: { tenantId, updatedAt: destination.updatedAt }, data: { status: 'ERROR', lastValidatedAt: new Date(), errorSummary: summary } });
      });
      throw new BadRequestException(summary);
    }
  }

  private async notify(input: Parameters<NotificationService['create']>[0]) {
    try { await this.notifications?.create(input); }
    catch { this.logger.warn(`notification_create_failed category=${input.category}`); }
  }

  private map(row: { spreadsheetId: string; sheetName: string; status: string; requiredHeaders: unknown; lastValidatedAt: Date | null; errorSummary: string | null }) {
    const layout = exportLayoutSchema.safeParse(row.requiredHeaders);
    return { spreadsheetId: row.spreadsheetId, sheetName: row.sheetName, status: row.status, rowMode: layout.success ? layout.data.rowMode ?? 'order' : 'order', headerRow: layout.success ? layout.data.headerRow : 1, requiredHeaders: Array.isArray(row.requiredHeaders) ? row.requiredHeaders : requiredHeaders, lastValidatedAt: row.lastValidatedAt?.toISOString() ?? null, errorSummary: row.errorSummary };
  }

  private async verifyOAuthBinding(tenantId: string, spreadsheetId: string, sheetName: string): Promise<string | null> {
    if (!this.config.oauthRequired) return null;
    const connection = await withTenantTransaction(this.prisma, tenantId, (transaction) =>
      transaction.googleConnection.findUnique({ where: { tenantId }, select: { id: true, status: true } }));
    if (connection?.status !== 'ACTIVE' || !this.oauth) throw new BadRequestException('Connect Google before selecting a destination');
    const metadata = await this.oauth.verifySpreadsheet(tenantId, connection.id, spreadsheetId);
    if (metadata.canEdit === false) throw new BadRequestException('EXPORT_READ_ONLY');
    if (!metadata.tabs.some((tab) => tab.title === sheetName)) throw new BadRequestException('Selected Google sheet tab is unavailable');
    return connection.id;
  }
}
