import { describe, expect, it, vi } from 'vitest';

import { GoogleFilesClient } from './google-files.client.js';

describe('GoogleFilesClient', () => {
  const excel = { id: 'demo-excel', name: 'Test.xlsx', trashed: false, size: '3',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  it('converts an XLSX to a new spreadsheet without writing to the source', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(Response.json(excel)).mockResolvedValueOnce(new Response('abc'))
      .mockResolvedValueOnce(Response.json({ id: 'copy1' }))
      .mockResolvedValueOnce(Response.json({ id: 'copy1', name: 'Test', mimeType: 'application/vnd.google-apps.spreadsheet', capabilities: { canEdit: true } }))
      .mockResolvedValueOnce(Response.json({ spreadsheetId: 'copy1', sheets: [{ properties: { sheetId: 0, title: '2025' } }] }));
    await expect(new GoogleFilesClient(fetchFn).convertExcel('demo', excel.id)).resolves.toMatchObject({
      spreadsheetId: 'copy1', tabs: [{ sheetId: 0, title: '2025' }], canEdit: true,
    });
    const writes = fetchFn.mock.calls.filter(([, init]) => init.method);
    expect(writes).toHaveLength(1);
    expect(writes[0]![0]).toContain('/upload/drive/v3/files?uploadType=multipart');
    expect(writes[0]![1].method).toBe('POST');
    const body = await writes[0]![1].body.text();
    expect(body).toContain('Test · Sales AITO');
    expect(body).toContain('application/vnd.google-apps.spreadsheet');
    expect(body).toContain('abc');
  });
  it('rejects oversized files before download and changed sizes before upload', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(Response.json({ ...excel, size: String(50*1024*1024+1) }))
      .mockResolvedValueOnce(Response.json(excel)).mockResolvedValueOnce(new Response('abcdef'));
    const client = new GoogleFilesClient(fetchFn);
    await expect(client.convertExcel('demo', excel.id)).rejects.toThrow('Invalid Excel');
    await expect(client.convertExcel('demo', excel.id)).rejects.toThrow('Excel changed');
    expect(fetchFn.mock.calls.every(([, init]) => !init.method)).toBe(true);
  });
  it('checks Drive type and deletion state before reading Sheets tabs', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'sheet-a', name: 'Каталог', mimeType: 'application/vnd.google-apps.spreadsheet', trashed: false }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ spreadsheetId: 'sheet-a', properties: { title: 'Каталог' }, sheets: [{ properties: { sheetId: 1, title: 'Товари', hidden: false } }] }), { status: 200 }));
    const client = new GoogleFilesClient(fetchFn);

    await expect(client.inspectSpreadsheet('access-a', 'sheet-a')).resolves.toEqual({
      spreadsheetId: 'sheet-a', displayName: 'Каталог', tabs: [{ sheetId: 1, title: 'Товари' }],
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[0]?.[1]?.headers).toEqual({ authorization: 'Bearer access-a' });
  });

  it('rejects a trashed or non-spreadsheet Drive item before calling Sheets', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'file-a', name: 'Notes', mimeType: 'text/plain', trashed: false }), { status: 200 }));
    const client = new GoogleFilesClient(fetchFn);

    await expect(client.inspectSpreadsheet('access-a', 'file-a')).rejects.toThrow('Google file is not a spreadsheet');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
