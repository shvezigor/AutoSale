'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

import { mutatingFetch } from '../auth/csrf-fetch';
import { ProductPhotoPicker, type EditorPhoto } from './product-photo-picker';
import { RecordEditor } from './record-editor';
import { useToast } from './toast-provider';
import { useI18n } from '../i18n/i18n-provider';
import { FormField } from './form-field';
import { clearFieldError, focusFirstInvalid, nativeConstraintMessage, type FieldErrors } from './form-validation';
import { parseValidationFailure } from '../api/validation-errors';

export type EditableProduct = {
  id?: string | undefined;
  sku: string;
  name: string;
  description?: string | null | undefined;
  price?: number | null | undefined;
  currency?: string | null | undefined;
  stockQuantity?: number | null | undefined;
  category?: string | null | undefined;
  brand?: string | null | undefined;
  aliases?: string[] | undefined;
  color?: string | null | undefined;
  size?: string | null | undefined;
  imageUrls?: string[] | undefined;
  attributes?: Record<string, unknown> | undefined;
  active?: boolean | undefined;
  sourceId?: string | null | undefined;
  sourceRowKey?: string | null | undefined;
  sourceUpdatedAt?: string | null | undefined;
  createdAt?: string | undefined;
  updatedAt?: string | undefined;
};

type ProductEditorProps = { product?: EditableProduct; onClose: () => void; onSaved?: () => void };
const controls = ['sku', 'name', 'price', 'currency', 'stockQuantity', 'category', 'brand', 'color', 'size', 'aliases', 'description'] as const;
type ProductField = typeof controls[number];
type SaveState = 'idle' | 'saving' | 'error';

const emptyProduct: Required<Omit<EditableProduct, 'id'>> = {
  sku: '', name: '', description: null, price: null, currency: 'UAH', stockQuantity: null,
  category: null, brand: null, aliases: [], color: null, size: null, imageUrls: [], attributes: {}, active: true,
  sourceId: null, sourceRowKey: null, sourceUpdatedAt: null, createdAt: '', updatedAt: '',
};

function savedPhotos(urls: string[] = []): EditorPhoto[] {
  return urls.map((value, id) => ({ id, value }));
}

export function ProductEditor({ product, onClose, onSaved }: ProductEditorProps) {
  const router = useRouter();
  const initial = { ...emptyProduct, ...product };
  const [form, setForm] = useState(initial);
  const [aliasesText, setAliasesText] = useState((initial.aliases ?? []).join(', '));
  const [state, setState] = useState<SaveState>('idle');
  const [photos, setPhotos] = useState(() => savedPhotos(initial.imageUrls));
  const uploads = photos.flatMap(({ value }, position) => typeof value === 'string' ? [] : [{ file: value, position }]);
  const photosChanged = photos.length !== (initial.imageUrls?.length ?? 0) ||
    photos.some(({ value }, i) => value !== initial.imageUrls?.[i]);
  const [photoError, setPhotoError] = useState('');
  const [progress, setProgress] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<ProductField>>({});
  const editing = Boolean(product?.id);
  const toast = useToast();
  const { t } = useI18n();

  useEffect(() => {
    const next = { ...emptyProduct, ...product };
    setForm(next);
    setPhotos(savedPhotos(next.imageUrls));
    setPhotoError('');
    setAliasesText((next.aliases ?? []).join(', '));
    setState('idle');
    setFieldErrors({});
  }, [product]);

  function update<K extends ProductField | 'active'>(field: K, value: (typeof form)[K]) {
    if (field !== 'active') setFieldErrors(current => clearFieldError(current, field));
    setForm((current) => ({ ...current, [field]: value }));
    setState('idle');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'saving') return;
    const formElement = event.currentTarget;
    const errors: FieldErrors<ProductField> = {};
    for (const field of controls) {
      const control = formElement.elements.namedItem(field);
      if (control instanceof HTMLInputElement) {
        const message = nativeConstraintMessage(control, t);
        if (message) errors[field] = message;
      }
    }
    if (!form.sku.trim()) errors.sku = t('validation.required');
    if (!form.name.trim()) errors.name = t('validation.required');
    if (form.currency?.trim() && !/^[a-z]{3}$/i.test(form.currency.trim())) errors.currency = t('validation.currency');
    const aliases = aliasesText.split(',').map((alias) => alias.trim()).filter(Boolean);
    if (new Set(aliases).size !== aliases.length) errors.aliases = t('catalogue.duplicateAliases');
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      focusFirstInvalid(formElement, controls.filter((field) => field in errors));
      return;
    }
    setState('saving');
    setProgress(0);
    setPhotoError('');
    try {
      const imageUrls = photos.flatMap(({ value }) => typeof value === 'string' ? [value] : []);
      const payload = JSON.stringify(buildPayload({ ...form, imageUrls }, aliases));
      const upload = uploads.length ? new FormData() : null;
      if (upload) {
        upload.set('product', payload);
        upload.set('positions', JSON.stringify(uploads.map(item => item.position)));
        for (const { file } of uploads) upload.append('photos', file);
      }
      const response = await mutatingFetch(editing ? `/api/catalogue/${product!.id}` : '/api/catalogue', {
        method: editing ? 'PATCH' : 'POST',
        ...(upload ? { body: upload, onUploadProgress: setProgress } : {
          headers: { 'content-type': 'application/json' }, body: payload,
        }),
      });
      if (!response.ok) {
        const failure = await parseValidationFailure(response, { sku: ['INVALID_SKU'], name: ['INVALID_NAME'], aliases: ['INVALID_ALIASES'], price: ['INVALID_PRICE'], currency: ['INVALID_CURRENCY'], stockQuantity: ['INVALID_STOCK'], description: ['INVALID_DESCRIPTION'], category: ['INVALID_CATEGORY'], brand: ['INVALID_BRAND'], color: ['INVALID_COLOR'], size: ['INVALID_SIZE'], imageUrls: ['INVALID_IMAGES'], attributes: ['INVALID_ATTRIBUTES'], active: ['INVALID_ACTIVE_FLAG'] });
        if (response.status === 413 || failure?.issues.some(issue => issue.field === 'imageUrls')) {
          setPhotoError(t('editor.photoInvalid'));
          setState('idle');
          return;
        }
        if (failure) {
          const mapped: FieldErrors<ProductField> = {};
          for (const issue of failure.issues) {
            const field = controls.find(name => name === issue.field);
            if (field) mapped[field] = t(field === 'aliases' ? 'catalogue.duplicateAliases' : 'validation.invalid');
          }
          if (Object.keys(mapped).length) {
            setFieldErrors(mapped);
            focusFirstInvalid(formElement, controls.filter((field) => field in mapped));
            setState('idle');
            return;
          }
        }
        setState('error');
        toast.show({ type: 'error', title: t('catalogue.saveFailed') });
        return;
      }

      setState('idle');
      toast.show({ type: 'success', title: editing ? t('catalogue.changesSavedToast') : t('catalogue.addedToast') });
      onSaved?.();
      onClose();
      router.refresh();
    } catch {
      setState('error');
      toast.show({ type: 'error', title: t('catalogue.saveFailed') });
    }
  }

  return <RecordEditor id="product-editor" title={editing ? t('catalogue.editTitle') : t('catalogue.newTitle')}
    hint={t('catalogue.requiredHint')} onClose={onClose} pending={state === 'saving'}
    submit={editing ? t('catalogue.saveChanges') : t('catalogue.add')}
    hasChanges={photosChanged}
    saving={uploads.length && progress < 100 ? t('editor.uploadingPhotos', { percent: progress }) : t('catalogue.saving')}>
    <form id="product-editor" className="product-form" noValidate onSubmit={event => void save(event)}>
      <fieldset>
        <legend>{t('editor.details')}</legend>
        <div className="product-form-grid">
            <FormField id="product-sku" label={t('catalogue.sku')} error={fieldErrors.sku} required>
              <input name="sku" maxLength={120} autoComplete="off" value={form.sku} onChange={event => update('sku', event.target.value)} />
            </FormField>
            <FormField id="product-name" label={t('catalogue.productName')} error={fieldErrors.name} required>
              <input name="name" maxLength={500} autoComplete="off" value={form.name} onChange={event => update('name', event.target.value)} />
            </FormField>
        </div>
        <label className="active-field">
          <input checked={form.active ?? true} onChange={event => update('active', event.target.checked)} type="checkbox" />
          {t('catalogue.productActive')}
        </label>
      </fieldset>
      <ProductPhotoPicker images={photos} error={photoError} onError={setPhotoError}
        onChange={next => {
          setPhotos(next);
          setPhotoError('');
          setState('idle');
        }} />
      <fieldset>
        <legend>{t('editor.pricing')}</legend>
        <div className="product-form-grid product-pricing">
            <FormField id="product-price" label={t('catalogue.price')} error={fieldErrors.price}>
              <input name="price" inputMode="decimal" min="0" step="0.01" type="number" value={form.price ?? ''} onChange={event => update('price', numberOrNull(event.target.value))} />
            </FormField>
            <FormField id="product-currency" label={t('catalogue.currency')} error={fieldErrors.currency}>
              <input name="currency" maxLength={3} value={form.currency ?? ''} onChange={event => update('currency', event.target.value.toUpperCase())} />
            </FormField>
            <FormField id="product-stockQuantity" label={t('catalogue.stock')} error={fieldErrors.stockQuantity}>
              <input name="stockQuantity" inputMode="numeric" min="0" step="1" type="number" value={form.stockQuantity ?? ''} onChange={event => update('stockQuantity', numberOrNull(event.target.value))} />
            </FormField>
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('editor.attributes')}</legend>
        <div className="product-form-grid">
            <FormField id="product-category" label={t('catalogue.category')} error={fieldErrors.category}>
              <input name="category" value={form.category ?? ''} onChange={event => update('category', event.target.value)} />
            </FormField>
            <FormField id="product-brand" label={t('catalogue.brand')} error={fieldErrors.brand}>
              <input name="brand" value={form.brand ?? ''} onChange={event => update('brand', event.target.value)} />
            </FormField>
            <FormField id="product-color" label={t('catalogue.color')} error={fieldErrors.color}>
              <input name="color" value={form.color ?? ''} onChange={event => update('color', event.target.value)} />
            </FormField>
            <FormField id="product-size" label={t('catalogue.size')} error={fieldErrors.size}>
              <input name="size" value={form.size ?? ''} onChange={event => update('size', event.target.value)} />
            </FormField>
        <FormField className="product-form-wide" id="product-aliases" label={t('catalogue.aliases')} hint={t('catalogue.aliasesHint')} error={fieldErrors.aliases}><input name="aliases" aria-label={t('catalogue.aliases')} onChange={(event) => { setAliasesText(event.target.value); setState('idle'); setFieldErrors((current) => clearFieldError(current, 'aliases')); }} value={aliasesText} /></FormField>
          <FormField className="product-form-wide" id="product-description" label={t('catalogue.description')} error={fieldErrors.description}>
            <textarea name="description" rows={3} onChange={event => update('description', event.target.value)} value={form.description ?? ''} />
          </FormField>
        </div>
      </fieldset>
      {state === 'error' && <p className="save-error" role="status">{t('catalogue.saveError')}</p>}
    </form>
  </RecordEditor>;
}

function buildPayload(form: EditableProduct, aliases: string[]) {
  return {
    sku: form.sku.trim(),
    name: form.name.trim(),
    description: nullable(form.description),
    price: form.price ?? null,
    currency: nullable(form.currency)?.toUpperCase() ?? null,
    stockQuantity: form.stockQuantity ?? null,
    category: nullable(form.category),
    brand: nullable(form.brand),
    aliases,
    color: nullable(form.color),
    size: nullable(form.size),
    imageUrls: form.imageUrls ?? [],
    attributes: form.attributes ?? {},
    active: form.active ?? true,
  };
}

function nullable(value: string | null | undefined) { const normalized = value?.trim(); return normalized ? normalized : null; }
function numberOrNull(value: string) { return value === '' ? null : Number(value); }
