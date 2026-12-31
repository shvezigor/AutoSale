import { catalogueFormulaLink, photoLink } from './catalogue-photos.js';
import { createHash } from 'node:crypto';

import { GoogleAuth } from 'google-auth-library';

import { GoogleOAuthAccessError } from './google-oauth-token-provider.js';
import { matrixFromRows } from './catalogue-matrix.js';
import { sameHeaders, type RawCatalogueMatrix, type ExportLayout } from '@autosale/contracts';

interface AccessTokenProvider { getAccessToken(): Promise<string> }
type FetchLike = (input: string, init: { headers: { authorization: string; 'content-type'?: string }; signal?: AbortSignal; method?: string; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export type GoogleSheetsUpsertResult = { action: 'appended' | 'updated'; rowNumber: number };
export type GoogleSheetsCell = string | number | boolean | null;
export type GoogleSheetsTable = { headers: string[]; rows: GoogleSheetsCell[][]; revision: string };
export type GoogleSheetsReadErrorCode = 'AUTHORIZATION' | 'NOT_FOUND' | 'RATE_LIMIT' | 'RETRYABLE';
export type GoogleSheetsTableValidationErrorCode = 'ROW_LIMIT' | 'COLUMN_LIMIT' | 'CELL_LIMIT' | 'HEADER_INVALID';
const MAX_TABLE_COLUMNS = 500;
const MAX_TABLE_CELL_CHARACTERS = 65_536;
const HEADER_SCAN_ROWS = 100;
/** Sparse rows are checked for 5,000 rows beyond the accepted table boundary. */
const TABLE_OVERFLOW_SCAN_ROWS = 5_000;

export function googleSheetsStructureFingerprint(headers: string[]): string {
  const normalized = headers.map((header) => header.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US'));
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

export class GoogleSheetsReadError extends Error {
  override readonly name = 'GoogleSheetsReadError';

  constructor(readonly code: GoogleSheetsReadErrorCode, readonly retryable: boolean) {
    super({
      AUTHORIZATION: 'Google Sheets access is not authorized',
      NOT_FOUND: 'Google spreadsheet or tab was not found',
      RATE_LIMIT: 'Google Sheets rate limit was reached',
      RETRYABLE: 'Google Sheets is temporarily unavailable',
    }[code]);
  }
}

export class GoogleSheetsTableValidationError extends Error {
  override readonly name = 'GoogleSheetsTableValidationError';
  readonly retryable = false;

  constructor(readonly code: GoogleSheetsTableValidationErrorCode, message: string) {
    super(message);
  }
}

export class GoogleSheetsAdapter {
  constructor(private readonly auth: AccessTokenProvider, private readonly fetchFn: FetchLike = fetch) {}

  async readMatrix(input: { spreadsheetId: string; sheetName: string; maxRows: number }): Promise<RawCatalogueMatrix> {
    const values = await this.readValues(input, true);
    if (values.slice(input.maxRows).some((row) => row.some((cell) => cell !== null && cell !== ''))) {
      throw new GoogleSheetsTableValidationError('ROW_LIMIT', `Google Sheets table exceeds ${input.maxRows} rows`);
    }
    const accepted = values.slice(0, input.maxRows);
    const revision = createHash('sha256').update(JSON.stringify(accepted)).digest('hex');
    return matrixFromRows(accepted, revision);
  }

  async readTable(input: { spreadsheetId: string; sheetName: string; maxRows: number }): Promise<GoogleSheetsTable> {
    const values = await this.readValues(input);
    const headerIndex = findHeaderRowIndex(values);
    const rawHeaders = (values[headerIndex] ?? []).map((value) => String(value ?? ''));
    const namedColumnIndexes = rawHeaders.flatMap((header, index) => header.trim() ? [index] : []);
    let headers = namedColumnIndexes.map((index) => rawHeaders[index]!);
    if (headers.length === 0) {
      throw new GoogleSheetsTableValidationError('HEADER_INVALID', 'Google Sheets table is empty');
    }
    const overflowRows = values.slice(headerIndex + input.maxRows + 1);
    if (overflowRows.some((row) => row.some((cell) => cell !== null && cell !== ''))) {
      throw new GoogleSheetsTableValidationError('ROW_LIMIT', `Google Sheets table exceeds ${input.maxRows} rows`);
    }
    const rows = values
      .slice(headerIndex + 1, headerIndex + input.maxRows + 1)
      .map((row) => namedColumnIndexes.map((index) => row[index] ?? null));
    if (headers.length > 0) {
      const normalizedHeaders = headers.map(normalizeHeader);
      if (new Set(normalizedHeaders).size !== normalizedHeaders.length) {
        const reserved = new Set(normalizedHeaders);
        const counts = new Map<string, number>();
        normalizedHeaders.forEach((header) => counts.set(header, (counts.get(header) ?? 0) + 1));
        headers = headers.map((header, index) => {
          if (counts.get(normalizedHeaders[index]!) === 1) return header;
          let label = `${header.trim()} [${columnName(index + 1)}]`;
          while (reserved.has(normalizeHeader(label))) label += ' [duplicate]';
          reserved.add(normalizeHeader(label));
          return label;
        });
      }
    }
    return {
      headers,
      rows,
      revision: createHash('sha256').update(JSON.stringify({ headers, rows })).digest('hex'),
    };
  }

  private async readValues(input: { spreadsheetId: string; sheetName: string; maxRows: number }, grid = false): Promise<GoogleSheetsCell[][]> {
    if (!Number.isSafeInteger(input.maxRows) || input.maxRows < 1 || input.maxRows > 5_000) {
      throw new RangeError('Google Sheets row limit must be between 1 and 5000');
    }
    let response: Awaited<ReturnType<FetchLike>>;
    try {
      const token = await this.auth.getAccessToken();
      const quotedSheet = `'${input.sheetName.replaceAll("'", "''")}'`;
      // A row-only range makes every populated column visible; the finite row end
      // also lets us detect sparse overflow without requesting an unbounded sheet.
      const range = encodeURIComponent(`${quotedSheet}!1:${input.maxRows + 1 + TABLE_OVERFLOW_SCAN_ROWS}`);
      const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(input.spreadsheetId);
      const url = grid
        ? base + '?ranges=' + range + '&fields=sheets(merges,data(startRow,startColumn,rowData(values(effectiveValue,hyperlink,userEnteredValue(formulaValue)))))'
        : base + '/values/' + range + '?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE';
      response = await this.fetchFn(url, { headers: { authorization: 'Bearer ' + token }, ...(grid ? { signal: AbortSignal.timeout(30_000) } : {}) });
    } catch (error) {
      if (error instanceof GoogleOAuthAccessError) throw new GoogleSheetsReadError('AUTHORIZATION', false);
      throw new GoogleSheetsReadError('RETRYABLE', true);
    }
    if (!response.ok) throw classifyReadFailure(response.status);
    let body: { values?: unknown[][]; sheets?: SheetGrid[] };
    try {
      body = await response.json() as { values?: unknown[][] };
    } catch {
      throw new GoogleSheetsReadError('RETRYABLE', true);
    }
    const values = grid ? readCatalogueGrid(body.sheets) : Array.isArray(body.values) ? body.values.map((row) => Array.isArray(row) ? row.map(normalizeCell) : []) : [];
    if (values.some((row) => row.length > MAX_TABLE_COLUMNS)) {
      throw new GoogleSheetsTableValidationError('COLUMN_LIMIT', `Google Sheets table exceeds ${MAX_TABLE_COLUMNS} columns`);
    }
    if (values.some((row) => row.some((cell) => typeof cell === 'string' && cell.length > MAX_TABLE_CELL_CHARACTERS))) {
      throw new GoogleSheetsTableValidationError('CELL_LIMIT', 'Google Sheets cell exceeds the character limit');
    }
    return values;
  }

  async readHeader(input: { spreadsheetId: string; sheetName: string; headerRow?: number }): Promise<string[]> {
    const token = await this.auth.getAccessToken();
    const range = encodeURIComponent(`'${input.sheetName.replaceAll("'", "''")}'!${input.headerRow ?? 1}:${input.headerRow ?? 1}`);
    const response = await this.fetchFn(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values/${range}`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Google Sheets API returned HTTP ${response.status}`);
    const body = await response.json() as { values?: unknown[][] };
    return Array.isArray(body.values?.[0]) ? body.values[0].map(String) : [];
  }

  async hasOrderData(input: { spreadsheetId: string; sheetName: string }) {
    const token = await this.auth.getAccessToken();
    const range = encodeURIComponent("'" + input.sheetName.replaceAll("'", "''") + "'!1:100");
    const result = await this.fetchFn('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(input.spreadsheetId) +
      '/values/' + range + '?valueRenderOption=FORMULA', { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(12000) });
    if (!result.ok) throw new Error('Cannot check empty tab');
    return Boolean((await result.json() as { values?: unknown[] }).values?.length);
  }

  async initializeHeaderIfEmpty(input: { spreadsheetId: string; sheetName: string; headers: string[] }): Promise<boolean> {
    if (input.headers.length === 0 || input.headers.some((header) => header.trim().length === 0)) throw new RangeError('Google Sheets template headers must not be empty');
    const currentHeader = await this.readHeader(input);
    if (currentHeader.some((cell) => cell.trim().length > 0)) return false;

    const token = await this.auth.getAccessToken();
    const quotedSheet = `'${input.sheetName.replaceAll("'", "''")}'`;
    const lastColumn = columnName(input.headers.length);
    const range = encodeURIComponent(`${quotedSheet}!A:${lastColumn}`);
    const response = await this.fetchFn(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ values: [input.headers] }),
    });
    if (!response.ok) throw new Error(`Google Sheets API returned HTTP ${response.status}`);
    return true;
  }

  async addOrderKey(input: { spreadsheetId: string; sheetName: string; headerRow: number; column: number }) {
    const token = await this.auth.getAccessToken();
    const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(input.spreadsheetId) + '/values/';
    const tab = "'" + input.sheetName.replaceAll("'", "''") + "'!";
    const col = columnName(input.column);
    const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    const read = await this.fetchFn(base + encodeURIComponent(tab + col + ':' + col) + '?valueRenderOption=FORMULA', { headers });
    if (!read.ok || ((await read.json()) as { values?: unknown[] }).values?.length) throw new Error('No empty order key column');
    const write = await this.fetchFn(base + encodeURIComponent(tab + col + input.headerRow) + '?valueInputOption=RAW', {
      method: 'PUT', headers, body: JSON.stringify({ values: [['order_id']] }),
    });
    if (!write.ok) throw new Error('Cannot add order key');
  }

  async upsertRow(input: { layout?: ExportLayout; spreadsheetId: string; sheetName: string; orderId: string; legacyOrderIds?: string[]; values: Array<string | number | null>; additionalRows?: Array<Array<string | number | null>> }): Promise<GoogleSheetsUpsertResult> {
    const token = await this.auth.getAccessToken();
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values/`;
    const quotedSheet = `'${input.sheetName.replaceAll("'", "''")}'`;
    const layout = input.layout;
    if (layout && !sameHeaders(await this.readHeader({ ...input, headerRow: layout.headerRow }), layout.headers)) {
      throw new Error('EXPORT_HEADERS_CHANGED');
    }
    const keyIndex = layout ? layout.fields.indexOf('order_id') : 0;
    if (keyIndex < 0 || (layout && layout.fields.length !== input.values.length)) throw new Error('EXPORT_MAPPING_INVALID');
    const key = columnName(keyIndex + 1);
    const idsResponse = await this.fetchFn(`${base}${encodeURIComponent(`${quotedSheet}!${key}:${key}`)}`, { headers: { authorization: `Bearer ${token}` } });
    if (!idsResponse.ok) throw new Error(`Google Sheets API returned HTTP ${idsResponse.status}`);
    const idsBody = await idsResponse.json() as { values?: unknown[][] };
    const acceptedOrderIds = new Set([input.orderId, ...(input.legacyOrderIds ?? [])]);
    const matches = idsBody.values?.flatMap((row, i) =>
      i >= (layout?.headerRow ?? 1) && acceptedOrderIds.has(String(row[0] ?? '')) ? [i] : []) ?? [];
    const rows = [input.values, ...(input.additionalRows ?? [])];
    const byItem = layout?.rowMode === 'item';
    if (!byItem && matches.length > 1) throw new Error('EXPORT_DUPLICATE_ORDER');
    if ((!byItem && rows.length > 1) || rows.some(row => row.length !== input.values.length ||
      (byItem && row[keyIndex] !== input.orderId))) throw new Error('EXPORT_MAPPING_INVALID');
    if (matches.length && matches.length !== rows.length) throw new Error('EXPORT_ITEM_ROWS_CHANGED');
    const rowIndex = matches[0] ?? -1;
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    // RAW null skips a cell, including existing values and formulas in unassigned columns.
    const values = rows.map(row => row.map((value, i) => !layout || layout.fields[i] ? value : null));
    const cells = values[0]!;
    const body = JSON.stringify({ values });
    const lastColumn = columnName(input.values.length);

    if (matches.length > 1 && layout) {
      // Rows can be sorted. Preflight the entire group, including formulas, before one write.
      const ranges = matches.map(i => quotedSheet + '!A' + (i + 1) + ':' + lastColumn + (i + 1));
      const current: unknown[][] = [];
      const endpoint = base.slice(0, -1);
      for (let start = 0; start < ranges.length;) {
        const query = new URLSearchParams({ valueRenderOption: 'FORMULA' });
        do { query.append('ranges', ranges[start++]!); } while (start < ranges.length && query.toString().length < 1500);
        const read = await this.fetchFn(endpoint + ':batchGet?' + query, { headers });
        if (!read.ok) throw new Error('Cannot verify order rows');
        const payload = await read.json() as { valueRanges?: { values?: unknown[][] }[] };
        for (const part of payload.valueRanges ?? []) current.push(part.values?.[0] ?? []);
      }
      if (current.length !== ranges.length) throw new Error('EXPORT_ITEM_ROWS_CHANGED');
      const sku = layout.fields.indexOf('sku');
      const remaining = new Set(values.keys());
      const data = current.map((row, index) => {
        if (!acceptedOrderIds.has(String(row[keyIndex] ?? ''))) throw new Error('EXPORT_PROTECTED_ROW');
        const candidates = [...remaining].filter(i => sku < 0 || String(values[i]![sku] ?? '') === String(row[sku] ?? ''));
        const variants = candidates.filter(i => layout.fields.every((field, col) =>
          (field !== 'color' && field !== 'size') || String(values[i]![col] ?? '') === String(row[col] ?? '')));
        const matching = variants.length ? variants : candidates;
        const line = matching.find(i => layout.fields.every((field, col) =>
          (field !== 'quantity' && field !== 'unit_price' && field !== 'items') ||
          String(values[i]![col] ?? '') === String(row[col] ?? ''))) ?? matching[0];
        if (line === undefined) throw new Error('EXPORT_ITEM_ROWS_CHANGED');
        remaining.delete(line);
        const next = values[line]!;
        if (row.some((value, i) => next[i] != null && String(value).startsWith('='))) throw new Error('EXPORT_PROTECTED_ROW');
        return { range: ranges[index]!, values: [next] };
      });
      const write = await this.fetchFn(endpoint + ':batchUpdate', {
        method: 'POST', headers, body: JSON.stringify({ valueInputOption: 'RAW', data }),
      });
      if (!write.ok) throw new Error('Google Sheets API returned HTTP ' + write.status);
      return { action: 'updated', rowNumber: rowIndex + 1 };
    }

    if (rowIndex >= 1) {
      const rowNumber = rowIndex + 1;
      if (layout) {
        const range = encodeURIComponent(`${quotedSheet}!A${rowNumber}:${lastColumn}${rowNumber}`);
        const current = await this.fetchFn(base + range + '?valueRenderOption=FORMULA', { headers });
        if (!current.ok) throw new Error('Cannot verify order row');
        const row = (await current.json() as { values?: unknown[][] }).values?.[0] ?? [];
        if (!acceptedOrderIds.has(String(row[keyIndex] ?? '')) ||
          row.some((value, i) => cells[i] != null && String(value).startsWith('='))) throw new Error('EXPORT_PROTECTED_ROW');
      }
      const response = await this.fetchFn(`${base}${encodeURIComponent(`${quotedSheet}!A${rowNumber}:${lastColumn}${rowNumber}`)}?valueInputOption=RAW`, { method: 'PUT', headers, body });
      if (!response.ok) throw new Error(`Google Sheets API returned HTTP ${response.status}`);
      return { action: 'updated', rowNumber };
    }

    const appendRange = layout ? `${quotedSheet}!A${layout.headerRow}:${lastColumn}` : `${quotedSheet}!A:A`;
    const response = await this.fetchFn(`${base}${encodeURIComponent(appendRange)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', headers, body });
    if (!response.ok) throw new Error(`Google Sheets API returned HTTP ${response.status}`);
    const result = await response.json() as { updates?: { updatedRange?: string } };
    return { action: 'appended', rowNumber: rowNumberFromRange(result.updates?.updatedRange) ?? (idsBody.values?.length ?? 1) + 1 };
  }
}

type SheetGrid = {
  merges?: Array<{ startRowIndex?: number; endRowIndex: number; startColumnIndex?: number; endColumnIndex: number }>;
  data?: Array<{ startRow?: number; startColumn?: number; rowData?: Array<{ values?: Array<{
    hyperlink?: string; userEnteredValue?: { formulaValue?: string };
    effectiveValue?: { stringValue?: string; numberValue?: number; boolValue?: boolean; errorValue?: { type: string } };
  }> }> }>;
};

// One ranges request returns both values and merge coordinates from the same sheet revision.
function readCatalogueGrid(sheets?: SheetGrid[]): GoogleSheetsCell[][] {
  if (sheets?.length !== 1 || (sheets[0]!.data?.length ?? 0) > 1) throw new GoogleSheetsReadError('RETRYABLE', true);
  const sheet = sheets[0]!;
  const grid = sheet.data?.[0];
  if (grid?.startRow || grid?.startColumn) throw new GoogleSheetsReadError('RETRYABLE', true);
  const rows = (grid?.rowData ?? []).map(row => {
    const values = (row.values ?? []).map(({ effectiveValue: value, hyperlink, userEnteredValue }) =>
      catalogueFormulaLink(userEnteredValue?.formulaValue) ?? (photoLink(hyperlink) || !value?.stringValue ? hyperlink : undefined) ??
      value?.stringValue ?? value?.numberValue ?? value?.boolValue ?? (value?.errorValue ? '#' + value.errorValue.type : null));
    while (values.length && values[values.length - 1] === null) values.pop();
    return values;
  });
  const populated = rows.map(row => row.some(value => value !== null && String(value).trim() !== ''));
  for (const merge of sheet.merges ?? []) {
    const col = merge.startColumnIndex ?? 0;
    const start = merge.startRowIndex ?? 0;
    // Horizontal headings and empty spacer rows must never turn into product data.
    if (merge.endColumnIndex !== col + 1 || col >= MAX_TABLE_COLUMNS) continue;
    const anchor = rows[start]?.[col];
    if (anchor == null || anchor === '') continue;
    for (let index = start + 1; index < Math.min(merge.endRowIndex, rows.length); index++) {
      const row = rows[index]!;
      if (!populated[index] || row[col] != null) continue;
      while (row.length <= col) row.push(null);
      row[col] = anchor;
    }
  }
  return rows;
}

export function googleSheetReviewTable(matrix: RawCatalogueMatrix) {
  const values = matrix.rows.map(row => row.cells);
  const header = findHeaderRowIndex(values);
  const width = values.reduce((max, row) => Math.max(max, row.length), 0);
  if (!width || header + 1 >= values.length) throw new GoogleSheetsTableValidationError('HEADER_INVALID', 'Missing catalogue rows');
  // Coordinates keep duplicate, blank and unlabeled photo columns addressable.
  const headers = Array.from({ length: width }, (_, i) =>
    ('[' + columnName(i + 1) + '] ' + String(values[header]?.[i] ?? '').trim().slice(0, 240)).trim());
  return { headers, rows: values.slice(header + 1), revision: matrix.revision,
    sourceRowNumbers: matrix.rows.slice(header + 1).map(row => row.rowNumber) };
}

function findHeaderRowIndex(values: GoogleSheetsCell[][]): number {
  let bestIndex = 0;
  let bestScore = -1;
  for (const [index, row] of values.slice(0, HEADER_SCAN_ROWS).entries()) {
    const cells = row
      .filter((cell) => cell !== null && String(cell).trim() !== '')
      .map((cell) => String(cell).trim().toLocaleLowerCase());
    const semanticMatches = cells.filter((cell) =>
      HEADER_KEYWORDS.some((keyword) => cell.includes(keyword)),
    ).length;
    const contactMatches = cells.filter(
      (cell) => /(?:https?:\/\/|www\.|@|(?:\+?\d[\d\s().-]{7,}\d))/.test(cell),
    ).length;
    const score = semanticMatches * 100 + cells.length - contactMatches * 10;
    if (score > bestScore) {
      bestIndex = index;
      bestScore = score;
    }
  }
  return bestIndex;
}

const HEADER_KEYWORDS = [
  'sku',
  'артикул',
  'код',
  'name',
  'назва',
  'наименование',
  'товар',
  'product',
  'асортимент',
  'ассортимент',
  'price',
  'ціна',
  'цена',
  'quantity',
  'кількість',
  'количество',
  'stock',
  'залишок',
  'остаток',
  'category',
  'категор',
  'brand',
  'бренд',
  'description',
  'опис',
  'currency',
  'валют',
];

function normalizeHeader(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}

function classifyReadFailure(status: number): GoogleSheetsReadError {
  if (status === 401 || status === 403) return new GoogleSheetsReadError('AUTHORIZATION', false);
  if (status === 400 || status === 404) return new GoogleSheetsReadError('NOT_FOUND', false);
  if (status === 429) return new GoogleSheetsReadError('RATE_LIMIT', true);
  return new GoogleSheetsReadError('RETRYABLE', true);
}

function normalizeCell(value: unknown): GoogleSheetsCell {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null ? value : String(value ?? '');
}

function columnName(count: number): string {
  let result = '';
  for (let value = count; value > 0; value = Math.floor((value - 1) / 26)) result = String.fromCharCode(65 + ((value - 1) % 26)) + result;
  return result;
}

function rowNumberFromRange(range: string | undefined): number | undefined {
  const match = range?.match(/![A-Z]+(\d+):/);
  return match ? Number(match[1]) : undefined;
}

export function createGoogleSheetsAdapter(keyFilename: string): GoogleSheetsAdapter {
  const auth = new GoogleAuth({ keyFilename, scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  return new GoogleSheetsAdapter({ getAccessToken: async () => {
    const token = await auth.getAccessToken();
    if (!token) throw new Error('Google service account did not return an access token');
    return token;
  } });
}
