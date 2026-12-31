'use client';

import { useEffect, useRef, useState } from 'react';
import { columnLabel, orderFields, orderTemplateFields, itemTemplateFields, type ExportRowMode, type OrderField } from '../../../../packages/contracts/src/order-export';
import { mutatingFetch } from '../auth/csrf-fetch';
import { useI18n } from '../i18n/i18n-provider';
import { GooglePickerButton, type GooglePickerSelection } from './google-picker-button';
import { FormField } from './form-field';
import { clearFieldError, focusFirstInvalid, type FieldErrors } from './form-validation';
import { LoadingButton } from './loading-button';
import './order-export.css';

export interface GoogleSheetsSettings {
  spreadsheetId: string | null;
  sheetName: string;
  headerRow?: number;
  rowMode?: ExportRowMode;
  status: string;
  requiredHeaders: string[];
  lastValidatedAt: string | null;
  errorSummary: string | null;
}

type Tab = { sheetId: number; title: string };
type Selection = { spreadsheetId: string; sheetName: string; tabs: Tab[]; copy?: boolean };
type Review = { rowMode?: ExportRowMode; headers: string[]; fields: (OrderField | null)[]; source: 'empty' | 'saved' | 'template' | 'ai' | 'local' };
const example: Record<OrderField, string> = {
  order_id: 'AS-1042', created_at: '12.05.2026, 14:30', updated_at: '12.05.2026, 14:35', approved_at: '12.05.2026, 14:35',
  customer_name: 'Олена Тестова', customer_phone: '+380 XX XXX XX XX', status: 'APPROVED', channel: 'INSTAGRAM',
  instagram_username: 'demo_shop', product_name: 'Лампа', color: 'Білий', size: '30 см', sku: 'SKU-07', quantity: '2', delivery_city: 'Луцьк',
  delivery_branch: '12', address: 'вул. Тестова, 5', conversation_id: '…f24b', confidence: '0.98',
  items: 'SKU-07 × 2', manager_note: '—',
  line_total: '501,00', unit_price: '250,50', total_amount: '501,00', currency: 'UAH',
  payment_method: 'Готівка', payment_status: 'Оплачено', tracking_number: '00123456789012',
};

async function request<T>(endpoint: string, body: unknown): Promise<T> {
  const response = await mutatingFetch('/api/settings/google-sheets/' + endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    const reason = await response.json().catch(() => ({}));
    throw new Error(response.status === 409 ? 'changed' : reason.message);
  }
  return response.json() as Promise<T>;
}

export function GoogleSheetsSettingsForm({ initial, googleConnected = true, autoOpenPicker = false, embedded = false, onSettingsChange }: {
  initial: GoogleSheetsSettings; googleConnected?: boolean; autoOpenPicker?: boolean; embedded?: boolean;
  onSettingsChange?: (settings: GoogleSheetsSettings) => void;
}) {
  const { t, locale } = useI18n();
  const [settings, setSettings] = useState(initial);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [excel, setExcel] = useState<GooglePickerSelection | null>(null);
  const [row, setRow] = useState(String(initial.headerRow ?? 1));
  const [review, setReview] = useState<Review | null>(null);
  const [useAI, setUseAI] = useState(true);
  const [error, setError] = useState(initial.errorSummary ? t('errors.generic') : '');
  const [issues, setIssues] = useState<FieldErrors<string>>({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [rowMode, setRowMode] = useState<ExportRowMode>('order');
  const [addKey, setAddKey] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const rowInput = useRef<HTMLInputElement>(null);
  const target = selection ?? (settings.spreadsheetId ? { spreadsheetId: settings.spreadsheetId, sheetName: settings.sheetName } : null);
  const examples = locale === 'en' ? { ...example, product_name: 'Lamp', color: 'White', size: '30 cm', payment_method: 'Cash',
    payment_status: 'Paid', line_total: '501.00', unit_price: '250.50', total_amount: '501.00' } : example;
  const fieldLabel = (key: OrderField) => t(`orderExport.${key}`);
  useEffect(() => { onSettingsChange?.(settings); }, [settings, onSettingsChange]);
  useEffect(() => {
    if (review && !dialog.current?.open) dialog.current?.showModal();
  }, [review]);

  function resetFeedback() { setError(''); setMessage(''); setIssues({}); }
  function problem(reason: unknown) {
    const code = reason instanceof Error ? reason.message : '';
    setError(code === 'changed' ? t('orderExport.changed') : code === 'EXPORT_KEY_BLOCKED' ? t('orderExport.keyBlocked')
      : code === 'EXPORT_READ_ONLY' ? t('orderExport.readOnly')
      : code === 'EXPORT_HEADER_EMPTY' ? t('orderExport.emptyRow') : code === 'EXPORT_HEADER_LIMIT' ? t('orderExport.limit')
      : t('googleSettings.exportCheckFailed'));
  }

  async function inspect(dest = target, headerRow = Number(row)) {
    if (!dest || pending) return;
    resetFeedback();
    if (!Number.isInteger(headerRow) || headerRow < 1 || headerRow > 1000) {
      setIssues({ row: t('orderExport.badRow') });
      rowInput.current?.focus();
      return;
    }
    setPending(true);
    try {
      const result = await request<Review>('preview', {
        spreadsheetId: dest.spreadsheetId, sheetName: dest.sheetName, headerRow, useAI,
      });
      setRowMode(result.rowMode ?? (dest.spreadsheetId === settings.spreadsheetId && dest.sheetName === settings.sheetName && result.source !== 'empty' ? settings.rowMode : undefined) ?? 'order');
      setReview(result);
      setAddKey(false);
    } catch (reason) { problem(reason); }
    finally { setPending(false); }
  }

  async function selectFile(file: GooglePickerSelection, convert = false) {
    resetFeedback();
    setSelection(null);
    setExcel(null);
    if (file.excel && !convert) { setExcel(file); return; }
    setPending(true);
    try {
      let data: { spreadsheetId: string; tabs: Tab[] };
      if (convert) data = await request('convert-excel', { fileId: file.fileId });
      else {
        const response = await fetch('/api/integrations/google/files/' + encodeURIComponent(file.fileId) + '/tabs', { cache: 'no-store' });
        if (!response.ok) throw new Error();
        data = await response.json();
        if (data.spreadsheetId !== file.fileId) throw new Error();
      }
      if (!data.tabs?.length) throw new Error();
      const dest = { spreadsheetId: data.spreadsheetId, tabs: data.tabs, sheetName: data.tabs[0]!.title, copy: convert };
      setSelection(dest);
      setRow('1');
      if (data.tabs.length === 1) await inspect(dest, 1);
    } catch { setError(convert ? t('orderExport.copyFailed') : t('googleSettings.sheetSelectionFailed')); }
    finally { setPending(false); }
  }

  async function confirm(form: HTMLFormElement) {
    if (!review || !target || pending) return;
    resetFeedback();
    const errors: FieldErrors<string> = {};
    const fields = review.fields.slice();
    const headers = review.headers.slice();
    if (addKey) { headers.push('order_id'); fields.push('order_id'); }
    const selected = fields.filter(Boolean);
    const first = Math.max(0, headers.findIndex(h => h.trim()));
    if (!selected.includes('order_id')) errors['column' + first] = t('orderExport.needNumber');
    else if (!selected.some(f => f !== 'manager_note' && f !== 'order_id')) errors['column' + first] = t('orderExport.needField');
    fields.forEach((f,i) => { if (f && fields.indexOf(f) !== i) errors['column' + i] = t('orderExport.duplicate'); });
    if (Object.keys(errors).length) {
      setIssues(errors);
      focusFirstInvalid(form, Object.keys(errors));
      return;
    }
    setPending(true);
    try {
      const result = await request<GoogleSheetsSettings>('confirm', {
        spreadsheetId: target.spreadsheetId, sheetName: target.sheetName, headerRow: Number(row),
        layout: { version: 1, rowMode, headerRow: Number(row), headers, fields }, initialize: review.source === 'empty', addKey,
      });
      setSettings(result);
      setSelection(null);
      setMessage(review.source === 'empty' ? t('googleSettings.templateCreatedExportActive') : t('googleSettings.connectionActive'));
      dialog.current?.close();
      setReview(null);
    } catch (reason) { problem(reason); }
    finally { setPending(false); }
  }

  const isTemplate = review?.source === 'empty';
  return <section className={`settings-card sheets-card data-task-card ${embedded ? 'is-embedded' : ''}`}
    aria-label={t('googleSettings.exportTitle')}>
    {!embedded && <div className="settings-card-heading"><div><h2>{t('googleSettings.exportTitle')}</h2>
      <p>{t('googleSettings.exportDescription')}</p></div><span className={`connection-status status-${settings.status.toLowerCase()}`}>{statusLabel(settings.status, t)}</span></div>}
    {!googleConnected && <p className="settings-step-notice">{t('googleSettings.googleAccessNotice')}</p>}
    <div className="export-config">
      <p>{t('orderExport.help')}</p>
      <label className="export-check"><input type="checkbox" checked={useAI} disabled={pending}
        onChange={e => setUseAI(e.target.checked)} />{t('orderExport.aiChoice')}</label>
      <GooglePickerButton label={t('googleSettings.chooseOrdersSheet')} connected={googleConnected} intent="orders"
        autoOpen={autoOpenPicker} disabled={pending} onSelected={file => void selectFile(file)} />
      {excel && <div className="export-copy"><p>{t('orderExport.copyHint')}</p>
        <LoadingButton type="button" pending={pending} onClick={() => void selectFile(excel, true)}>{t('orderExport.convert')}</LoadingButton>
        <button className="text-button" type="button" onClick={() => setExcel(null)}>{t('orderExport.cancel')}</button></div>}
      {selection?.copy && <a href={'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(selection.spreadsheetId) + '/edit'}
        target="_blank" rel="noopener noreferrer">{t('orderExport.openCopy')}</a>}
      {settings.spreadsheetId && <div className="data-selection-summary"><span>{settings.status === 'ACTIVE'
        ? t('orderExport.current') : t('googleSettings.sheetSelected')}</span><strong>{settings.sheetName}</strong></div>}
      {settings.spreadsheetId && !selection && !excel && <div className="export-mode-summary">
        <span>{t(settings.rowMode === 'item' ? 'orderExport.itemMode' : 'orderExport.orderMode')}</span>
        <button type="button" className="text-button" disabled={pending} onClick={() => void inspect()}>{t('orderExport.changeMode')}</button>
      </div>}
      {target && !excel && <div className="export-target">
        {selection && <FormField id="export-tab" label={t('googleSettings.tabName')}>
          <select disabled={pending} value={selection.sheetName} onChange={e => {
            setSelection({ ...selection, sheetName: e.target.value }); setRow('1'); resetFeedback();
          }}>{selection.tabs.map(tab => <option key={tab.sheetId} value={tab.title}>{tab.title}</option>)}</select>
        </FormField>}
        <FormField id="export-header" label={t('orderExport.row')} error={issues.row}>
          <input ref={rowInput} type="number" min={1} max={1000} disabled={pending} value={row}
            onChange={e => { setRow(e.target.value); setIssues(clearFieldError(issues, 'row')); setError(''); }} />
        </FormField>
        <LoadingButton type="button" pending={pending} pendingLabel={t('orderExport.loading')} onClick={() => void inspect()}>
          {t('googleSettings.validate')}</LoadingButton>
        {selection && <button type="button" disabled={pending} className="text-button" onClick={() => {
          setSelection(null); setRow(String(settings.headerRow ?? 1)); resetFeedback();
        }}>{t('orderExport.cancel')}</button>}
      </div>}
      {pending && !target && <p role="status">{t('orderExport.loading')}</p>}
      {message && <span role="status" className="save-success">{message}</span>}
      {error && !review && <span className="save-error" role="alert">{error}</span>}
    </div>
    {review && <dialog className="export-dialog" ref={dialog} aria-labelledby="export-title"
      onCancel={e => { if (pending) e.preventDefault(); }} onClose={() => {setReview(null); setError('');}}>
      <form noValidate onSubmit={e => {e.preventDefault(); void confirm(e.currentTarget);}}>
        <header><div><h2 id="export-title">{t('orderExport.title')}</h2>
          <p>{target?.sheetName} · {t('orderExport.row')} {row}</p></div>
          <button className="icon-button" type="button" aria-label={t('orderExport.cancel')} disabled={pending}
            onClick={() => dialog.current?.close()}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg></button></header>
        <div className="export-scroll">
          <fieldset className="export-mode" disabled={pending}>
            <legend>{t('orderExport.mode')}</legend>
            <div className="export-mode-options">
              {(['order', 'item'] as const).map(mode =>
                <label key={mode} className={rowMode === mode ? 'is-selected' : ''}>
                  <input type="radio" name="rowMode" checked={rowMode === mode} value={mode}
                    onChange={() => {
                      setRowMode(mode);
                      if (isTemplate) {
                        const template = mode === 'item' ? itemTemplateFields : orderTemplateFields;
                        setReview({ ...review, headers: [...template], fields: [...template] });
                      }
                    }} />
                  {t(mode === 'item' ? 'orderExport.itemMode' : 'orderExport.orderMode')}
                </label>)}
            </div>
            <p aria-live="polite">{t(rowMode === 'item' ? 'orderExport.itemHint' : 'orderExport.orderHint')}
              {rowMode === 'item' && !review.fields.includes('line_total') && ' ' + t('orderExport.lineHint')}</p>
          </fieldset>
          <p className="export-help">{t(`orderExport.${review.source}`)}</p>
          {!isTemplate && !review.fields.includes('order_id') && !review.headers.includes('order_id') && review.headers.length < 256 &&
            <label className="export-check"><input type="checkbox" disabled={pending} checked={addKey} onChange={e => {
              setAddKey(e.target.checked); setIssues({});
            }}/>{t('orderExport.newNumber', { col: columnLabel(review.headers.length) })}</label>}
          <div className="export-legend" aria-hidden="true"><span>{t('orderExport.column')}</span><span>{t('orderExport.field')}</span><span>{t('orderExport.example')}</span></div>
          {review.headers.map((header, i) => {
            const field = review.fields[i];
            const name = 'column' + i;
            return <div className="export-line" key={i}>
              <FormField id={'export-' + name} label={<><b>{columnLabel(i)}</b>{header || t('orderExport.unnamed')}</>} error={issues[name]}>
                <select name={name} value={field ?? ''} disabled={pending || isTemplate || !header.trim()}
                  onChange={event => {
                    const fields = review.fields.slice();
                    fields[i] = (event.target.value || null) as OrderField | null;
                    if (fields.includes('order_id')) setAddKey(false);
                    setReview({ ...review, fields });
                    // Editing the first of two identical mappings also resolves the later field's error.
                    let nextIssues = clearFieldError(issues, name);
                    fields.forEach((value, index) => {
                      const key = 'column' + index;
                      if (nextIssues[key] === t('orderExport.duplicate') && (!value || fields.indexOf(value) === index)) {
                        nextIssues = clearFieldError(nextIssues, key);
                      }
                    });
                    setIssues(nextIssues); setError('');
                  }}>
                  <option value="">{t('orderExport.skip')}</option>
                  {orderFields.map(key => <option key={key} value={key}>{fieldLabel(key)}</option>)}
                </select>
              </FormField>
              <span><small>{t('orderExport.example')} </small>{field ? examples[field] : '—'}</span>
            </div>;
          })}
          {addKey && <p>{t('orderExport.order_id')} · {columnLabel(review.headers.length)} · {example.order_id}</p>}
        </div>
        <footer>{error ? <p className="save-error" role="alert">{error}</p> : <p>{t('orderExport.safe')}</p>}
          <LoadingButton type="submit" pending={pending} pendingLabel={t('googleSettings.saving')}>{t('orderExport.confirm')}</LoadingButton>
        </footer>
      </form>
    </dialog>}
  </section>;
}
function statusLabel(status: string, t: ReturnType<typeof useI18n>['t']) { return ({ ACTIVE: t('googleSettings.active'), PENDING: t('googleSettings.pending'), INVALID_HEADERS: t('googleSettings.missingColumns'), ERROR: t('googleSettings.error'), NOT_CONFIGURED: t('googleSettings.notConfigured') } as Record<string, string>)[status] ?? status; }
