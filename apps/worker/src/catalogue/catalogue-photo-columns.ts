import type { RawCatalogueMatrix } from '@autosale/contracts';
import { photoLink, workbookPhotos } from '@autosale/integrations';

type Table = { headers: string[]; rows: Array<Array<string | number | boolean | null>>; sourceRowNumbers: number[] };

export async function embeddedPhotos(body: Buffer, origin: string, runId: string) {
  const photos = await workbookPhotos(body);
  for (const [row, names] of photos) {
    photos.set(row, names.map(name => new URL('/api/catalogue/imports/' + runId + '/photos/' + name, origin).href));
  }
  return photos;
}

// Add attachments only after row selection. Never expose private asset paths to the model.
export function appendPhotos(table: Table, photos: Map<number, string[]>, column: number): number {
  if (!table.sourceRowNumbers.some(n => photos.has(n))) return column;
  if (column < 0) {
    column = table.headers.length;
    let header = '[XLSX] Photos';
    while (table.headers.some(h => h.toLowerCase() === header.toLowerCase())) header += ' +';
    table.headers.push(header);
  }
  for (const [index, n] of table.sourceRowNumbers.entries()) {
    const links = photos.get(n);
    if (!links) continue;
    const row = table.rows[index]!;
    while (row.length <= column) row.push(null);
    row[column] = [row[column], ...links].filter(Boolean).join('\n');
  }
  return column;
}

export function missedPhotos(matrix: RawCatalogueMatrix, selected: number[], photoColumn: number | undefined, photos = new Map<number, string[]>()) {
  const included = new Set(selected);
  return matrix.rows.some(row =>
    (!included.has(row.rowNumber) && photos.has(row.rowNumber)) ||
    row.cells.some((value, index) => photoLink(value) && (index !== photoColumn || !included.has(row.rowNumber))));
}

export function namedPhotoColumn(headers: string[]) {
  return headers.findIndex(header => /^(фото|фотографії|зображення|картинка|images?|photos?|image urls?|imageurls)$/i.test(
    header.replace(/^\[[A-Z]+\]\s*/, '').trim()));
}
