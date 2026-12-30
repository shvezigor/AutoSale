'use client';

import { useEffect, useRef, useState } from 'react';

import { CatalogueUploadProgress, MAX_CATALOGUE_UPLOAD_BYTES } from './catalogue-upload';
import { mutatingFetch } from '../auth/csrf-fetch';
import { useI18n } from '../i18n/i18n-provider';
import type { Translator } from '../i18n/translator';
import { ColumnReview, looksLikeProse, suggestColumns, type Column, type Sample } from './catalogue-column-review';
import { LoadingButton } from './loading-button';
import { FieldError } from './form-field';
import { parseValidationFailure } from '../api/validation-errors';

type Session = { membershipRole: 'OWNER' | 'MANAGER' | null };
type UploadResult = { id: string; headers: string[] };
type Analysis = { version: 2; headerRows: number[]; productRows: number; skippedRows: number; confidenceBand: 'HIGH' | 'MEDIUM' | 'LOW'; reviewReasons: string[] };
export type ReviewStatus = { id: string; status: string; headers?: string[]; mapping: { columns: Column[] } | null; mappingFailure: 'MAPPING_UNAVAILABLE' | null; analysis?: Analysis | null; createdRows?: number; updatedRows?: number; skippedRows?: number; failedRows?: number };
type Preview = { rows?: Array<{ rowNumber: number; product?: { name?: string; sku?: string; price?: number; currency?: string; imageUrls?: string[] }; errors?: string[] }>; totals: { created: number; updated: number; skipped: number; failed: number } };

const ACCEPTED_FILE = /\.(csv|xlsx)$/i;

export function CatalogueImportWizard({ session, reviewRuns = [], initialReview, switchTab, onResult }: { switchTab?: (() => void) | undefined; onResult?: (result: ReviewStatus) => void; session: Session; reviewRuns?: Array<{ id: string; sourceName: string; headers: string[] }>; initialReview?: { id: string; headers: string[] } }) {
  const { t, formatNumber } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [runId, setRunId] = useState<string | null>(initialReview?.id ?? null);
  const [headers, setHeaders] = useState<string[]>(initialReview?.headers ?? []);
  const [columns, setColumns] = useState<Column[]>([]);
  const [step, setStep] = useState(initialReview ? 3 : 1);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mappingGroup = useRef<HTMLDivElement>(null);
  const [importStatus, setImportStatus] = useState<ReviewStatus | null>(null);
  const [statusRetry, setStatusRetry] = useState(0);

  const [manual, setManual] = useState(false);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!runId || step !== 3 || session.membershipRole !== 'OWNER') return;
    let active = true;
    let timer: number | undefined;
    const controller = new AbortController();
    const started = Date.now();
    const poll = async () => {
      try {
        if (Date.now() - started >= 600_000) throw new Error('status unavailable');
        const response = await fetch(`/api/catalogue/imports/${runId}`, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]) });
        if (!response.ok) throw new Error('status unavailable');
        const status = await response.json() as ReviewStatus;
        if (!active) return;
        setImportStatus(status);
        setError(null);
        if (status.status === 'MAPPING_REVIEW' || status.status === 'PREVIEW_READY') {
          const proposed = suggestColumns(status.headers?.length ? status.headers : headers, status.mapping?.columns);
          setColumns(proposed);
          setStep(4);
          return;
        }
        if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(status.status)) { setStep(7); return; }
        timer = window.setTimeout(() => void poll(), 1500);
      } catch {
        if (active) setError(t('catalogueImport.statusUpdateFailed'));
      }
    };
    void poll();
    return () => { active = false; controller.abort(); window.clearTimeout(timer); };
  }, [headers, runId, step, statusRetry, session.membershipRole, t]);

  useEffect(() => {
    if (!runId || step !== 4) return;
    const controller = new AbortController();
    void fetch(`/api/catalogue/imports/${runId}/review-samples`, { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted && Array.isArray(data)) setSamples(data); })
      .catch(() => { /* The column names remain usable without samples. */ });
    return () => controller.abort();
  }, [runId, step]);

  useEffect(() => {
    if (step === 7 && importStatus && ['COMPLETED', 'FAILED', 'CANCELLED'].includes(importStatus.status)) {
      onResult?.(importStatus);
    }
  }, [step, importStatus, onResult]);

  useEffect(() => {
    if (!runId || step !== 7) return;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      try {
        const response = await fetch(`/api/catalogue/imports/${runId}`, { cache: 'no-store' });
        if (!response.ok) throw new Error('status unavailable');
        const status = await response.json() as ReviewStatus;
        if (!active) return;
        setImportStatus(status);
        setError(null);
        if (status.status !== 'COMPLETED' && status.status !== 'FAILED' && status.status !== 'CANCELLED') timer = window.setTimeout(() => void poll(), 1_500);
      } catch {
        if (!active) return;
        setError(t('catalogueImport.statusUpdateFailed'));
      }
    };
    void poll();
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer); };
  }, [runId, statusRetry, step, t]);

  if (session.membershipRole !== 'OWNER') return null;

  useEffect(() => {
    if (fileError && !busy) fileInput.current?.focus();
  }, [fileError, busy]);

  async function upload() {
    if (busy) return;
    if (file && file.size > MAX_CATALOGUE_UPLOAD_BYTES) {
      setFileError(t('catalogueSource.fileTooLarge'));
      fileInput.current?.focus();
      return;
    }
    if (!file?.size || !ACCEPTED_FILE.test(file.name)) {
      setFileError(t('catalogueImport.fileRequired'));
      fileInput.current?.focus();
      return;
    }
    setFileError(null);
    await submit(() => sendFile(file), t('catalogueImport.uploadFailed'));
  }

  async function sendFile(file: File) {
    const body = new FormData();
    body.set('file', file);
    setUploadPercent(0);
    let response: Response;
    try {
      response = await mutatingFetch('/api/catalogue/imports/upload', { method: 'POST', body, onUploadProgress: setUploadPercent });
    } catch (reason) {
      setError(reason instanceof DOMException && reason.name === 'TimeoutError'
        ? t('catalogueSource.uploadTimeout') : t('catalogueImport.uploadFailed'));
      return;
    } finally {
      setUploadPercent(null);
    }
    if (response.status === 413) {
      setFileError(t('catalogueSource.fileTooLarge'));
      fileInput.current?.focus();
      return;
    }
    if (!response.ok) {
      const failure = await parseValidationFailure(response, { file: ['INVALID_FILE'] });
      if (failure?.issues.some((issue) => issue.field === 'file')) { setFileError(t('catalogueImport.fileRequired')); fileInput.current?.focus(); return; }
      setError(t('catalogueImport.uploadFailed')); return;
    }
    const result = await response.json() as UploadResult;
    setRunId(result.id);
    setHeaders(result.headers);
    setStep(3);
  }

  function openReview(run: { id: string; headers: string[] }) {
    setRunId(run.id); setHeaders(run.headers); setColumns([]); setError(null); setStep(3);
  }

  function checkMapping() {
    const values = columns.map((column) => column.target);
    if (!values.includes('name')) { setMappingError(t('catalogueImport.nameMappingRequired')); mappingGroup.current?.focus(); return; }
    if (new Set(values.filter((target) => target !== 'ignore')).size !== values.filter((target) => target !== 'ignore').length) { setMappingError(t('catalogueImport.duplicateMapping')); mappingGroup.current?.focus(); return; }
    setMappingError(null);
    setError(null);
    void submit(createPreview, t('catalogueImport.previewFailed'));
  }

  async function submit(action: () => Promise<void>, failure: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await action(); } catch { setError(failure); } finally { setBusy(false); }
  }

  async function createPreview() {
    if (!runId) return;
    const response = await mutatingFetch(`/api/catalogue/imports/${runId}/mapping`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ columns: columns.map(c => ({ ...c, source: c.source.normalize('NFKC').trim().replace(/\s+/g, ' ') })) }) });
    if (!response.ok) {
      const failure = await parseValidationFailure(response, { mapping: ['INVALID_MAPPING'] });
      if (failure?.issues.some((issue) => issue.field === 'mapping')) { setMappingError(t('validation.invalid')); setStep(4); window.setTimeout(() => mappingGroup.current?.focus(), 0); return; }
      setError(t('catalogueImport.previewFailed')); return;
    }
    setPreview(await response.json() as Preview);
    setStep(6);
  }

  async function confirmImport() {
    if (!runId || !confirmed) return;
    const response = await mutatingFetch(`/api/catalogue/imports/${runId}/confirm`, { method: 'POST' });
    if (!response.ok) { setError(t('catalogueImport.confirmFailed')); return; }
    setImportStatus(await response.json() as ReviewStatus);
    setError(null);
    setStep(7);
  }

  const sourceWarning = !manual && looksLikeProse(columns);
  return <section className="catalogue-import-wizard" aria-label={t('catalogueImport.region')}>
    {error ? <p className="catalogue-import-error" role="alert">{error}</p> : null}
    {step === 1 ? <div className="catalogue-import-panel"><h2>{t('catalogueImport.chooseSource')}</h2><p>{t('catalogueImport.chooseSourceDescription')}</p>{reviewRuns.map((run) => <button key={run.id} type="button" className="secondary-button" onClick={() => openReview(run)}>{t('catalogueImport.reviewSource', { name: run.sourceName })}</button>)}<button type="button" className="secondary-button" onClick={() => setStep(2)}>{t('catalogueImport.chooseFile')}</button></div> : null}
    {step === 2 ? <div className="catalogue-import-panel"><h2>{t('catalogueImport.uploadTitle')}</h2><label>{t('catalogueImport.fileLabel')}<input disabled={uploadPercent !== null} ref={fileInput} id="catalogue-import-file" aria-label={t('catalogueImport.fileLabel')} aria-invalid={fileError ? 'true' : undefined} aria-describedby={fileError ? 'catalogue-import-file-error' : undefined} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { setFileError(null); setFile(event.target.files?.[0] ?? null); }} /><FieldError id="catalogue-import-file-error" message={fileError} /></label><LoadingButton type="button" pending={busy} onClick={() => void upload()}>{t('catalogueImport.upload')}</LoadingButton><CatalogueUploadProgress percent={uploadPercent} /></div> : null}
    {step === 3 && error ? <button type="button" className="secondary-button" onClick={() => {setError(null); setStatusRetry(n => n + 1);}}>{t('catalogueImport.retryStatus')}</button> : step === 3 ? <div className="catalogue-import-panel" aria-live="polite" aria-busy="true"><h2>{analysisStage(t, importStatus?.status)}</h2><p>{t('catalogueImport.analysisDescription')}</p></div> : null}
    {step === 4 && <div className="catalogue-import-panel">
      <h2>{t('review.title')}</h2>
      {!sourceWarning && <p>{t('review.help')}</p>}
      {importStatus?.analysis && importStatus.analysis.confidenceBand !== 'HIGH' && <p>{t('catalogueImport.headerRows', { rows: formatHeaderRows(t, importStatus.analysis.headerRows) })}</p>}
      <div ref={mappingGroup} className="review-body" role="group" aria-label={t('catalogueImport.steps.mapping')} aria-invalid={mappingError ? 'true' : undefined} aria-describedby={mappingError ? 'catalogue-mapping-error' : undefined} tabIndex={-1}>
        <ColumnReview manual={manual} showManual={() => setManual(true)} columns={columns} samples={samples} switchTab={switchTab} disabled={busy}
          change={next => { setColumns(next); setMappingError(null); setError(null); }} />
      </div>
      <FieldError id="catalogue-mapping-error" message={mappingError} />
      {!sourceWarning && <div className="review-actions">
        {columns.some(c => c.target === 'name') && !columns.some(c => c.target === 'sku') && <small>{t('review.autoSku')}</small>}
        <button type="button" className="primary-button" disabled={busy || !columns.length} onClick={checkMapping}>{busy ? t('review.checking') : t('review.preview')}</button>
      </div>}
    </div>}
    {step === 6 && preview ? <div className="catalogue-import-panel"><h2>{t('catalogueImport.previewTitle')}</h2><dl className="catalogue-import-totals"><div><dt>{t('catalogueImport.createdLabel')}</dt><dd>{formatNumber(preview.totals.created)}</dd></div><div><dt>{t('catalogueImport.updatedLabel')}</dt><dd>{formatNumber(preview.totals.updated)}</dd></div><div><dt>{t('catalogueImport.skippedLabel')}</dt><dd>{formatNumber(preview.totals.skipped)}</dd></div><div><dt>{t('catalogueImport.failedLabel')}</dt><dd>{formatNumber(preview.totals.failed)}</dd></div></dl>{preview.rows && <p>{t('catalogueSource.previewPhotos', { count: formatNumber(preview.rows.filter(row => row.product?.imageUrls?.length && !row.errors?.length).length) })}</p>}<ul className="review-products">{preview.rows?.filter(row => row.product?.name && !row.errors?.length).slice(0, 3).map(row => <li key={row.rowNumber}>
        <strong>{row.product?.name}</strong><span>{row.product?.sku}</span>
        {row.product?.price != null && <span>{formatNumber(row.product.price, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {row.product.currency}</span>}
      </li>)}</ul>
      {preview.totals.failed > 0 && <p className="review-warning">{t('review.errors', { rows: preview.rows?.filter(row => row.errors?.length).slice(0, 10).map(row => row.rowNumber).join(', ') || '—' })}</p>}
      <button className="secondary-button" type="button" disabled={busy} onClick={() => { setError(null); setConfirmed(false); setStep(4); }}>{t('review.back')}</button><label className="catalogue-confirmation"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />{t('catalogueImport.confirmReview')}</label><button type="button" className="primary-button" disabled={!confirmed || busy || preview.totals.created + preview.totals.updated === 0} onClick={() => void submit(confirmImport, t('catalogueImport.confirmFailed'))}>{t('catalogueImport.confirm')}</button></div> : null}
    {step === 7 ? <div className="catalogue-import-panel" aria-live="polite">{importStatus?.status === 'COMPLETED' ? <><h2>{t('catalogueImport.completed')}</h2><p>{t('catalogueImport.createdResult', { count: formatNumber(importStatus.createdRows ?? 0) })}</p><p>{t('catalogueImport.updatedResult', { count: formatNumber(importStatus.updatedRows ?? 0) })}</p><a href="/catalogue">{t('catalogueSource.viewProducts')}</a></> : importStatus?.status === 'FAILED' || importStatus?.status === 'CANCELLED' ? <><h2>{t('catalogueImport.failed')}</h2><p>{t('catalogueImport.failedResult', { count: formatNumber(importStatus.failedRows ?? 0) })}</p></> : <><h2>{t('catalogueImport.processing')}</h2><p>{t('catalogueImport.processingDescription')}</p></>}{error ? <button type="button" className="secondary-button" onClick={() => setStatusRetry((value) => value + 1)}>{t('catalogueImport.retryStatus')}</button> : null}</div> : null}
  </section>;
}

function analysisStage(t: Translator, status?: string): string {
  if (status === 'MAPPING') return t('catalogueImport.analysisMapping');
  if (status === 'PREVIEW_READY') return t('catalogueImport.analysisRows');
  if (status === 'PROCESSING') return t('catalogueImport.analysisImporting');
  return t('catalogueImport.analysisReading');
}

function formatHeaderRows(t: Translator, rows: number[]): string {
  if (rows.length === 0) return t('catalogueImport.notDetected');
  return rows.length === 1 ? String(rows[0]) : `${rows[0]}–${rows.at(-1)}`;
}
