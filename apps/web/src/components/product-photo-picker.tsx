'use client';

import { useEffect, useRef, useState } from 'react';
import {
  MAX_NEW_PRODUCT_PHOTOS, MAX_PRODUCT_PHOTO_BYTES, MAX_PRODUCT_PHOTOS, PRODUCT_PHOTO_TYPES,
} from '../../../../packages/contracts/src/product-photos';
import { useI18n } from '../i18n/i18n-provider';
import { localCataloguePhoto } from './catalogue-photo-url';
import { FieldError } from './form-field';

type Props = {
  urls: string[];
  files: File[];
  error: string;
  onChange: (urls: string[], files: File[]) => void;
  onError: (message: string) => void;
};

export function ProductPhotoPicker({ urls, files, error, onChange, onError }: Props) {
  const { t, formatNumber } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const images = [...urls, ...files];

  function select(added: File[]) {
    if (!added.length) return;
    if (files.length + added.length > MAX_NEW_PRODUCT_PHOTOS || images.length + added.length > MAX_PRODUCT_PHOTOS) {
      onError(t('editor.photoLimit'));
    } else if (added.some(file => !file.size || file.size > MAX_PRODUCT_PHOTO_BYTES || !PRODUCT_PHOTO_TYPES.some(type => type === file.type))) {
      onError(t('editor.photoInvalid'));
    } else {
      onChange(urls, [...files, ...added]);
    }
    trigger.current?.focus();
  }

  function remove(index: number) {
    if (index < urls.length) onChange(urls.filter((_, i) => i !== index), files);
    else onChange(urls, files.filter((_, i) => i !== index - urls.length));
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
    {images.length > 0 && <ul>{images.map((image, i) => {
      const number = formatNumber(i + 1);
      return <li key={typeof image === 'string' ? image + i : image.name + image.lastModified + i}>
        <Preview image={image} label={t('catalogueSource.photo', { number })} />
        <button type="button" className="icon-button" aria-label={t('editor.removePhoto', { number })} onClick={() => remove(i)}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l14 14M19 5 5 19" /></svg>
        </button>
      </li>;
    })}</ul>}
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
        {localCataloguePhoto(url) && !failed ? <img src={url.href} alt={label} onError={() => setFailed(true)} /> : label + ' ↗'}
      </a>;
    } catch { return <span>{label}</span>; }
  }
  return src && !failed ? <img src={src} alt={label} title={image.name} onError={() => setFailed(true)} /> : <span>{label}</span>;
}
