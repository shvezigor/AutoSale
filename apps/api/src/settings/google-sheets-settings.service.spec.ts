import { describe, expect, it, vi } from 'vitest';

import { GoogleSheetsSettingsService } from './google-sheets-settings.service.js';

vi.mock('@autosale/database', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@autosale/database')>();
  return {
    ...actual,
    withTenantTransaction: <T>(
      prisma: { $transaction?: (operation: (transaction: unknown) => Promise<T>, options?: unknown) => Promise<T> },
      _tenantId: string,
      operation: (transaction: unknown) => Promise<T>,
      options?: unknown,
    ) => prisma.$transaction ? prisma.$transaction(operation, options) : operation(prisma),
  };
});

describe('GoogleSheetsSettingsService OAuth destination', () => {
  it('binds a Picker-verified destination to the active tenant connection', async () => {
    const row = { spreadsheetId: 'sheet-a', sheetName: 'Orders', credentialRef: 'connection-a', status: 'PENDING', requiredHeaders: [], lastValidatedAt: null, errorSummary: null };
    const prisma = {
      googleConnection: { findUnique: vi.fn().mockResolvedValue({ id: 'connection-a', status: 'ACTIVE' }) },
      googleSheetsDestination: { upsert: vi.fn().mockResolvedValue(row) },
    };
    const oauth = {
      verifySpreadsheet: vi.fn().mockResolvedValue({ tabs: [{ sheetId: 1, title: 'Orders' }] }),
      sheetsForConnection: vi.fn(),
    };
    const service = new GoogleSheetsSettingsService(prisma as never, undefined, { oauthRequired: true }, oauth);

    await service.update('tenant-a', { spreadsheetId: 'sheet-a', sheetName: 'Orders' });

    expect(oauth.verifySpreadsheet).toHaveBeenCalledWith('tenant-a', 'connection-a', 'sheet-a');
    expect(prisma.googleSheetsDestination.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ credentialRef: 'connection-a' }),
      update: expect.objectContaining({ credentialRef: 'connection-a' }),
    }));
  });

  it('validates headers through the destination tenant connection', async () => {
    const destination = { spreadsheetId: 'sheet-a', sheetName: 'Orders', credentialRef: 'connection-a', requiredHeaders: ['order_id'] };
    const prisma = {
      googleSheetsDestination: {
        findUnique: vi.fn().mockResolvedValue(destination),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const sheets = { readHeader: vi.fn().mockResolvedValue([
      'order_id', 'created_at', 'status', 'channel', 'conversation_id', 'customer_name', 'customer_phone',
      'sku', 'product_name', 'quantity', 'delivery_city', 'delivery_branch', 'manager_note', 'confidence', 'updated_at',
    ]) };
    const oauth = { verifySpreadsheet: vi.fn(), sheetsForConnection: vi.fn().mockResolvedValue(sheets) };
    const service = new GoogleSheetsSettingsService(prisma as never, undefined, { oauthRequired: true }, oauth);

    await expect(service.validate('tenant-a')).resolves.toMatchObject({ valid: true, status: 'ACTIVE' });
    expect(oauth.sheetsForConnection).toHaveBeenCalledWith('tenant-a', 'connection-a');
  });

  it('initializes an empty destination with the AutoSale template before activating it', async () => {
    const destination = { spreadsheetId: 'sheet-a', sheetName: 'Orders', credentialRef: 'connection-a', requiredHeaders: [] };
    const prisma = {
      googleSheetsDestination: {
        findUnique: vi.fn().mockResolvedValue(destination),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const fullHeader = [
      'order_id', 'created_at', 'status', 'channel', 'conversation_id', 'customer_name', 'customer_phone',
      'sku', 'product_name', 'quantity', 'delivery_city', 'delivery_branch', 'manager_note', 'confidence', 'updated_at',
      'unit_price', 'total_amount', 'currency', 'payment_method', 'payment_status', 'tracking_number', 'color', 'size',
    ];
    const sheets = {
      readHeader: vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce(fullHeader),
      initializeHeaderIfEmpty: vi.fn().mockResolvedValue(true),
    };
    const oauth = { verifySpreadsheet: vi.fn(), sheetsForConnection: vi.fn().mockResolvedValue(sheets) };
    const notifications = { create: vi.fn().mockResolvedValue(undefined) };
    const service = new GoogleSheetsSettingsService(prisma as never, undefined, { oauthRequired: true }, oauth, notifications as never);

    await expect(service.validate('tenant-a', 'user-a')).resolves.toMatchObject({ valid: true, status: 'ACTIVE', initialized: true });
    expect(sheets.initializeHeaderIfEmpty).toHaveBeenCalledWith({ spreadsheetId: 'sheet-a', sheetName: 'Orders', headers: fullHeader });
    expect(notifications.create).toHaveBeenCalledWith({
      tenantId: 'tenant-a', userId: 'user-a', type: 'SUCCESS', category: 'ORDER_SHEET_TEMPLATE_CREATED',
      title: 'Шаблон таблиці замовлень створено', actionUrl: '/settings?tab=data',
    });
  });
});

describe('order export review', () => {
  const target = { spreadsheetId: 'orders1', sheetName: '2025', headerRow: 3 };
  const headers = ['Клієнт','Свій код','Колір пакування','Зв’язатися'];
  function setup() {
    const upsert = vi.fn().mockImplementation(({ create }) => create);
    const prisma = { googleSheetsDestination: { findUnique: vi.fn().mockResolvedValue(null), upsert } };
    const sheets = { readHeader: vi.fn().mockResolvedValue(headers), addOrderKey: vi.fn() };
    const mapper = vi.fn().mockResolvedValue(['customer_name','order_id',null,'customer_phone']);
    const service = new GoogleSheetsSettingsService(prisma as never, sheets as never, {}, undefined, undefined, mapper);
    return { service, upsert, mapper, sheets, prisma };
  }
  it('recognises templates created before color and size were added without sending them to AI', async () => {
    const { service, mapper, sheets } = setup();
    const { orderTemplateFields } = await import('@autosale/contracts');
    const previous = orderTemplateFields.slice(0, 21);
    for (const columns of [previous, [...previous, 'line_total']]) {
      sheets.readHeader.mockResolvedValueOnce(columns);
      await expect(service.preview('demo', { ...target, useAI: true })).resolves.toMatchObject({ source: 'template', fields: columns });
    }
    expect(mapper).not.toHaveBeenCalled();
  });

  it('keeps the current destination until confirmation and rejects stale headers', async () => {
    const { service, upsert, mapper, sheets } = setup();
    const preview = await service.preview('demo', { ...target, useAI: true });
    expect(mapper).toHaveBeenCalledWith('demo',headers);
    expect(preview.fields).toEqual(['customer_name','order_id',null,'customer_phone']);
    expect(upsert).not.toHaveBeenCalled();
    const input = { ...target, initialize: false, addKey: false,
      layout: { version: 1 as const, headerRow: 3, headers, fields: preview.fields } };
    sheets.readHeader.mockResolvedValueOnce([...headers].reverse());
    await expect(service.confirm('demo',input)).rejects.toThrow();
    expect(upsert).not.toHaveBeenCalled();
    await expect(service.confirm('demo',input)).resolves.toMatchObject({ status: 'ACTIVE', headerRow: 3 });
    expect(upsert.mock.calls[0]![0].create.requiredHeaders).toEqual(input.layout);
  });
  it('adds a missing order key only on confirmation and checks the changed header before saving', async () => {
    const { service, sheets, upsert } = setup();
    const layout = { version: 1 as const, headerRow: 3, headers: [...headers, 'order_id'],
      fields: ['customer_name' as const, null, null, null, 'order_id' as const] };
    await service.preview('demo', { ...target, useAI: false });
    expect(sheets.addOrderKey).not.toHaveBeenCalled();
    const input = { ...target, layout, initialize: false, addKey: true };
    await expect(service.confirm('demo', input)).rejects.toThrow();
    expect(upsert).not.toHaveBeenCalled();
    sheets.readHeader.mockResolvedValueOnce(headers).mockResolvedValueOnce(layout.headers);
    await expect(service.confirm('demo', input)).resolves.toMatchObject({ status: 'ACTIVE' });
    expect(sheets.addOrderKey).toHaveBeenCalledWith({ ...target, column: 5 });
  });

  it('remembers per-item mode after confirming and defaults old layouts to one row per order', async () => {
    const { service, prisma, upsert } = setup();
    const layout = { version: 1 as const, headerRow: 3, headers,
      fields: ['customer_name' as const, 'order_id' as const, null, 'line_total' as const] };
    prisma.googleSheetsDestination.findUnique.mockResolvedValue({ ...target, requiredHeaders: layout });
    await expect(service.get('demo')).resolves.toMatchObject({ rowMode: 'order' });
    await expect(service.confirm('demo', { ...target, initialize: false, addKey: false,
      layout: { ...layout, rowMode: 'item' } })).resolves.toMatchObject({ rowMode: 'item' });
    prisma.googleSheetsDestination.findUnique.mockResolvedValue(upsert.mock.calls[0]![0].create);
    await expect(service.get('demo')).resolves.toMatchObject({ rowMode: 'item' });
    await expect(service.preview('demo', { ...target, useAI: true })).resolves.toMatchObject({ rowMode: 'item', source: 'saved' });
  });

  it('falls back without making a write when AI is disabled or unavailable', async () => {
    const { service, mapper, upsert } = setup();
    await service.preview('demo', { ...target, useAI: false });
    expect(mapper).not.toHaveBeenCalled();
    mapper.mockRejectedValueOnce(new Error());
    await expect(service.preview('demo',{ ...target, useAI: true })).resolves.toMatchObject({ source: 'local', fields: ['customer_name',null,null,null] });
    expect(upsert).not.toHaveBeenCalled();
  });
});
