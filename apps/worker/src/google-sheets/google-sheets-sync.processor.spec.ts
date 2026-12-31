import { describe, expect, it, vi } from 'vitest';

import { GoogleSheetsSyncProcessor } from './google-sheets-sync.processor.js';

const tenantId = '11111111-1111-4111-8111-111111111111';

describe('GoogleSheetsSyncProcessor', () => {
  it('maps an approved order to configured headers and records a successful export', async () => {
    const update = vi.fn().mockResolvedValue({ count: 1, updatedAt: new Date() });
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: 'export-1', orderId: 'order-42', tenantId }), update, updateMany: update },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue({
        id: 'order-42', publicNumber: 'AS-260918', status: 'APPROVED',
        createdAt: new Date('2026-09-18T19:10:54.817Z'), approvedAt: new Date('2026-09-18T19:15:00Z'),
        extraction: { customer: { name: 'Олена', phone: '+380501112233', instagramUsername: 'olena' }, delivery: { city: 'Львів', novaPoshtaBranch: '12' } },
        items: [{ catalogId: 'SKU-7', quantity: 2, color: 'білий', size: null }],
      }) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ spreadsheetId: 'sheet-id', sheetName: 'Orders', requiredHeaders: ['order_id', 'created_at', 'customer_name', 'phone', 'items'] }) },
      product: { findMany: vi.fn().mockResolvedValue([{ sku: 'SKU-7', color: 'чорний', size: ' L ' }]) },
      $queryRaw: vi.fn(),
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (run) => run(prisma));
    const sheets = { upsertRow: vi.fn().mockResolvedValue({ action: 'appended', rowNumber: 5 }) };

    await new GoogleSheetsSyncProcessor(prisma as never, sheets as never).process(tenantId, 'export-1');

    expect(sheets.upsertRow).toHaveBeenCalledWith({
      layout: expect.objectContaining({ headerRow: 1 }), spreadsheetId: 'sheet-id', sheetName: 'Orders', orderId: 'AS-260918', legacyOrderIds: ['order-42'],
      values: ['AS-260918', '18.09.2026, 22:10', 'Олена', '+380501112233', 'SKU-7 × 2, білий, L'],
    });
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'export-1', status: 'PROCESSING' }), data: expect.objectContaining({ status: 'SUCCEEDED', rowNumber: 5, errorSummary: null }) }));
  });

  it('exports snapshots, clears cancelled values and requeues a concurrent change', async () => {
    const fields = ['order_id','unit_price','total_amount','currency','payment_method','payment_status','tracking_number'];
    const order = {
      id: 'id', publicNumber: 'QA', status: 'APPROVED', items: [{ unitPriceSnapshot: 250.5 }],
      commercialTerms: { pricingStatus: 'READY', totalAmount: 501, currency: 'UAH' },
      payments: [{ amount: 200, method: 'CASH', cancelledAt: null as Date | null },
        { amount: 501, method: 'OTHER', cancelledAt: new Date() }],
      shipments: [{ trackingNumber: '00123456789012' }],
    };
    const updateMany = vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValue({ count: 1 });
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ orderId: 'id', tenantId }),
        update: vi.fn().mockResolvedValue({ updatedAt: new Date() }), updateMany },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue(order) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ requiredHeaders: {
        version: 1, headerRow: 1, headers: [...fields, 'Знижка'], fields: [...fields, null],
      } }) },
      $queryRaw: vi.fn(), $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (run) => run(prisma));
    const upsertRow = vi.fn().mockResolvedValue({ rowNumber: 3 });
    const processor = new GoogleSheetsSyncProcessor(prisma as never, { upsertRow } as never);
    await processor.process(tenantId, 'e');
    expect(upsertRow.mock.calls[0]![0].values).toEqual(['QA',250.5,501,'UAH','Готівка','Частково оплачено','00123456789012',null]);
    expect(updateMany.mock.calls[1]![0].data.status).toBe('PENDING');
    order.items.push({ unitPriceSnapshot: 1.75 });
    order.payments[0]!.cancelledAt = new Date();
    order.shipments = [];
    await processor.process(tenantId, 'e');
    expect(upsertRow.mock.calls[1]![0].values).toEqual(['QA','250.50; 1.75',501,'UAH','','Не оплачено','',null]);
    order.commercialTerms.pricingStatus = 'MISSING_PRICE';
    await processor.process(tenantId, 'e');
    expect(upsertRow.mock.calls[2]![0].values[2]).toBe('');
    expect(upsertRow.mock.calls[2]![0].values[5]).toBe('');
  });

  it('writes quantities and snapshot amounts as numbers per item, with one grand total', async () => {
    const fields = ['order_id','sku','quantity','unit_price','line_total','total_amount','currency'];
    const order = { id: 'id', publicNumber: 'QA', status: 'APPROVED', items: [
      { catalogId: 'A', quantity: 2, unitPriceSnapshot: 1.25, lineTotalSnapshot: 2.50 },
      { catalogId: 'B', quantity: 3, unitPriceSnapshot: 2, lineTotalSnapshot: 6 },
    ], commercialTerms: { pricingStatus: 'READY', totalAmount: 8.5, currency: 'UAH' } };
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ orderId: 'id', tenantId }),
        update: vi.fn().mockResolvedValue({ updatedAt: new Date() }), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue(order) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ requiredHeaders: {
        version: 1, headerRow: 1, rowMode: 'item', headers: fields, fields,
      } }) },
      $queryRaw: vi.fn(), $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async run => run(prisma));
    const upsertRow = vi.fn().mockResolvedValue({ rowNumber: 2 });
    await new GoogleSheetsSyncProcessor(prisma as never, { upsertRow } as never).process(tenantId, 'e');
    expect(upsertRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      values: ['QA','A',2,1.25,2.5,8.5,'UAH'], additionalRows: [['QA','B',3,2,6,'','UAH']],
    }));
  });

  it.each([
    { mode: 'order', lookup: false, rows: [['QA', 'Синій; —; Білий', 'S; 04; —', '2; 3; 1']] },
    { mode: 'item', lookup: false, rows: [['QA','Синій','S',2], ['QA','','04',3], ['QA','Білий','',1]] },
    { mode: 'order', lookup: true, rows: [['QA', 'Синій; Зелений; Білий; Зелений; —', 'S; 04; M; XL; —', '2; 3; 1; 4; 5']] },
    { mode: 'item', lookup: true, rows: [['QA','Синій','S',2], ['QA','Зелений','04',3], ['QA','Білий','M',1],
      ['QA','Зелений','XL',4], ['QA','','',5]] },
  ])('prefers ordered attributes in $mode mode with catalogue lookup $lookup', async ({ mode, rows, lookup }) => {
    const fields = ['order_id', 'color', 'size', 'quantity'];
    const items = [
      { catalogId: 'A', color: ' Синій ', size: 'S', quantity: 2 },
      { catalogId: 'A', color: ' ', size: ' 04 ', quantity: 3 },
      { catalogId: lookup ? 'B' : null, color: 'Білий', size: lookup ? ' ' : null, quantity: 1 },
      ...(lookup ? [{ catalogId: 'A', color: null, size: null, quantity: 4 },
        { catalogId: 'missing', color: null, size: null, quantity: 5 }] : []),
    ];
    const findMany = vi.fn().mockResolvedValue(lookup ? [
      { sku: 'B', color: 'Чорний', size: ' M ' },
      { sku: 'A', color: ' Зелений ', size: ' XL ' },
    ] : []);
    const prisma = {
      product: { findMany },
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ orderId: 'id', tenantId }),
        update: vi.fn().mockResolvedValue({ updatedAt: new Date() }), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'id', publicNumber: 'QA', status: 'APPROVED', items }) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ requiredHeaders: {
        version: 1, headerRow: 1, rowMode: mode, headers: fields, fields,
      } }) },
      $queryRaw: vi.fn(), $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async run => run(prisma));
    const upsertRow = vi.fn().mockResolvedValue({ rowNumber: 2 });
    await new GoogleSheetsSyncProcessor(prisma as never, { upsertRow } as never).process(tenantId, 'e');
    const [write] = upsertRow.mock.calls[0]!;
    expect([write.values, ...(write.additionalRows ?? [])]).toEqual(rows);
    expect(findMany).toHaveBeenCalledOnce();
    expect(findMany).toHaveBeenCalledWith({
      where: { tenantId, sku: { in: lookup ? ['A', 'B', 'missing'] : ['A'] } },
      select: expect.objectContaining({ sku: true, color: true, size: true }),
    });
  });

  it.each([
    { mode: 'order', names: [], rows: [['QA', 'A; B; C', '', '2; 3; 1']] },
    { mode: 'order', names: [' Лампа ', '   ', 'Книга'], rows: [['QA', 'A; B; C', 'Лампа; —; Книга', '2; 3; 1']] },
    { mode: 'order', names: [null, 'Чашка'], rows: [['QA', 'A; B; C', '—; Чашка; —', '2; 3; 1']] },
    { mode: 'item', names: [null, 'Чашка', '  '], rows: [['QA', 'A', '', 2], ['QA', 'B', 'Чашка', 3], ['QA', 'C', '', 1]] },
    { mode: 'order', names: ['Лампа', '  '], originals: ['Інша назва', ' Чашка ', 'Книга'],
      rows: [['QA', 'A; B; C', 'Лампа; Чашка; Книга', '2; 3; 1']] },
    { mode: 'item', names: ['Лампа', null, '  '], originals: ['Інша назва', ' Чашка ', 'Книга'],
      rows: [['QA', 'A', 'Лампа', 2], ['QA', 'B', 'Чашка', 3], ['QA', 'C', 'Книга', 1]] },
    { mode: 'order', names: [], originals: ['  ', ' Чашка ', ''], noSku: true,
      rows: [['QA', 'A; ; C', '—; Чашка; —', '2; 3; 1']] },
  ])('keeps product names aligned without empty separators in $mode mode for $names', async ({ mode, names, rows, originals, noSku }) => {
    const fields = ['order_id', 'sku', 'product_name', 'quantity'];
    const items = ['A', 'B', 'C'].map((catalogId, i) => ({
      catalogId: noSku && i === 1 ? null : catalogId, originalText: originals?.[i] ?? '', quantity: [2, 3, 1][i],
    }));
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ orderId: 'id', tenantId }),
        update: vi.fn().mockResolvedValue({ updatedAt: new Date() }), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'id', publicNumber: 'QA', status: 'APPROVED', items }) },
      product: { findMany: vi.fn().mockResolvedValue(names.flatMap((name, i) => name ? [{ sku: items[i]!.catalogId, name }] : [])) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ requiredHeaders: {
        version: 1, headerRow: 1, rowMode: mode, headers: fields, fields,
      } }) },
      $queryRaw: vi.fn(), $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async run => run(prisma));
    const upsertRow = vi.fn().mockResolvedValue({ rowNumber: 2 });
    await new GoogleSheetsSyncProcessor(prisma as never, { upsertRow } as never).process(tenantId, 'e');
    const [write] = upsertRow.mock.calls[0]!;
    expect([write.values, ...(write.additionalRows ?? [])]).toEqual(rows);
  });

  it('keeps a safe failure state before rethrowing a retryable error', async () => {
    const update = vi.fn().mockResolvedValue({ count: 1, updatedAt: new Date() });
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: 'export-1', orderId: 'order-42', tenantId }), update, updateMany: update },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'order-42', status: 'APPROVED', approvedBy: 'user-a', extraction: {}, items: [] }) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ spreadsheetId: 'sheet-id', sheetName: 'Orders', requiredHeaders: ['order_id'] }) },
      $queryRaw: vi.fn(),
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (run) => run(prisma));
    const sheets = { upsertRow: vi.fn().mockRejectedValue(new Error('Google Sheets API returned HTTP 503')) };
    const notifications = { orderExportFailed: vi.fn().mockResolvedValue(undefined) };

    await expect(new GoogleSheetsSyncProcessor(prisma as never, sheets as never, undefined, notifications as never).process(tenantId, 'export-1')).rejects.toThrow('HTTP 503');
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED', errorSummary: 'Google Sheets API returned HTTP 503' }) }));
    expect(notifications.orderExportFailed).toHaveBeenCalledWith(tenantId, 'user-a', 'order-42');
  });

  it('resolves the destination tenant OAuth connection for each export', async () => {
    const update = vi.fn().mockResolvedValue({ count: 1, updatedAt: new Date() });
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: 'export-1', orderId: 'order-42', tenantId }), update, updateMany: update },
      order: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'order-42', tenantId, status: 'APPROVED', extraction: {}, items: [] }) },
      googleSheetsDestination: { findUniqueOrThrow: vi.fn().mockResolvedValue({ spreadsheetId: 'sheet-id', sheetName: 'Orders', credentialRef: 'connection-a', requiredHeaders: ['order_id'] }) },
      product: { findMany: vi.fn().mockResolvedValue([]) },
      $queryRaw: vi.fn(),
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (run) => run(prisma));
    const sheets = { upsertRow: vi.fn().mockResolvedValue({ action: 'appended', rowNumber: 2 }) };
    const oauthSheets = vi.fn().mockResolvedValue(sheets);

    await new GoogleSheetsSyncProcessor(prisma as never, undefined, oauthSheets).process(tenantId, 'export-1');

    expect(oauthSheets).toHaveBeenCalledWith(tenantId, 'connection-a');
    expect(sheets.upsertRow).toHaveBeenCalledOnce();
  });

  it('does not export a row when tenant ingestion is frozen', async () => {
    const update = vi.fn().mockResolvedValue({ count: 1, updatedAt: new Date() });
    const prisma = {
      orderExport: { findFirstOrThrow: vi.fn().mockResolvedValue({ id: 'export-1', orderId: 'order-42', tenantId }), update, updateMany: update },
      tenantLifecycleRequest: { findFirst: vi.fn().mockResolvedValue({ id: 'delete-request' }) },
      $queryRaw: vi.fn(),
      $transaction: vi.fn(),
    };
    prisma.$transaction.mockImplementation(async (run) => run(prisma));
    const sheets = { upsertRow: vi.fn() };

    await expect(new GoogleSheetsSyncProcessor(prisma as never, sheets as never).process(tenantId, 'export-1'))
      .resolves.toBe('IGNORED_FROZEN');
    expect(sheets.upsertRow).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: 'FAILED', errorSummary: 'TENANT_LIFECYCLE_FROZEN' },
    }));
  });
});
