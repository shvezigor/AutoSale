import { randomUUID } from 'node:crypto';

import { catalogueStructurePlanSchema, type AmbiguousRowClassification, type CatalogueStructurePlan, type CatalogueTargetField, type RawCatalogueMatrix, type TableStructureProposal } from '@autosale/contracts';
import { assertTenantAcceptingMutations, type AiUsageContext, CatalogueImportLeaseLostError, CatalogueSkuOwnershipError, importCatalogueTable, type CatalogueImportCounts, type PrismaClient, TenantLifecycleFrozenError, withTenantTransaction } from '@autosale/database';
import { GoogleOAuthAccessError, GoogleSheetsReadError, GoogleSheetsTableValidationError, googleSheetReviewTable, googleSheetsStructureFingerprint, type GoogleSheetsAdapter, type GoogleSheetsCell, type ObjectStorage } from '@autosale/integrations';
import { buildCatalogueStructureProfile } from './catalogue-table-profiler.js';
import { applyAmbiguousDecisions, normalizeCatalogueRows, type ClassifiedCatalogueRow } from './catalogue-row-classifier.js';
import { AmbiguousRowProviderError, AmbiguousRowResponseError } from './openai-ambiguous-row-classifier.js';
import { TableStructureProviderError, TableStructureResponseError, type TableStructureSuggestion } from './openai-table-structure-analyzer.js';

type MappingColumn = { source: string; target: CatalogueTargetField };
type TableImporter = { importTable(input: {
  tenantId: string; sourceId: string; headers: string[]; rows: GoogleSheetsCell[][]; mapping: MappingColumn[]; transformSettings: unknown;
  sourceRowNumbers?: number[];
  ownershipPolicy: 'FENCE_CROSS_SOURCE'; lease: { id: string; syncVersion: number; ttlMs: number };
}): Promise<CatalogueImportCounts> };
type CatalogueSyncNotifications = {
  catalogueSyncCompleted(tenantId: string, userId: string | null, counts: { createdRows: number; updatedRows: number }): Promise<void>;
  catalogueSyncFailed(tenantId: string, userId: string | null): Promise<void>;
};
const SOURCE_LEASE_MS = 5 * 60_000;
const SOURCE_HEARTBEAT_MS = 60_000;
const STALE_PROCESSING_MS = 10 * 60_000;
const SNAPSHOT_CONTENT_TYPE = 'application/vnd.autosale.catalogue-table+json';

export class GoogleCatalogueSyncProcessor {
  private readonly importer: TableImporter;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly sheets: Pick<GoogleSheetsAdapter, 'readTable' | 'readMatrix'> | undefined,
    private readonly storage: Pick<ObjectStorage, 'put'>,
    importer?: TableImporter,
    private readonly oauthSheets?: (tenantId: string, connectionId: string) => Promise<Pick<GoogleSheetsAdapter, 'readTable' | 'readMatrix'>>,
    private readonly notifications?: CatalogueSyncNotifications,
    private readonly hybrid?: {
      structureAnalyzer: { analyze(profile: ReturnType<typeof buildCatalogueStructureProfile> & { usageContext: AiUsageContext; assertCanDispatch: () => Promise<void> }): Promise<TableStructureSuggestion> };
      ambiguousRows: { classify(rows: ClassifiedCatalogueRow[], usageContext: AiUsageContext, assertCanDispatch: () => Promise<void>): Promise<AmbiguousRowClassification[]> };
    },
  ) {
    this.importer = importer ?? { importTable: (input) => importCatalogueTable(prisma, input) };
  }

  async process(input: { tenantId: string; sourceId: string; finalAttempt?: boolean }) {
    const source = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueSource.findFirst({
      where: { id: input.sourceId, tenantId: input.tenantId, type: 'GOOGLE_SHEETS' },
      select: { id: true, createdByUserId: true, spreadsheetId: true, sheetName: true, credentialRef: true, syncSchedule: true, syncVersion: true, syncLeaseId: true, syncLeaseExpiresAt: true },
    }));
    if (!source?.spreadsheetId || !source.sheetName) throw new Error('Google catalogue source is unavailable');
    const now = new Date();
    const leaseId = randomUUID();
    const claimed = await withTenantTransaction(this.prisma, input.tenantId, async (transaction) => {
      try {
        await assertTenantAcceptingMutations(transaction, input.tenantId, 'CATALOGUE');
      } catch (error) {
        if (!(error instanceof TenantLifecycleFrozenError)) throw error;
        await transaction.catalogueSource.updateMany({
          where: { id: input.sourceId, tenantId: input.tenantId, type: 'GOOGLE_SHEETS' },
          data: { status: 'PAUSED', lastErrorSummary: error.code, syncLeaseId: null, syncLeaseExpiresAt: null },
        });
        return 'FROZEN' as const;
      }
      return transaction.catalogueSource.updateMany({ where: {
        id: input.sourceId, tenantId: input.tenantId, type: 'GOOGLE_SHEETS', syncVersion: source.syncVersion,
        OR: [{ syncLeaseId: null }, { syncLeaseExpiresAt: { lte: now } }],
      },
      data: { syncLeaseId: leaseId, syncLeaseExpiresAt: new Date(now.getTime() + SOURCE_LEASE_MS), syncVersion: { increment: 1 } },
      });
    });
    if (claimed === 'FROZEN') return { status: 'IGNORED_FROZEN' as const };
    if (claimed.count !== 1) return { status: 'BUSY' as const };
    const syncVersion = source.syncVersion + 1;
    const leaseWhere = { id: input.sourceId, tenantId: input.tenantId, type: 'GOOGLE_SHEETS' as const, syncLeaseId: leaseId, syncVersion };
    const heartbeat = this.startLeaseHeartbeat(leaseWhere);
    const assertCanDispatch = async (): Promise<void> => {
      await heartbeat.assertOwned();
      await withTenantTransaction(this.prisma, input.tenantId, async (tx) => {
        await assertTenantAcceptingMutations(tx, input.tenantId, 'CATALOGUE');
        const now = new Date();
        const owned = await tx.catalogueSource.updateMany({
          where: { ...leaseWhere, syncLeaseExpiresAt: { gt: now } },
          data: { syncLeaseExpiresAt: new Date(now.getTime() + SOURCE_LEASE_MS) },
        });
        if (owned.count !== 1) throw new CatalogueImportLeaseLostError();
      });
    };

    try {
    let table: { headers: string[]; rows: GoogleSheetsCell[][]; revision: string; sourceRowNumbers?: number[] };
    try {
      const sheets = source.credentialRef && this.oauthSheets
        ? await this.oauthSheets(input.tenantId, source.credentialRef)
        : this.sheets;
      if (!sheets) throw new GoogleOAuthAccessError();
      if (this.hybrid) {
        const matrix = await sheets.readMatrix({ spreadsheetId: source.spreadsheetId, sheetName: source.sheetName, maxRows: 5_000 });
        let prepared;
        try {
          prepared = await this.prepareHybridTable(input, matrix, source.createdByUserId, leaseId, assertCanDispatch);
        } catch (error) {
          if (!(error instanceof TableStructureResponseError || error instanceof TableStructureProviderError
            || error instanceof AmbiguousRowProviderError || error instanceof AmbiguousRowResponseError)) throw error;
        }
        if (!prepared?.confident) {
          // Preserve the original columns (including unmapped photos) for owner review.
          // Do not requeue an invalid analysis or import a partial classification.
          table = googleSheetReviewTable(matrix);
          const reviewKey = `catalogue/${input.tenantId}/${input.sourceId}/google/${matrix.revision}-review.json`;
          await heartbeat.assertOwned();
          await this.storage.put({ key: reviewKey, contentType: SNAPSHOT_CONTENT_TYPE, body: Buffer.from(JSON.stringify(table)) });
          await heartbeat.assertOwned();
          return await this.pauseForReview(input, table, reviewKey, googleSheetsStructureFingerprint(table.headers), leaseWhere, 'ANALYSIS_REVIEW');
        }
        table = prepared.table;
      } else {
        table = await sheets.readTable({ spreadsheetId: source.spreadsheetId, sheetName: source.sheetName, maxRows: 5_000 });
      }
    } catch (error) {
      if (error instanceof TenantLifecycleFrozenError) {
        await withTenantTransaction(this.prisma, input.tenantId, (tx) => tx.catalogueSource.updateMany({
          where: { ...leaseWhere, syncLeaseExpiresAt: { gt: new Date() } },
          data: { status: 'PAUSED', lastErrorSummary: error.code, syncLeaseId: null, syncLeaseExpiresAt: null },
        }));
        return { status: 'IGNORED_FROZEN' as const };
      }
      if (error instanceof CatalogueImportLeaseLostError) return { status: 'BUSY' as const };
      if (error instanceof GoogleSheetsTableValidationError) {
        await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueSource.updateMany({ where: leaseWhere, data: {
          status: 'PAUSED', lastErrorSummary: `TABLE_${error.code}`, syncLeaseId: null, syncLeaseExpiresAt: null,
        } }));
        await this.notifyFailed(input.tenantId, source.createdByUserId);
        return { status: 'FAILED' as const, reason: 'TABLE_VALIDATION' as const, validationCode: error.code };
      }
      const failure = error instanceof GoogleSheetsReadError
        ? error
        : error instanceof GoogleOAuthAccessError
          ? new GoogleSheetsReadError('AUTHORIZATION', false)
          : new GoogleSheetsReadError('RETRYABLE', true);
      if (failure.retryable && input.finalAttempt === false) {
        await this.releaseLease(leaseWhere, source.syncSchedule);
        throw failure;
      }
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueSource.updateMany({ where: leaseWhere, data: {
        status: failure.code === 'AUTHORIZATION' ? 'DISCONNECTED' : 'ERROR', lastErrorSummary: failure.code,
        syncLeaseId: null, syncLeaseExpiresAt: null,
      } }));
      await this.notifyFailed(input.tenantId, source.createdByUserId);
      throw failure;
    }

    const fingerprint = googleSheetsStructureFingerprint(table.headers);
    const mapping = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueMapping.findFirst({
      where: { tenantId: input.tenantId, sourceId: input.sourceId, confirmedAt: { not: null } }, orderBy: { version: 'desc' },
      select: { id: true, version: true, sourceFingerprint: true, columns: true, transformSettings: true },
    }));
    const columns = readMapping(mapping?.columns);
    const snapshotObjectKey = `catalogue/${input.tenantId}/${input.sourceId}/google/${table.revision}.json`;
    try {
      await this.storage.put({ key: snapshotObjectKey, contentType: SNAPSHOT_CONTENT_TYPE, body: Buffer.from(JSON.stringify({ headers: table.headers, rows: table.rows, sourceRowNumbers: table.sourceRowNumbers })) });
    } catch {
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueSource.updateMany({ where: leaseWhere, data: {
        status: 'ERROR', lastErrorSummary: 'SNAPSHOT_WRITE_FAILED', syncLeaseId: null, syncLeaseExpiresAt: null,
      } }));
      await this.notifyFailed(input.tenantId, source.createdByUserId);
      throw new Error('Catalogue snapshot could not be stored');
    }

    if (!mapping || mapping.sourceFingerprint !== fingerprint) {
      return this.pauseForReview(input, table, snapshotObjectKey, fingerprint, leaseWhere, 'STRUCTURE_CHANGED');
    }
    if (!hasRequiredMapping(columns, table.headers)) {
      return this.pauseForReview(input, table, snapshotObjectKey, fingerprint, leaseWhere, 'MISSING_REQUIRED_COLUMNS');
    }

    const idempotencyKey = `google:${input.sourceId}:${table.revision}:mapping:${mapping.version}`;
    const existing = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.findUnique({
      where: { tenantId_idempotencyKey: { tenantId: input.tenantId, idempotencyKey } },
      select: { id: true, status: true, mappingId: true, startedAt: true, failedRows: true },
    }));
    const completedSourceWasCleared = existing?.status === 'COMPLETED' && existing.failedRows === 0
      ? await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.product.count({ where: { tenantId: input.tenantId, sourceId: input.sourceId } })) === 0
      : false;
    if (existing?.status === 'COMPLETED' && existing.failedRows === 0 && !completedSourceWasCleared) {
      await this.releaseLease(leaseWhere, source.syncSchedule, 'ACTIVE');
      return { status: 'NOOP' as const, revision: table.revision, runId: existing.id };
    }
    if (existing?.status === 'MAPPING_REVIEW') {
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: { id: existing.id, tenantId: input.tenantId, status: 'MAPPING_REVIEW' },
        data: { sourceSyncVersion: syncVersion, snapshotObjectKey, sourceHeaders: table.headers, totalRows: table.rows.length },
      }));
      await this.releaseLease(leaseWhere, source.syncSchedule, 'PAUSED');
      return { status: 'MAPPING_REVIEW' as const, revision: table.revision, runId: existing.id };
    }
    if (existing?.status === 'PREVIEW_READY') {
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: { id: existing.id, tenantId: input.tenantId, status: 'PREVIEW_READY' },
        data: { sourceSyncVersion: syncVersion, snapshotObjectKey, sourceHeaders: table.headers, totalRows: table.rows.length },
      }));
      await this.releaseLease(leaseWhere, source.syncSchedule, 'PAUSED');
      return { status: 'PREVIEW_READY' as const, revision: table.revision, runId: existing.id };
    }
    if (existing?.status === 'PROCESSING' && existing.startedAt && existing.startedAt.getTime() > now.getTime() - STALE_PROCESSING_MS) {
      await this.releaseLease(leaseWhere, source.syncSchedule);
      return { status: 'PROCESSING' as const, revision: table.revision, runId: existing.id };
    }

    let runId: string;
    if (existing && (existing.status === 'FAILED' || existing.status === 'PROCESSING' || (existing.status === 'COMPLETED' && (existing.failedRows > 0 || completedSourceWasCleared)))) {
      const recovered = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: { id: existing.id, tenantId: input.tenantId, status: existing.status },
        data: {
          status: 'PROCESSING', mappingId: mapping.id, snapshotObjectKey, sourceHeaders: table.headers,
          sourceSyncVersion: syncVersion, startedAt: now, completedAt: null, rowErrors: [],
        },
      }));
      if (recovered.count !== 1) { await this.releaseLease(leaseWhere, source.syncSchedule); return { status: 'BUSY' as const }; }
      runId = existing.id;
    } else {
      const run = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.create({ data: {
        tenantId: input.tenantId, sourceId: input.sourceId, mappingId: mapping.id, status: 'PROCESSING', idempotencyKey,
        sourceRevision: table.revision, sourceHeaders: table.headers, snapshotObjectKey, sourceSyncVersion: syncVersion,
        totalRows: table.rows.length, startedAt: now,
      } }));
      runId = run.id;
    }

    try {
      await heartbeat.assertOwned();
      const result = await this.importer.importTable({
        tenantId: input.tenantId, sourceId: input.sourceId, headers: table.headers, rows: table.rows,
        ...(table.sourceRowNumbers ? { sourceRowNumbers: table.sourceRowNumbers } : {}),
        mapping: columns, transformSettings: mapping.transformSettings, ownershipPolicy: 'FENCE_CROSS_SOURCE',
        lease: { id: leaseId, syncVersion, ttlMs: SOURCE_LEASE_MS },
      });
      await heartbeat.assertOwned();
      await withTenantTransaction(this.prisma, input.tenantId, async (tx) => {
        const completedAt = new Date();
        const activated = await tx.catalogueSource.updateMany({ where: {
          ...leaseWhere, syncLeaseExpiresAt: { gt: completedAt },
        }, data: {
          status: 'ACTIVE', headerFingerprint: fingerprint, lastSyncedAt: completedAt, nextSyncAt: nextSyncAt(source.syncSchedule),
          lastErrorSummary: null, syncLeaseId: null, syncLeaseExpiresAt: null,
        } });
        if (activated.count !== 1) throw new CatalogueImportLeaseLostError();
        const completed = await tx.catalogueImportRun.updateMany({
          where: { id: runId, tenantId: input.tenantId, status: 'PROCESSING', sourceSyncVersion: syncVersion },
          data: { status: 'COMPLETED', ...result, rowErrors: result.rowErrors, completedAt },
        });
        if (completed.count !== 1) throw new CatalogueImportLeaseLostError();
      });
      await this.notifyCompleted(input.tenantId, source.createdByUserId, result);
      return { status: 'COMPLETED' as const, revision: table.revision, runId, ...result };
    } catch (error) {
      const collision = error instanceof CatalogueSkuOwnershipError;
      const leaseLost = error instanceof CatalogueImportLeaseLostError;
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: { id: runId, tenantId: input.tenantId, status: 'PROCESSING', sourceSyncVersion: syncVersion },
        data: {
          status: 'FAILED', rowErrors: [{ errors: [collision ? 'SKU_COLLISION' : leaseLost ? 'LEASE_LOST' : 'IMPORT_FAILED'] }], completedAt: new Date(),
          ...(collision ? { failedRows: table.rows.length } : {}),
        },
      }));
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueSource.updateMany({ where: leaseWhere, data: {
        status: collision ? 'PAUSED' : 'ERROR', lastErrorSummary: collision ? 'SKU_COLLISION' : leaseLost ? 'LEASE_LOST' : 'IMPORT_FAILED',
        syncLeaseId: null, syncLeaseExpiresAt: null,
      } }));
      await this.notifyFailed(input.tenantId, source.createdByUserId);
      if (collision) return { status: 'FAILED' as const, revision: table.revision, runId, reason: 'SKU_COLLISION' as const };
      throw new Error('Catalogue synchronization failed');
    }
    } finally {
      await heartbeat.stop();
      await this.releaseLease(leaseWhere, source.syncSchedule);
    }
  }

  private async prepareHybridTable(
    input: { tenantId: string; sourceId: string },
    matrix: RawCatalogueMatrix,
    userId: string | null,
    operationId: string,
    assertCanDispatch: () => Promise<void>,
  ): Promise<{ table: { headers: string[]; rows: GoogleSheetsCell[][]; revision: string; sourceRowNumbers: number[] }; confident: boolean }> {
    const existing = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueMapping.findFirst({
      where: {
        tenantId: input.tenantId,
        sourceId: input.sourceId,
        confirmedAt: { not: null },
        transformSettings: { path: ['structurePlan', 'sourceRevision'], equals: matrix.revision },
      },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, sourceFingerprint: true, columns: true, transformSettings: true },
    }));
    const storedPlan = readStructurePlan(existing?.transformSettings);
    let proposal: TableStructureProposal;
    let metadata: TableStructureSuggestion['metadata'] | null = null;
    let reused = false;
    if (storedPlan && structurePlanMatches(matrix, storedPlan, readMapping(existing?.columns))) {
      proposal = proposalFromPlan(storedPlan);
      reused = true;
    } else {
      const suggestion = await this.hybrid!.structureAnalyzer.analyze({ ...buildCatalogueStructureProfile(matrix), assertCanDispatch, usageContext: { tenantId: input.tenantId, operationId, purpose: 'CATALOGUE_STRUCTURE' } });
      proposal = suggestion.proposal;
      metadata = suggestion.metadata;
    }
    const local = normalizeCatalogueRows({ matrix, proposal });
    const decisions = local.ambiguous.length ? await this.hybrid!.ambiguousRows.classify(local.ambiguous, { tenantId: input.tenantId, operationId, purpose: 'CATALOGUE_ROW_CLASSIFICATION' }, assertCanDispatch) : [];
    const normalized = applyAmbiguousDecisions(local, decisions);
    const sourceRowNumbers = normalized.products.map((row) => row.sourceRowNumber);
    const photoColumn = proposal.columns.find(column => column.target === 'imageUrls')?.index;
    const hasUnmappedDriveLink = matrix.rows.some(row => row.cells.some((cell, index) =>
      index !== photoColumn && typeof cell === 'string' && /^https?:\/\/drive\.google\.com\//i.test(cell.trim())));
    const confident = !hasUnmappedDriveLink && proposal.structureConfidence >= 0.9
      && proposal.columns.filter((column) => column.target !== 'ignore').every((column) => column.confidence >= 0.9)
      && decisions.every((decision) => decision.confidence >= 0.9)
      && sourceRowNumbers.length > 0;
    if (!reused && confident && metadata) {
      const latest = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueMapping.findFirst({
        where: { tenantId: input.tenantId, sourceId: input.sourceId }, orderBy: { version: 'desc' }, select: { version: true },
      }));
      const columns = proposal.columns.filter((column) => column.target !== 'ignore').map((column, index) => ({
        source: normalizeHeader(normalized.headers[index]!), target: column.target, confidence: column.confidence,
      }));
      const structurePlan = {
        version: 2 as const, ...proposal, productRowNumbers: sourceRowNumbers,
        skippedRowNumbers: normalized.skippedRowNumbers, sourceRowNumbers, sourceRevision: matrix.revision,
      };
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueMapping.create({ data: {
        tenantId: input.tenantId, sourceId: input.sourceId, version: (latest?.version ?? 0) + 1,
        sourceFingerprint: googleSheetsStructureFingerprint(normalized.headers), columns,
        transformSettings: { clearEmptyFields: [], structurePlan },
        aiModel: metadata.model, promptVersion: metadata.promptVersion, schemaVersion: metadata.schemaVersion,
        aiLatencyMs: metadata.latencyMs, aiInputTokens: metadata.inputTokens, aiOutputTokens: metadata.outputTokens,
        ownerModified: false, confirmedAt: new Date(), confirmedByUserId: userId,
      } }));
    }
    return {
      table: { headers: normalized.headers, rows: normalized.products.map((row) => row.cells), revision: matrix.revision, sourceRowNumbers },
      confident,
    };
  }

  private async notifyCompleted(tenantId: string, userId: string | null, result: CatalogueImportCounts): Promise<void> {
    try {
      await this.notifications?.catalogueSyncCompleted(tenantId, userId, {
        createdRows: result.createdRows,
        updatedRows: result.updatedRows,
      });
    } catch {
      // Synchronization remains authoritative when notification persistence fails.
    }
  }

  private async notifyFailed(tenantId: string, userId: string | null): Promise<void> {
    try {
      await this.notifications?.catalogueSyncFailed(tenantId, userId);
    } catch {
      // Synchronization remains authoritative when notification persistence fails.
    }
  }

  private startLeaseHeartbeat(leaseWhere: LeaseWhere) {
    let lost = false;
    let renewal = Promise.resolve();
    const renew = () => {
      renewal = renewal.then(async () => {
        const now = new Date();
        const result = await withTenantTransaction(this.prisma, leaseWhere.tenantId, (transaction) => transaction.catalogueSource.updateMany({
          where: { ...leaseWhere, syncLeaseExpiresAt: { gt: now } },
          data: { syncLeaseExpiresAt: new Date(now.getTime() + SOURCE_LEASE_MS) },
        }));
        if (result.count !== 1) lost = true;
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

  private async pauseForReview(
    input: { tenantId: string; sourceId: string }, table: { headers: string[]; rows: unknown[][]; revision: string }, snapshotObjectKey: string,
    fingerprint: string, leaseWhere: LeaseWhere, reason: 'STRUCTURE_CHANGED' | 'MISSING_REQUIRED_COLUMNS' | 'ANALYSIS_REVIEW',
  ) {
    const status = reason === 'ANALYSIS_REVIEW' ? 'MAPPING_REVIEW' : 'UPLOADED';
    const idempotencyKey = `google:${input.sourceId}:${table.revision}:${reason === 'ANALYSIS_REVIEW' ? 'manual' : 'review'}`;
    const existing = await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.findUnique({
      where: { tenantId_idempotencyKey: { tenantId: input.tenantId, idempotencyKey } }, select: { id: true, status: true },
    }));
    const run = existing ?? await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.create({ data: {
      tenantId: input.tenantId, sourceId: input.sourceId, mappingId: null, status, idempotencyKey,
      sourceRevision: table.revision, sourceHeaders: table.headers, snapshotObjectKey, sourceSyncVersion: leaseWhere.syncVersion,
      totalRows: table.rows.length, rowErrors: [{ errors: [reason] }],
    } }));
    if (existing) {
      await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueImportRun.updateMany({
        where: { id: existing.id, tenantId: input.tenantId, status: { in: ['UPLOADED', 'MAPPING_REVIEW'] } },
        data: {
          sourceRevision: table.revision, sourceHeaders: table.headers, snapshotObjectKey, sourceSyncVersion: leaseWhere.syncVersion,
          totalRows: table.rows.length, rowErrors: [{ errors: [reason] }], status, completedAt: null,
        },
      }));
    }
    await withTenantTransaction(this.prisma, input.tenantId, (transaction) => transaction.catalogueSource.updateMany({ where: leaseWhere, data: {
      status: 'PAUSED', headerFingerprint: fingerprint, lastErrorSummary: reason, syncLeaseId: null, syncLeaseExpiresAt: null,
    } }));
    return { status: 'MAPPING_REVIEW' as const, revision: table.revision, runId: run.id, reason };
  }

  private async releaseLease(leaseWhere: LeaseWhere, schedule: string | null, status?: 'ACTIVE' | 'PAUSED') {
    await withTenantTransaction(this.prisma, leaseWhere.tenantId, (transaction) => transaction.catalogueSource.updateMany({ where: leaseWhere, data: {
      ...(status ? { status, lastErrorSummary: null } : {}),
      nextSyncAt: status === 'PAUSED' ? null : nextSyncAt(schedule), syncLeaseId: null, syncLeaseExpiresAt: null,
    } }));
  }
}

type LeaseWhere = { id: string; tenantId: string; type: 'GOOGLE_SHEETS'; syncLeaseId: string; syncVersion: number };
function readMapping(value: unknown): MappingColumn[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => item && typeof item === 'object' && !Array.isArray(item)
    && typeof (item as Record<string, unknown>).source === 'string' && typeof (item as Record<string, unknown>).target === 'string'
    ? [{ source: normalizeHeader((item as Record<string, unknown>).source as string), target: (item as Record<string, unknown>).target as CatalogueTargetField }]
    : []);
}
function readStructurePlan(value: unknown): CatalogueStructurePlan | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const parsed = catalogueStructurePlanSchema.safeParse((value as { structurePlan?: unknown }).structurePlan);
  return parsed.success ? parsed.data : null;
}
function structurePlanMatches(matrix: RawCatalogueMatrix, plan: CatalogueStructurePlan, mapping: MappingColumn[]): boolean {
  try {
    const normalized = normalizeCatalogueRows({ matrix, proposal: proposalFromPlan(plan) });
    const expected = mapping.map((column) => column.source);
    return expected.length > 0
      && normalized.headers.map(normalizeHeader).every((header, index) => header === expected[index]);
  } catch {
    return false;
  }
}
function proposalFromPlan(plan: CatalogueStructurePlan): TableStructureProposal {
  return {
    headerStartRow: plan.headerStartRow,
    headerEndRow: plan.headerEndRow,
    dataStartRow: plan.dataStartRow,
    structureConfidence: plan.structureConfidence,
    columns: plan.columns,
  };
}
function hasRequiredMapping(mapping: MappingColumn[], headers: string[]) { const available = new Set(headers.map(normalizeHeader)); return mapping.some((column) => column.target === 'name' && available.has(column.source)); }
function normalizeHeader(value: string) { return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US'); }
function nextSyncAt(schedule: string | null): Date | null { const interval = schedule === 'HOURLY' ? 60 * 60_000 : schedule === 'DAILY' ? 24 * 60 * 60_000 : null; return interval === null ? null : new Date(Date.now() + interval); }
