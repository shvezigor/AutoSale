'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { CatalogueUploadProgress, MAX_CATALOGUE_UPLOAD_BYTES } from './catalogue-upload';
import { mutatingFetch } from '../auth/csrf-fetch';
import { useI18n } from '../i18n/i18n-provider';
import type { Translator } from '../i18n/translator';
import { localizeApiError } from '../i18n/error-message';
import { useActivity } from './activity-provider';
import { GooglePickerButton, type GooglePickerSelection } from './google-picker-button';
import { CatalogueImportWizard, type ReviewStatus } from './catalogue-import-wizard';
import { LoadingButton } from './loading-button';
import { useToast } from './toast-provider';

export type CatalogueSourceHealth = {
  id: string; type: string; displayName: string; status: string; lastSyncedAt: string | null; lastErrorSummary: string | null; updatedAt: string;
};
export type CatalogueSourceConfiguration = CatalogueSourceHealth & {
  spreadsheetId: string | null; sheetName: string | null; syncSchedule: 'MANUAL' | 'HOURLY' | 'DAILY';
  serviceAccountEmail: string | null; authorizationAction: string;
  pendingReview?: { runId: string; headers: string[] } | null;
  latestRun?: { id: string; status: string; createdRows: number; updatedRows: number; skippedRows: number; failedRows: number } | null;
};

type ImportRun = NonNullable<CatalogueSourceConfiguration['latestRun']>;
const fileDone = (status: string) => ['COMPLETED', 'FAILED', 'CANCELLED', 'MAPPING_REVIEW', 'PREVIEW_READY'].includes(status);

export function CatalogueSourceSettings({
  role,
  sources,
  configurations,
  googleConnected = true,
  autoOpenPicker = false,
  embedded = false,
  onConfigurationChange,
}: {
  role: 'OWNER' | 'MANAGER';
  sources: CatalogueSourceHealth[];
  configurations: CatalogueSourceConfiguration[];
  googleConnected?: boolean;
  autoOpenPicker?: boolean;
  embedded?: boolean;
  onConfigurationChange?: (configuration: CatalogueSourceConfiguration | null) => void;
}) {
  const { t, locale, formatNumber } = useI18n();
  const [current, setCurrent] = useState(configurations[0] ?? null);
  const [displayName, setDisplayName] = useState(current?.displayName ?? t('catalogueSource.defaultName'));
  const [spreadsheet, setSpreadsheet] = useState(current?.spreadsheetId ?? '');
  const [sheetName, setSheetName] = useState(current?.sheetName ?? t('catalogueSource.defaultSheet'));
  const [schedule, setSchedule] = useState<'MANUAL' | 'HOURLY' | 'DAILY'>(current?.syncSchedule ?? 'MANUAL');
  const [fileIssue, setFileIssue] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileRun, setFileRun] = useState<ImportRun | null>(null);
  const [tracking, setTracking] = useState<{ id: string; updatedAt?: string; started: number; file?: boolean } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tabs, setTabs] = useState<Array<{ sheetId: number; title: string }>>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const activity = useActivity();
  const toast = useToast();

  useEffect(() => { onConfigurationChange?.(current); }, [current, onConfigurationChange]);

  useEffect(() => {
    if (!tracking) return;
    const { id, updatedAt, started, file } = tracking;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const deadline = setTimeout(() => {
      controller.abort();
      clearTimeout(timer);
      setTracking(null);
      setMessage(t('catalogueSource.takingLong'));
    }, Math.max(0, started + 10 * 60_000 - Date.now()));

    async function poll() {
      const request = new AbortController();
      const cancel = () => request.abort();
      controller.signal.addEventListener('abort', cancel, { once: true });
      const timeout = setTimeout(cancel, 15_000);
      try {
        const response = await fetch(file ? `/api/catalogue/imports/${id}` : `/api/catalogue/sources/${id}`, { cache: 'no-store', signal: request.signal });
        if (!response.ok) throw new Error(t('catalogueSource.pollFailed'));
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (file) {
          const run = result as ImportRun;
          if (run.id !== id) throw new Error('Unexpected import');
          failures = 0;
          setFileRun(run);
          if (fileDone(run.status)) {
            if (needsReview(run.status)) setReviewId(run.id);
            setTracking(null);
            return;
          }
          timer = setTimeout(() => void poll(), 2000);
          return;
        }
        const next = result as CatalogueSourceConfiguration;
        failures = 0;
        // The worker keeps PENDING between retries. ERROR is the final attempt,
        // even if the underlying cause was RETRYABLE or RATE_LIMIT.
        if (next.updatedAt !== updatedAt && next.status !== 'PENDING') {
          setCurrent(next);
          const run = next.latestRun;
          const review = isReview(next);
          const failed = !review && (next.lastErrorSummary || run?.status === 'FAILED' || next.status === 'ERROR');
          if (review || failed || run?.status === 'COMPLETED') {
            setTracking(null);
            setMessage(null);
            if (review && run) { setReviewId(run.id); return; }
            toast.show(failed
              ? { type: 'error', title: t('catalogueSource.loadFailedTitle'), message: t('catalogueSource.loadFailedHint') }
              : { type: 'success', title: t('catalogueSource.loadedTitle'), message: t('catalogueSource.loadedSummary', { created: formatNumber(run!.createdRows), updated: formatNumber(run!.updatedRows) }) });
            return;
          }
        }
      } catch {
        if (controller.signal.aborted) return;
        if (++failures >= 3) {
          setTracking(null);
          setMessage(null);
          setError(t('catalogueSource.pollFailed'));
          return;
        }
      } finally {
        clearTimeout(timeout);
        controller.signal.removeEventListener('abort', cancel);
      }
      timer = setTimeout(() => void poll(), 2000);
    }
    timer = setTimeout(() => void poll(), 2000);
    return () => { controller.abort(); clearTimeout(timer); clearTimeout(deadline); };
  }, [formatNumber, t, tracking, toast]);

  const finishReview = useCallback((result: ReviewStatus) => {
    const run = { id: result.id, status: result.status, createdRows: result.createdRows ?? 0, updatedRows: result.updatedRows ?? 0,
      skippedRows: result.skippedRows ?? 0, failedRows: result.failedRows ?? 0 };
    setFileRun(previous => previous?.id === run.id ? run : previous);
    setCurrent(previous => previous?.latestRun?.id === run.id ? { ...previous, latestRun: run, pendingReview: null,
      lastErrorSummary: null, status: run.status === 'COMPLETED' ? 'ACTIVE' : previous.status } : previous);
  }, []);

  if (role === 'MANAGER') return <HealthList sources={sources} />;

  function select(configuration: CatalogueSourceConfiguration | null) {
    setCurrent(configuration);
    setDisplayName(configuration?.displayName ?? t('catalogueSource.defaultName'));
    setSpreadsheet(configuration?.spreadsheetId ?? '');
    setSheetName(configuration?.sheetName ?? t('catalogueSource.defaultSheet'));
    setSchedule(configuration?.syncSchedule ?? 'MANUAL');
    setTabs([]);
    setMessage(null); setError(null);
  }

  async function mutate(path: string, init: RequestInit, success: string) {
    setPending(true); setMessage(null); setError(null); setFileIssue(null);
    try {
      const response = await activity.run(success, () => mutatingFetch(path, init));
      const body = await response.json().catch(() => ({})) as CatalogueSourceConfiguration & { message?: string; code?: string };
      if (!response.ok) throw body;
      if (init.method === 'DELETE') toast.show({ type: 'success', title: success });
      return body;
    } catch (reason) {
      const text = localizeApiError(reason, t); setError(text); toast.show({ type: 'error', title: t('catalogueSource.operationFailed'), message: text });
      return null;
    } finally {
      setPending(false);
    }
  }

  async function save() {
    setFileRun(null);
    const body = JSON.stringify({ displayName, spreadsheet, sheetName, syncSchedule: schedule });
    const result = await mutate(current ? `/api/catalogue/sources/${current.id}` : '/api/catalogue/sources', {
      method: current ? 'PATCH' : 'POST', headers: { 'content-type': 'application/json' }, body,
    }, t('catalogueSource.sourceSaved'));
    if (result) {
      setCurrent(result);
      const queued = await mutate(`/api/catalogue/sources/${result.id}/sync`, { method: 'POST' }, t('catalogueSource.sourceConnected'));
      if (queued) { setMessage(null); setTracking({ id: result.id, updatedAt: result.updatedAt, started: Date.now() }); }
    }
  }

  async function selectSpreadsheet(selection: GooglePickerSelection) {
    setFileRun(null); setPending(true); setMessage(null); setError(null); setFileIssue(null); setTabs([]);
    try {
      const response = await activity.run(t('catalogueSource.checkingSheet'), () => fetch(`/api/integrations/google/files/${encodeURIComponent(selection.fileId)}/tabs`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) }));
      const body = await response.json() as { spreadsheetId?: string; tabs?: Array<{ sheetId: number; title: string }>; message?: string; code?: string };
      if (!response.ok || body.spreadsheetId !== selection.fileId || !body.tabs?.length) throw body;
      setSpreadsheet(body.spreadsheetId);
      setTabs(body.tabs);
      setSheetName(body.tabs.length === 1 ? body.tabs[0]!.title : '');
      setDisplayName(selection.name);
      setMessage(body.tabs.length === 1 ? t('catalogueSource.sheetRecognized') : t('catalogueSource.chooseProductTab'));
    } catch (reason) { const text = localizeApiError(reason, t); setError(text); toast.show({ type: 'error', title: t('catalogueSource.sheetCheckFailed'), message: text }); }
    finally { setPending(false); }
  }

  async function uploadFile(file: File | undefined) {
    if (!file) return;
    setFileRun(null);
    if (file.size > MAX_CATALOGUE_UPLOAD_BYTES || !file.size || !/\.(xlsx|csv)$/i.test(file.name)) {
      setError(null);
      setFileIssue(file.size > MAX_CATALOGUE_UPLOAD_BYTES ? t('catalogueSource.fileTooLarge') : t('catalogueSource.fileLimit')); setMessage(null);
      if (fileInput.current) fileInput.current.value = '';
      return;
    }
    setPending(true); setMessage(null); setError(null); setFileIssue(null);
    try {
      const form = new FormData();
      form.set('file', file);
      setUploadPercent(0);
      const response = await mutatingFetch('/api/catalogue/imports/upload', { method: 'POST', body: form, onUploadProgress: setUploadPercent });
      if (response.status === 413) { setFileIssue(t('catalogueSource.fileTooLarge')); return; }
      const body = await response.json() as ImportRun & { message?: string; code?: string };
      if (!response.ok) throw body;
      if (body.id) {
        setFileName(file.name);
        setFileRun(body);
        if (needsReview(body.status)) setReviewId(body.id);
        if (!fileDone(body.status)) setTracking({ id: body.id, file: true, started: Date.now() });
        return;
      }
      const success = body.status === 'COMPLETED' ? t('catalogueSource.uploadComplete') : t('catalogueSource.fileAccepted'); setMessage(success); toast.show({ type: 'success', title: t('catalogueSource.catalogueQueued'), message: success });
    } catch (reason) {
      const text = reason instanceof DOMException && reason.name === 'TimeoutError'
        ? t('catalogueSource.uploadTimeout') : localizeApiError(reason, t);
      setError(text);
      toast.show({ type: 'error', title: t('catalogueSource.fileUploadFailed'), message: text });
    }
    finally { setUploadPercent(null); setPending(false); if (fileInput.current) fileInput.current.value = ''; }
  }

  async function remove() {
    if (!current) return;
    setFileRun(null);
    const result = await mutate(`/api/catalogue/sources/${current.id}`, { method: 'DELETE' }, t('catalogueSource.sourceRemoved'));
    if (result) select(null);
  }

  const template = locale === 'en' ? 'Sales-AITO-catalogue-en.xlsx' : 'Sales-AITO-catalogue.xlsx';
  const reviewing = !fileRun && current && current.spreadsheetId === spreadsheet && current.sheetName === sheetName && isReview(current);
  return <section className={`catalogue-source-settings data-task-card ${embedded ? 'is-embedded' : ''}`} {...(embedded ? { 'aria-label': t('catalogueSource.title') } : { 'aria-labelledby': 'catalogue-source-title' })}>
    {!embedded && <div className="catalogue-source-heading"><div><h2 id="catalogue-source-title">{t('catalogueSource.title')}</h2><p>{t('catalogueSource.description')}</p></div>{current && <span className={`catalogue-status ${current.status === 'ACTIVE' ? 'is-active' : ''}`}>{statusLabel(t, current.status)}</span>}</div>}
    {!googleConnected && <p className="settings-step-notice">{t('catalogueSource.googleAccess')}</p>}
    <div className="data-source-actions"><GooglePickerButton label={t('catalogueSource.chooseGoogle')} connected={googleConnected} intent="catalogue" autoOpen={autoOpenPicker} disabled={pending || Boolean(tracking)} onSelected={(selection) => void selectSpreadsheet(selection)} /><span>{t('catalogueSource.or')}</span><button className="secondary-button settings-control settings-control-secondary" disabled={pending || Boolean(tracking)} type="button" aria-describedby={fileIssue ? 'catalogue-file-issue' : undefined} onClick={() => fileInput.current?.click()}>{t('catalogueSource.uploadFile')}</button><input ref={fileInput} aria-hidden="true" tabIndex={-1} className="sr-only" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void uploadFile(event.target.files?.[0])} /></div>
    {fileIssue && <div id="catalogue-file-issue" className="data-import-result is-error" role="alert"><strong>{fileIssue}</strong></div>}
    <CatalogueUploadProgress percent={uploadPercent} />
    <div className="catalogue-template">
      <a href={`/templates/${template}`} download={template}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
        </svg>
        {t('catalogueSource.downloadTemplate')}
      </a>
      <p>{t('catalogueSource.templateHelp')}</p>
      <p>{t('catalogueSource.templateExample')}</p>
    </div>
    {spreadsheet && !fileRun && <div className="data-selection-summary"><span>{t('catalogueSource.productSource')}</span><strong><span>{displayName}</span>{sheetName && tabs.length < 2 ? ' · ' + sheetName : ''}</strong>
      {tabs.length < 2 && googleConnected && <button type="button" className="secondary-button" disabled={pending || Boolean(tracking)} onClick={() => void selectSpreadsheet({ fileId: spreadsheet, name: displayName })}>{t('review.switchTab')}</button>}</div>}
    {!fileRun && tabs.length > 1 && <label className="data-tab-choice"><span>{t('catalogueSource.productTab')}</span><select aria-label={t('catalogueSource.googleTab')} value={sheetName} disabled={Boolean(tracking) || pending} onChange={(event) => {setSheetName(event.target.value); setMessage(null);}}><option value="" disabled>{t('review.pickSheet')}</option>{tabs.map((tab) => <option key={tab.sheetId} value={tab.title}>{tab.title}</option>)}</select></label>}
    <small className="catalogue-upload-help">{t('catalogueSource.fileLimit')}</small>
    {fileRun && <div className="data-import-status-slot" aria-live="polite">{tracking?.file ? <div className="data-import-result is-working" role="status"><strong>{t('catalogueSource.fileChecking')}</strong><span>{t('catalogueSource.resultAutomatic')}</span></div> : fileDone(fileRun.status) ? <ImportRunState open={setReviewId} run={fileRun} /> : null}</div>}
    {spreadsheet && !fileRun && <div className="data-import-status-slot">{tracking && !tracking.file ? <div className="data-import-result is-working" role="status" aria-busy="true"><strong>{sourceAnalysisStage(t, current?.latestRun?.status)}</strong><span>{t('catalogueSource.resultAutomatic')}</span></div> : current?.spreadsheetId === spreadsheet && current.sheetName === sheetName ? <SourceResult open={setReviewId} source={current} /> : null}</div>}
    <div className="catalogue-source-actions">
      {spreadsheet && !fileRun && !reviewing && <LoadingButton className="settings-control settings-control-primary" pending={pending} pendingLabel={t('catalogueSource.loading')} disabled={Boolean(tracking) || !displayName.trim() || !sheetName.trim()} onClick={() => void save()} type="button">{t('catalogueSource.uploadProducts')}</LoadingButton>}
      {current && !fileRun && <LoadingButton className="text-button settings-control settings-control-secondary" pending={pending} disabled={Boolean(tracking)} pendingLabel={t('catalogueSource.replacing')} onClick={() => void remove()} type="button">{t('catalogueSource.replaceSource')}</LoadingButton>}
    </div>
    {reviewId && <ReviewDialog key={reviewId} id={reviewId} sourceName={fileRun ? fileName : displayName + ' · ' + sheetName}
      close={() => setReviewId(null)} onResult={finishReview}
      switchTab={!fileRun && spreadsheet && googleConnected ? () => {
        setReviewId(null);
        void selectSpreadsheet({ fileId: spreadsheet, name: displayName });
      } : undefined} />}
    {message && <p className="save-success">{message}</p>}{error && <p className="save-error" role="alert">{error}</p>}
  </section>;
}

function ReviewDialog({ id, sourceName, close, onResult, switchTab }: {
  id: string; sourceName: string; close: () => void; onResult: (result: ReviewStatus) => void; switchTab?: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) {
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, []);
  return <dialog ref={ref} className="review-dialog" aria-labelledby="review-dialog-title" onClose={close}>
    <header><strong id="review-dialog-title">{t('catalogueImport.region')} · {sourceName}</strong>
      <button type="button" className="secondary-button" onClick={() => ref.current?.close ? ref.current.close() : close()}>{t('review.close')}</button>
    </header>
    <CatalogueImportWizard session={{ membershipRole: 'OWNER' }} initialReview={{ id, headers: [] }} onResult={onResult} switchTab={switchTab} />
  </dialog>;
}

function needsReview(status?: string) {
  return status === 'MAPPING_REVIEW' || status === 'PREVIEW_READY';
}

function isReview(source: CatalogueSourceConfiguration) {
  return needsReview(source.latestRun?.status)
    && (!source.lastErrorSummary || ['ANALYSIS_REVIEW', 'STRUCTURE_CHANGED', 'MISSING_REQUIRED_COLUMNS'].includes(source.lastErrorSummary));
}

function SourceResult({ source, open }: { open: (id: string) => void; source: CatalogueSourceConfiguration }) {
  const { t } = useI18n();
  if (isReview(source) && source.latestRun) return <ImportRunState open={open} run={source.latestRun} />;
  if (source.lastErrorSummary) return <SourceErrorState code={source.lastErrorSummary} />;
  if (source.status === 'PENDING') return <div role="status" className="data-import-result is-working">{t('catalogueSource.processingActivity')}</div>;
  return source.latestRun ? <ImportRunState open={open} run={source.latestRun} /> : null;
}

function SourceErrorState({ code }: { code: string }) {
  const { t } = useI18n();
  if (code === 'RETRYABLE' || code === 'RATE_LIMIT') return <div className="data-import-result is-error" role="alert"><strong>{t('catalogueSource.loadFailedTitle')}</strong><span>{t('catalogueSource.retryHint')}</span></div>;
  if (code === 'TABLE_HEADER_INVALID') return <div className="data-import-result is-error" role="alert"><strong>{t('catalogueSource.emptySheetTitle')}</strong><span>{t('catalogueSource.emptySheetHint')}</span></div>;
  if (code === 'TABLE_CELL_LIMIT') return <div className="data-import-result is-error" role="alert"><strong>{t('catalogueSource.cellLimitTitle')}</strong><span>{t('catalogueSource.cellLimitHint')}</span></div>;
  if (code === 'TABLE_COLUMN_LIMIT') return <div className="data-import-result is-error" role="alert"><strong>{t('catalogueSource.columnLimitTitle')}</strong><span>{t('catalogueSource.columnLimitHint')}</span></div>;
  return <div className="data-import-result is-error" role="alert"><strong>{t('catalogueSource.genericSourceError')}</strong><span>{t('catalogueSource.genericSourceErrorHint')}</span></div>;
}

function ImportRunState({ run, open }: { open: (id: string) => void; run: NonNullable<CatalogueSourceConfiguration['latestRun']> }) {
  const { t, formatNumber } = useI18n();
  if (run.status === 'COMPLETED') return <div className="data-import-result is-ready"><strong>{t('catalogueSource.ready')}</strong><span>{t('catalogueSource.runSummary', { created: formatNumber(run.createdRows), updated: formatNumber(run.updatedRows), skipped: formatNumber(run.skippedRows) })}</span>{run.failedRows > 0 && <span>{t('catalogueSource.failedRows', { count: formatNumber(run.failedRows) })}</span>}<a href="/catalogue">{t('catalogueSource.viewProducts')}</a></div>;
  if (run.status === 'MAPPING_REVIEW' || run.status === 'PREVIEW_READY') return <div className="data-import-result is-review"><strong>{t('catalogueSource.review')}</strong><span>{t('catalogueSource.uncertainColumns')}</span><button type="button" className="primary-button" aria-haspopup="dialog" onClick={() => open(run.id)}>{t('catalogueSource.reviewFields')}</button></div>;
  if (run.status === 'FAILED' || run.status === 'CANCELLED') return <div className="data-import-result is-error"><strong>{t('catalogueSource.runFailed')}</strong><span>{t('catalogueSource.runFailedHint')}</span></div>;
  return <div className="data-import-result is-working" aria-live="polite"><strong>{t('catalogueSource.recognizing')}</strong><span>{t('catalogueSource.recognizingSteps')}</span></div>;
}

function HealthList({ sources }: { sources: CatalogueSourceHealth[] }) {
  const { t, formatDate } = useI18n();
  return <section className="catalogue-source-settings" aria-labelledby="catalogue-source-health-title"><h2 id="catalogue-source-health-title">{t('catalogueSource.healthTitle')}</h2>{sources.length === 0 ? <p>{t('catalogueSource.notConfigured')}</p> : sources.map((source) => <div className="catalogue-source-health" key={source.id}><div><strong>{source.displayName}</strong><small>{t('catalogueSource.lastSync', { date: source.lastSyncedAt ? formatDate(source.lastSyncedAt, { year: 'numeric', month: '2-digit', day: '2-digit' }) : t('catalogueSource.neverSynced') })}</small></div><span className={`catalogue-status ${source.status === 'ACTIVE' ? 'is-active' : ''}`}>{statusLabel(t, source.status)}</span></div>)}</section>;
}

function statusLabel(t: Translator, status: string) { return ({ ACTIVE: t('catalogueSource.statusActive'), PENDING: t('catalogueSource.statusPending'), PAUSED: t('catalogueSource.statusPaused'), ERROR: t('catalogueSource.statusError'), DISCONNECTED: t('catalogueSource.statusDisconnected') } as Record<string, string>)[status] ?? status; }
function sourceAnalysisStage(t: Translator, status?: string) {
  if (status === 'MAPPING') return t('catalogueSource.analysisMapping');
  if (status === 'PREVIEW_READY') return t('catalogueSource.analysisRows');
  if (status === 'PROCESSING') return t('catalogueSource.analysisImporting');
  return t('catalogueSource.analysisReading');
}
