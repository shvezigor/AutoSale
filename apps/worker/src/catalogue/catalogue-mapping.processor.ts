import type { CatalogueMappingProposal, RawCatalogueMatrix, TableStructureProposal } from '@autosale/contracts';
import { assertTenantAcceptingMutations, CatalogueImportLeaseLostError, type AiUsageContext, type PrismaClient, TenantLifecycleFrozenError, withTenantTransaction } from '@autosale/database';
import { appendPhotos, embeddedPhotos, missedPhotos, namedPhotoColumn } from './catalogue-photo-columns.js';
import { catalogueCellsWorkbook, catalogueDelimiter, catalogueFormulaLink, photoLink, googleSheetReviewTable, googleSheetsStructureFingerprint, matrixFromRows, type ObjectStorage } from '@autosale/integrations';
import { parse as parseCsv } from 'csv-parse/sync';
import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';

import { CatalogueMappingProviderError, CatalogueMappingResponseError, type CatalogueColumnMappingInput, type CatalogueMappingSuggestion } from './openai-column-mapper.js';
import { decideCatalogueImport } from './catalogue-import-decision.js';
import { buildCatalogueStructureProfile } from './catalogue-table-profiler.js';
import { applyAmbiguousDecisions, normalizeCatalogueRows, type ClassifiedCatalogueRow } from './catalogue-row-classifier.js';
import type { TableStructureSuggestion } from './openai-table-structure-analyzer.js';
import { MAX_CATALOGUE_UPLOAD_BYTES, type AmbiguousRowClassification } from '@autosale/contracts';

// Google snapshots can legitimately contain several rich-text description cells.
// Keep this bounded, but aligned with the supported 5,000-row catalogue envelope.
const MAX_GOOGLE_SNAPSHOT_BYTES = 32 * 1024 * 1024;

function sourceBuffer(bytes: Uint8Array, type: string) {
  const limit = type === 'GOOGLE_SHEETS' ? MAX_GOOGLE_SNAPSHOT_BYTES : MAX_CATALOGUE_UPLOAD_BYTES;
  if (!bytes.byteLength || bytes.byteLength > limit) throw new Error('source size is invalid');
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
export const CATALOGUE_MAPPING_LEASE_MS = 5 * 60 * 1_000;
export const CATALOGUE_MAPPING_HEARTBEAT_MS = 60 * 1_000;

export type CatalogueMappingJob = { tenantId: string; runId: string };

type Mapper = { suggest(input: CatalogueColumnMappingInput): Promise<CatalogueMappingSuggestion> };
type AutoImporter = { process(input: CatalogueMappingJob): Promise<{ status: 'COMPLETED' }> };
type HybridDependencies = {
  structureAnalyzer: { analyze(profile: ReturnType<typeof buildCatalogueStructureProfile> & { usageContext: AiUsageContext; assertCanDispatch: () => Promise<void> }): Promise<TableStructureSuggestion> };
  ambiguousRows: { classify(rows: ClassifiedCatalogueRow[], usageContext: AiUsageContext, assertCanDispatch: () => Promise<void>): Promise<AmbiguousRowClassification[]> };
};

export class CatalogueMappingProcessor {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storage: ObjectStorage,
    private readonly mapper: Mapper,
    private readonly autoImporter?: AutoImporter,
    private readonly hybrid?: HybridDependencies,
    private readonly publicUrl = 'http://localhost:3000',
  ) {}

  async process(job: CatalogueMappingJob): Promise<{ status: 'COMPLETED' | 'MAPPING_REVIEW' | 'SKIPPED' | 'IGNORED_FROZEN'; proposal: CatalogueMappingSuggestion['proposal'] | null }> {
    const leaseId = randomUUID();
    const claimedAt = new Date();
    const claimed = await withTenantTransaction(this.prisma, job.tenantId, async (transaction) => {
      try {
        await assertTenantAcceptingMutations(transaction, job.tenantId, 'CATALOGUE');
      } catch (error) {
        if (!(error instanceof TenantLifecycleFrozenError)) throw error;
        await transaction.catalogueImportRun.updateMany({
          where: { id: job.runId, tenantId: job.tenantId, status: { in: ['UPLOADED', 'MAPPING'] } },
          data: { status: 'CANCELLED', mappingLeaseId: null, mappingLeaseExpiresAt: null },
        });
        return 'FROZEN' as const;
      }
      return transaction.catalogueImportRun.updateMany({ where: {
        id: job.runId, tenantId: job.tenantId,
        OR: [
          { status: 'UPLOADED' },
          { status: 'MAPPING', mappingLeaseId: { not: null }, mappingLeaseExpiresAt: { lt: claimedAt } },
        ],
      },
      data: { status: 'MAPPING', mappingLeaseId: leaseId, mappingLeaseExpiresAt: leaseExpiry(claimedAt) },
      });
    });
    if (claimed === 'FROZEN') return { status: 'IGNORED_FROZEN', proposal: null };
    if (claimed.count !== 1) return { status: 'SKIPPED', proposal: null };

    let ownsLease = true;
    let autoImportStarted = false;
    let failureCode = 'MAPPING_RUN_UNAVAILABLE';
    const heartbeat = async (): Promise<boolean> => {
      if (!ownsLease) return false;
      const now = new Date();
      const refreshed = await withTenantTransaction(this.prisma, job.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: {
          id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId,
          // An owner may extend only its still-valid lease.  Once it has expired,
          // a reclaimed run belongs exclusively to its new lease token.
          mappingLeaseExpiresAt: { gt: now },
        },
        data: { mappingLeaseExpiresAt: leaseExpiry(now) },
      }));
      ownsLease = refreshed.count === 1;
      return ownsLease;
    };
    const heartbeatTimer = setInterval(() => { void heartbeat().catch(() => { ownsLease = false; }); }, CATALOGUE_MAPPING_HEARTBEAT_MS);
    const assertCanDispatch = async (): Promise<void> => {
      if (!ownsLease) throw new CatalogueImportLeaseLostError();
      await withTenantTransaction(this.prisma, job.tenantId, async (tx) => {
        await assertTenantAcceptingMutations(tx, job.tenantId, 'CATALOGUE');
        const now = new Date();
        const owned = await tx.catalogueImportRun.updateMany({
          where: { id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId, mappingLeaseExpiresAt: { gt: now } },
          data: { mappingLeaseExpiresAt: leaseExpiry(now) },
        });
        if (owned.count !== 1) {
          ownsLease = false;
          throw new CatalogueImportLeaseLostError();
        }
      });
    };

    try {
      const run = await withTenantTransaction(this.prisma, job.tenantId, (transaction) => transaction.catalogueImportRun.findFirst({
        where: { id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId },
        include: { source: { select: { objectKey: true, type: true, headerFingerprint: true } } },
      }));
      const objectKey = run?.source.type === 'GOOGLE_SHEETS' ? run.snapshotObjectKey : run?.source.objectKey;
      if (!run || !objectKey) throw new Error('source unavailable');
      if (this.hybrid) {
        return await this.processHybrid(job, run, objectKey, leaseId, heartbeat, assertCanDispatch);
      }
      const sourceFingerprint = run?.source.type === 'GOOGLE_SHEETS'
        ? fingerprintFromHeaders(run.sourceHeaders)
        : run?.source.headerFingerprint;
      if (!sourceFingerprint) throw new Error('source unavailable');
      failureCode = 'MAPPING_SOURCE_INVALID';
      const input = await this.loadSource(objectKey, run.source.type);
      if (!await heartbeat()) return { status: 'SKIPPED', proposal: null };
      failureCode = 'MAPPING_RESPONSE_INVALID';
      const suggestion = await this.mapper.suggest({ ...input, assertCanDispatch, usageContext: { tenantId: job.tenantId, operationId: job.runId, purpose: 'CATALOGUE_COLUMN_MAPPING' } });
      if (!await heartbeat()) return { status: 'SKIPPED', proposal: null };
      const decision = this.autoImporter ? decideCatalogueImport({ columns: suggestion.proposal.columns, sampleRows: input.sampleRows }) : { action: 'REVIEW_REQUIRED' as const, reasons: [] };
      const autoImport = decision.action === 'AUTO_IMPORT';

      failureCode = 'MAPPING_PERSIST_FAILED';
      await withTenantTransaction(this.prisma, job.tenantId, async (tx) => {
        const latest = await tx.catalogueMapping.findFirst({
          where: { tenantId: job.tenantId, sourceId: run.sourceId }, orderBy: { version: 'desc' }, select: { version: true },
        });
        const mapping = await tx.catalogueMapping.create({
          data: {
            tenantId: job.tenantId, sourceId: run.sourceId, version: (latest?.version ?? 0) + 1,
            sourceFingerprint, columns: suggestion.proposal.columns,
            aiModel: suggestion.metadata.model, promptVersion: suggestion.metadata.promptVersion, schemaVersion: suggestion.metadata.schemaVersion,
            aiLatencyMs: suggestion.metadata.latencyMs, aiInputTokens: suggestion.metadata.inputTokens, aiOutputTokens: suggestion.metadata.outputTokens,
            ownerModified: false, confirmedAt: autoImport ? new Date() : null, confirmedByUserId: autoImport ? run.requestedByUserId : null,
          },
        });
        const assigned = await tx.catalogueImportRun.updateMany({
          where: {
            id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId,
            mappingLeaseExpiresAt: { gt: new Date() },
          },
          data: {
            mappingId: mapping.id,
            status: autoImport ? 'PREVIEW_READY' : 'MAPPING_REVIEW',
            mappingLeaseId: null,
            mappingLeaseExpiresAt: null,
            ...(!autoImport && decision.reasons.length > 0 ? { rowErrors: [{ errors: decision.reasons }] } : {}),
          },
        });
        if (assigned.count !== 1) throw new Error('mapping assignment lost');
      });
      if (autoImport) {
        autoImportStarted = true;
        await this.autoImporter!.process(job);
        return { status: 'COMPLETED', proposal: suggestion.proposal };
      }
      return { status: 'MAPPING_REVIEW', proposal: suggestion.proposal };
    } catch (error) {
      if (autoImportStarted) throw error;
      if (error instanceof TenantLifecycleFrozenError) {
        await withTenantTransaction(this.prisma, job.tenantId, (tx) => tx.catalogueImportRun.updateMany({
          where: { id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId, mappingLeaseExpiresAt: { gt: new Date() } },
          data: { status: 'CANCELLED', mappingLeaseId: null, mappingLeaseExpiresAt: null },
        }));
        return { status: 'IGNORED_FROZEN', proposal: null };
      }
      if (error instanceof CatalogueImportLeaseLostError) return { status: 'SKIPPED', proposal: null };
      if (!ownsLease) return { status: 'SKIPPED', proposal: null };
      const fallback = await withTenantTransaction(this.prisma, job.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: {
          id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId,
          mappingLeaseExpiresAt: { gt: new Date() },
        },
        data: {
          mappingId: null, status: 'MAPPING_REVIEW', mappingLeaseId: null, mappingLeaseExpiresAt: null,
          rowErrors: [{ errors: [mappingFailureCode(error, failureCode)] }],
        },
      }));
      return fallback.count === 1 ? { status: 'MAPPING_REVIEW', proposal: null } : { status: 'SKIPPED', proposal: null };
    } finally {
      clearInterval(heartbeatTimer);
    }
  }

  private async processHybrid(
    job: CatalogueMappingJob,
    run: {
      sourceId: string;
      requestedByUserId: string | null;
      sourceRevision: string | null;
      source: { type: 'CSV_UPLOAD' | 'XLSX_UPLOAD' | 'GOOGLE_SHEETS' };
    },
    objectKey: string,
    leaseId: string,
    heartbeat: () => Promise<boolean>,
    assertCanDispatch: () => Promise<void>,
  ): Promise<{ status: 'COMPLETED' | 'MAPPING_REVIEW' | 'SKIPPED'; proposal: CatalogueMappingProposal | null }> {
    const object = await this.storage.get(objectKey);
    const body = sourceBuffer(object.body, run.source.type);
    const revision = run.sourceRevision ?? `stored:${objectKey}`;
    const matrix = await rawMatrix(body, run.source.type, revision);
    if (!await heartbeat()) return { status: 'SKIPPED', proposal: null };

    const photos = run.source.type === 'XLSX_UPLOAD' ? await embeddedPhotos(body, this.publicUrl, job.runId) : new Map<number, string[]>();
    const manualReview = async () => {
      if (!await heartbeat()) return { status: 'SKIPPED' as const, proposal: null };
      const table = googleSheetReviewTable(matrix);
      appendPhotos(table, photos, namedPhotoColumn(table.headers));
      const key = 'catalogue/' + job.tenantId + '/' + run.sourceId + '/normalized/' + job.runId + '-manual.json';
      await this.storage.put({ key, body: Buffer.from(JSON.stringify(table)), contentType: 'application/vnd.autosale.catalogue-table+json' });
      const assigned = await withTenantTransaction(this.prisma, job.tenantId, tx => tx.catalogueImportRun.updateMany({
        where: { id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId, mappingLeaseExpiresAt: { gt: new Date() } },
        data: { status: 'MAPPING_REVIEW', sourceHeaders: table.headers, snapshotObjectKey: key, totalRows: table.rows.length,
          mappingId: null, mappingLeaseId: null, mappingLeaseExpiresAt: null, rowErrors: [{ errors: ['MAPPING_RESPONSE_INVALID'] }] },
      }));
      return { status: assigned.count === 1 ? 'MAPPING_REVIEW' as const : 'SKIPPED' as const, proposal: null };
    };
    let structure, decisions, normalized;
    try {
      structure = await this.hybrid!.structureAnalyzer.analyze({ ...buildCatalogueStructureProfile(matrix), assertCanDispatch, usageContext: { tenantId: job.tenantId, operationId: job.runId, purpose: 'CATALOGUE_STRUCTURE' } });
      if (!await heartbeat()) return { status: 'SKIPPED', proposal: null };
      const local = normalizeCatalogueRows({ matrix, proposal: structure.proposal });
      decisions = local.ambiguous.length > 0 ? await this.hybrid!.ambiguousRows.classify(local.ambiguous, { tenantId: job.tenantId, operationId: job.runId, purpose: 'CATALOGUE_ROW_CLASSIFICATION' }, assertCanDispatch) : [];
      if (!await heartbeat()) return { status: 'SKIPPED', proposal: null };
      normalized = applyAmbiguousDecisions(local, decisions);
    } catch (error) {
      if (error instanceof TenantLifecycleFrozenError || error instanceof CatalogueImportLeaseLostError) throw error;
      return manualReview();
    }
    const selected = normalized.products.map(row => row.sourceRowNumber);
    const imageIndex = structure.proposal.columns.find(c => c.target === 'imageUrls')?.index;
    if (!selected.length || missedPhotos(matrix, selected, imageIndex, photos)) return manualReview();
    const columns = structure.proposal.columns.filter((column) => column.target !== 'ignore').map((column, index) => ({
      source: normalizeHeader(normalized.headers[index]!),
      target: column.target,
      confidence: column.confidence,
    }));
    const proposal: CatalogueMappingProposal = { columns };
    const sourceRowNumbers = normalized.products.map((row) => row.sourceRowNumber);
    const snapshot = {
      headers: normalized.headers,
      rows: normalized.products.map((row) => row.cells),
      sourceRowNumbers,
    };
    const mappedPhoto = columns.findIndex(column => column.target === 'imageUrls');
    const photoColumn = appendPhotos(snapshot, photos, mappedPhoto);
    if (photoColumn >= 0 && mappedPhoto < 0) {
      columns.push({ source: normalizeHeader(snapshot.headers[photoColumn]!), target: 'imageUrls', confidence: 1 });
    }
    const normalizedObjectKey = `catalogue/${job.tenantId}/${run.sourceId}/normalized/${job.runId}.json`;
    await this.storage.put({
      key: normalizedObjectKey,
      body: Buffer.from(JSON.stringify(snapshot)),
      contentType: 'application/vnd.autosale.catalogue-table+json',
    });
    const sourceFingerprint = googleSheetsStructureFingerprint(normalized.headers);
    const structurePlan = {
      version: 2 as const,
      ...structure.proposal,
      productRowNumbers: sourceRowNumbers,
      skippedRowNumbers: normalized.skippedRowNumbers,
      sourceRowNumbers,
      sourceRevision: revision,
    };
    const confident = hybridIsConfident(structure.proposal, decisions, normalized.products.length);
    const autoImport = Boolean(this.autoImporter) && confident;

    await withTenantTransaction(this.prisma, job.tenantId, async (tx) => {
      const latest = await tx.catalogueMapping.findFirst({
        where: { tenantId: job.tenantId, sourceId: run.sourceId }, orderBy: { version: 'desc' }, select: { version: true },
      });
      const mapping = await tx.catalogueMapping.create({
        data: {
          tenantId: job.tenantId, sourceId: run.sourceId, version: (latest?.version ?? 0) + 1,
          sourceFingerprint, columns,
          transformSettings: { clearEmptyFields: [], structurePlan },
          aiModel: structure.metadata.model, promptVersion: structure.metadata.promptVersion, schemaVersion: structure.metadata.schemaVersion,
          aiLatencyMs: structure.metadata.latencyMs, aiInputTokens: structure.metadata.inputTokens, aiOutputTokens: structure.metadata.outputTokens,
          ownerModified: false, confirmedAt: autoImport ? new Date() : null, confirmedByUserId: autoImport ? run.requestedByUserId : null,
        },
      });
      const assigned = await tx.catalogueImportRun.updateMany({
        where: { id: job.runId, tenantId: job.tenantId, status: 'MAPPING', mappingLeaseId: leaseId, mappingLeaseExpiresAt: { gt: new Date() } },
        data: {
          mappingId: mapping.id,
          snapshotObjectKey: normalizedObjectKey,
          sourceHeaders: normalized.headers,
          totalRows: normalized.products.length,
          skippedRows: normalized.skippedRowNumbers.length,
          status: autoImport ? 'PREVIEW_READY' : 'MAPPING_REVIEW',
          mappingLeaseId: null,
          mappingLeaseExpiresAt: null,
          ...(!confident ? { rowErrors: [{ errors: ['LOW_STRUCTURE_CONFIDENCE'] }] } : {}),
        },
      });
      if (assigned.count !== 1) throw new Error('mapping assignment lost');
    });
    if (autoImport) {
      await this.autoImporter!.process(job);
      return { status: 'COMPLETED', proposal };
    }
    return { status: 'MAPPING_REVIEW', proposal };
  }

  private async loadSource(objectKey: string, type: 'CSV_UPLOAD' | 'XLSX_UPLOAD' | 'GOOGLE_SHEETS'): Promise<Omit<CatalogueColumnMappingInput, 'usageContext' | 'assertCanDispatch'>> {
    const object = await this.storage.get(objectKey);
    const body = sourceBuffer(object.body, type);
    const rows = type === 'CSV_UPLOAD' ? csvRows(body) : type === 'XLSX_UPLOAD' ? await xlsxRows(body) : googleSnapshotRows(body);
    const headers = normalizedHeaders(rows.shift() ?? []);
    if (headers.length === 0) throw new Error('source headers are invalid');
    const records = rows.filter((row) => row.some((value) => value !== '')).slice(0, 5).map((row) => Object.fromEntries(headers.map((header, index) => [header, boundedCell(row[index])])));
    return { headers, primitiveTypes: inferTypes(headers, records), sampleRows: records };
  }
}

function hybridIsConfident(
  proposal: TableStructureProposal,
  decisions: AmbiguousRowClassification[],
  productCount: number,
): boolean {
  const meaningful = proposal.columns.filter((column) => column.target !== 'ignore');
  return proposal.structureConfidence >= 0.9
    && meaningful.some((column) => column.target === 'name')
    && meaningful.every((column) => column.confidence >= 0.9)
    && decisions.every((decision) => decision.confidence >= 0.9)
    && productCount > 0;
}

async function rawMatrix(
  body: Buffer,
  type: 'CSV_UPLOAD' | 'XLSX_UPLOAD' | 'GOOGLE_SHEETS',
  revision: string,
): Promise<RawCatalogueMatrix> {
  if (type === 'CSV_UPLOAD') {
    const rows = parseCsv(body, { delimiter: catalogueDelimiter(body), bom: true, relax_column_count: true, skip_empty_lines: false }) as unknown[][];
    return matrixFromRows(rows, revision);
  }
  if (type === 'GOOGLE_SHEETS') {
    const parsed = JSON.parse(body.toString('utf8')) as { headers?: unknown; rows?: unknown };
    if (!Array.isArray(parsed.headers) || !Array.isArray(parsed.rows)) throw new Error('Google Sheets snapshot is invalid');
    return matrixFromRows([parsed.headers, ...parsed.rows.filter(Array.isArray)], revision);
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await catalogueCellsWorkbook(body) as unknown as ExcelJS.Buffer);
  const rows: unknown[][] = [];
  workbook.worksheets[0]?.eachRow({ includeEmpty: true }, (row) => {
    rows.push(Array.isArray(row.values) ? Array.from(row.values.slice(1), excelCell) : []);
  });
  return matrixFromRows(rows, revision);
}

function excelCell(value: unknown): string | number | boolean | null {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    if ('hyperlink' in value && typeof value.hyperlink === 'string' && (photoLink(value.hyperlink) || !('text' in value) || !value.text || /^(?:фото|зображення|photo|image|link)$/i.test(String(value.text).trim()))) return value.hyperlink;
    if ('formula' in value && typeof value.formula === 'string') {
      const link = catalogueFormulaLink(value.formula);
      if (link) return link;
    }
    if ('richText' in value && Array.isArray(value.richText)) return value.richText.map(part => part.text).join('');
    if ('text' in value && typeof value.text === 'string') return value.text;
  }
  if (value && typeof value === 'object' && 'result' in value) return excelCell((value as { result?: unknown }).result);
  return null;
}

function normalizeHeader(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}

function fingerprintFromHeaders(value: unknown): string | null {
  if (!Array.isArray(value) || value.length === 0 || value.some((header) => typeof header !== 'string')) return null;
  return googleSheetsStructureFingerprint(value as string[]);
}

function mappingFailureCode(error: unknown, fallback: string): string {
  if (error instanceof CatalogueMappingProviderError) return error.status ? `MAPPING_PROVIDER_${error.status}` : 'MAPPING_PROVIDER_ERROR';
  if (error instanceof CatalogueMappingResponseError) return 'MAPPING_RESPONSE_INVALID';
  return fallback;
}

function googleSnapshotRows(body: Buffer): string[][] {
  const parsed = JSON.parse(body.toString('utf8')) as { headers?: unknown; rows?: unknown };
  if (!Array.isArray(parsed.headers) || !Array.isArray(parsed.rows)) throw new Error('Google Sheets snapshot is invalid');
  const headers = parsed.headers.map((cell) => String(cell ?? ''));
  const rows = parsed.rows.map((row) => {
    if (!Array.isArray(row)) throw new Error('Google Sheets snapshot row is invalid');
    return row.map((cell) => String(cell ?? ''));
  });
  return [headers, ...rows];
}

function leaseExpiry(now: Date): Date { return new Date(now.getTime() + CATALOGUE_MAPPING_LEASE_MS); }

function csvRows(body: Buffer): string[][] {
  return parseCsv(body, { delimiter: catalogueDelimiter(body), bom: true, relax_column_count: true, skip_empty_lines: true }).map((row: unknown[]) => row.map((cell) => String(cell ?? '')));
}

async function xlsxRows(body: Buffer): Promise<string[][]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await catalogueCellsWorkbook(body) as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const rows: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = (Array.isArray(row.values) ? row.values.slice(1) : []) as unknown[];
    rows.push(values.map((cell) => String(cell ?? '')));
  });
  return rows;
}

function normalizedHeaders(row: string[]): string[] {
  const seen = new Set<string>();
  return row.map((value) => value.trim().toLocaleLowerCase('en-US')).filter((value) => value.length > 0 && !seen.has(value) && (seen.add(value) || true));
}

function boundedCell(value: string | undefined): string { return (value ?? '').slice(0, 500); }

function inferTypes(headers: string[], rows: Array<Record<string, string>>): CatalogueColumnMappingInput['primitiveTypes'] {
  return Object.fromEntries(headers.map((header) => {
    const values = rows.map((row) => row[header] ?? '').filter(Boolean);
    const types = new Set(values.map((value) => value === 'true' || value === 'false' ? 'boolean' : Number.isFinite(Number(value)) ? 'number' : 'string'));
    const onlyType = [...types][0];
    return [header, types.size === 0 ? 'empty' : types.size === 1 && onlyType ? onlyType : 'mixed'];
  })) as CatalogueColumnMappingInput['primitiveTypes'];
}
