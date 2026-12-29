'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { mutatingFetch } from '../auth/csrf-fetch';
import { useActivity } from './activity-provider';
import { useConfirm } from './confirm-provider';
import { ProductEditor, type EditableProduct } from './product-editor';
import { ListSearchSubmit } from './list-search-submit';
import { LoadingButton } from './loading-button';
import { TablePagination } from './table-pagination';
import { MobileSortControl, SortableHeader, type SortDirection } from './table-sort-control';
import { useToast } from './toast-provider';
import { useI18n } from '../i18n/i18n-provider';
import { localizeApiError } from '../i18n/error-message';

type CatalogueSession = { membershipRole: 'OWNER' | 'MANAGER' | null };
type CatalogueSort = 'sku' | 'name' | 'price' | 'stock' | 'status';
type CatalogueTableProps = { session: CatalogueSession; products: EditableProduct[]; page: number; pageSize: number; total: number; search?: string; sort?: CatalogueSort; direction?: SortDirection };

export function CatalogueTable({ session, products, page, pageSize, total, search = '', sort = 'name', direction = 'asc' }: CatalogueTableProps) {
  const router = useRouter();
  const searchInput = useRef<HTMLInputElement>(null);
  const records = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (records.current) records.current.scrollTop = 0;
  }, [page, pageSize, search, sort, direction]);
  const [editing, setEditing] = useState<EditableProduct | 'new' | null>(null);
  const isOwner = session.membershipRole === 'OWNER';
  const editorTrigger = useRef<HTMLButtonElement | null>(null);
  const actions = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!isOwner) return;
    const closeOutside = (event: Event) => {
      const menu = actions.current;
      const target = event.target;
      if (!menu?.open || !(target instanceof Node) || menu.contains(target)) return;
      // WebKit may focus a non-tabbable ancestor between a tap and the button's click.
      if (event.type === 'focusin' && target instanceof HTMLElement && target.tabIndex < 0) return;
      menu.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [isOwner]);
  function openEditor(item: EditableProduct | 'new', trigger: HTMLButtonElement) {
    editorTrigger.current = trigger;
    setEditing(item);
    if (item === editing) focusEditor();
  }
  function closeEditor() {
    setEditing(null);
    editorTrigger.current?.focus();
  }
  function focusEditor() {
    const title = document.getElementById('product-editor-title');
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({ block: 'start' });
  }
  useEffect(() => {
    if (editing) focusEditor();
  }, [editing]);

  const [clearing, setClearing] = useState(false);
  const confirm = useConfirm();
  const activity = useActivity();
  const toast = useToast();
  const { t, formatNumber } = useI18n();

  function navigate(nextPage: number, nextPageSize = pageSize, nextSort = sort, nextDirection = direction) { router.replace(catalogueUrl(searchInput.current?.value ?? search, nextPage, nextPageSize, nextSort, nextDirection)); }
  function changePage(nextPage: number) { navigate(nextPage); }
  function changePageSize(nextPageSize: number) { navigate(1, nextPageSize); }
  function submitSearch(event: FormEvent<HTMLFormElement>) { event.preventDefault(); navigate(1); }
  function changeSort(nextSort: CatalogueSort) { navigate(1, pageSize, nextSort, nextSort === sort ? (direction === 'asc' ? 'desc' : 'asc') : naturalDirection(nextSort)); }
  async function clearCatalogue() {
    if (actions.current) {
      actions.current.open = false;
      actions.current.querySelector('summary')?.focus();
    }
    if (!await confirm({ title: t('catalogue.clearConfirmTitle'), description: t('catalogue.clearConfirmDescription'), confirmLabel: t('catalogue.clearConfirm'), tone: 'danger' })) return;
    setClearing(true);
    try {
      const response = await activity.run(t('catalogue.clearing'), () => mutatingFetch('/api/catalogue', { method: 'DELETE' }));
      const body = await response.json() as { deleted?: number; message?: string; code?: string };
      if (!response.ok) throw body;
      toast.show({ type: 'success', title: t('catalogue.cleared'), message: t('catalogue.deletedCount', { count: formatNumber(body.deleted ?? 0) }) });
      setEditing(null);
      router.replace('/catalogue');
      router.refresh?.();
    } catch (reason) {
      toast.show({ type: 'error', title: t('catalogue.clearFailed'), message: localizeApiError(reason, t) });
    } finally { setClearing(false); }
  }

  return <>
    <div className="catalogue-toolbar">
      <form onSubmit={submitSearch} role="search" data-validation-context="non-field"><label className="sr-only" htmlFor="catalogue-search">{t('catalogue.searchLabel')}</label><input id="catalogue-search" key={search} ref={searchInput} defaultValue={search} placeholder={t('catalogue.searchPlaceholder')} type="search" /><ListSearchSubmit label={t('catalogue.search')} /></form>
      {isOwner && <div className="catalogue-toolbar-actions">
        <button className="primary-button catalogue-add-button" onClick={event => openEditor('new', event.currentTarget)} type="button" aria-label={t('catalogue.add')}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 12h14M12 5v14" /></svg>
          <span>{t('catalogue.add')}</span>
        </button>
        <details className="catalogue-actions" ref={actions}
          onKeyDown={event => {
            if (event.key !== 'Escape') return;
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }}>
          <summary className="icon-button" aria-label={t('catalogue.actions')} title={t('catalogue.actions')}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
            </svg>
          </summary>
          <div>
            <LoadingButton className="danger-button" pending={clearing} pendingLabel={t('catalogue.clearing')}
              disabled={total === 0} onClick={() => void clearCatalogue()} type="button">{t('catalogue.clear')}</LoadingButton>
          </div>
        </details>
      </div>}
    </div>
    {editing === 'new' && isOwner && <ProductEditor onClose={closeEditor} />}
    {editing !== null && editing !== 'new' && isOwner && <ProductEditor onClose={closeEditor} product={editing} />}
    <MobileSortControl ascendingLabel={t('catalogue.ascending')} descendingLabel={t('catalogue.descending')} direction={direction} label={t('catalogue.sortBy')} onDirectionChange={() => changeSort(sort)} onSortChange={changeSort} options={[{ value: 'sku', label: t('catalogue.sku') }, { value: 'name', label: t('catalogue.name') }, { value: 'price', label: t('catalogue.price') }, { value: 'stock', label: t('catalogue.stock') }, { value: 'status', label: t('catalogue.status') }]} value={sort} />
    {products.length === 0 ? <p className="catalogue-empty" role="status">{search ? t('catalogue.noResults') : t('catalogue.empty')}</p> : <>
      <div ref={records} className="catalogue-table-wrap" role="region" aria-label={t('catalogue.tableCaption')} tabIndex={0}><table className="catalogue-table"><caption className="sr-only">{t('catalogue.tableCaption')}</caption><thead><tr><th className="table-row-index" scope="col">{t('catalogue.number')}</th><SortableHeader active={sort === 'sku'} direction={direction} label={t('catalogue.sku')} onClick={() => changeSort('sku')} /><SortableHeader active={sort === 'name'} direction={direction} label={t('catalogue.name')} onClick={() => changeSort('name')} /><SortableHeader active={sort === 'price'} direction={direction} label={t('catalogue.price')} onClick={() => changeSort('price')} /><SortableHeader active={sort === 'stock'} direction={direction} label={t('catalogue.stock')} onClick={() => changeSort('stock')} /><SortableHeader active={sort === 'status'} direction={direction} label={t('catalogue.status')} onClick={() => changeSort('status')} />{isOwner && <th scope="col"><span className="sr-only">{t('catalogue.actions')}</span></th>}</tr></thead><tbody>{products.map((product, index) => <CatalogueRow isOwner={isOwner} key={product.id ?? product.sku} onEdit={trigger => openEditor(product, trigger)} product={product} rowNumber={rowNumber(page, pageSize, index)} />)}</tbody></table></div>
      <div className="catalogue-cards">{products.map((product, index) => <CatalogueCard isOwner={isOwner} key={product.id ?? product.sku} onEdit={trigger => openEditor(product, trigger)} product={product} rowNumber={rowNumber(page, pageSize, index)} />)}</div>
    </>}
    {total > 0 && <TablePagination ariaLabel={t('catalogue.pages')} onPageChange={changePage} onPageSizeChange={changePageSize} page={page} pageSize={pageSize} total={total} />}
  </>;
}

function CatalogueRow({ product, isOwner, onEdit, rowNumber }: { product: EditableProduct; isOwner: boolean; onEdit: (trigger: HTMLButtonElement) => void; rowNumber: number }) {
  const { t, formatNumber } = useI18n();
  return <tr><td className="table-row-index">{formatNumber(rowNumber)}</td><td>{product.sku}</td><td><strong>{product.name}</strong><ProductPhotos product={product} />{product.aliases?.length ? <small>{product.aliases.join(', ')}</small> : null}</td><td><PriceLabel product={product} /></td><td>{product.stockQuantity === null || product.stockQuantity === undefined ? '—' : formatNumber(product.stockQuantity)}</td><td><Status active={product.active ?? true} /></td>{isOwner && <td><button className="text-button" onClick={event => onEdit(event.currentTarget)} type="button">{t('catalogue.edit')}</button></td>}</tr>;
}

function CatalogueCard({ product, isOwner, onEdit, rowNumber }: { product: EditableProduct; isOwner: boolean; onEdit: (trigger: HTMLButtonElement) => void; rowNumber: number }) {
  const { t, formatNumber } = useI18n();
  return (
    <article className="catalogue-card">
      <div className="catalogue-card-heading">
        <span className="catalogue-card-index">{t('catalogue.number')} {formatNumber(rowNumber)} · {t('catalogue.cardSku', { sku: product.sku })}</span>
        <Status active={product.active ?? true} />
      </div>
      <strong>{product.name}</strong><ProductPhotos product={product} />
      <div className="catalogue-card-actions">
        <dl>
          <div><dt>{t('catalogue.price')}</dt><dd><PriceLabel product={product} /></dd></div>
          <div><dt>{t('catalogue.stock')}</dt><dd>{product.stockQuantity == null ? '—' : formatNumber(product.stockQuantity)}</dd></div>
        </dl>
        {isOwner && <button className="text-button" onClick={event => onEdit(event.currentTarget)} type="button">{t('catalogue.edit')}</button>}
      </div>
    </article>
  );
}

function Status({ active }: { active: boolean }) { const { t } = useI18n(); return <span className={`catalogue-status${active ? ' is-active' : ''}`}>{active ? t('catalogue.active') : t('catalogue.inactive')}</span>; }
function PriceLabel({ product }: { product: EditableProduct }) { const { formatNumber } = useI18n(); return product.price === null || product.price === undefined ? '—' : <>{formatNumber(product.price, { maximumFractionDigits: 2 })}{product.currency ? ` ${product.currency}` : ''}</>; }
function rowNumber(page: number, pageSize: number, index: number) { return (Math.max(1, page) - 1) * pageSize + index + 1; }
function naturalDirection(sort: CatalogueSort): SortDirection { return sort === 'price' || sort === 'stock' ? 'desc' : 'asc'; }
function catalogueUrl(query: string, page: number, pageSize: number, sort: CatalogueSort, direction: SortDirection) { const params = new URLSearchParams(); if (query.trim()) params.set('search', query.trim()); if (sort !== 'name') params.set('sort', sort); if (direction !== 'asc') params.set('direction', direction); if (page > 1) params.set('page', String(page)); if (pageSize !== 25) params.set('pageSize', String(pageSize)); const serialized = params.toString(); return serialized ? `/catalogue?${serialized}` : '/catalogue'; }

function ProductPhotos({ product }: { product: EditableProduct }) {
  const { t, formatNumber } = useI18n();
  const [open, setOpen] = useState(false);
  const links = product.imageUrls?.flatMap(value => {
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? [url] : [];
    } catch { return []; }
  });
  if (!links?.length) return null;
  return <details className="catalogue-photos" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('catalogueSource.photos')} · {formatNumber(links.length)}</summary>
    {open && <div>{links.map((url, index) => {
      const label = t('catalogueSource.photo', { number: formatNumber(index + 1) });
      const embedded = url.origin === window.location.origin && /^\/api\/catalogue\/imports\/[a-f0-9-]{36}\/photos\/[a-z0-9_-]+\.(?:png|jpe?g|gif|webp)$/i.test(url.pathname);
      return <a key={index} href={url.href} target="_blank" rel="noopener noreferrer" aria-label={label + ' · ' + product.name}>
        {embedded ? <img src={url.href} alt={label} loading="lazy" decoding="async" width={68} height={68} /> : <>{label} · {url.hostname} ↗</>}
      </a>;
    })}</div>}
  </details>;
}
