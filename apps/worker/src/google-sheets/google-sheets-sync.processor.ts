import { calculateOrderPaymentSummary, type Prisma, assertTenantAcceptingMutations, type PrismaClient, TenantLifecycleFrozenError, withTenantTransaction } from '@autosale/database';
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
      const attempt = await transaction.orderExport.update({
        where: { id: exportId },
        data: { status: 'PROCESSING', attempts: { increment: 1 }, lastAttemptAt: new Date() },
      });
      return { ...record, startedVersion: attempt.updatedAt };
    });
    if (!record) return 'IGNORED_FROZEN';
    let attemptedLayoutAt: Date | undefined;
    let approvedBy: string | null = null;
    try {
      const context = await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
        const order = await transaction.order.findUniqueOrThrow({
          where: { id: record.orderId },
          include: exportRelations,
        });
        const destination = await transaction.googleSheetsDestination.findUniqueOrThrow({ where: { tenantId } });
        if (destination.status && destination.status !== 'ACTIVE') throw new Error('EXPORT_NOT_ACTIVE');
        const legacy = stringArray(destination.requiredHeaders);
        const layout = exportLayoutSchema.parse(legacy.length
          ? { version: 1, headerRow: 1, headers: legacy, fields: legacy.map(key =>
            ({ phone: 'customer_phone', city: 'delivery_city', nova_poshta_branch: 'delivery_branch' } as Record<string, string>)[key] ?? key) }
          : destination.requiredHeaders);
        const headers = layout.fields.map(field => field ?? '');
        const needsName = headers.includes('product_name');
        const needsColor = headers.includes('color') || headers.includes('items');
        const needsSize = headers.includes('size') || headers.includes('items');
        const skus = new Set<string>();
        for (const item of order.items) {
          if (item.catalogId && (needsName || (needsColor && !item.color?.trim()) || (needsSize && !item.size?.trim()))) {
            skus.add(item.catalogId);
          }
        }
        const products = skus.size
          ? await transaction.product.findMany({
            where: { tenantId, sku: { in: [...skus] } },
            select: { sku: true, name: true, color: true, size: true },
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
      const bySku = new Map(products.map(product => [product.sku, product]));
      const items = order.items.map(item => {
        const product = item.catalogId ? bySku.get(item.catalogId) : undefined;
        return {
          ...item,
          productName: product?.name?.trim() || item.originalText,
          color: item.color?.trim() || product?.color?.trim() || null,
          size: item.size?.trim() || product?.size?.trim() || null,
        };
      });
      const rows = context.layout.rowMode === 'item' && items.length
        ? items.map((item, i) => mapRow(headers, { ...order, items: [item] }, i))
        : [mapRow(headers, { ...order, items })];
      const result = await sheets.upsertRow({
        layout: context.layout,
        spreadsheetId: destination.spreadsheetId,
        sheetName: destination.sheetName,
        orderId: order.publicNumber,
        legacyOrderIds: [order.id],
        values: rows[0]!,
        ...(rows.length > 1 ? { additionalRows: rows.slice(1) } : {}),
      });
      await withTenantTransaction(this.prisma, tenantId, async tx => {
        const data = { rowNumber: result.rowNumber, lastSyncedAt: new Date(), errorSummary: null };
        const completed = await tx.orderExport.updateMany({
          where: { id: exportId, tenantId, status: 'PROCESSING', updatedAt: record.startedVersion },
          data: { ...data, status: 'SUCCEEDED' },
        });
        if (!completed.count) {
          // A payment or waybill changed while the Google request was in flight.
          await tx.orderExport.updateMany({
            where: { id: exportId, tenantId, status: 'PROCESSING' },
            data: { ...data, status: 'PENDING' },
          });
        }
      });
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

const methodLabels = { BANK_TRANSFER: 'Банківський переказ', CASH: 'Готівка', CASH_ON_DELIVERY: 'Післяплата', OTHER: 'Інше' };
const paymentLabels = { UNPAID: 'Не оплачено', PARTIALLY_PAID: 'Частково оплачено', PAID: 'Оплачено', OVERPAID: 'Переплата' };

const exportRelations = {
  triggerMessage: { select: { channel: true } },
  items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  commercialTerms: { select: { pricingStatus: true, totalAmount: true, currency: true } },
  payments: {
    where: { cancelledAt: null },
    select: { amount: true, method: true, cancelledAt: true },
    orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }],
  },
  shipments: {
    where: { trackingNumber: { not: null }, status: { notIn: ['CANCELLED', 'FAILED'] } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, select: { trackingNumber: true },
  },
} satisfies Prisma.OrderInclude;

type SourceOrder = Prisma.OrderGetPayload<{ include: typeof exportRelations }>;
type ExportOrder = Omit<SourceOrder, 'items'> & {
  items: Array<SourceOrder['items'][number] & { productName: string | null }>;
};

function mapRow(headers: string[], order: ExportOrder, lineIndex?: number): Array<string | number | null> {
  const terms = order.commercialTerms;
  const total = terms?.pricingStatus === 'READY' && terms.currency ? terms.totalAmount?.toFixed(2) : undefined;
  const payments = (order.payments ?? []).filter(p => !p.cancelledAt);
  const paid = total ? calculateOrderPaymentSummary(total, payments.map(p => ({
    amount: p.amount.toFixed(2), cancelledAt: null,
  }))) : null;

  // RAW empty strings clear mapped values on cancellation. Null is reserved for untouched cells.
  const money = (values: string[]) => values.length === 1 && values[0] ? Number(values[0]) : values.join('; ');
  const extraction = (order.extraction ?? {}) as Extraction;
  const items = order.items.map((item) => `${item.catalogId ?? ''} × ${item.quantity}${[item.color, item.size].filter(Boolean).map((value) => `, ${value}`).join('')}`).join('; ');
  const aligned = (select: (item: ExportOrder['items'][number]) => string | null | undefined) => {
    const values = order.items.map(item => select(item)?.trim());
    return values.some(Boolean) ? values.map(value => value || '—').join('; ') : '';
  };
  const fields: Record<string, string | number | null> = {
    order_id: order.publicNumber, status: order.status, customer_name: extraction.customer?.name ?? null,
    created_at: formatWorkspaceDate(order.createdAt), updated_at: formatWorkspaceDate(order.updatedAt),
    channel: order.triggerMessage?.channel ?? 'INSTAGRAM', conversation_id: order.conversationId ?? null,
    phone: extraction.customer?.phone ?? null, customer_phone: extraction.customer?.phone ?? null, instagram_username: extraction.customer?.instagramUsername ?? null,
    city: extraction.delivery?.city ?? null, delivery_city: extraction.delivery?.city ?? null, address: extraction.delivery?.address ?? null,
    nova_poshta_branch: extraction.delivery?.novaPoshtaBranch ?? null, delivery_branch: extraction.delivery?.novaPoshtaBranch ?? null,
    sku: order.items.map((item) => item.catalogId ?? '').join('; '),
    product_name: aligned(item => item.productName),
    color: aligned(item => item.color),
    size: aligned(item => item.size),
    unit_price: money(order.items.map(item => item.unitPriceSnapshot?.toFixed(2) ?? '')),
    line_total: money(order.items.map(item => item.lineTotalSnapshot?.toFixed(2) ?? '')),
    // Keep the grand total numeric and count it exactly once across the group.
    total_amount: !lineIndex && total ? Number(total) : '', currency: terms?.currency ?? '',
    payment_method: [...new Set(payments.map(p => methodLabels[p.method]))].join('; '),
    payment_status: paid ? paymentLabels[paid.status] : '',
    tracking_number: order.shipments?.[0]?.trackingNumber ?? '',
    quantity: lineIndex === undefined ? order.items.map(item => item.quantity).join('; ') : order.items[0]!.quantity,
    items, manager_note: null,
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
