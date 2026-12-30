'use client';

import { useEffect, useRef, useState } from 'react';
import {
  MAX_NEW_PRODUCT_PHOTOS, MAX_PRODUCT_PHOTO_BYTES, MAX_PRODUCT_PHOTOS, PRODUCT_PHOTO_TYPES,
} from '../../../../packages/contracts/src/product-photos';
import { useI18n } from '../i18n/i18n-provider';
import { localCataloguePhoto } from './catalogue-photo-url';
import { FieldError } from './form-field';
import { usePhotoDrag } from './use-photo-drag';

export type EditorPhoto = { id: number; value: string | File };

type Props = {
  images: EditorPhoto[];
  error: string;
  onChange: (images: EditorPhoto[]) => void;
  onError: (message: string) => void;
};

export function ProductPhotoPicker({ images, error, onChange, onError }: Props) {
  const { t, formatNumber } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const nextId = useRef(-1);
  const [announcement, setAnnouncement] = useState('');
  const uploadCount = images.filter(photo => typeof photo.value !== 'string').length;
  const eligible = images.map(({ value }) => {
    if (typeof value !== 'string') return true;
    try { return localCataloguePhoto(new URL(value)); } catch { return false; }
  });
  const cover = eligible.indexOf(true);
  const handleProps = usePhotoDrag(move);

  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= images.length) return;
    const next = [...images];
    const [photo] = next.splice(from, 1);
    next.splice(to, 0, photo!);
    onChange(next);
    setAnnouncement(t('editor.photoMoved', { from: formatNumber(from + 1), to: formatNumber(to + 1) }));
  }

  function select(added: File[]) {
    if (!added.length) return;
    if (uploadCount + added.length > MAX_NEW_PRODUCT_PHOTOS || images.length + added.length > MAX_PRODUCT_PHOTOS) {
      onError(t('editor.photoLimit'));
    } else if (added.some(file => !file.size || file.size > MAX_PRODUCT_PHOTO_BYTES || !PRODUCT_PHOTO_TYPES.some(type => type === file.type))) {
      onError(t('editor.photoInvalid'));
    } else {
      onChange([...images, ...added.map(value => ({ id: nextId.current--, value }))]);
    }
    trigger.current?.focus();
  }

  function remove(index: number) {
    onChange(images.filter((_, i) => i !== index));
    trigger.current?.focus();
  }

  return <fieldset className="photo-picker">
    <legend>{t('editor.photos')}{images.length > 0 && <span> · {formatNumber(images.length)}</span>}</legend>
    <input ref={input} hidden multiple type="file" accept={PRODUCT_PHOTO_TYPES.join(',')}
      onChange={event => {
        const added = Array.from(event.target.files ?? []);
        event.target.value = '';
        select(added);
      }} />
    <div className="photo-picker-controls">
      <button type="button" ref={trigger} className="secondary-button" onClick={() => input.current?.click()}
        aria-invalid={Boolean(error)} aria-describedby={error ? 'photos-error photos-hint' : 'photos-hint'}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M3 17l5-5 4 4 3-3 6 6M19 2v6m-3-3h6" />
          <circle cx="10" cy="9" r="1" />
        </svg>
        {t('editor.addPhotos')}
      </button>
      <small id="photos-hint">{t('editor.photoHint')}</small>
    </div>
    <FieldError id="photos-error" message={error} />
    {images.length > 1 && <p className="photo-order-hint">{t('editor.photoOrderHint')}</p>}
    <span className="sr-only" aria-live="polite">{announcement}</span>
    {images.length > 0 && <ol className="photo-order">{images.map(({ id, value }, i) => {
      const number = formatNumber(i + 1);
      const primary = i === cover;
      return <li key={id} className={primary ? 'is-cover' : undefined}>
        {images.length > 1 && <span className="photo-grip" aria-hidden="true" {...handleProps(i)}>
          <svg width="18" height="24" viewBox="0 0 18 24" fill="currentColor">
            {[5, 12, 19].map(y => <g key={y}><circle cx="6" cy={y} r="1.8" /><circle cx="12" cy={y} r="1.8" /></g>)}
          </svg>
        </span>}
        <div className="photo-preview"><Preview image={value} label={t('catalogueSource.photo', { number })} /></div>
        {eligible[i] ? <button type="button" className="text-button photo-star" aria-pressed={primary}
          aria-label={t('editor.chooseCover', { number })} onClick={() => move(i, 0)}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill={primary ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d="m12 2 3.1 6.4 7 .9-5.1 5 1.3 7L12 18l-6.3 3.3 1.3-7-5.1-5 7-.9Z" />
          </svg>
          <span>{t(primary ? 'editor.mainPhoto' : 'editor.setCover')}</span>
        </button> : <span className="photo-link-label">{t('editor.linkOnly')}</span>}
        {images.length > 1 && <>
          <button type="button" className="icon-button" aria-label={t('editor.movePhotoUp', { number })}
            aria-disabled={i === 0} onClick={() => move(i, i - 1)}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"><path d="m5 15 7-7 7 7" /></svg>
          </button>
          <button type="button" className="icon-button" aria-label={t('editor.movePhotoDown', { number })}
            aria-disabled={i === images.length - 1} onClick={() => move(i, i + 1)}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"><path d="m5 9 7 7 7-7" /></svg>
          </button>
        </>}
        <button type="button" className="icon-button photo-remove" aria-label={t('editor.removePhoto', { number })} onClick={() => remove(i)}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l14 14M19 5 5 19" /></svg>
        </button>
      </li>;
    })}</ol>}
  </fieldset>;
}

function Preview({ image, label }: { image: File | string; label: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (typeof image === 'string') return;
    const url = URL.createObjectURL(image);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  if (typeof image === 'string') {
    try {
      const url = new URL(image);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return <span>{label}</span>;
      return <a href={url.href} target="_blank" rel="noopener noreferrer" title={url.hostname}>
        {localCataloguePhoto(url) && !failed ? <img src={url.pathname + '?size=thumb'} loading="lazy" alt={label} onError={() => setFailed(true)} /> : label + ' ↗'}
      </a>;
    } catch { return <span>{label}</span>; }
  }
  return src && !failed ? <img src={src} alt={label} title={image.name} onError={() => setFailed(true)} /> : <span>{label}</span>;
}
