import { assertTenantAcceptingMutations, type PrismaClient, TenantLifecycleFrozenError, withTenantTransaction } from '@autosale/database';
import type { GoogleSheetsAdapter } from '@autosale/integrations';
import { WorkerNotificationService } from '../notifications/worker-notification.service.js';

import { exportLayoutSchema } from '@autosale/contracts';

type Extraction = { customer?: { name?: string | null; phone?: string | null; instagramUsername?: string | null }; delivery?: { city?: string | null; address?: string | null; novaPoshtaBranch?: string | null } };

export class GoogleSheetsSyncProcessor {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly sheets: Pick<GoogleSheetsAdapter, 'upsertRow'> | undefined,
    private readonly oauthSheets?: (tenantId: string, connectionId: string) => Promise<Pick<GoogleSheetsAdapter, 'upsertRow'>>,
    private readonly notifications?: WorkerNotificationService,
  ) {}

  async process(tenantId: string, exportId: string): Promise<'SUCCEEDED' | 'IGNORED_FROZEN'> {
    const record = await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
      const record = await transaction.orderExport.findFirstOrThrow({ where: { id: exportId, tenantId } });
      try {
        await assertTenantAcceptingMutations(transaction, tenantId, 'SHEETS_EXPORT');
      } catch (error) {
        if (!(error instanceof TenantLifecycleFrozenError)) throw error;
        await transaction.orderExport.update({
          where: { id: exportId }, data: { status: 'FAILED', errorSummary: error.code },
        });
        return null;
      }
      await transaction.orderExport.update({
        where: { id: exportId },
        data: { status: 'PROCESSING', attempts: { increment: 1 }, lastAttemptAt: new Date() },
      });
      return record;
    });
    if (!record) return 'IGNORED_FROZEN';
    let attemptedLayoutAt: Date | undefined;
    let approvedBy: string | null = null;
    try {
      const context = await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
        const order = await transaction.order.findUniqueOrThrow({
          where: { id: record.orderId },
          include: { triggerMessage: { select: { channel: true } }, items: { orderBy: { createdAt: 'asc' } } },
        });
        const destination = await transaction.googleSheetsDestination.findUniqueOrThrow({ where: { tenantId } });
        if (destination.status && destination.status !== 'ACTIVE') throw new Error('EXPORT_NOT_ACTIVE');
        const legacy = stringArray(destination.requiredHeaders);
        const layout = exportLayoutSchema.parse(legacy.length
          ? { version: 1, headerRow: 1, headers: legacy, fields: legacy.map(key =>
            ({ phone: 'customer_phone', city: 'delivery_city', nova_poshta_branch: 'delivery_branch' } as Record<string, string>)[key] ?? key) }
          : destination.requiredHeaders);
        const headers = layout.fields.map(field => field ?? '');
        const products = headers.includes('product_name')
          ? await transaction.product.findMany({
            where: { tenantId, sku: { in: order.items.flatMap((item) => item.catalogId ? [item.catalogId] : []) } },
            select: { sku: true, name: true },
          })
          : [];
        return { order, destination, headers, products, layout };
      });
      const { order, destination, headers, products } = context;
      attemptedLayoutAt = destination.updatedAt;
      approvedBy = typeof order.approvedBy === 'string' ? order.approvedBy : null;
      if (order.status !== 'APPROVED' && order.status !== 'AUTO_APPROVED') throw new Error('Only approved orders can be exported');
      const sheets = destination.credentialRef && this.oauthSheets
        ? await this.oauthSheets(tenantId, destination.credentialRef)
        : this.sheets;
      if (!sheets) throw new Error('Google connection is not configured');
      const values = mapRow(headers, order, new Map(products.map((product) => [product.sku, product.name])));
      const result = await sheets.upsertRow({
        layout: context.layout,
        spreadsheetId: destination.spreadsheetId,
        sheetName: destination.sheetName,
        orderId: order.publicNumber,
        legacyOrderIds: [order.id],
        values,
      });
      await withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.orderExport.update({
        where: { id: exportId },
        data: { status: 'SUCCEEDED', rowNumber: result.rowNumber, lastSyncedAt: new Date(), errorSummary: null },
      }));
      return 'SUCCEEDED';
    } catch (error) {
      if (attemptedLayoutAt && error instanceof Error && error.message === 'EXPORT_HEADERS_CHANGED') {
        const updatedAt = attemptedLayoutAt;
        await withTenantTransaction(this.prisma, tenantId, tx => tx.googleSheetsDestination.updateMany({
          where: { tenantId, id: record.destinationId, status: 'ACTIVE', updatedAt },
          data: { status: 'INVALID_HEADERS', errorSummary: 'EXPORT_HEADERS_CHANGED' },
        }));
      }
      const summary = error instanceof Error ? error.message.slice(0, 500) : 'Unknown Google Sheets synchronization error';
      await withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.orderExport.update({
        where: { id: exportId }, data: { status: 'FAILED', errorSummary: summary },
      }));
      try { await this.notifications?.orderExportFailed(tenantId, approvedBy, record.orderId); } catch { /* export retry remains authoritative */ }
      throw error;
    }
  }
}

function mapRow(headers: string[], order: { triggerMessage?: { channel: string }; id: string; publicNumber: string; status: string; conversationId?: string; createdAt?: Date; updatedAt?: Date; approvedAt?: Date | null; overallConfidence?: number | null; extraction: unknown; items: Array<{ catalogId: string | null; quantity: number; color: string | null; size: string | null }> }, productNames: Map<string, string>): Array<string | number | null> {
  const extraction = (order.extraction ?? {}) as Extraction;
  const items = order.items.map((item) => `${item.catalogId ?? ''} × ${item.quantity}${[item.color, item.size].filter(Boolean).map((value) => `, ${value}`).join('')}`).join('; ');
  const fields: Record<string, string | number | null> = {
    order_id: order.publicNumber, status: order.status, customer_name: extraction.customer?.name ?? null,
    created_at: formatWorkspaceDate(order.createdAt), updated_at: formatWorkspaceDate(order.updatedAt),
    channel: order.triggerMessage?.channel ?? 'INSTAGRAM', conversation_id: order.conversationId ?? null,
    phone: extraction.customer?.phone ?? null, customer_phone: extraction.customer?.phone ?? null, instagram_username: extraction.customer?.instagramUsername ?? null,
    city: extraction.delivery?.city ?? null, delivery_city: extraction.delivery?.city ?? null, address: extraction.delivery?.address ?? null,
    nova_poshta_branch: extraction.delivery?.novaPoshtaBranch ?? null, delivery_branch: extraction.delivery?.novaPoshtaBranch ?? null,
    sku: order.items.map((item) => item.catalogId).filter(Boolean).join('; '),
    product_name: order.items.map((item) => item.catalogId ? productNames.get(item.catalogId) ?? '' : '').filter(Boolean).join('; '),
    quantity: order.items.map((item) => item.quantity).join('; '), items, manager_note: null,
    confidence: order.overallConfidence ?? null,
    approved_at: formatWorkspaceDate(order.approvedAt),
  };
  return headers.map((header) => fields[header] ?? null);
}

function formatWorkspaceDate(value: Date | null | undefined): string | null {
  if (!value) return null;
  const parts = new Intl.DateTimeFormat('uk-UA', {
    timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('day')}.${part('month')}.${part('year')}, ${part('hour')}:${part('minute')}`;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
