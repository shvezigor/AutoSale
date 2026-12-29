import { CatalogueSkuOwnershipError, type CatalogueImportCounts } from '@autosale/database';
import { GoogleSheetsReadError, GoogleSheetsTableValidationError, googleSheetsStructureFingerprint, type ObjectStorage } from '@autosale/integrations';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('@autosale/database', async (importOriginal) => ({
  ...await importOriginal<typeof import('@autosale/database')>(),
  withTenantTransaction: async <T>(prisma: unknown, _tenantId: string, operation: (transaction: unknown) => Promise<T>) => operation(prisma),
}));

import { TableStructureResponseError } from './openai-table-structure-analyzer.js';
import { GoogleCatalogueSyncProcessor } from './google-catalogue-sync.processor.js';

type ProcessorImporter = NonNullable<ConstructorParameters<typeof GoogleCatalogueSyncProcessor>[3]>;
type ProcessorNotifications = NonNullable<ConstructorParameters<typeof GoogleCatalogueSyncProcessor>[5]>;

describe('GoogleCatalogueSyncProcessor', () => {
  const tenantId = '22222222-2222-4222-8222-222222222222';
  const sourceId = '44444444-4444-4444-8444-444444444444';
  const mappingId = '55555555-5555-4555-8555-555555555555';
  const headers = ['SKU', 'Name'];
  const fingerprint = googleSheetsStructureFingerprint(headers);
  const source = { id: sourceId, tenantId, type: 'GOOGLE_SHEETS', spreadsheetId: 'sheet-id', sheetName: 'Products', credentialRef: null, status: 'ACTIVE' };
  const mapping = {
    id: mappingId,
    version: 1,
    sourceFingerprint: fingerprint,
    columns: [{ source: 'sku', target: 'sku' }, { source: 'name', target: 'name' }],
    transformSettings: { clearEmptyFields: [] },
    confirmedAt: new Date('2026-09-01T08:00:00.000Z'),
  };
  let prisma: ReturnType<typeof prismaDouble>;
  let sheets: { readTable: ReturnType<typeof vi.fn> };
  let importer: { importTable: Mock<ProcessorImporter['importTable']> };
  let storage: { put: Mock<ObjectStorage['put']> };
  let notifications: {
    catalogueSyncCompleted: Mock<ProcessorNotifications['catalogueSyncCompleted']>;
    catalogueSyncFailed: Mock<ProcessorNotifications['catalogueSyncFailed']>;
  };

  beforeEach(() => {
    prisma = prismaDouble();
    sheets = { readTable: vi.fn().mockResolvedValue({ headers, rows: [['LUNA-01', 'Luna']], revision: 'revision-1' }) };
    importer = { importTable: vi.fn<ProcessorImporter['importTable']>().mockResolvedValue({ totalRows: 1, validRows: 1, createdRows: 1, updatedRows: 0, skippedRows: 0, failedRows: 0, rowErrors: [] }) };
    storage = { put: vi.fn<ObjectStorage['put']>().mockResolvedValue({ key: 'snapshot', etag: 'etag' }) };
    notifications = {
      catalogueSyncCompleted: vi.fn<ProcessorNotifications['catalogueSyncCompleted']>().mockResolvedValue(undefined),
      catalogueSyncFailed: vi.fn<ProcessorNotifications['catalogueSyncFailed']>().mockResolvedValue(undefined),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not read Google Sheets when tenant ingestion is frozen', async () => {
    Object.assign(prisma, { tenantLifecycleRequest: { findFirst: vi.fn().mockResolvedValue({ id: 'delete-request' }) } });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toEqual({ status: 'IGNORED_FROZEN' });
    expect(sheets.readTable).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PAUSED', lastErrorSummary: 'TENANT_LIFECYCLE_FROZEN' }),
    }));
  });

  it('reuses a confirmed mapping when the normalized structure is unchanged', async () => {
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer, undefined, notifications);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED', revision: 'revision-1' });
    expect(importer.importTable).toHaveBeenCalledWith(expect.objectContaining({
      tenantId, sourceId, headers, rows: [['LUNA-01', 'Luna']], mapping: mapping.columns,
      ownershipPolicy: 'FENCE_CROSS_SOURCE', lease: expect.objectContaining({ syncVersion: 2, ttlMs: 300_000 }),
    }));
    expect(prisma.catalogueImportRun.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      tenantId, sourceId, mappingId, status: 'PROCESSING', idempotencyKey: `google:${sourceId}:revision-1:mapping:1`, sourceRevision: 'revision-1',
    }) });
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE', lastErrorSummary: null }) }));
    expect(notifications.catalogueSyncCompleted).toHaveBeenCalledWith(tenantId, 'owner-user', { createdRows: 1, updatedRows: 0 });
  });

  it('imports Google rows from a two-line header with original source coordinates', async () => {
    const matrix = {
      revision: 'metrdoor-1',
      rows: [
        { rowNumber: 21, cells: [null, null, null, null, null, 'Асортимент', null, 'Ціна (грн)'] },
        { rowNumber: 22, cells: [null, null, null, null, null, '', null, 'Роздріб'] },
        { rowNumber: 24, cells: [null, null, null, null, null, '860х2050 Регіон', null, 2420] },
      ],
    };
    const createdMapping = {
      id: mappingId, version: 1,
      sourceFingerprint: googleSheetsStructureFingerprint(['Асортимент', 'Ціна (грн) / Роздріб']),
      columns: [{ source: 'асортимент', target: 'name' }, { source: 'ціна (грн) / роздріб', target: 'price' }],
      transformSettings: { clearEmptyFields: [] }, confirmedAt: new Date(),
    };
    prisma.catalogueMapping.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValue(createdMapping);
    const structureAnalyzer = { analyze: vi.fn().mockResolvedValue({
      proposal: {
        headerStartRow: 21, headerEndRow: 22, dataStartRow: 24, structureConfidence: 0.98,
        columns: [{ index: 5, label: 'Асортимент', target: 'name', confidence: 0.99 }, { index: 7, label: 'Ціна', target: 'price', confidence: 0.99 }],
      },
      metadata: { responseId: 'r', model: 'm', promptVersion: 'v', schemaVersion: 's', latencyMs: 1, inputTokens: 1, outputTokens: 1 },
    }) };
    const ambiguousRows = { classify: vi.fn().mockResolvedValue([{ rowNumber: 25, kind: 'SKIP', confidence: 0.99 }]) };
    matrix.rows.push({ rowNumber: 25, cells: [null, null, null, null, null, null, null, 99] });
    const hybridSheets = { readMatrix: vi.fn().mockResolvedValue(matrix) };
    const processor = new GoogleCatalogueSyncProcessor(
      prisma as never, hybridSheets as never, storage, importer, undefined, notifications,
      { structureAnalyzer, ambiguousRows },
    );

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });
    const claim = prisma.catalogueSource.updateMany.mock.calls.find(([args]) => args.data.syncLeaseId)?.[0];
    expect(structureAnalyzer.analyze).toHaveBeenCalledWith(expect.objectContaining({
      usageContext: { tenantId, operationId: claim!.data.syncLeaseId, purpose: 'CATALOGUE_STRUCTURE' },
    }));
    expect(ambiguousRows.classify).toHaveBeenCalledWith(expect.any(Array),
      { tenantId, operationId: claim!.data.syncLeaseId, purpose: 'CATALOGUE_ROW_CLASSIFICATION' }, expect.any(Function));

    expect(importer.importTable).toHaveBeenCalledWith(expect.objectContaining({
      headers: ['Асортимент', 'Ціна (грн) / Роздріб'], rows: [['860х2050 Регіон', 2420]], sourceRowNumbers: [24],
    }));
  });

  it('reuses a confirmed structure plan while labels remain valid', async () => {
    const structurePlan = {
      version: 2, headerStartRow: 1, headerEndRow: 1, dataStartRow: 2, structureConfidence: 0.98,
      columns: [{ index: 0, label: 'Name', target: 'name', confidence: 0.99 }, { index: 1, label: 'Price', target: 'price', confidence: 0.99 }],
      productRowNumbers: [2], skippedRowNumbers: [], sourceRowNumbers: [2], sourceRevision: 'new',
    };
    prisma.catalogueMapping.findFirst.mockResolvedValue({
      ...mapping,
      sourceFingerprint: googleSheetsStructureFingerprint(['Name', 'Price']),
      columns: [{ source: 'name', target: 'name' }, { source: 'price', target: 'price' }],
      transformSettings: { structurePlan },
    });
    const structureAnalyzer = { analyze: vi.fn() };
    const processor = new GoogleCatalogueSyncProcessor(
      prisma as never,
      { readMatrix: vi.fn().mockResolvedValue({ revision: 'new', rows: [{ rowNumber: 1, cells: ['Name', 'Price'] }, { rowNumber: 2, cells: ['Luna', 99] }] }) } as never,
      storage, importer, undefined, notifications,
      { structureAnalyzer, ambiguousRows: { classify: vi.fn().mockResolvedValue([]) } },
    );

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });
    expect(structureAnalyzer.analyze).not.toHaveBeenCalled();
    expect(importer.importTable).toHaveBeenCalledWith(expect.objectContaining({ rows: [['Luna', 99]], sourceRowNumbers: [2] }));
  });

  it('selects the confirmed structure plan for the current source revision instead of the newest unrelated plan', async () => {
    const matchingPlan = {
      version: 2, headerStartRow: 21, headerEndRow: 22, dataStartRow: 24, structureConfidence: 0.98,
      columns: [{ index: 0, label: 'Name', target: 'name', confidence: 0.99 }, { index: 1, label: 'Price', target: 'price', confidence: 0.99 }],
      productRowNumbers: [24, 25], skippedRowNumbers: [23], sourceRowNumbers: [24, 25], sourceRevision: 'current-revision',
    };
    const unrelatedNewestPlan = {
      ...matchingPlan, headerStartRow: 1, headerEndRow: 1, dataStartRow: 2,
      productRowNumbers: [2], skippedRowNumbers: [], sourceRowNumbers: [2], sourceRevision: 'other-revision',
    };
    const matchingMapping = {
      ...mapping, version: 6, sourceFingerprint: googleSheetsStructureFingerprint(['Name', 'Price']),
      columns: [{ source: 'name', target: 'name' }, { source: 'price', target: 'price' }],
      transformSettings: { structurePlan: matchingPlan },
    };
    const newestMapping = { ...matchingMapping, version: 7, transformSettings: { structurePlan: unrelatedNewestPlan } };
    prisma.catalogueMapping.findFirst.mockImplementation(async (query: { where?: { transformSettings?: unknown } }) => (
      query.where?.transformSettings ? matchingMapping : newestMapping
    ));
    const matrix = {
      revision: 'current-revision',
      rows: [
        { rowNumber: 1, cells: ['Unrelated', 'Header'] },
        { rowNumber: 2, cells: ['Wrong row', 1] },
        { rowNumber: 21, cells: ['Name', 'Price'] },
        { rowNumber: 22, cells: ['', ''] },
        { rowNumber: 24, cells: ['Luna', 99] },
        { rowNumber: 25, cells: ['Nova', 149] },
      ],
    };
    const structureAnalyzer = { analyze: vi.fn() };
    const processor = new GoogleCatalogueSyncProcessor(
      prisma as never, { readMatrix: vi.fn().mockResolvedValue(matrix) } as never, storage, importer, undefined, notifications,
      { structureAnalyzer, ambiguousRows: { classify: vi.fn().mockResolvedValue([]) } },
    );

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });

    expect(prisma.catalogueMapping.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        transformSettings: { path: ['structurePlan', 'sourceRevision'], equals: 'current-revision' },
      }),
    }));
    expect(structureAnalyzer.analyze).not.toHaveBeenCalled();
    expect(importer.importTable).toHaveBeenCalledWith(expect.objectContaining({
      rows: [['Luna', 99], ['Nova', 149]], sourceRowNumbers: [24, 25],
    }));
  });

  it('does not mutate the catalogue when fresh structure analysis is uncertain', async () => {
    prisma.catalogueMapping.findFirst.mockResolvedValue(null);
    const structureAnalyzer = { analyze: vi.fn().mockResolvedValue({
      proposal: {
        headerStartRow: 1, headerEndRow: 1, dataStartRow: 2, structureConfidence: 0.6,
        columns: [{ index: 0, label: 'Name', target: 'name', confidence: 0.7 }],
      },
      metadata: { responseId: 'r', model: 'm', promptVersion: 'v', schemaVersion: 's', latencyMs: 1, inputTokens: 1, outputTokens: 1 },
    }) };
    const processor = new GoogleCatalogueSyncProcessor(
      prisma as never,
      { readMatrix: vi.fn().mockResolvedValue({ revision: 'uncertain', rows: [{ rowNumber: 1, cells: ['Name'] }, { rowNumber: 2, cells: ['Luna'] }] }) } as never,
      storage, importer, undefined, notifications,
      { structureAnalyzer, ambiguousRows: { classify: vi.fn().mockResolvedValue([{ rowNumber: 2, kind: 'PRODUCT', confidence: 0.7 }]) } },
    );

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'MAPPING_REVIEW' });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PAUSED' }) }));
  });

  it('opens manual review without retries or lost photo columns after invalid structure analysis', async () => {
    const link = 'https://drive.google.com/file/d/EXAMPLE/view';
    const matrix = { revision: 'fictional', rows: [
      { rowNumber: 1, cells: ['Name', 'SKU', 'Price', 'Price', 'Photo'] },
      { rowNumber: 2, cells: ['Demo', 'ABC', 45, 30, link] },
    ] };
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, { readMatrix: vi.fn().mockResolvedValue(matrix) } as never,
      storage, importer, undefined, notifications, {
        structureAnalyzer: { analyze: vi.fn().mockRejectedValue(new TableStructureResponseError()) },
        ambiguousRows: { classify: vi.fn() },
      });
    await expect(processor.process({ tenantId, sourceId, finalAttempt: false })).resolves.toMatchObject({ status: 'MAPPING_REVIEW' });
    expect(prisma.catalogueImportRun.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      status: 'MAPPING_REVIEW', sourceHeaders: ['[A] Name','[B] SKU','[C] Price','[D] Price','[E] Photo'],
    }) });
    expect(JSON.parse(Buffer.from(vi.mocked(storage.put).mock.calls[0]![0].body).toString())).toMatchObject({
      rows: [['Demo','ABC',45,30,link]], sourceRowNumbers: [2],
    });
    expect(importer.importTable).not.toHaveBeenCalled();
  });

  it('resolves tenant OAuth credentials for every synchronization without putting tokens in job data', async () => {
    prisma.catalogueSource.findFirst.mockResolvedValue({
      ...source, credentialRef: 'connection-a', syncVersion: 1, syncSchedule: 'MANUAL', syncLeaseId: null, syncLeaseExpiresAt: null,
    });
    const oauthSheets = vi.fn().mockResolvedValue(sheets);
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, undefined, storage, importer, oauthSheets);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });

    expect(oauthSheets).toHaveBeenCalledWith(tenantId, 'connection-a');
    expect(sheets.readTable).toHaveBeenCalledWith({ spreadsheetId: 'sheet-id', sheetName: 'Products', maxRows: 5_000 });
  });

  it('pauses for mapping review before mutation when the structure changes', async () => {
    sheets.readTable.mockResolvedValue({ headers: ['SKU', 'Product name', 'Price'], rows: [['LUNA-01', 'Luna', 20]], revision: 'revision-2' });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'MAPPING_REVIEW' });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueImportRun.create).toHaveBeenCalledWith({ data: expect.objectContaining({ status: 'UPLOADED', mappingId: null }) });
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'PAUSED', lastErrorSummary: 'STRUCTURE_CHANGED' }) }));
  });

  it('does not import a revision that already completed', async () => {
    prisma.catalogueImportRun.findUnique.mockResolvedValue({ id: 'existing-run', status: 'COMPLETED', failedRows: 0 });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'NOOP', revision: 'revision-1' });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueImportRun.create).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'ACTIVE', syncLeaseId: null }),
    }));
  });

  it('reimports a completed revision after its source products were cleared', async () => {
    prisma.catalogueImportRun.findUnique.mockResolvedValue({
      id: 'existing-run', status: 'COMPLETED', mappingId, startedAt: new Date(), failedRows: 0,
    });
    prisma.product.count.mockResolvedValue(0);
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });

    expect(prisma.product.count).toHaveBeenCalledWith({ where: { tenantId, sourceId } });
    expect(importer.importTable).toHaveBeenCalledOnce();
    expect(prisma.catalogueImportRun.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'existing-run', tenantId, status: 'COMPLETED' },
      data: expect.objectContaining({ status: 'PROCESSING', rowErrors: [] }),
    }));
  });

  it('refreshes and exposes an existing owner preview instead of deadlocking on its idempotency key', async () => {
    prisma.catalogueImportRun.findUnique.mockResolvedValue({ id: 'preview-run', status: 'PREVIEW_READY', sourceSyncVersion: 1 });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'PREVIEW_READY', runId: 'preview-run' });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueImportRun.create).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PAUSED', syncLeaseId: null }),
    }));
    expect(prisma.catalogueImportRun.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'preview-run', tenantId, status: 'PREVIEW_READY' },
      data: expect.objectContaining({ sourceSyncVersion: 2, snapshotObjectKey: expect.any(String) }),
    }));
  });

  it('does not let manual and scheduled jobs concurrently claim the same source version', async () => {
    let claims = 0;
    prisma.catalogueSource.updateMany.mockImplementation(({ data }) => Promise.resolve(data.syncVersion ? { count: ++claims === 1 ? 1 : 0 } : { count: 1 }));
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    const [first, second] = await Promise.all([
      processor.process({ tenantId, sourceId }),
      processor.process({ tenantId, sourceId }),
    ]);

    expect([first.status, second.status]).toEqual(expect.arrayContaining(['COMPLETED', 'BUSY']));
    expect(importer.importTable).toHaveBeenCalledTimes(1);
  });

  it('renews a long import lease so a competing claimant remains fenced after more than five minutes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-01T08:00:00.000Z'));
    const leaseState: { id: string | null; expiresAt: number; version: number } = { id: null, expiresAt: 0, version: 1 };
    prisma.catalogueSource.findFirst.mockImplementation(async () => ({
      ...source, syncVersion: leaseState.version, syncSchedule: 'MANUAL', syncLeaseId: leaseState.id,
      syncLeaseExpiresAt: leaseState.id ? new Date(leaseState.expiresAt) : null,
    }));
    prisma.catalogueSource.updateMany.mockImplementation(async ({ where, data }) => {
      if (data.syncVersion?.increment) {
        if (where.syncVersion !== leaseState.version || (leaseState.id && leaseState.expiresAt > Date.now())) return { count: 0 };
        leaseState.id = data.syncLeaseId;
        leaseState.expiresAt = data.syncLeaseExpiresAt.getTime();
        leaseState.version += 1;
        return { count: 1 };
      }
      if (data.syncLeaseExpiresAt instanceof Date && data.syncLeaseId === undefined) {
        if (where.syncLeaseId !== leaseState.id || where.syncVersion !== leaseState.version || leaseState.expiresAt <= Date.now()) return { count: 0 };
        leaseState.expiresAt = data.syncLeaseExpiresAt.getTime();
        return { count: 1 };
      }
      if (where.syncLeaseId !== leaseState.id || where.syncVersion !== leaseState.version) return { count: 0 };
      if (data.syncLeaseId === null) { leaseState.id = null; leaseState.expiresAt = 0; }
      return { count: 1 };
    });
    let finishImport!: (value: CatalogueImportCounts) => void;
    importer.importTable.mockImplementation(() => importer.importTable.mock.calls.length === 1
      ? new Promise((resolve) => { finishImport = resolve; })
      : Promise.resolve({ totalRows: 1, validRows: 1, createdRows: 1, updatedRows: 0, skippedRows: 0, failedRows: 0, rowErrors: [] }));
    const firstProcessor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);
    const first = firstProcessor.process({ tenantId, sourceId });
    for (let turn = 0; turn < 100 && importer.importTable.mock.calls.length === 0; turn += 1) await Promise.resolve();
    expect(importer.importTable).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    const competitor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);
    await expect(competitor.process({ tenantId, sourceId })).resolves.toEqual({ status: 'BUSY' });

    finishImport({ totalRows: 1, validRows: 1, createdRows: 1, updatedRows: 0, skippedRows: 0, failedRows: 0, rowErrors: [] });
    await expect(first).resolves.toMatchObject({ status: 'COMPLETED' });
  });

  it('retries a failed run and recovers stale processing while a fresh processing run stays in progress', async () => {
    prisma.catalogueImportRun.findUnique
      .mockResolvedValueOnce({ id: 'failed-run', status: 'FAILED', mappingId, startedAt: new Date(Date.now() - 60 * 60_000) })
      .mockResolvedValueOnce({ id: 'stale-run', status: 'PROCESSING', mappingId, startedAt: new Date(Date.now() - 60 * 60_000) })
      .mockResolvedValueOnce({ id: 'fresh-run', status: 'PROCESSING', mappingId, startedAt: new Date() });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });
    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });
    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'PROCESSING' });
    expect(importer.importTable).toHaveBeenCalledTimes(2);
  });

  it('retries a completed revision when some rows previously failed', async () => {
    prisma.catalogueImportRun.findUnique.mockResolvedValue({
      id: 'partial-run', status: 'COMPLETED', mappingId, startedAt: new Date(), failedRows: 9,
    });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'COMPLETED' });
    expect(importer.importTable).toHaveBeenCalledOnce();
    expect(prisma.catalogueImportRun.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'partial-run', tenantId, status: 'COMPLETED' },
      data: expect.objectContaining({ status: 'PROCESSING', rowErrors: [] }),
    }));
  });

  it('includes the confirmed mapping version in idempotency and does not advance lastSyncedAt on a completed no-op', async () => {
    prisma.catalogueMapping.findFirst.mockResolvedValue({ ...mapping, version: 7 });
    prisma.catalogueImportRun.findUnique.mockResolvedValue({ id: 'existing-run', status: 'COMPLETED', mappingId, startedAt: new Date(), failedRows: 0 });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'NOOP' });
    expect(prisma.catalogueImportRun.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: `google:${sourceId}:revision-1:mapping:7` } },
    }));
    expect(prisma.catalogueSource.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.not.objectContaining({ lastSyncedAt: expect.anything() }),
    }));
  });

  it('pauses safely when the confirmed mapping lacks required columns', async () => {
    prisma.catalogueMapping.findFirst.mockResolvedValue({ ...mapping, columns: [{ source: 'sku', target: 'sku' }] });
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'MAPPING_REVIEW' });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ lastErrorSummary: 'MISSING_REQUIRED_COLUMNS' }) }));
  });

  it('keeps the previous catalogue and exposes only a retryable category on Google failure', async () => {
    sheets.readTable.mockRejectedValue(new GoogleSheetsReadError('RATE_LIMIT', true));
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer, undefined, notifications);

    await expect(processor.process({ tenantId, sourceId })).rejects.toMatchObject({ code: 'RATE_LIMIT', retryable: true });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'ERROR', lastErrorSummary: 'RATE_LIMIT' }) }));
    expect(notifications.catalogueSyncFailed).toHaveBeenCalledWith(tenantId, 'owner-user');
  });

  it('does not publish a final source error while BullMQ still has a retry available', async () => {
    sheets.readTable.mockRejectedValue(new GoogleSheetsReadError('RETRYABLE', true));
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer, undefined, notifications);

    await expect(processor.process({ tenantId, sourceId, finalAttempt: false } as never)).rejects.toMatchObject({
      code: 'RETRYABLE', retryable: true,
    });

    expect(prisma.catalogueSource.updateMany).not.toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'ERROR', lastErrorSummary: 'RETRYABLE' }),
    }));
    expect(notifications.catalogueSyncFailed).not.toHaveBeenCalled();
  });

  it('pauses without a provider retry when the downloaded table violates local structure bounds', async () => {
    sheets.readTable.mockRejectedValue(new GoogleSheetsTableValidationError('COLUMN_LIMIT', 'Google Sheets table exceeds 100 columns'));
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({
      status: 'FAILED', reason: 'TABLE_VALIDATION', validationCode: 'COLUMN_LIMIT',
    });
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PAUSED', lastErrorSummary: 'TABLE_COLUMN_LIMIT' }),
    }));
  });

  it('releases its source lease when persisting a review snapshot fails', async () => {
    storage.put.mockRejectedValue(new Error('storage unavailable'));
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).rejects.toThrow('Catalogue snapshot could not be stored');
    expect(importer.importTable).not.toHaveBeenCalled();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'ERROR', lastErrorSummary: 'SNAPSHOT_WRITE_FAILED', syncLeaseId: null, syncLeaseExpiresAt: null }),
    }));
  });

  it('rejects an SKU collision owned by another source before upsert', async () => {
    importer.importTable.mockRejectedValue(new CatalogueSkuOwnershipError());
    const processor = new GoogleCatalogueSyncProcessor(prisma as never, sheets as never, storage, importer);

    await expect(processor.process({ tenantId, sourceId })).resolves.toMatchObject({ status: 'FAILED' });
    expect(importer.importTable).toHaveBeenCalledOnce();
    expect(prisma.catalogueSource.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ lastErrorSummary: 'SKU_COLLISION' }) }));
  });

  function prismaDouble() {
    const delegates = {
      catalogueSource: {
        findFirst: vi.fn().mockResolvedValue({ ...source, createdByUserId: 'owner-user', syncVersion: 1, syncSchedule: 'MANUAL', syncLeaseId: null, syncLeaseExpiresAt: null }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      catalogueMapping: { findFirst: vi.fn().mockResolvedValue(mapping), create: vi.fn().mockResolvedValue({ id: mappingId }) },
      catalogueImportRun: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'run-1', ...data })),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      product: { findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(1) },
    };
    return { ...delegates, $transaction: vi.fn().mockImplementation((work) => work(delegates)) };
  }
});
