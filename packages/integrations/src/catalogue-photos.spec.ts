import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { catalogueCellsWorkbook, catalogueFormulaLink, workbookPhotos } from './catalogue-photos.js';

it('resolves Excel in-cell images using value metadata and relationship IDs, not archive order', async () => {
  const archive = new JSZip();
  archive.file('xl/workbook.xml', '<workbook><sheets><sheet r:id="sheet"/></sheets></workbook>');
  archive.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="sheet" Target="worksheets/sheet1.xml"/></Relationships>');
  archive.file('xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="4"><c vm="1"/></row><row r="9"><c vm="2"/></row></sheetData></worksheet>');
  archive.file('xl/metadata.xml', '<metadata><metadataTypes><metadataType name="XLRICHVALUE"/></metadataTypes>' +
    '<futureMetadata name="XLRICHVALUE"><bk><extLst><ext><rvb i="1"/></ext></extLst></bk><bk><extLst><ext><rvb i="0"/></ext></extLst></bk></futureMetadata>' +
    '<valueMetadata><bk><rc t="1" v="0"/></bk><bk><rc t="1" v="1"/></bk></valueMetadata></metadata>');
  archive.file('xl/richData/rdrichvalue.xml', '<rvData><rv s="0"><v>0</v></rv><rv s="0"><v>1</v></rv></rvData>');
  archive.file('xl/richData/rdrichvaluestructure.xml', '<rvStructures><s t="_localImage"/></rvStructures>');
  archive.file('xl/richData/richValueRel.xml', '<richValueRels><rel r:id="x"/><rel r:id="y"/></richValueRels>');
  archive.file('xl/richData/_rels/richValueRel.xml.rels', '<Relationships><Relationship Id="y" Target="../media/a.jpg"/><Relationship Id="x" Target="../media/b.png"/></Relationships>');
  archive.file('xl/media/b.png', 'test');
  archive.file('xl/media/a.jpg', 'test');
  expect(await workbookPhotos(await archive.generateAsync({ type: 'nodebuffer' }))).toEqual(new Map([[4, ['a.jpg']], [9, ['b.png']]]));
});

it('never resolves a formula reference or a non-HTTP URL as a photo', () => {
  expect(catalogueFormulaLink('=IMAGE(B2)')).toBeUndefined();
  expect(catalogueFormulaLink('IMAGE("file:///tmp/fixture.png")')).toBeUndefined();
  expect(catalogueFormulaLink('IMAGE("https://example.invalid/a.png"&B2)')).toBeUndefined();
});

it('keeps original media for photo reads but avoids inflating it when loading large workbooks', async () => {
  const archive = new JSZip();
  archive.file('xl/worksheets/sheet1.xml', '<worksheet/>');
  archive.file('xl/media/image1.png', Buffer.alloc(6 * 1024 * 1024));
  const original = await archive.generateAsync({ type: 'nodebuffer' });
  const cells = await catalogueCellsWorkbook(original);
  expect(cells.length).toBeLessThan(1024);
  expect(await (await JSZip.loadAsync(cells)).file('xl/worksheets/sheet1.xml')?.async('string')).toBe('<worksheet/>');
  expect((await (await JSZip.loadAsync(original)).file('xl/media/image1.png')?.async('nodebuffer'))?.length).toBe(6 * 1024 * 1024);
});
