'use client';

import { useEffect, useLayoutEffect, useRef, useState, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';

import { useI18n } from '../i18n/i18n-provider';
import { localCataloguePhoto } from './catalogue-photo-url';
import type { EditableProduct } from './product-editor';

function photoLinks(values: string[]) {
  return values.flatMap(value => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? [url] : [];
    } catch { return []; }
  });
}

export function CatalogueIdentity({ product, showAliases }: { product: EditableProduct; showAliases?: boolean }) {
  const links = photoLinks(product.imageUrls ?? []);
  return <div className="catalogue-identity">
    {links.length > 0 && <Cover key={links.map(url => url.href).join(' ')} links={links} product={product} />}
    <div>
      <strong>{product.name}</strong>
      {showAliases && product.aliases?.length ? <small>{product.aliases.join(', ')}</small> : null}
    </div>
  </div>;
}

function Cover({ links, product }: { links: URL[]; product: EditableProduct }) {
  const { t, formatNumber } = useI18n();
  const button = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const cover = links.findIndex(localCataloguePhoto);

  useEffect(() => {
    const node = button.current;
    if (!node || cover < 0) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    // The table and mobile cards coexist. Only request covers near the visible list.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: '120px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [cover]);

  return <>
    <button type="button" ref={button} className="icon-button catalogue-cover" aria-haspopup="dialog"
      aria-label={t('catalogue.viewPhotos', { name: product.name })} onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        setOpen(true);
      }}>
      {visible && !failed && cover >= 0
        ? <img src={links[cover]!.origin + links[cover]!.pathname + '?size=thumb'} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
        : <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m3 18 5-5 3 3 5-6 5 6" />
          </svg>}
      {links.length > 1 && <span aria-hidden="true">+{formatNumber(links.length - 1)}</span>}
    </button>
    {open && createPortal(<PhotoDialog product={product} links={links} start={Math.max(0, cover)}
      onClose={() => setOpen(false)} />, document.body)}
  </>;
}

function PhotoDialog({ product, links, start, onClose }: {
  product: EditableProduct; links: URL[]; start: number; onClose: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(start);
  const url = links[index]!;
  const multiple = links.length > 1;
  const number = formatNumber(index + 1);
  const move = (step: number) => setIndex(current => (current + step + links.length) % links.length);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  function finishSwipe(event: TouchEvent) {
    const from = gesture.current;
    gesture.current = null;
    const point = event.changedTouches[0];
    if (!multiple || !from || !point || event.touches.length) return;
    const dx = point.clientX - from.x;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(point.clientY - from.y) * 1.5) move(dx < 0 ? 1 : -1);
  }

  return <dialog className="catalogue-gallery" ref={dialog} aria-label={t('catalogue.viewPhotos', { name: product.name })}
    onClose={event => { if (!event.currentTarget.open) onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    onKeyDown={event => {
      if (!multiple || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }}>
    <div className="gallery-frame">
      <header>
        <div><h2 title={product.name}>{product.name}</h2><p>{product.sku}</p></div>
        <button type="button" className="icon-button" aria-label={t('catalogue.close')} onClick={() => dialog.current?.close()}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <div className="gallery-stage" onTouchStart={event => {
        const point = event.touches[0];
        gesture.current = point && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
      }} onTouchCancel={() => { gesture.current = null; }} onTouchEnd={finishSwipe}>
        <Slide key={index} url={url} label={product.name + ' · ' + t('catalogueSource.photo', { number })} />
      </div>
      {multiple && <footer>
        <button type="button" className="icon-button" aria-label={t('catalogue.previousPhoto')} onClick={() => move(-1)}>
          <Arrow back />
        </button>
        <span aria-live="polite" aria-atomic="true">{t('catalogue.photoPosition', { number, total: formatNumber(links.length) })}</span>
        <button type="button" className="icon-button" aria-label={t('catalogue.nextPhoto')} onClick={() => move(1)}>
          <Arrow />
        </button>
      </footer>}
    </div>
  </dialog>;
}

function Slide({ url, label }: { url: URL; label: string }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!loading || !localCataloguePhoto(url)) return;
    const timer = window.setTimeout(() => setWaiting(true), 320);
    return () => window.clearTimeout(timer);
  }, [loading, url]);
  if (!localCataloguePhoto(url)) return <a target="_blank" rel="noopener noreferrer" href={url.href}>
    {t('catalogue.externalPhoto', { host: url.hostname })} ↗
  </a>;
  if (failed) return <p role="status">{t('catalogue.photoUnavailable')}</p>;
  return <>
    {loading && waiting && <p className="gallery-wait" role="status">{t('common.loading')}</p>}
    <img src={url.href} alt={label} draggable={false} onLoad={() => setLoading(false)}
      onError={() => { setLoading(false); setFailed(true); }} />
  </>;
}

function Arrow({ back }: { back?: boolean }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={back ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'} />
  </svg>;
}
