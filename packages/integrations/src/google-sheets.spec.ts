import { describe, expect, it, vi } from 'vitest';

import { GoogleSheetsAdapter, googleSheetReviewTable, GoogleSheetsReadError, GoogleSheetsTableValidationError } from './google-sheets.js';
import { GoogleOAuthAccessError } from './google-oauth-token-provider.js';

describe('GoogleSheetsAdapter', () => {
  it('recovers a literal image formula and a named Drive link while preserving linked product labels', async () => {
    const cells = [
      { effectiveValue: { stringValue: 'Name' }, hyperlink: 'https://shop.invalid/products/demo' },
      { effectiveValue: { stringValue: 'Open' }, hyperlink: 'https://drive.google.com/file/d/test/view' },
      { userEnteredValue: { formulaValue: '=IMAGE("https://shop.invalid/x.jpg";1)' } },
    ];
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ sheets: [{ data: [{ rowData: [{ values: cells }] }] }] }) });
    const matrix = await new GoogleSheetsAdapter({ getAccessToken: async () => 'test' }, fetchFn)
      .readMatrix({ spreadsheetId: 'sheet', sheetName: 'Demo', maxRows: 50 });
    expect(matrix.rows[0]?.cells).toEqual(['Name', 'https://drive.google.com/file/d/test/view', 'https://shop.invalid/x.jpg']);
    expect(fetchFn.mock.calls[0]?.[0]).toContain('userEnteredValue(formulaValue)');
  });

  it('uses only vertical merges on populated rows and keeps Drive links and original row numbers', async () => {
    const link = 'https://drive.google.com/file/d/TEST/view?usp=sharing';
    const rowData = [['Name','SKU','Photo','Photo'],['Demo','A'],[null,'B',link],[],[null,'C'],[null,'D']]
      .map(row => ({ values: row.map(value => value ? { effectiveValue: { stringValue: value } } : {}) }));
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ sheets: [{ data: [{ rowData }], merges: [
      { startRowIndex: 1, endRowIndex: 5, endColumnIndex: 1 },
      { startRowIndex: 1, endRowIndex: 2, startColumnIndex: 1, endColumnIndex: 3 },
    ] }] }) });
    const matrix = await new GoogleSheetsAdapter({getAccessToken: async () => 'token'}, fetchFn)
      .readMatrix({ spreadsheetId: 'file', sheetName: 'Demo', maxRows: 6 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toContain('fields=sheets(merges');
    expect(matrix.rows.map(row => row.cells)).toEqual([['Name','SKU','Photo','Photo'],['Demo','A'],['Demo','B',link],[],['Demo','C'],[null,'D']]);
    expect(googleSheetReviewTable(matrix)).toMatchObject({ headers: ['[A] Name','[B] SKU','[C] Photo','[D] Photo'], sourceRowNumbers: [2,3,4,5,6] });
  });
  it('reads a raw matrix without choosing headers or compacting sparse coordinates', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ sheets: [{ data: [{ rowData: [
        ['Прайс постачальника'],
        [],
        [null, null, 'Назва', null, 'Ціна'],
        [null, null, 'Сукня', null, 1200],
      ].map(row => ({ values: row.map(value => ({ effectiveValue: typeof value === 'number' ? { numberValue: value } : { stringValue: value } })) })) }] }] }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    const matrix = await adapter.readMatrix({ spreadsheetId: 'sheet-1', sheetName: 'Прайс', maxRows: 5_000 });

    expect(matrix.rows[2]).toEqual({ rowNumber: 3, cells: [null, null, 'Назва', null, 'Ціна'] });
    expect(matrix.rows[3]).toEqual({ rowNumber: 4, cells: [null, null, 'Сукня', null, 1200] });
    expect(matrix.revision).toMatch(/^[a-f0-9]{64}$/);
  });

  it('reads a bounded evaluated table and returns a deterministic revision', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ values: [['SKU', 'Назва'], ['LUNA-01', 'Luna']] }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Товари', maxRows: 5_000 })).resolves.toEqual({
      headers: ['SKU', 'Назва'],
      rows: [['LUNA-01', 'Luna']],
      revision: '505c4e531312346fc2a9c36b2cb78bb5299d0208a9a96f9bcc8b5d93ba1fcbbe',
    });
    expect(fetchFn).toHaveBeenCalledWith(
      expect.stringContaining("values/'%D0%A2%D0%BE%D0%B2%D0%B0%D1%80%D0%B8'!1%3A10001"),
      expect.objectContaining({ headers: { authorization: 'Bearer token' } }),
    );
    expect(fetchFn.mock.calls[0]?.[0]).toContain('majorDimension=ROWS');
    expect(fetchFn.mock.calls[0]?.[0]).toContain('valueRenderOption=UNFORMATTED_VALUE');
  });

  it('skips leading title rows and uses the first widest row as catalogue headers', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ values: [
        ['ПП Метр на Метр Украина Г.Луцк пр.Победы 24'],
        [],
        ['Артикул', 'Назва', 'Ціна', 'Залишок'],
        ['M-01', 'Двері Luna', 12500, 3],
        ['M-02', 'Двері Nova', 13200, 1],
      ] }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    const table = await adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Прайс', maxRows: 10 });

    expect(table.headers).toEqual(['Артикул', 'Назва', 'Ціна', 'Залишок']);
    expect(table.rows).toEqual([
      ['M-01', 'Двері Luna', 12500, 3],
      ['M-02', 'Двері Nova', 13200, 1],
    ]);
  });

  it('prefers semantic product headers over equally wide contact rows', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ values: [
        ['моб.+38(095) 205 84 10', 'Двері ТМ MetrDoor'],
        ['e-mail:sales@example.com', 'www.example.com'],
        [],
        ['Асортимент', 'Оптова ціна €'],
        ['860х2050 двокольорові', 158],
      ] }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    const table = await adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Прайс', maxRows: 10 });

    expect(table.headers).toEqual(['Асортимент', 'Оптова ціна €']);
    expect(table.rows).toEqual([['860х2050 двокольорові', 158]]);
  });

  it('finds a supplier header after row 20 and ignores unnamed spacer columns', async () => {
    const leadingRows = Array.from({ length: 20 }, (_, index) => index === 3 ? [null, null, null, null, null, 'Контакти постачальника'] : []);
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ values: [
        ...leadingRows,
        [null, null, null, null, null, 'Асортимент', null, 'Ціна (грн)'],
        [null, null, null, null, null, '860х2050 Регіон', null, 2420],
      ] }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'прайс', maxRows: 100 })).resolves.toMatchObject({
      headers: ['Асортимент', 'Ціна (грн)'],
      rows: [['860х2050 Регіон', 2420]],
    });
  });

  it.each([
    [403, 'AUTHORIZATION', false],
    [400, 'NOT_FOUND', false],
    [404, 'NOT_FOUND', false],
    [429, 'RATE_LIMIT', true],
    [503, 'RETRYABLE', true],
  ] as const)('classifies HTTP %i table-read failures without exposing response data', async (status, code, retryable) => {
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, vi.fn().mockResolvedValue({
      ok: false,
      status,
      json: async () => ({ error: { message: 'private response body' } }),
    }));

    const failure = adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Missing', maxRows: 10 });
    await expect(failure).rejects.toBeInstanceOf(GoogleSheetsReadError);
    await expect(failure).rejects.toMatchObject({ code, retryable });
    await expect(failure).rejects.not.toThrow(/private response body/i);
  });

  it('classifies network failures as retryable without exposing the underlying error', async () => {
    const adapter = new GoogleSheetsAdapter(
      { getAccessToken: async () => 'token' },
      vi.fn().mockRejectedValue(new Error('socket failure containing private URL')),
    );

    const failure = adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Products', maxRows: 10 });
    await expect(failure).rejects.toMatchObject({ code: 'RETRYABLE', retryable: true });
    await expect(failure).rejects.not.toThrow(/private URL/i);
  });

  it('classifies a rejected OAuth refresh as non-retryable authorization failure', async () => {
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => { throw new GoogleOAuthAccessError(); } }, vi.fn());
    await expect(adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Products', maxRows: 10 }))
      .rejects.toMatchObject({ code: 'AUTHORIZATION', retryable: false });
  });

  it('quotes apostrophes in tab names and rejects an empty sheet', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: "Owner's Products", maxRows: 10 }))
      .rejects.toMatchObject({ code: 'HEADER_INVALID', retryable: false });
    expect(fetchFn.mock.calls[0]?.[0]).toContain("'Owner''s%20Products'!1%3A5011");
  });

  it('rejects a response that exceeds the configured maximum rows', async () => {
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ values: [['SKU'], ['A'], ['B'], ['C']] }),
    }));
    await expect(adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Products', maxRows: 2 })).rejects.toThrow('exceeds 2 rows');
  });

  it('scans a finite 5000-row overflow window and rejects sparse data beyond the row cap', async () => {
    const sparseRows = [['SKU'], ['A'], ['B'], ...Array.from({ length: 4_999 }, () => []), ['OUTSIDE-LIMIT']];
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ values: sparseRows }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Products', maxRows: 2 })).rejects.toThrow('exceeds 2 rows');
    expect(fetchFn.mock.calls[0]?.[0]).toContain("'Products'!1%3A5003");
  });

  it('preserves all 234 columns of a wide supplier catalogue', async () => {
    const headers = Array.from({ length: 234 }, (_, index) => `column-${index}`);
    headers[233] = 'SKU';
    const row = headers.map((_, index) => String(index));
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ values: [headers, row] }) }));
    const result = await adapter.readTable({ spreadsheetId: 'sheet', sheetName: 'Products', maxRows: 10 });
    expect(result.headers).toEqual(headers);
    expect(result.rows[0]).toEqual(row);
  });

  it('requests complete rows so a populated 501st column cannot be hidden by the range', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ values: [Array.from({ length: 501 }, (_, index) => `column-${index}`)] }),
    });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    const failure = adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Products', maxRows: 10 });
    await expect(failure).rejects.toBeInstanceOf(GoogleSheetsTableValidationError);
    await expect(failure).rejects.toMatchObject({ code: 'COLUMN_LIMIT', retryable: false });
    expect(fetchFn.mock.calls[0]?.[0]).toContain("'Products'!1%3A5011");
  });

  it.each([
    [[], 'empty'],
    [[['', '']], 'empty'],
    [[Array.from({ length: 501 }, (_, index) => `column-${index}`)], '500 columns'],
    [[['SKU'], ['x'.repeat(65_537)]], 'cell'],
  ] as const)('rejects invalid bounded table structures without returning row data: %s', async (values, message) => {
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, vi.fn().mockResolvedValue({
      ok: true, status: 200, json: async () => ({ values }),
    }));

    const failure = adapter.readTable({ spreadsheetId: 'sheet-1', sheetName: 'Products', maxRows: 10 });
    await expect(failure).rejects.toBeInstanceOf(GoogleSheetsTableValidationError);
    await expect(failure).rejects.toMatchObject({ retryable: false });
    await expect(failure).rejects.toThrow(message);
  });

  it('reads the configured sheet header through the v4 values endpoint', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ values: [['order_id', 'status', 'sku']] }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.readHeader({ spreadsheetId: 'sheet-id', sheetName: 'Продажі' })).resolves.toEqual(['order_id', 'status', 'sku']);
    expect(fetchFn).toHaveBeenCalledWith("https://sheets.googleapis.com/v4/spreadsheets/sheet-id/values/'%D0%9F%D1%80%D0%BE%D0%B4%D0%B0%D0%B6%D1%96'!1%3A1", expect.objectContaining({ headers: { authorization: 'Bearer token' } }));
  });

  it('returns an actionable error when Google denies access', async () => {
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) }));
    await expect(adapter.readHeader({ spreadsheetId: 'forbidden', sheetName: 'Orders' })).rejects.toThrow('Google Sheets API returned HTTP 403');
  });

  it('appends template headers when the selected tab is empty', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ updates: { updatedRange: "'Orders'!A1:C1" } }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.initializeHeaderIfEmpty({ spreadsheetId: 'sheet-id', sheetName: 'Orders', headers: ['order_id', 'status', 'sku'] })).resolves.toBe(true);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[1]?.[0]).toContain("values/'Orders'!A%3AC:append");
    expect(fetchFn.mock.calls[1]?.[1]).toMatchObject({ method: 'POST', body: JSON.stringify({ values: [['order_id', 'status', 'sku']] }) });
  });

  it('never writes template headers over a non-empty tab', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ values: [['Клієнт', 'Телефон']] }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.initializeHeaderIfEmpty({ spreadsheetId: 'sheet-id', sheetName: 'Orders', headers: ['order_id', 'status'] })).resolves.toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('appends a new order only after confirming its order_id is absent', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ values: [['order_id'], ['another-order']] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ updates: { updatedRange: "'Orders'!A3:C3" } }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.upsertRow({
      spreadsheetId: 'sheet-id', sheetName: 'Orders', orderId: 'order-42', values: ['order-42', 'APPROVED', 'SKU-7'],
    })).resolves.toEqual({ action: 'appended', rowNumber: 3 });

    expect(fetchFn.mock.calls[1]?.[0]).toContain("values/'Orders'!A%3AA:append");
    expect(fetchFn.mock.calls[1]?.[1]).toMatchObject({ method: 'POST', body: JSON.stringify({ values: [['order-42', 'APPROVED', 'SKU-7']] }) });
  });

  it('disambiguates repeated catalogue headers by column without dropping values', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({
      values: [['Name', 'Бренд', ' бренд ', 'Бренд [B]'], ['Казан', 'A', 'B', 'C']],
    }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);
    const input = { spreadsheetId: 'sheet', sheetName: 'Products', maxRows: 10 };
    const table = await adapter.readTable(input);
    expect(new Set(table.headers.map((header) => header.trim().toLowerCase())).size).toBe(4);
    expect(table.headers[0]).toBe('Name');
    expect(table.headers[1]).toContain('[B]');
    expect(table.headers[2]).toContain('[C]');
    expect(table.rows).toEqual([['Казан', 'A', 'B', 'C']]);
    expect((await adapter.readTable(input)).revision).toBe(table.revision);
    expect(fetchFn.mock.calls.every((call) => !call[1]?.method)).toBe(true);
  });

  it('updates the existing order row instead of appending a duplicate', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ values: [['order_id'], ['order-42']] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ updatedRange: "'Orders'!A2:C2" }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.upsertRow({
      spreadsheetId: 'sheet-id', sheetName: 'Orders', orderId: 'order-42', values: ['order-42', 'APPROVED', 'SKU-7'],
    })).resolves.toEqual({ action: 'updated', rowNumber: 2 });

    expect(fetchFn.mock.calls[1]?.[0]).toContain("values/'Orders'!A2%3AC2?valueInputOption=RAW");
    expect(fetchFn.mock.calls[1]?.[1]).toMatchObject({ method: 'PUT' });
  });

  it('updates a legacy UUID row while replacing it with the readable order number', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ values: [['order_id'], ['order-42']] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ updatedRange: "'Orders'!A2:C2" }) });
    const adapter = new GoogleSheetsAdapter({ getAccessToken: async () => 'token' }, fetchFn);

    await expect(adapter.upsertRow({
      spreadsheetId: 'sheet-id', sheetName: 'Orders', orderId: 'AS-260918', legacyOrderIds: ['order-42'],
      values: ['AS-260918', 'APPROVED', 'SKU-7'],
    })).resolves.toEqual({ action: 'updated', rowNumber: 2 });

    expect(fetchFn.mock.calls[1]?.[0]).toContain("values/'Orders'!A2%3AC2?valueInputOption=RAW");
    expect(fetchFn.mock.calls[1]?.[1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ values: [['AS-260918', 'APPROVED', 'SKU-7']] }),
    });
  });
});

describe('reviewed order layouts', () => {
  const options = { spreadsheetId: 'demo', sheetName: '2025', orderId: 'AS-1', values: ['Demo', 'ignore', 'AS-1'],
    layout: { version: 1 as const, headerRow: 3, headers: ['Ім’я', 'Формула', 'Номер'],
      fields: ['customer_name' as const, null, 'order_id' as const] } };
  const result = (values: unknown[][]) => ({ ok: true, json: async () => ({ values }) });
  const make = (fn: typeof fetch) => new GoogleSheetsAdapter({ getAccessToken: async () => 'demo' }, fn);
  it('requires an unused column even below the header before adding an order key', async () => {
    const location = { spreadsheetId: 'demo', sheetName: '2025', headerRow: 3, column: 4 };
    const fn = vi.fn().mockResolvedValueOnce(result([[],[],[],['=A1']]))
      .mockResolvedValueOnce(result([])).mockResolvedValueOnce(result([]));
    await expect(make(fn).addOrderKey(location)).rejects.toThrow('No empty order key column');
    expect(fn).toHaveBeenCalledTimes(1);
    await make(fn).addOrderKey(location);
    expect(decodeURIComponent(fn.mock.calls[2]![0])).toContain('!D3?valueInputOption=RAW');
    expect(JSON.parse(fn.mock.calls[2]![1].body).values).toEqual([['order_id']]);
  });
  it('uses column C below row 3, skips unrelated formulas and writes literal values', async () => {
    const fn = vi.fn().mockResolvedValueOnce(result([options.layout.headers]))
      .mockResolvedValueOnce(result([[], [], ['Номер'], ['AS-1']]))
      .mockResolvedValueOnce(result([['User','=2+2','AS-1']])).mockResolvedValueOnce(result([]));
    await expect(make(fn).upsertRow(options)).resolves.toEqual({ action: 'updated', rowNumber: 4 });
    expect(decodeURIComponent(fn.mock.calls[1]![0])).toContain('!C:C');
    expect(fn.mock.calls[3]![0]).toContain('valueInputOption=RAW');
    expect(JSON.parse(fn.mock.calls[3]![1].body).values[0]).toEqual(['Demo',null,'AS-1']);
  });
  it('stops before writing when columns move or a mapped cell contains a formula', async () => {
    const fn = vi.fn().mockResolvedValueOnce(result([[...options.layout.headers].reverse()]))
      .mockResolvedValueOnce(result([options.layout.headers])).mockResolvedValueOnce(result([[],[],[],['AS-1']]))
      .mockResolvedValueOnce(result([['=A2', '', 'AS-1']]));
    await expect(make(fn).upsertRow(options)).rejects.toThrow('EXPORT_HEADERS_CHANGED');
    await expect(make(fn).upsertRow(options)).rejects.toThrow('EXPORT_PROTECTED_ROW');
    expect(fn.mock.calls.every(call => !call[1].method)).toBe(true);
  });
  const group = { ...options, layout: { ...options.layout, rowMode: 'item' as const,
    fields: ['sku' as const, null, 'order_id' as const] },
    values: ['A','ignore','AS-1'], additionalRows: [['B','skip','AS-1']] };
  it('appends the complete group once, preserving skipped columns', async () => {
    const fn = vi.fn().mockResolvedValueOnce(result([options.layout.headers]))
      .mockResolvedValueOnce(result([[],[],['Номер']])).mockResolvedValueOnce(result([]));
    await expect(make(fn).upsertRow(group)).resolves.toMatchObject({ action: 'appended', rowNumber: 4 });
    expect(JSON.parse(fn.mock.calls[2]![1].body).values).toEqual([['A',null,'AS-1'],['B',null,'AS-1']]);
    expect(fn).toHaveBeenCalledTimes(3);
  });
  const existing = (last: string) => vi.fn().mockResolvedValueOnce(result([options.layout.headers]))
    .mockResolvedValueOnce(result([[],[],[],['AS-1'],['AS-2'],['AS-1']]))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ valueRanges: [
      { values: [['B','=C1','AS-1']] }, { values: [[last,'note','AS-1']] },
    ] }) }).mockResolvedValueOnce(result([]));
  it.each(['color', 'size'] as const)('keeps sorted variants of the same SKU with their manual notes by %s', async field => {
    const headers = ['SKU', 'Note', 'Order', field];
    const fn = vi.fn().mockResolvedValueOnce(result([headers]))
      .mockResolvedValueOnce(result([[],[],[],['AS-1'],['AS-1']]))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ valueRanges: [
        { values: [['A','second','AS-1','2']] }, { values: [['A','first','AS-1','1']] },
      ] }) }).mockResolvedValueOnce(result([]));
    await make(fn).upsertRow({ ...group, layout: { ...group.layout, headers, fields: ['sku',null,'order_id',field] },
      values: ['A',null,'AS-1','1'], additionalRows: [['A',null,'AS-1','2']] });
    expect(JSON.parse(fn.mock.calls[3]![1].body).data.map((part: { values: unknown[][] }) => part.values[0]))
      .toEqual([['A',null,'AS-1','2'], ['A',null,'AS-1','1']]);
  });
  it('updates sorted, non-contiguous rows by SKU in a single batch', async () => {
    const fn = existing('A');
    await expect(make(fn).upsertRow(group)).resolves.toEqual({ action: 'updated', rowNumber: 4 });
    expect(JSON.parse(fn.mock.calls[3]![1].body)).toEqual({ valueInputOption: 'RAW', data: [
      { range: "'2025'!A4:C4", values: [['B',null,'AS-1']] },
      { range: "'2025'!A6:C6", values: [['A',null,'AS-1']] },
    ] });
  });
  it('rejects partial groups, foreign SKUs and protected cells without any writes', async () => {
    const partial = vi.fn().mockResolvedValueOnce(result([options.layout.headers])).mockResolvedValueOnce(result([[],[],[],['AS-1']]));
    for (const fn of [partial, existing('X'), existing('=A2')]) {
      await expect(make(fn).upsertRow(group)).rejects.toThrow();
      expect(fn.mock.calls.every(call => !call[1].method)).toBe(true);
    }
  });
  it('does not append again if the ID is duplicated', async () => {
    const fn = vi.fn().mockResolvedValueOnce(result([options.layout.headers]))
      .mockResolvedValueOnce(result([[], [], [], ['AS-1'], ['AS-1']]));
    await expect(make(fn).upsertRow(options)).rejects.toThrow('EXPORT_DUPLICATE_ORDER');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
