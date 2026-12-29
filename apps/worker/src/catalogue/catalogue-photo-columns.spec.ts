import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { appendPhotos, embeddedPhotos, missedPhotos } from './catalogue-photo-columns.js';

describe('worksheet photos', () => {
  it('keeps multiple anchored photos on their original row after skipping headings and blanks', async () => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Products');
    sheet.addRow(['Name']);
    const id = book.addImage({ extension: 'png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' });
    const second = book.addImage({ extension: 'png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' });
    sheet.addImage(id, 'B7:C8');
    sheet.addImage(second, 'D7:D7');
    book.addWorksheet('Other').addImage(id, 'A3:B3');
    const photos = await embeddedPhotos(Buffer.from(await book.xlsx.writeBuffer()), 'https://example.invalid', 'fixture');
    const table = { headers: ['Name'], rows: [['Luna'], ['Lime']], sourceRowNumbers: [3, 7] };
    expect(appendPhotos(table, photos, -1)).toBe(1);
    expect(table.rows).toEqual([['Luna'], ['Lime',
      'https://example.invalid/api/catalogue/imports/fixture/photos/image1.png\nhttps://example.invalid/api/catalogue/imports/fixture/photos/image2.png']]);
    expect(missedPhotos({ revision: 'test', rows: [{ rowNumber: 7, cells: ['Lime'] }] }, [3], undefined, photos)).toBe(true);
  });

  it('preserves existing links and flags an ignored URL before automatic import', () => {
    const url = 'https://example.invalid/luna.jpg';
    const table = { headers: ['Name', 'Photo'], rows: [['Luna', url]], sourceRowNumbers: [2] };
    expect(appendPhotos(table, new Map([[2, ['https://example.invalid/other.png']]]), 1)).toBe(1);
    expect(table.rows[0]?.[1]).toBe(url + '\nhttps://example.invalid/other.png');
    expect(missedPhotos({ revision: 'test', rows: [{ rowNumber: 2, cells: ['Luna', url] }] }, [2], undefined)).toBe(true);
  });
});
