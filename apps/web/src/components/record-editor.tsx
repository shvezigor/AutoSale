'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/i18n-provider';
import { LoadingButton } from './loading-button';

type EditorProps = {
  id: string;
  title: string;
  hint?: string;
  compact?: boolean;
  hasChanges?: boolean;
  pending: boolean;
  submit: string;
  saving: string;
  onClose: () => void;
  children: ReactNode;
};

export function RecordEditor({ id, title, hint, compact, hasChanges, pending, submit, saving, onClose, children }: EditorProps) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const backdrop = useRef(false);
  const [discard, setDiscard] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const node = ref.current!;
    const previous = document.activeElement;
    if (node.showModal) node.showModal();
    else node.open = true;
    heading.current?.focus({ preventScroll: true });
    return () => {
      node.close?.();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    if (discard) back.current?.focus();
    else if (!pending) {
      const body = ref.current?.querySelector('.record-editor-body');
      const invalid = body?.querySelector<HTMLElement>('[aria-invalid="true"]');
      if (invalid) invalid.focus();
      else if (body?.querySelector('[role="alert"], [role="status"]')) body.scrollTop = body.scrollHeight;
    }
  }, [discard, pending]);

  function dismiss() {
    if (pending) return;
    if (discard) {
      setDiscard(false);
      heading.current?.focus();
    } else if (dirty.current || hasChanges) setDiscard(true);
    else onClose();
  }

  return <dialog ref={ref} className={compact ? 'record-editor is-compact' : 'record-editor'}
    aria-labelledby={id + '-title'}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onPointerDown={event => { backdrop.current = event.target === event.currentTarget; }}
    onClick={event => { if (backdrop.current && event.target === event.currentTarget) dismiss(); }}>
    <div className="record-editor-frame">
      <div className="record-editor-heading">
        <div>
          <h2 id={id + '-title'} ref={heading} tabIndex={-1}>{title}</h2>
          {hint && <p>{hint}</p>}
        </div>
        <button type="button" className="icon-button" disabled={pending} onClick={dismiss} aria-label={t('catalogue.close')}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="record-editor-body" inert={pending || discard} onChangeCapture={() => { dirty.current = true; }}>
        {children}
      </div>
      <div className="record-editor-actions">
        {discard ? <>
          <p role="alert">{t('editor.discardPrompt')}</p>
          <button type="button" ref={back} className="secondary-button" onClick={dismiss}>{t('editor.continueEditing')}</button>
          <button type="button" className="danger-button" onClick={onClose}>{t('editor.discard')}</button>
        </> : <>
          <button type="button" className="secondary-button" disabled={pending} onClick={dismiss}>{t('settings.cancel')}</button>
          <LoadingButton type="submit" form={id} pending={pending} pendingLabel={saving}>{submit}</LoadingButton>
        </>}
      </div>
    </div>
  </dialog>;
}
