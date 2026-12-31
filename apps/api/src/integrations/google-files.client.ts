const SPREADSHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet';

export type VerifiedSpreadsheet = {
  spreadsheetId: string;
  displayName: string;
  canEdit?: boolean;
  tabs: Array<{ sheetId: number; title: string }>;
};

export interface GoogleFilesClientPort {
  inspectSpreadsheet(accessToken: string, fileId: string): Promise<VerifiedSpreadsheet>;
}

export class GoogleFilesClient implements GoogleFilesClientPort {
  constructor(private readonly fetchFn: typeof fetch = fetch) {}

  async convertExcel(accessToken: string, fileId: string): Promise<VerifiedSpreadsheet> {
    const headers = { authorization: 'Bearer ' + accessToken };
    const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId);
    const info = await this.fetchFn(url + '?fields=id,name,mimeType,trashed,size&supportsAllDrives=true',
      { headers, signal: AbortSignal.timeout(10000) });
    if (!info.ok) throw new Error('Excel lookup failed');
    const file = await info.json() as { id: string; name: string; mimeType: string; trashed: boolean; size: string };
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const max = 50 * 1024 * 1024;
    if (file.id !== fileId || file.trashed || file.mimeType !== mime || !(Number(file.size) > 0 && Number(file.size) <= max))
      throw new Error('Invalid Excel file');
    const source = await this.fetchFn(url + '?alt=media&supportsAllDrives=true', { headers, signal: AbortSignal.timeout(45000) });
    if (!source.ok || !source.body) throw new Error('Excel download failed');
    const reader = source.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      received += chunk.value.byteLength;
      if (received > max) { await reader.cancel(); throw new Error('Excel file too large'); }
      chunks.push(new Uint8Array(chunk.value));
    }
    if (received !== Number(file.size)) throw new Error('Excel changed');
    const boundary = 'sales_' + crypto.randomUUID();
    const metadata = { name: file.name.replace(/\.xlsx$/i, '') + ' · Sales AITO', mimeType: SPREADSHEET_MIME_TYPE };
    const body = new Blob(['--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(metadata), '\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n',
      ...chunks, '\r\n--' + boundary + '--\r\n']);
    const upload = await this.fetchFn('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST', headers: { ...headers, 'content-type': 'multipart/related; boundary=' + boundary }, body,
      signal: AbortSignal.timeout(60000),
    });
    if (!upload.ok) throw new Error('Excel conversion failed');
    const result = await upload.json() as { id?: string };
    if (!result.id || result.id === fileId) throw new Error('No converted copy');
    return this.inspectSpreadsheet(accessToken, result.id);
  }

  async inspectSpreadsheet(accessToken: string, fileId: string): Promise<VerifiedSpreadsheet> {
    const encodedId = encodeURIComponent(fileId);
    const headers = { authorization: `Bearer ${accessToken}` };
    const driveResponse = await this.fetchFn(
      `https://www.googleapis.com/drive/v3/files/${encodedId}?fields=id,name,mimeType,trashed,capabilities(canEdit)&supportsAllDrives=true`,
      { headers },
    );
    if (!driveResponse.ok) throw new Error('Google file lookup failed');
    const drive = await driveResponse.json() as { id?: unknown; name?: unknown; mimeType?: unknown; trashed?: unknown; capabilities?: { canEdit?: boolean } };
    if (drive.trashed === true) throw new Error('Google file is deleted');
    if (drive.mimeType !== SPREADSHEET_MIME_TYPE) throw new Error('Google file is not a spreadsheet');
    if (drive.id !== fileId || typeof drive.name !== 'string') throw new Error('Google file response invalid');

    const sheetsResponse = await this.fetchFn(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,hidden)`,
      { headers },
    );
    if (!sheetsResponse.ok) throw new Error('Google spreadsheet lookup failed');
    const spreadsheet = await sheetsResponse.json() as {
      spreadsheetId?: unknown;
      properties?: { title?: unknown };
      sheets?: Array<{ properties?: { sheetId?: unknown; title?: unknown; hidden?: unknown } }>;
    };
    if (spreadsheet.spreadsheetId !== fileId) throw new Error('Google spreadsheet response invalid');
    const tabs = (spreadsheet.sheets ?? []).flatMap(({ properties }) =>
      properties?.hidden !== true && typeof properties?.sheetId === 'number' && typeof properties.title === 'string'
        ? [{ sheetId: properties.sheetId, title: properties.title }]
        : []);
    if (tabs.length === 0) throw new Error('Google spreadsheet has no visible tabs');
    return {
      spreadsheetId: fileId,
      ...(typeof drive.capabilities?.canEdit === 'boolean' ? { canEdit: drive.capabilities.canEdit } : {}),
      displayName: typeof spreadsheet.properties?.title === 'string' ? spreadsheet.properties.title : drive.name,
      tabs,
    };
  }
}
