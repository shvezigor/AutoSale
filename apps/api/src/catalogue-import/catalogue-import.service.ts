import sharp from 'sharp';
import { createHash, randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';

import { MAX_CATALOGUE_UPLOAD_BYTES, catalogueTargetFieldSchema, type CatalogueImportSummary, type CataloguePreview, type CatalogueTargetField } from '@autosale/contracts';
import { assertTenantAcceptingMutations, buildCatalogueImportPlan, CatalogueImportLeaseLostError, importCatalogueTable, Prisma, TenantLifecycleFrozenError, type PrismaClient, withTenantTransaction } from '@autosale/database';
import { photoFileName, openCataloguePhotos, googleSheetsStructureFingerprint, type ObjectStorage } from '@autosale/integrations';
import { BadRequestException, ConflictException, Logger, NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';

import { parseCatalogueMatrix, parseCatalogueSource, type ParsedCell, type ParsedTable } from './source-parser.js';
import { NotificationService } from '../notifications/notifications.service.js';

const MAX_TABLE_SNAPSHOT_BYTES = 64 * 1024 * 1024;
const REMAPPABLE_STATUSES = ['UPLOADED', 'MAPPING', 'MAPPING_REVIEW', 'PREVIEW_READY'] as const;
const XLSX_MEDIA_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SOURCE_LEASE_MS = 5 * 60_000;
const SOURCE_HEARTBEAT_MS = 60_000;
const supportedFiles = new Map([
  ['.csv', { mediaTypes: new Set(['text/csv', 'application/csv']), sourceType: 'CSV_UPLOAD' as const }],
  ['.xlsx', { mediaTypes: new Set([XLSX_MEDIA_TYPE]), sourceType: 'XLSX_UPLOAD' as const }],
]);

export type CatalogueUploadFile = {
  originalName: string;
  mediaType: string;
  buffer: Buffer;
};

export type CatalogueColumnMapping = {
  source: string;
  target: CatalogueTargetField;
  confidence?: number | undefined;
};

export type CatalogueMappingInput = {
  columns: CatalogueColumnMapping[];
  clearEmptyFields?: CatalogueTargetField[] | undefined;
};

export type CatalogueUploadResult = CatalogueImportSummary & {
  headers: string[];
  fingerprint: string;
};

export type CatalogueMappingQueue = { add(name: string, data: { tenantId: string; runId: string }, options?: Record<string, unknown>): Promise<unknown> };

export type CatalogueImportStatusResult = CatalogueImportSummary & {
  headers: string[];
  mapping: { columns: CatalogueColumnMapping[]; aiModel: string | null; promptVersion: string | null; schemaVersion: string | null } | null;
  mappingFailure: 'MAPPING_UNAVAILABLE' | null;
  analysis: {
    version: 2; headerRows: number[]; productRows: number; skippedRows: number;
    confidenceBand: 'HIGH' | 'MEDIUM' | 'LOW'; reviewReasons: string[];
  } | null;
};

type PreviewProduct = NonNullable<CataloguePreview['rows'][number]['product']>;
type InternalPreviewRow = CataloguePreview['rows'][number] & {
  codes: string[];
  presentTargets: Set<CatalogueTargetField>;
};

export class CatalogueImportService {
  private readonly logger = new Logger(CatalogueImportService.name);
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storage: ObjectStorage,
    private readonly mappingQueue?: CatalogueMappingQueue,
    private readonly notifications?: NotificationService,
    private readonly hybridStructureAnalysis = false,
    private readonly publicUrl = 'http://localhost:3000',
  ) {}

  // A page can show many rows from the same large upload. Share a single, short-lived
  // archive after (never instead of) the per-photo tenant and product checks.
  private workbook: { tenantId: string; key: string; reader: ReturnType<typeof openCataloguePhotos> } | undefined;

  private expiry: NodeJS.Timeout | undefined;

  private openWorkbook(tenantId: string, key: string) {
    if (this.workbook?.tenantId === tenantId && this.workbook.key === key) return this.workbook.reader;
    clearTimeout(this.expiry);
    const reader = this.storage.get(key).then(source => openCataloguePhotos(source.body));
    this.workbook = { tenantId, key, reader };
    const release = () => {
      if (this.workbook?.reader === reader) this.workbook = undefined;
    };
    void reader.then(() => {
      if (this.workbook?.reader === reader) this.expiry = setTimeout(release, 4000).unref();
    }, release);
    return reader;
  }

  async photo(tenantId: string, runId: string, name: string, thumbnail = false): Promise<Buffer> {
    if (!photoFileName(name)) throw new NotFoundException();
    const url = new URL('/api/catalogue/imports/' + runId + '/photos/' + name, this.publicUrl).href;
    // A workbook may also contain logos or pictures on private sheets. Serve only product links.
    const key = await withTenantTransaction(this.prisma, tenantId, async tx => {
      const run = await tx.catalogueImportRun.findFirst({
        where: { tenantId, id: runId, status: 'COMPLETED', source: { type: 'XLSX_UPLOAD' } },
        select: { source: { select: { objectKey: true } } },
      });
      if (!run?.source.objectKey) return null;
      const linked = await tx.product.findFirst({ where: { tenantId, imageUrls: { array_contains: [url] } }, select: { id: true } });
      return linked ? run.source.objectKey : null;
    });
    if (!key) throw new NotFoundException();
    try {
      const read = await this.openWorkbook(tenantId, key);
      const file = await read(name);
      if (!file || file.length > 32 * 1024 * 1024) throw new NotFoundException();
      const signature = file.subarray(0, 12).toString('hex');
      if (!/^(?:89504e470d0a1a0a|ffd8ff|47494638|52494646.{8}57454250)/.test(signature)) throw new NotFoundException();
      const image = sharp(file, { limitInputPixels: 32_000_000 });
      const { format } = await image.metadata();
      if (!format || !['png', 'jpeg', 'webp', 'gif'].includes(format)) throw new NotFoundException();
      const edge = thumbnail ? 144 : 1600;
      return await image.rotate().resize(edge, edge, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: 'white' }).jpeg({ quality: 88 }).toBuffer();
    } catch {
      throw new NotFoundException();
    }
  }

  async upload(tenantId: string, userId: string, file: CatalogueUploadFile): Promise<CatalogueUploadResult> {
    const fileName = basename(file.originalName);
    if (fileName !== file.originalName || file.buffer.length === 0 || file.buffer.length > MAX_CATALOGUE_UPLOAD_BYTES) {
      throw new BadRequestException('Invalid catalogue upload');
    }
    const extension = extname(fileName).toLowerCase();
    const fileType = supportedFiles.get(extension);
    if (!fileType?.mediaTypes.has(file.mediaType)) throw new BadRequestException('Unsupported catalogue upload');

    const sourceRevision = createHash('sha256').update(file.buffer).digest('hex');
    let headers: string[];
    let totalRows: number;
    let fingerprint: string;
    try {
      if (this.hybridStructureAnalysis) {
        const matrix = await parseCatalogueMatrix(file.buffer, file.mediaType, sourceRevision);
        headers = [];
        totalRows = matrix.rows.length;
        fingerprint = createHash('sha256').update(JSON.stringify(matrix.rows.map((row) => ({
          rowNumber: row.rowNumber,
          width: row.cells.length,
          populated: row.cells.map((cell, index) => cell === null || cell === '' ? null : index).filter((index) => index !== null),
        })))).digest('hex');
      } else {
        const table = await parseCatalogueSource(file.buffer, file.mediaType);
        headers = table.headers;
        totalRows = table.rows.length;
        fingerprint = table.fingerprint;
      }
    } catch {
      throw new BadRequestException('Invalid catalogue source');
    }
    const idempotencyKey = this.hybridStructureAnalysis && extension === '.xlsx'
      ? `upload:photos-v1:${sourceRevision}` : `upload:${sourceRevision}`;
    const existing = await this.findUploadRunByRevision(tenantId, idempotencyKey);
    if (existing) return { ...mapSummary(existing), headers, fingerprint: existing.source.headerFingerprint ?? fingerprint };

    const objectKey = `catalogue/${tenantId}/${sourceRevision}/${randomUUID()}${extension}`;
    let storedObjectKey: string | null = null;
    try {
      await this.storage.put({ key: objectKey, body: file.buffer, contentType: file.mediaType });
      storedObjectKey = objectKey;

      const run = await withTenantTransaction(this.prisma, tenantId, async (tx) => {
        await assertTenantAcceptingMutations(tx, tenantId, 'CATALOGUE');
        const source = await tx.catalogueSource.create({
          data: {
            tenantId,
            type: fileType.sourceType,
            displayName: fileName,
            status: 'PENDING',
            createdByUserId: userId,
            objectKey,
            headerFingerprint: fingerprint,
          },
        });
        return tx.catalogueImportRun.create({
          data: {
            tenantId,
            sourceId: source.id,
            requestedByUserId: userId,
            status: 'UPLOADED',
            idempotencyKey,
            sourceRevision,
            sourceHeaders: headers,
            totalRows,
          },
        });
      });
      const result = { ...mapSummary(run), headers, fingerprint };
      try {
        await this.mappingQueue?.add('catalogue.mapping', { tenantId, runId: run.id }, { jobId: `catalogue.mapping:${run.id}`, removeOnComplete: 1_000, removeOnFail: 5_000 });
      } catch {
        // The worker reconciler reads this durable UPLOADED run and retries dispatch.
      }
      return result;
    } catch (error) {
      await this.deleteStoredObject(storedObjectKey);
      if (error instanceof TenantLifecycleFrozenError) throw error;
      if (isUniqueConstraintError(error)) {
        const persisted = await this.findUploadRunByRevision(tenantId, idempotencyKey);
        if (persisted) return { ...mapSummary(persisted), headers, fingerprint: persisted.source.headerFingerprint ?? fingerprint };
      }
      throw new ServiceUnavailableException('Catalogue import is temporarily unavailable');
    }
  }

  async updateMapping(tenantId: string, userId: string, runId: string, input: CatalogueMappingInput): Promise<CataloguePreview> {
    await withTenantTransaction(this.prisma, tenantId, async (tx) => {
      await assertTenantAcceptingMutations(tx, tenantId, 'CATALOGUE');
      const lock = await tx.catalogueImportRun.updateMany({
        where: { id: runId, tenantId, status: { in: [...REMAPPABLE_STATUSES] } },
        data: { status: 'MAPPING' },
      });
      if (lock.count !== 1) await throwRemapConflict(tx, tenantId, runId);

      const run = await tx.catalogueImportRun.findFirst({
        where: { id: runId, tenantId },
        include: { source: { select: { type: true, objectKey: true } } },
      });
      if (!run) throw new NotFoundException('Catalogue import not found');

      const table = await this.loadTable(run.source.objectKey, run.source.type, run.snapshotObjectKey);
      const columns = validateMapping(input.columns, table.headers);
      const clearEmptyFields = validateClearFields(input.clearEmptyFields ?? [], columns);
      const latest = await tx.catalogueMapping.findFirst({
        where: { tenantId, sourceId: run.sourceId },
        orderBy: { version: 'desc' },
        select: { version: true },
      });
      const mapping = await tx.catalogueMapping.create({
        data: {
          tenantId,
          sourceId: run.sourceId,
          version: (latest?.version ?? 0) + 1,
          sourceFingerprint: table.fingerprint,
          columns: columns as unknown as Prisma.InputJsonValue,
          transformSettings: { clearEmptyFields },
          ownerModified: true,
          confirmedAt: new Date(),
          confirmedByUserId: userId,
        },
      });
      const assign = await tx.catalogueImportRun.updateMany({
        where: { id: runId, tenantId, status: 'MAPPING' },
        data: {
          mappingId: mapping.id,
          status: 'PREVIEW_READY',
          idempotencyKey: run.source.type === 'GOOGLE_SHEETS' && run.sourceRevision ? `google:${run.sourceId}:${run.sourceRevision}:mapping:${mapping.version}` : run.idempotencyKey,
        },
      });
      if (assign.count !== 1) throw new ConflictException('Catalogue import cannot be remapped');
    });

    const preview = await this.preview(tenantId, runId);
    await withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
      where: { id: runId, tenantId },
      data: {
        totalRows: preview.rows.length,
        validRows: preview.totals.created + preview.totals.updated,
        skippedRows: preview.totals.skipped,
        failedRows: preview.totals.failed,
      },
    }));
    return preview;
  }

  async preview(tenantId: string, runId: string): Promise<CataloguePreview> {
    const run = await this.loadRun(tenantId, runId);
    if (!run.mapping) throw new ConflictException('Catalogue mapping is not confirmed');
    const table = await this.loadTable(run.source.objectKey, run.source.type, run.snapshotObjectKey);
    if (table.fingerprint !== run.mapping.sourceFingerprint) throw new ConflictException('Catalogue headers changed');
    const mapping = readMapping(run.mapping.columns);
    const preview = await this.buildPreview(tenantId, run.sourceId, table, mapping, readClearFields(run.mapping.transformSettings));
    return publicPreview(preview);
  }

  // Samples are for the owner review only. Keep them out of status polling, logs and persisted mappings.
  async reviewSamples(tenantId: string, runId: string) {
    const run = await this.loadRun(tenantId, runId);
    if (run.status !== 'MAPPING_REVIEW' && run.status !== 'PREVIEW_READY') {
      throw new ConflictException('Catalogue review is unavailable');
    }
    const table = await this.loadTable(run.source.objectKey, run.source.type, run.snapshotObjectKey);
    return table.headers.map(source => {
      const row = table.rows.find(item => String(item[source] ?? '').trim());
      const value = String(row?.[source] ?? '').trim();
      if (!value) return { source, kind: 'empty' };
      if (/https?:|data:|^=|^\/api\//i.test(value)) return { source, kind: 'link' };
      const compact = value.replace(/\s+/g, ' ');
      return { source, kind: 'text', value: compact.length > 64 ? compact.slice(0, 63) + '…' : compact };
    });
  }

  async status(tenantId: string, runId: string): Promise<CatalogueImportStatusResult> {
    const run = await withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.catalogueImportRun.findFirst({
      where: { id: runId, tenantId },
      include: { mapping: { select: { columns: true, transformSettings: true, aiModel: true, promptVersion: true, schemaVersion: true } } },
    }));
    if (!run) throw new NotFoundException('Catalogue import not found');
    const plan = readStructurePlan(run.mapping?.transformSettings);
    return {
      ...mapSummary(run),
      headers: readHeaders(run.sourceHeaders),
      mapping: run.mapping ? {
        columns: readProposalColumns(run.mapping.columns), aiModel: run.mapping.aiModel, promptVersion: run.mapping.promptVersion, schemaVersion: run.mapping.schemaVersion,
      } : null,
      mappingFailure: hasMappingFailure(run.rowErrors) ? 'MAPPING_UNAVAILABLE' : null,
      analysis: plan ? {
        version: 2,
        headerRows: Array.from({ length: plan.headerEndRow - plan.headerStartRow + 1 }, (_, index) => plan.headerStartRow + index),
        productRows: plan.productRowNumbers.length,
        skippedRows: plan.skippedRowNumbers.length,
        confidenceBand: plan.structureConfidence >= 0.9 ? 'HIGH' : plan.structureConfidence >= 0.7 ? 'MEDIUM' : 'LOW',
        reviewReasons: readReviewReasons(run.rowErrors),
      } : null,
    };
  }

  async confirm(tenantId: string, userId: string, runId: string): Promise<CatalogueImportSummary> {
    const claim = await this.claimConfirmation(tenantId, userId, runId);
    if ('completed' in claim) return claim.completed;
    const heartbeat = claim.lease ? this.startLeaseHeartbeat(tenantId, claim.sourceId, claim.lease) : undefined;

    try {
      const run = await this.loadRun(tenantId, runId);
      if (!run.mapping) throw new ConflictException('Catalogue mapping is not confirmed');
      const table = await this.loadTable(run.source.objectKey, run.source.type, run.snapshotObjectKey);
      if (table.fingerprint !== run.mapping.sourceFingerprint) throw new ConflictException('Catalogue headers changed');
      await heartbeat?.assertOwned();
      const result = await importCatalogueTable(this.prisma, {
        tenantId,
        sourceId: run.sourceId,
        headers: table.headers,
        rows: table.rows.map((row) => table.headers.map((header) => row[header] ?? null)),
        ...(table.sourceRowNumbers ? { sourceRowNumbers: table.sourceRowNumbers } : {}),
        mapping: readMapping(run.mapping.columns),
        transformSettings: run.mapping.transformSettings,
        ownershipPolicy: run.source.type === 'GOOGLE_SHEETS' ? 'FENCE_CROSS_SOURCE' : 'REASSIGN',
        ...(claim.lease ? { lease: claim.lease } : {}),
      });
      await heartbeat?.assertOwned();

      const completed = await this.completeConfirmation(tenantId, runId, run, result, claim.lease);
      await this.notify({ tenantId, userId, type: 'SUCCESS', category: 'CATALOGUE_IMPORT_COMPLETED', title: 'Каталог товарів оновлено', message: `Додано: ${result.createdRows}, оновлено: ${result.updatedRows}`, actionUrl: '/catalogue' });
      return mapSummary(completed);
    } catch (error) {
      await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
        await transaction.catalogueImportRun.updateMany({
          where: {
            id: runId, tenantId, status: 'PROCESSING',
            ...(claim.lease ? { sourceSyncVersion: claim.lease.syncVersion } : {}),
          },
          data: { status: 'FAILED', rowErrors: [{ errors: ['IMPORT_FAILED'] }], completedAt: new Date() },
        });
        if (claim.lease) {
          await transaction.catalogueSource.updateMany({
            where: { id: claim.sourceId, tenantId, syncLeaseId: claim.lease.id, syncVersion: claim.lease.syncVersion },
            data: { status: 'ERROR', lastErrorSummary: 'IMPORT_FAILED', syncLeaseId: null, syncLeaseExpiresAt: null },
          });
        }
      });
      await this.notify({ tenantId, userId, type: 'ERROR', category: 'CATALOGUE_IMPORT_FAILED', title: 'Не вдалося оновити каталог', actionUrl: '/settings?tab=data' });
      throw error;
    } finally {
      await heartbeat?.stop();
    }
  }

  private async notify(input: Parameters<NotificationService['create']>[0]) {
    try { await this.notifications?.create(input); }
    catch { this.logger.warn(`notification_create_failed category=${input.category}`); }
  }

  private startLeaseHeartbeat(tenantId: string, sourceId: string, lease: { id: string; syncVersion: number; ttlMs: number }) {
    let lost = false;
    let renewal = Promise.resolve();
    const renew = () => {
      renewal = renewal.then(async () => {
        const now = new Date();
        const renewed = await withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.catalogueSource.updateMany({
          where: {
            id: sourceId, tenantId, type: 'GOOGLE_SHEETS', syncLeaseId: lease.id,
            syncVersion: lease.syncVersion, syncLeaseExpiresAt: { gt: now },
          },
          data: { syncLeaseExpiresAt: new Date(now.getTime() + lease.ttlMs) },
        }));
        if (renewed.count !== 1) lost = true;
      }).catch(() => { lost = true; });
    };
    const timer = setInterval(renew, SOURCE_HEARTBEAT_MS);
    timer.unref?.();
    return {
      assertOwned: async () => {
        await renewal;
        if (lost) throw new CatalogueImportLeaseLostError();
      },
      stop: async () => {
        clearInterval(timer);
        await renewal;
      },
    };
  }

  private async claimConfirmation(tenantId: string, userId: string, runId: string): Promise<
    { sourceId: string; lease?: { id: string; syncVersion: number; ttlMs: number } } | { completed: CatalogueImportSummary }
  > {
    return withTenantTransaction(this.prisma, tenantId, async (tx) => {
      await assertTenantAcceptingMutations(tx, tenantId, 'CATALOGUE');
      const run = await tx.catalogueImportRun.findFirst({
        where: { id: runId, tenantId },
        include: { source: { select: { type: true, syncVersion: true } } },
      });
      if (!run) throw new NotFoundException('Catalogue import not found');
      if (run.status === 'COMPLETED') return { completed: mapSummary(run) };
      if (run.status !== 'PREVIEW_READY') throw new ConflictException('Catalogue import cannot be confirmed');

      const now = new Date();
      if (run.source.type !== 'GOOGLE_SHEETS') {
        const locked = await tx.catalogueImportRun.updateMany({
          where: { id: runId, tenantId, status: 'PREVIEW_READY' },
          data: { status: 'PROCESSING', requestedByUserId: userId, startedAt: now },
        });
        if (locked.count !== 1) throw new ConflictException('Catalogue import cannot be confirmed');
        return { sourceId: run.sourceId };
      }

      if (run.sourceSyncVersion === null || run.sourceSyncVersion !== run.source.syncVersion) {
        throw new ConflictException('Catalogue source changed after this preview');
      }
      const leaseId = randomUUID();
      const claimed = await tx.catalogueSource.updateMany({
        where: {
          id: run.sourceId, tenantId, type: 'GOOGLE_SHEETS', syncVersion: run.sourceSyncVersion,
          OR: [{ syncLeaseId: null }, { syncLeaseExpiresAt: { lte: now } }],
        },
        data: { syncLeaseId: leaseId, syncLeaseExpiresAt: new Date(now.getTime() + SOURCE_LEASE_MS), syncVersion: { increment: 1 } },
      });
      if (claimed.count !== 1) throw new ConflictException('Catalogue source changed after this preview');
      const syncVersion = run.sourceSyncVersion + 1;
      const locked = await tx.catalogueImportRun.updateMany({
        where: { id: runId, tenantId, status: 'PREVIEW_READY', sourceSyncVersion: run.sourceSyncVersion },
        data: { status: 'PROCESSING', requestedByUserId: userId, startedAt: now, sourceSyncVersion: syncVersion },
      });
      if (locked.count !== 1) throw new ConflictException('Catalogue import cannot be confirmed');
      return { sourceId: run.sourceId, lease: { id: leaseId, syncVersion, ttlMs: SOURCE_LEASE_MS } };
    });
  }

  private async completeConfirmation(
    tenantId: string,
    runId: string,
    run: Awaited<ReturnType<CatalogueImportService['loadRun']>>,
    result: Awaited<ReturnType<typeof importCatalogueTable>>,
    lease?: { id: string; syncVersion: number; ttlMs: number },
  ) {
    return withTenantTransaction(this.prisma, tenantId, async (tx) => {
      const completedAt = new Date();
      if (lease) {
        const activated = await tx.catalogueSource.updateMany({
          where: {
            id: run.sourceId, tenantId, type: 'GOOGLE_SHEETS', syncLeaseId: lease.id,
            syncVersion: lease.syncVersion, syncLeaseExpiresAt: { gt: completedAt },
          },
          data: {
            status: 'ACTIVE', lastSyncedAt: completedAt, nextSyncAt: nextSyncAt(run.source.syncSchedule), lastErrorSummary: null,
            syncLeaseId: null, syncLeaseExpiresAt: null,
          },
        });
        if (activated.count !== 1) throw new CatalogueImportLeaseLostError();
      }
      const updated = await tx.catalogueImportRun.updateMany({
        where: { id: runId, tenantId, status: 'PROCESSING', ...(lease ? { sourceSyncVersion: lease.syncVersion } : {}) },
        data: { status: 'COMPLETED', ...result, rowErrors: result.rowErrors as Prisma.InputJsonValue, completedAt },
      });
      if (updated.count !== 1) throw new CatalogueImportLeaseLostError();
      return tx.catalogueImportRun.findFirstOrThrow({ where: { id: runId, tenantId } });
    });
  }

  private async buildPreview(tenantId: string, sourceId: string, table: ParsedTable, mapping: CatalogueColumnMapping[], clearEmptyFields: Set<CatalogueTargetField>): Promise<{ rows: InternalPreviewRow[]; totals: CataloguePreview['totals'] }> {
    const plan = await withTenantTransaction(this.prisma, tenantId, (transaction) => buildCatalogueImportPlan(transaction, {
      tenantId, sourceId, headers: table.headers,
      rows: table.rows.map((row) => table.headers.map((header) => row[header] ?? null)),
      ...(table.sourceRowNumbers ? { sourceRowNumbers: table.sourceRowNumbers } : {}),
      mapping, transformSettings: { clearEmptyFields: [...clearEmptyFields] },
    }));
    return {
      rows: plan.rows as InternalPreviewRow[],
      totals: plan.totals,
    };
  }

  private async loadRun(tenantId: string, runId: string) {
    const run = await withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.catalogueImportRun.findFirst({
      where: { id: runId, tenantId },
      include: {
        source: { select: { type: true, objectKey: true, syncSchedule: true, syncVersion: true, syncLeaseId: true, syncLeaseExpiresAt: true } },
        mapping: { select: { sourceFingerprint: true, columns: true, transformSettings: true } },
      },
    }));
    if (!run) throw new NotFoundException('Catalogue import not found');
    return run;
  }

  private findUploadRunByRevision(tenantId: string, idempotencyKey: string) {
    return withTenantTransaction(this.prisma, tenantId, (transaction) => transaction.catalogueImportRun.findUnique({
      where: { tenantId_idempotencyKey: { tenantId, idempotencyKey } },
      include: { source: { select: { headerFingerprint: true, objectKey: true } } },
    }));
  }

  private async loadTable(objectKey: string | null, sourceType: 'CSV_UPLOAD' | 'XLSX_UPLOAD' | 'GOOGLE_SHEETS', snapshotObjectKey?: string | null): Promise<ParsedTable> {
    const resolvedKey = snapshotObjectKey ?? objectKey;
    if (!resolvedKey) throw new ConflictException('Catalogue source file is unavailable');
    let object: { body: Uint8Array; contentType: string };
    try {
      object = await this.storage.get(resolvedKey);
    } catch {
      throw new ServiceUnavailableException('Catalogue source file is temporarily unavailable');
    }
    try {
      if (snapshotObjectKey) return parseTableSnapshot(Buffer.from(object.body), object.contentType);
      if (sourceType === 'GOOGLE_SHEETS') throw new Error('Google snapshot is missing');
      return await parseCatalogueSource(Buffer.from(object.body), object.contentType);
    } catch {
      throw new UnprocessableEntityException('Stored catalogue source is unreadable');
    }
  }

  private async deleteStoredObject(objectKey: string | null): Promise<void> {
    if (!objectKey) return;
    try {
      await this.storage.delete(objectKey);
    } catch {
      // Best-effort compensation; storage failures remain intentionally opaque.
    }
  }
}

function isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

async function throwRemapConflict(prisma: Prisma.TransactionClient, tenantId: string, runId: string): Promise<never> {
  const existing = await prisma.catalogueImportRun.findFirst({ where: { id: runId, tenantId }, select: { id: true } });
  if (!existing) throw new NotFoundException('Catalogue import not found');
  throw new ConflictException('Catalogue import cannot be remapped');
}

function validateMapping(columns: CatalogueColumnMapping[], headers: string[]): CatalogueColumnMapping[] {
  if (columns.length === 0) throw new BadRequestException('Catalogue mapping is empty');
  const normalized = columns.map((column) => ({ ...column, source: column.source.trim().toLocaleLowerCase('en-US') }));
  if (new Set(normalized.map((column) => column.source)).size !== normalized.length) throw new BadRequestException('Mapped source columns must be unique');
  if (normalized.some((column) => !headers.includes(column.source))) throw new BadRequestException('Mapped source column is missing');
  const targets = normalized.filter((column) => column.target !== 'ignore').map((column) => column.target);
  if (new Set(targets).size !== targets.length || !targets.includes('name')) {
    throw new BadRequestException('Name mapping is required and targets must be unique');
  }
  return normalized;
}

function validateClearFields(clearFields: CatalogueTargetField[], columns: CatalogueColumnMapping[]): CatalogueTargetField[] {
  const clearable = new Set<CatalogueTargetField>([
    'description', 'price', 'currency', 'stockQuantity', 'category', 'brand', 'aliases', 'color', 'size', 'imageUrls', 'attributes',
  ]);
  const mapped = new Set(columns.map((column) => column.target));
  if (new Set(clearFields).size !== clearFields.length || clearFields.some((field) => !clearable.has(field) || !mapped.has(field))) {
    throw new BadRequestException('Clear fields must be unique, clearable mapped targets');
  }
  return clearFields;
}

function readMapping(value: Prisma.JsonValue): CatalogueColumnMapping[] {
  if (!Array.isArray(value)) throw new ConflictException('Catalogue mapping is invalid');
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.source !== 'string' || typeof item.target !== 'string') {
      throw new ConflictException('Catalogue mapping is invalid');
    }
    return { source: item.source, target: item.target as CatalogueTargetField };
  });
}

function readProposalColumns(value: Prisma.JsonValue): CatalogueColumnMapping[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const column = item as Record<string, unknown>;
    const target = catalogueTargetFieldSchema.safeParse(column.target);
    if (typeof column.source !== 'string' || !target.success || (typeof column.confidence !== 'number' && column.confidence !== undefined)) return [];
    return [{ source: column.source, target: target.data, ...(typeof column.confidence === 'number' ? { confidence: column.confidence } : {}) }];
  });
}

function hasMappingFailure(value: Prisma.JsonValue | null): boolean {
  return Array.isArray(value) && value.some((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const errors = (item as Record<string, unknown>).errors;
    return Array.isArray(errors) && errors.some((error) => typeof error === 'string' && error.startsWith('MAPPING_'));
  });
}

function readClearFields(value: Prisma.JsonValue | null): Set<CatalogueTargetField> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.clearEmptyFields)) return new Set();
  return new Set(value.clearEmptyFields.filter((field): field is CatalogueTargetField => typeof field === 'string') as CatalogueTargetField[]);
}

function mapRow(sourceRow: Record<string, ParsedCell>, mapping: CatalogueColumnMapping[], clearEmptyFields: Set<CatalogueTargetField>, rowNumber: number): InternalPreviewRow {
  const presentTargets = new Set<CatalogueTargetField>();
  const mapped = new Map<CatalogueTargetField, ParsedCell>();
  for (const column of mapping) {
    if (column.target !== 'ignore') mapped.set(column.target, sourceRow[column.source] ?? null);
  }
  if ([...mapped.values()].every((value) => value === null || value === '')) {
    return { rowNumber, errors: [], codes: ['EMPTY_ROW'], presentTargets };
  }

  const errors: string[] = [];
  const codes: string[] = [];
  const sku = textValue(mapped.get('sku'))?.toUpperCase();
  const name = textValue(mapped.get('name'));
  if (!sku) { errors.push('SKU is required'); codes.push('SKU_REQUIRED'); }
  if (!name) { errors.push('Name is required'); codes.push('NAME_REQUIRED'); }
  const product: PreviewProduct = { sku: sku ?? '', name: name ?? '', aliases: [], imageUrls: [], attributes: {}, active: true };
  applyExplicitClears(product, presentTargets, mapped, clearEmptyFields);

  assignText(product, presentTargets, mapped, 'description');
  assignText(product, presentTargets, mapped, 'category');
  assignText(product, presentTargets, mapped, 'brand');
  assignText(product, presentTargets, mapped, 'color');
  assignText(product, presentTargets, mapped, 'size');
  const currency = textValue(mapped.get('currency'));
  if (currency) { product.currency = currency.toUpperCase(); presentTargets.add('currency'); }

  if (nonEmpty(mapped.get('price'))) {
    const price = parseLocaleNumber(mapped.get('price'));
    if (price === null || price < 0) { errors.push('Price must be a non-negative number'); codes.push('PRICE_INVALID'); }
    else { product.price = price; presentTargets.add('price'); }
  }
  if (nonEmpty(mapped.get('stockQuantity'))) {
    const stock = parseLocaleNumber(mapped.get('stockQuantity'));
    if (stock === null || !Number.isInteger(stock)) { errors.push('Stock quantity must be an integer'); codes.push('STOCK_INVALID'); }
    else { product.stockQuantity = stock; presentTargets.add('stockQuantity'); }
  }
  if (nonEmpty(mapped.get('aliases'))) {
    product.aliases = splitList(mapped.get('aliases'));
    presentTargets.add('aliases');
  }
  if (nonEmpty(mapped.get('imageUrls'))) {
    const urls = splitList(mapped.get('imageUrls'));
    if (urls.some((url) => !isHttpUrl(url))) { errors.push('Image URLs must be valid HTTP URLs'); codes.push('IMAGE_URLS_INVALID'); }
    else { product.imageUrls = urls; presentTargets.add('imageUrls'); }
  }
  if (nonEmpty(mapped.get('active'))) {
    const active = parseBoolean(mapped.get('active'));
    if (active === null) { errors.push('Active must be a boolean'); codes.push('ACTIVE_INVALID'); }
    else { product.active = active; presentTargets.add('active'); }
  }
  if (nonEmpty(mapped.get('attributes'))) {
    const attributes = parseAttributes(mapped.get('attributes'));
    if (!attributes) { errors.push('Attributes must be a JSON object'); codes.push('ATTRIBUTES_INVALID'); }
    else { product.attributes = attributes; presentTargets.add('attributes'); }
  }

  return errors.length > 0 ? { rowNumber, errors, codes, presentTargets } : { rowNumber, product, errors, codes, presentTargets };
}

function applyExplicitClears(product: PreviewProduct, present: Set<CatalogueTargetField>, mapped: Map<CatalogueTargetField, ParsedCell>, clearFields: Set<CatalogueTargetField>): void {
  for (const target of clearFields) {
    if (nonEmpty(mapped.get(target))) continue;
    present.add(target);
    if (target === 'aliases') product.aliases = [];
    else if (target === 'imageUrls') product.imageUrls = [];
    else if (target === 'attributes') product.attributes = {};
    else if (target === 'description' || target === 'price' || target === 'currency' || target === 'stockQuantity'
      || target === 'category' || target === 'brand' || target === 'color' || target === 'size') product[target] = null;
  }
}

function assignText(product: PreviewProduct, present: Set<CatalogueTargetField>, mapped: Map<CatalogueTargetField, ParsedCell>, target: 'description' | 'category' | 'brand' | 'color' | 'size'): void {
  const value = textValue(mapped.get(target));
  if (value !== undefined) { product[target] = value; present.add(target); }
}

function textValue(value: ParsedCell | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  return text || undefined;
}

function nonEmpty(value: ParsedCell | undefined): boolean {
  return textValue(value) !== undefined;
}

function parseLocaleNumber(value: ParsedCell | undefined): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const text = textValue(value);
  if (!text) return null;
  let normalized = text.replace(/[\s\u00a0]/g, '');
  const comma = normalized.lastIndexOf(',');
  const dot = normalized.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? ',' : '.';
    normalized = normalized.replace(decimal === ',' ? /\./g : /,/g, '').replace(decimal, '.');
  } else if (comma >= 0) {
    normalized = normalized.replace(',', '.');
  }
  if (!/^-?(?:\d+|\d*\.\d+)$/.test(normalized)) return null;
  const result = Number(normalized);
  return Number.isFinite(result) ? result : null;
}

function splitList(value: ParsedCell | undefined): string[] {
  const text = textValue(value);
  if (!text) return [];
  return [...new Set(text.split(/[;,|\n]/).map((item) => item.trim()).filter(Boolean))];
}

function parseBoolean(value: ParsedCell | undefined): boolean | null {
  if (typeof value === 'boolean') return value;
  const normalized = textValue(value)?.toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return null;
}

function parseAttributes(value: ParsedCell | undefined): Record<string, unknown> | null {
  const text = textValue(value);
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseTableSnapshot(buffer: Buffer, contentType: string): ParsedTable {
  if (contentType !== 'application/vnd.autosale.catalogue-table+json' || buffer.length > MAX_TABLE_SNAPSHOT_BYTES) {
    throw new Error('Invalid catalogue table snapshot');
  }
  const parsed = JSON.parse(buffer.toString('utf8')) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid catalogue table snapshot');
  const candidate = parsed as { headers?: unknown; rows?: unknown; sourceRowNumbers?: unknown };
  if (!Array.isArray(candidate.headers) || candidate.headers.length === 0 || candidate.headers.length > 500
    || candidate.headers.some((header) => typeof header !== 'string') || !Array.isArray(candidate.rows) || candidate.rows.length > 5_000) {
    throw new Error('Invalid catalogue table snapshot');
  }
  const headers = candidate.headers as string[];
  const normalizedHeaders = headers.map((header) => header.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US'));
  if (normalizedHeaders.some((header) => !header) || new Set(normalizedHeaders).size !== normalizedHeaders.length) throw new Error('Invalid catalogue table snapshot');
  const rows = candidate.rows.map((row) => {
    if (!Array.isArray(row) || row.length > headers.length || row.some((cell) => cell !== null && !['string', 'number', 'boolean'].includes(typeof cell))) {
      throw new Error('Invalid catalogue table snapshot');
    }
    return Object.fromEntries(normalizedHeaders.map((header, index) => [header, (row[index] ?? null) as ParsedCell]));
  });
  if (candidate.sourceRowNumbers !== undefined && (!Array.isArray(candidate.sourceRowNumbers)
    || candidate.sourceRowNumbers.length !== rows.length
    || candidate.sourceRowNumbers.some((row) => !Number.isInteger(row) || Number(row) < 1))) {
    throw new Error('Invalid catalogue table snapshot');
  }
  return {
    headers: normalizedHeaders,
    rows,
    fingerprint: googleSheetsStructureFingerprint(headers),
    ...(Array.isArray(candidate.sourceRowNumbers) ? { sourceRowNumbers: candidate.sourceRowNumbers.map(Number) } : {}),
  };
}

function readHeaders(value: Prisma.JsonValue | null): string[] {
  return Array.isArray(value) ? value.filter((header): header is string => typeof header === 'string').slice(0, 500) : [];
}

function readStructurePlan(value: Prisma.JsonValue | null | undefined) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const candidate = (value as { structurePlan?: unknown }).structurePlan;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const plan = candidate as Record<string, unknown>;
  if (plan.version !== 2 || !Number.isInteger(plan.headerStartRow) || !Number.isInteger(plan.headerEndRow)
    || typeof plan.structureConfidence !== 'number' || !Array.isArray(plan.productRowNumbers) || !Array.isArray(plan.skippedRowNumbers)) return null;
  return plan as unknown as { version: 2; headerStartRow: number; headerEndRow: number; structureConfidence: number; productRowNumbers: number[]; skippedRowNumbers: number[] };
}

function readReviewReasons(value: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.flatMap((entry) => entry && typeof entry === 'object' && !Array.isArray(entry) && Array.isArray((entry as { errors?: unknown }).errors)
    ? (entry as { errors: unknown[] }).errors.filter((reason): reason is string => typeof reason === 'string').slice(0, 10)
    : []))];
}

function nextSyncAt(schedule: string | null): Date | null {
  const interval = schedule === 'HOURLY' ? 60 * 60_000 : schedule === 'DAILY' ? 24 * 60 * 60_000 : null;
  return interval === null ? null : new Date(Date.now() + interval);
}

function publicPreview(preview: { rows: InternalPreviewRow[]; totals: CataloguePreview['totals'] }): CataloguePreview {
  return {
    rows: preview.rows.map((row) => row.product
      ? { rowNumber: row.rowNumber, product: row.product, errors: row.errors }
      : { rowNumber: row.rowNumber, errors: row.errors }),
    totals: preview.totals,
  };
}

function mapSummary(run: {
  id: string; sourceId: string; status: CatalogueImportSummary['status']; totalRows: number; validRows: number;
  createdRows: number; updatedRows: number; skippedRows: number; failedRows: number; startedAt: Date | null; completedAt: Date | null;
}): CatalogueImportSummary {
  return {
    id: run.id,
    sourceId: run.sourceId,
    status: run.status,
    totalRows: run.totalRows,
    validRows: run.validRows,
    createdRows: run.createdRows,
    updatedRows: run.updatedRows,
    skippedRows: run.skippedRows,
    failedRows: run.failedRows,
    startedAt: run.startedAt?.toISOString() ?? null,
    completedAt: run.completedAt?.toISOString() ?? null,
  };
}
