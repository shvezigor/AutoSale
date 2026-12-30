import { posix } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';

// Only literal links. Never execute spreadsheet expressions or fetch external files.
export function catalogueFormulaLink(formula?: string): string | undefined {
  return formula?.match(/^\s*=?\s*(?:_xlfn\.)?(?:IMAGE|HYPERLINK)\s*\(\s*"(https?:\/\/[^"\s]+)"\s*[,;)]/i)?.[1];
}

export function photoLink(value: unknown): boolean {
  return typeof value === 'string' && /^https?:\/\/(?:drive\.google\.com\/|.*\.(?:png|jpe?g|gif|webp)(?:[?#]|$))/i.test(value.trim());
}

export function photoFileName(name: string): boolean {
  return /^[a-zA-Z0-9_-]{1,100}\.(?:jpe?g|png|webp|gif)$/i.test(name);
}

// ExcelJS otherwise inflates and retains every photograph to read just the cells.
// Keep the drawing relationships and filenames intact. Only the original is stored.
export async function catalogueCellsWorkbook(body: Buffer): Promise<Buffer> {
  if (body.length <= 5 * 1024 * 1024) return body;
  const zip = await JSZip.loadAsync(body);
  const media = zip.file(/^xl\/media\/[^/]+$/i);
  if (!media.length) return body;
  for (const image of media) zip.file(image.name, Buffer.alloc(0));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export async function openCataloguePhotos(body: Uint8Array) {
  const archive = await JSZip.loadAsync(body);
  return async (name: string) => {
    if (!photoFileName(name)) return undefined;
    return archive.file('xl/media/' + name)?.async('nodebuffer');
  };
}

export async function readCataloguePhoto(body: Uint8Array, name: string) {
  if (!photoFileName(name)) return undefined;
  return (await openCataloguePhotos(body))(name);
}

const parser = new XMLParser({
  ignoreAttributes: false, removeNSPrefix: true, processEntities: false,
  parseTagValue: false, attributeNamePrefix: '@',
});
function list<T>(value: T | T[] | undefined): T[] {
  return value == null ? [] : Array.isArray(value) ? value : [value];
}

// Follow the selected sheet's relationships. Archive order and photo order are unrelated.
export async function workbookPhotos(body: Buffer): Promise<Map<number, string[]>> {
  const rows = new Map<number, string[]>();
  const archive = await JSZip.loadAsync(body);
  if (!Object.keys(archive.files).some(key => key.startsWith('xl/media/'))) return rows;
  const files = new Map(Object.keys(archive.files).map(key => [key.toLowerCase(), key]));
  const xml = async (path: string) => {
    const file = archive.file(files.get(path.toLowerCase()) ?? path);
    if (!file) return {};
    const text = await file.async('string');
    if (/<!DOCTYPE/i.test(text)) throw new Error('Unsupported document type');
    return parser.parse(text);
  };
  const relationships = async (path: string) => {
    const rels = await xml(posix.join(posix.dirname(path), '_rels', posix.basename(path) + '.rels'));
    const targets = new Map<string, string>();
    for (const rel of list(rels.Relationships?.Relationship)) {
      if (rel['@TargetMode'] === 'External' || typeof rel['@Target'] !== 'string') continue;
      const target = posix.resolve('/', posix.dirname(path), rel['@Target']).slice(1);
      if (target.startsWith('xl/')) targets.set(rel['@Id'], target);
    }
    return targets;
  };
  function add(row: number, path?: string) {
    if (!Number.isInteger(row) || row < 1 || row > 5000 || !path?.startsWith('xl/media/')) return;
    const name = path.slice('xl/media/'.length);
    if (!photoFileName(name) || !archive.file(path)) return;
    const names = rows.get(row) ?? [];
    if (!names.includes(name)) names.push(name);
    rows.set(row, names);
  }
  const first = list((await xml('xl/workbook.xml')).workbook?.sheets?.sheet)[0];
  const sheet = (await relationships('xl/workbook.xml')).get(first?.['@id']);
  if (!sheet) return rows;
  const worksheet = (await xml(sheet)).worksheet;
  const drawing = (await relationships(sheet)).get(worksheet?.drawing?.['@id']);
  if (drawing) {
    const anchors = (await xml(drawing)).wsDr;
    const pictures = await relationships(drawing);
    for (const anchor of [...list(anchors?.oneCellAnchor), ...list(anchors?.twoCellAnchor)]) {
      add(Number(anchor.from?.row) + 1, pictures.get(anchor.pic?.blipFill?.blip?.['@embed']));
    }
  }

  // Excel "Place in Cell" uses a 1-based value metadata index and zero-based rich values.
  const richPath = 'xl/richData/richValueRel.xml';
  if (!files.has(richPath.toLowerCase())) return rows;
  const metadata = (await xml('xl/metadata.xml')).metadata;
  const blocks = list(metadata?.valueMetadata?.bk);
  const types = list(metadata?.metadataTypes?.metadataType);
  const future = list(list(metadata?.futureMetadata).find(item => item['@name'] === 'XLRICHVALUE')?.bk);
  const values = list((await xml('xl/richData/rdrichvalue.xml')).rvData?.rv);
  const structures = list((await xml('xl/richData/rdrichvaluestructure.xml')).rvStructures?.s);
  const links = list((await xml(richPath)).richValueRels?.rel);
  const pictures = await relationships(richPath);
  for (const row of list(worksheet?.sheetData?.row)) {
    for (const cell of list(row.c)) {
      if (!cell['@vm']) continue;
      const ref = blocks[Number(cell['@vm']) - 1]?.rc;
      if (types[Number(ref?.['@t']) - 1]?.['@name'] !== 'XLRICHVALUE') continue;
      const index = list(future[Number(ref['@v'])]?.extLst?.ext)[0]?.rvb?.['@i'];
      const value = values[Number(index)];
      if (structures[Number(value?.['@s'])]?.['@t'] !== '_localImage') continue;
      const link = links[Number(list(value?.v)[0])];
      add(Number(row['@r']), pictures.get(link?.['@id']));
    }
  }
  return rows;
}

export function catalogueDelimiter(body: Uint8Array) {
  const prefix = Buffer.from(body.subarray(0, 65536)).toString('utf8').replace(/^\uFEFF/, '');
  const counts = new Map([[',', 0], [';', 0], ['\t', 0]]);
  let quoted = false;
  for (const char of prefix.trimStart()) {
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === '\n' || char === '\r') break;
    if (counts.has(char)) counts.set(char, counts.get(char)! + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
}
