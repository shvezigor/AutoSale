'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ConversationMessage, PhotoProduct, PhotoReply } from '../../../../packages/contracts/src/conversations';
import { ConversationReplyApiError, findPhotoProducts, sendReplyPhotos } from '../api/conversation-replies';
import { useI18n } from '../i18n/i18n-provider';
import { LoadingButton } from './loading-button';
import './reply-photos.css';

type Props = {
  id: string;
  recipient: string;
  anchor: string;
  draftId: string | null;
  onSent: (messages: ConversationMessage[]) => void;
};

export function ReplyPhotos(props: Props) {
  const { t } = useI18n();
  const { draftId, id } = props;
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<{ draftId: string; items: PhotoProduct[] } | null>(null);
  useEffect(() => {
    if (!draftId) return;
    const controller = new AbortController();
    void findPhotoProducts(id, new URLSearchParams({ draftId }), controller.signal).then(({ items }) => {
      if (!controller.signal.aborted) setSuggestions({ draftId, items });
    }).catch(() => { /* Manual selection remains available. */ });
    return () => controller.abort();
  }, [draftId, id]);

  const items = suggestions?.draftId === draftId ? suggestions.items : [];
  const label = t('conversations.photoPicker') + (items.length ? ' · ' + t('conversations.photoSuggestions') : '');
  return <>
    <button type="button" className="icon-button photo-launch" ref={trigger} title={label} aria-label={label}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {items[0] ? <img alt="" src={items[0].photos[0] + '?size=thumb'} /> :
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="9" cy="9" r="2" /><path d="m4 18 5-5 3 3 5-6 4 5" /></svg>}
      {items.length > 0 && <span>AI</span>}
    </button>
    {open && createPortal(<Picker {...props} suggestions={items} close={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()); }} />, document.body)}
  </>;
}

function Picker({ id, recipient, anchor, suggestions, close, onSent }: Props & {
  suggestions: PhotoProduct[]; close: () => void;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [openedFor] = useState(anchor);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<{ items: PhotoProduct[]; more: boolean } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [product, setProduct] = useState<PhotoProduct | null>(null);
  const [selected, setSelected] = useState<PhotoReply['photos']>([]);
  const [broken, setBroken] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    scroller.current?.scrollTo?.(0, 0);
    if (product) back.current?.focus();
    else if (!window.matchMedia?.('(pointer: coarse)').matches) search.current?.focus();
  }, [product]);
  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false);
    setResults(null);
    const timer = setTimeout(() => {
      void findPhotoProducts(id, new URLSearchParams({ search: query.trim(), page: String(page) }), controller.signal)
        .then(data => {
          if (!controller.signal.aborted) {
            setResults(data);
            scroller.current?.scrollTo?.(0, 0);
          }
        }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [id, query, page, attempt]);

  function toggle(path: string) {
    setError('');
    setSelected(previous => previous.some(p => p.path === path)
      ? previous.filter(p => p.path !== path)
      : [...previous, { path, idempotencyKey: crypto.randomUUID() }]);
  }

  async function send() {
    if (!product || !selected.length || pending.current || anchor !== openedFor) return;
    pending.current = true;
    setSending(true);
    setError('');
    try {
      const messages = await sendReplyPhotos(id, { productId: product.id, updatedAt: product.updatedAt, anchorMessageId: openedFor, photos: selected });
      onSent(messages);
      close();
    } catch (cause) {
      setError(cause instanceof ConversationReplyApiError && cause.status === 409 ? t('conversations.photoChanged')
        : cause instanceof ConversationReplyApiError && cause.status === 429 ? t('conversations.rateLimited')
          : t('conversations.photoFailure'));
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  function row(item: PhotoProduct) {
    return <button type="button" className="text-button photo-result" key={item.id} onClick={() => setProduct(item)}>
      <img alt="" loading="lazy" src={item.photos[0] + '?size=thumb'} width={48} height={48} />
      <span><strong>{item.name}</strong><small>{item.sku}</small></span>
      <span>{item.photos.length}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
    </button>;
  }
  const suggested = !query.trim() && page === 1 ? suggestions : [];
  const others = results?.items.filter(item => !suggested.some(p => p.id === item.id)) ?? [];
  const stale = anchor !== openedFor;
  return <dialog className="photo-picker" ref={dialog} aria-labelledby="photo-picker-title"
    onCancel={event => { event.preventDefault(); if (!sending) close(); }}>
    <div className="photo-heading">
      {product && <button ref={back} className="icon-button" type="button" aria-label={t('conversations.photoBack')}
        disabled={sending} onClick={() => { setSelected([]); setProduct(null); setError(''); setBroken([]); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
      </button>}
      <div><h2 id="photo-picker-title">{t('conversations.photoPicker')}</h2>
        <small>{t('conversations.photoRecipient')} · {recipient} · Instagram</small></div>
      <button className="icon-button" type="button" disabled={sending} onClick={close} aria-label={t('catalogue.close')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
    </div>
    {!product && <input type="search" ref={search} maxLength={120} value={query} aria-label={t('conversations.photoSearch')}
      placeholder={t('conversations.photoSearch')} onChange={event => { setQuery(event.target.value); setPage(1); }} />}
    <div className="photo-scroll" ref={scroller}>
      {!product ? <>
        {suggested.length > 0 && <section className="photo-suggested"><h3>{t('conversations.photoSuggestions')}</h3>{suggested.map(row)}</section>}
        {others.length > 0 && <section><h3>{t('conversations.photoList')}</h3>{others.map(row)}</section>}
        {loadError ? <p role="alert">{t('conversations.photoLoadError')} <button type="button" className="text-button"
          onClick={() => setAttempt(a => a + 1)}>{t('conversations.photoRetry')}</button></p>
          : !results ? <p role="status">{t('common.loading')}</p>
            : !others.length && !suggested.length && <p role="status">{t('conversations.photoEmpty')}</p>}
        {(page > 1 || results?.more) && <div className="photo-paging">
          <button type="button" className="secondary-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('conversations.photoPrevious')}</button>
          <span>{page}</span>
          <button type="button" className="secondary-button" disabled={!results?.more} onClick={() => setPage(page + 1)}>{t('conversations.photoMore')}</button>
        </div>}
      </> : <>
        <strong>{product.name}</strong><small>{product.sku}</small>
        <p>{t('conversations.photoLimit')}</p>
        <div className="photo-grid">
          {product.photos.map((path, index) => {
            const position = selected.findIndex(p => p.path === path) + 1;
            const active = position > 0;
            const unavailable = broken.includes(path);
            return <button type="button" key={path} className="secondary-button photo-option"
              aria-label={t('conversations.photoNumber', { number: index + 1 })} aria-pressed={active}
              aria-description={active ? t('conversations.photoPosition', { number: position }) : undefined}
              disabled={unavailable || sending || (!active && selected.length >= 5)} onClick={() => toggle(path)}>
              {unavailable ? t('conversations.photoBroken') : <img alt="" loading="lazy" src={path + '?size=thumb'} onError={() => {
                setBroken(prev => [...prev, path]);
                setSelected(prev => prev.filter(item => item.path !== path));
              }} />}
              <span aria-hidden="true">{active && position}</span>
            </button>;
          })}
        </div>
      </>}
    </div>
    {(error || stale) && <div role="alert">{stale ? t('conversations.photoChanged') : error}</div>}
    {product && <div className="photo-actions">
      <span aria-live="polite">{t('conversations.photoSelected')} {selected.length}/5</span>
      <LoadingButton type="button" disabled={!selected.length || stale} pending={sending}
        pendingLabel={t('conversations.sending')} onClick={() => void send()}>{t('conversations.photoSend')}</LoadingButton>
    </div>}
  </dialog>;
}
