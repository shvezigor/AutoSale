'use client';

import type { OrderStatus } from '../../../../packages/contracts/src/orders';
import type { OrderListItem } from '../api/order-list-item';
import type { ProcurementSummary } from '../../../../packages/contracts/src/procurement';
import type { ShipmentStatus } from '../../../../packages/contracts/src/delivery';
import type { OrderPaymentStatus } from '../../../../packages/contracts/src/payments';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, memo, useCallback, MouseEvent, useContext, useRef, useState } from 'react';

import { ListSearchSubmit } from './list-search-submit';
import { OrderListMemory } from './order-list-memory';
import { useTablePages } from './use-table-pages';
import { TablePagination } from './table-pagination';
import { MobileSortControl, SortableHeader, type SortDirection } from './table-sort-control';
import { useI18n } from '../i18n/i18n-provider';
import type { Translator } from '../i18n/translator';

type OrderSort = 'product' | 'customer' | 'status' | 'procurement' | 'confidence' | 'date';
type OrdersTableProps = { orders: OrderListItem[]; page: number; pageSize: number; total: number; search?: string; status?: OrderStatus; procurementStatus?: ProcurementSummary; shipmentStatus?: ShipmentStatus; paymentStatus?: OrderPaymentStatus; sort?: OrderSort; direction?: SortDirection };

const orderKey = (order: OrderListItem) => order.id;

export function OrdersTable({ orders, page, pageSize, total, search = '', status, procurementStatus, shipmentStatus, paymentStatus, sort = 'date', direction = 'desc' }: OrdersTableProps) {
  const { t } = useI18n();
  const router = useRouter();
  const searchInput = useRef<HTMLInputElement>(null);
  const openOrder = useCallback((href: string) => router.push(href), [router]);
  const pageUrl = (target: number) => ordersUrl(search, status ?? '', procurementStatus ?? '', shipmentStatus ?? '', paymentStatus ?? '', target, pageSize, sort, direction);
  const memory = useContext(OrderListMemory);
  const { records, cards, rows, pagination, remember } = useTablePages({
    memory,
    endpoint: '/orders/rows', initial: orders, page, pageSize, total, sort, direction, keyOf: orderKey, url: pageUrl(page),
  });
  function rememberOrder(event: MouseEvent<HTMLDivElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.target instanceof Element) remember(event.target);
  }
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | ''>(status ?? '');
  const [selectedProcurement, setSelectedProcurement] = useState<ProcurementSummary | ''>(procurementStatus ?? '');
  const [selectedShipment, setSelectedShipment] = useState<ShipmentStatus | ''>(shipmentStatus ?? '');
  const [selectedPayment, setSelectedPayment] = useState<OrderPaymentStatus | ''>(paymentStatus ?? '');
  const filterCount = [selectedStatus, selectedProcurement, selectedShipment, selectedPayment].filter(Boolean).length;
  const [filtersOpen, setFiltersOpen] = useState(filterCount > 0);
  const filterToggle = useRef<HTMLButtonElement>(null);
  function resetFilters() {
    setSelectedStatus('');
    setSelectedProcurement('');
    setSelectedShipment('');
    setSelectedPayment('');
    navigate(1, pageSize, '', '', '', '');
    filterToggle.current?.focus();
  }
  const navigate = (nextPage: number, nextPageSize = pageSize, nextStatus = selectedStatus, nextProcurement = selectedProcurement, nextShipment = selectedShipment, nextPayment = selectedPayment, nextSort = sort, nextDirection = direction) => router.replace(ordersUrl(searchInput.current?.value ?? search, nextStatus, nextProcurement, nextShipment, nextPayment, nextPage, nextPageSize, nextSort, nextDirection), { scroll: false });
  const submitSearch = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); navigate(1); };
  const changeStatus = (value: OrderStatus | '') => { setSelectedStatus(value); navigate(1, pageSize, value); };
  const changeProcurement = (value: ProcurementSummary | '') => { setSelectedProcurement(value); navigate(1, pageSize, selectedStatus, value); };
  const changeSort = (nextSort: OrderSort) => navigate(1, pageSize, selectedStatus, selectedProcurement, selectedShipment, selectedPayment, nextSort, nextSort === sort ? (direction === 'asc' ? 'desc' : 'asc') : naturalDirection(nextSort));
  const returnTo = pageUrl(page);
  const statuses: Array<{ value: OrderStatus | ''; label: string }> = [
    { value: '', label: t('orders.allStatuses') }, { value: 'NEEDS_REVIEW', label: t('orders.needsReview') }, { value: 'AUTO_APPROVED', label: t('orders.autoApproved') }, { value: 'APPROVED', label: t('orders.approved') }, { value: 'AI_PROCESSING', label: t('orders.aiProcessing') }, { value: 'AI_FAILED', label: t('orders.aiFailed') }, { value: 'CANCELLED', label: t('orders.cancelled') },
  ];
  const procurementStatuses: Array<{ value: ProcurementSummary | ''; label: string }> = [
    { value: '', label: t('orders.allProcurement') }, { value: 'UNASSESSED', label: t('orders.unassessed') }, { value: 'READY', label: t('orders.ready') }, { value: 'PARTIALLY_READY', label: t('orders.partiallyReady') }, { value: 'NEEDS_ORDER', label: t('orders.needsOrder') }, { value: 'SENDING', label: t('orders.sending') }, { value: 'AWAITING_SUPPLIER', label: t('orders.awaitingSupplier') }, { value: 'BLOCKED', label: t('orders.blocked') }, { value: 'HANDED_OFF', label: t('orders.handedOff') },
  ];
  const shipmentStatuses: Array<{ value: ShipmentStatus | ''; label: string }> = [
    { value: '', label: t('orders.allShipments') }, { value: 'DRAFT', label: t('orders.draft') }, { value: 'CREATING', label: t('orders.creating') }, { value: 'CREATED', label: t('orders.created') }, { value: 'ACCEPTED', label: t('orders.accepted') }, { value: 'IN_TRANSIT', label: t('orders.inTransit') }, { value: 'DELIVERED', label: t('orders.delivered') }, { value: 'RETURNING', label: t('orders.returning') }, { value: 'RETURNED', label: t('orders.returned') }, { value: 'CANCELLED', label: t('orders.cancelled') }, { value: 'FAILED', label: t('orders.failed') },
  ];
  const paymentStatuses: Array<{ value: OrderPaymentStatus | ''; label: string }> = [
    { value: '', label: t('orders.allPaymentStatuses') }, { value: 'UNPAID', label: t('orders.paymentUnpaid') }, { value: 'PARTIALLY_PAID', label: t('orders.paymentPartial') }, { value: 'PAID', label: t('orders.paymentPaid') }, { value: 'OVERPAID', label: t('orders.paymentOverpaid') },
  ];

  return <>
    <div className="orders-toolbar">
      <form onSubmit={submitSearch} role="search" data-validation-context="non-field"><label className="sr-only" htmlFor="orders-search">{t('orders.searchLabel')}</label><input id="orders-search" key={search} ref={searchInput} defaultValue={search} placeholder={t('orders.searchPlaceholder')} type="search" /><ListSearchSubmit label={t('orders.search')} /></form>
      <button type="button" className="secondary-button orders-filter-toggle" ref={filterToggle}
        aria-controls="order-filters" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M3 7h4m5 0h9M3 17h9m5 0h4" /><circle cx="9.5" cy="7" r="2.5" /><circle cx="14.5" cy="17" r="2.5" />
        </svg>
        {t('orders.filters')}{filterCount > 0 && <b>{filterCount}</b>}
      </button>
      <div id="order-filters" hidden={!filtersOpen}>
        <label className="orders-status-filter"><span>{t('orders.orderStatus')}</span><select aria-label={t('orders.orderStatus')} onChange={(event) => changeStatus(event.target.value as OrderStatus | '')} value={selectedStatus}>{statuses.map((item) => <option key={item.value || 'all'} value={item.value}>{item.label}</option>)}</select></label>
        <label className="orders-status-filter"><span>{t('orders.procurement')}</span><select aria-label={t('orders.procurement')} onChange={(event) => changeProcurement(event.target.value as ProcurementSummary | '')} value={selectedProcurement}>{procurementStatuses.map((item) => <option key={item.value || 'all'} value={item.value}>{item.label}</option>)}</select></label>
        <label className="orders-status-filter"><span>{t('orders.shipmentStatus')}</span><select aria-label={t('orders.shipmentStatus')} onChange={(event) => { const value = event.target.value as ShipmentStatus | ''; setSelectedShipment(value); navigate(1, pageSize, selectedStatus, selectedProcurement, value); }} value={selectedShipment}>{shipmentStatuses.map((item) => <option key={item.value || 'all'} value={item.value}>{item.label}</option>)}</select></label>
        <label className="orders-status-filter"><span>{t('orders.paymentStatus')}</span><select aria-label={t('orders.paymentStatus')} onChange={(event) => { const value = event.target.value as OrderPaymentStatus | ''; setSelectedPayment(value); navigate(1, pageSize, selectedStatus, selectedProcurement, selectedShipment, value); }} value={selectedPayment}>{paymentStatuses.map((item) => <option key={item.value || 'all'} value={item.value}>{item.label}</option>)}</select></label>
        {filterCount > 0 && <button className="text-button" type="button" onClick={resetFilters}>{t('orders.resetFilters')}</button>}
      </div>
    </div>
    <MobileSortControl ascendingLabel={t('orders.ascending')} descendingLabel={t('orders.descending')} direction={direction} label={t('orders.sortBy')} onDirectionChange={() => changeSort(sort)} onSortChange={changeSort} options={[{ value: 'product', label: t('orders.product') }, { value: 'customer', label: t('orders.customer') }, { value: 'status', label: t('orders.status') }, { value: 'procurement', label: t('orders.procurement') }, { value: 'confidence', label: t('orders.confidence') }, { value: 'date', label: t('orders.date') }]} value={sort} />
    {rows.length === 0 ? <p className="orders-empty" role="status">{search || status || procurementStatus || shipmentStatus || paymentStatus ? t('orders.noResults') : t('orders.empty')}</p> : <>
      <div ref={records} onClickCapture={rememberOrder} className="orders-table-wrap" role="region" aria-label={t('orders.table')} tabIndex={0}><table aria-label={t('orders.table')} className="orders-table"><thead><tr><th className="table-row-index" scope="col">{t('orders.number')}</th><th scope="col">{t('orders.orderNumber')}</th><SortableHeader active={sort === 'product'} direction={direction} label={t('orders.product')} onClick={() => changeSort('product')} /><SortableHeader active={sort === 'customer'} direction={direction} label={t('orders.customer')} onClick={() => changeSort('customer')} /><th scope="col">{t('orders.delivery')}<span className="sr-only"> / {t('orders.shipment')}</span></th><SortableHeader active={sort === 'status'} direction={direction} label={t('orders.status')} onClick={() => changeSort('status')} /><th scope="col">{t('orders.payment')}</th><SortableHeader active={sort === 'procurement'} direction={direction} label={t('orders.procurement')} onClick={() => changeSort('procurement')} /><SortableHeader active={sort === 'confidence'} direction={direction} label={t('orders.confidence')} onClick={() => changeSort('confidence')} /><SortableHeader active={sort === 'date'} direction={direction} label={t('orders.date')} onClick={() => changeSort('date')} /></tr></thead><tbody>{rows.map((order, index) => <OrderRow href={orderDetailUrl(order.id, returnTo)} key={order.id} order={order} onOpen={openOrder} rowNumber={rowNumber(page, pageSize, index)} />)}</tbody></table></div>
      <div ref={cards} onClickCapture={rememberOrder} className="orders-cards">{rows.map((order, index) => <OrderCard href={orderDetailUrl(order.id, returnTo)} key={order.id} order={order} rowNumber={rowNumber(page, pageSize, index)} />)}</div>
    </>}
    {total > 0 && <TablePagination ariaLabel={t('orders.pages')} onPageChange={(nextPage) => navigate(nextPage)} onPageSizeChange={(nextPageSize) => navigate(1, nextPageSize)} page={page} pageSize={pageSize} {...pagination} />}
  </>;
}

const OrderRow = memo(function OrderRow({ order, href, onOpen, rowNumber }: { order: OrderListItem; href: string; onOpen: (href: string) => void; rowNumber: number }) {
  const { t, formatDate, formatNumber } = useI18n();
  return <tr className="orders-table-row" onClick={() => onOpen(href)}><td className="table-row-index">{formatNumber(rowNumber)}</td><td className="order-public-number"><Link aria-label={`${order.publicNumber} · ${viewLabel(order, t)}`} className="order-number-link" href={href} onClick={(event: MouseEvent<HTMLAnchorElement>) => event.stopPropagation()} prefetch={false}>{order.publicNumber}</Link></td><td><strong>{productLabel(order, t)}</strong><small>{productMeta(order, t, formatNumber)}</small></td><td><strong>{customerLabel(order, t)}</strong><small>{contactLabel(order, t)}</small></td><td><span className="order-delivery">{deliveryLabel(order, t)}</span><small className="order-shipment"><span className="sr-only">{t('orders.shipment')} </span>{shipmentLabel(order, t)}</small></td><td><OrderStatusBadge status={order.status} /></td><td><PaymentStatusBadge summary={order.paymentSummary} /></td><td><ProcurementBadge status={order.procurementSummary} /></td><td className="order-confidence">{confidenceLabel(order, formatNumber)}</td><td className="orders-date-column"><time dateTime={order.createdAt}>{dateLabel(order.createdAt, formatDate)}</time></td></tr>;
});

const OrderCard = memo(function OrderCard({ order, href, rowNumber }: { order: OrderListItem; href: string; rowNumber: number }) {
  const { t, formatDate, formatNumber } = useI18n();
  return (
    <Link aria-label={viewLabel(order, t)} className="orders-card" href={href} prefetch={false}>
      <div className="orders-card-heading">
        <span className="orders-card-index">{t('orders.number')} {formatNumber(rowNumber)} · {order.publicNumber}</span>
        <OrderStatusBadge status={order.status} />
      </div>
      <strong>{productLabel(order, t)}</strong>
      <small>{productMeta(order, t, formatNumber)}</small>
      <dl>
        <div><dt>{t('orders.customer')}</dt><dd>{customerLabel(order, t)}</dd></div>
        <div><dt>{t('orders.delivery')}</dt><dd>{deliveryLabel(order, t)}</dd></div>
        <div><dt>{t('orders.shipment')}</dt><dd>{shipmentLabel(order, t)}</dd></div>
        <div><dt>{t('orders.payment')}</dt><dd><PaymentStatusBadge summary={order.paymentSummary} /></dd></div>
        <div><dt>{t('orders.procurement')}</dt><dd><ProcurementBadge status={order.procurementSummary} /></dd></div>
        <div><dt>{t('orders.confidence')}</dt><dd>{confidenceLabel(order, formatNumber)}</dd></div>
      </dl>
      <div className="orders-card-actions">
        <time dateTime={order.createdAt}>{dateLabel(order.createdAt, formatDate)}</time>
        <span>{t('orders.view')} <span aria-hidden="true">→</span></span>
      </div>
    </Link>
  );
});

function OrderStatusBadge({ status }: { status: OrderStatus }) { const { t } = useI18n(); return <span className={`order-table-status status-${status.toLowerCase()}`}>{statusLabel(status, t)}</span>; }
function ProcurementBadge({ status }: { status: ProcurementSummary }) { const { t } = useI18n(); return <span className={`procurement-badge procurement-${status.toLowerCase()}`}>{procurementLabel(status, t)}</span>; }
function PaymentStatusBadge({ summary }: { summary: OrderListItem['paymentSummary'] }) { const { t } = useI18n(); if (!summary) return <span aria-label={t('orders.paymentUnavailable')}>—</span>; return <span className={`payment-status payment-${summary.status.toLowerCase()}`}>{paymentStatusLabel(summary.status, t)}</span>; }
function productLabel(order: OrderListItem, t: Translator) { const labels = order.items.map((item) => item.productName ?? item.originalText).filter(Boolean); return labels.length > 0 ? labels.join(', ') : t('orders.noProducts'); }
function productMeta(order: OrderListItem, t: Translator, formatNumber: (value: number) => string) { const sku = order.items.map((item) => item.catalogId).filter(Boolean).join(', '); const extra = order.items.length > 1 ? t('orders.itemCount', { count: formatNumber(order.items.length) }) : ''; return [sku || t('orders.noSku'), extra].filter(Boolean).join(' · '); }
function customerLabel(order: OrderListItem, t: Translator) { return order.customer.name ?? order.participantName ?? t('orders.instagramCustomer'); }
function contactLabel(order: OrderListItem, t: Translator) { return order.customer.phone ?? (order.customer.instagramUsername ? `@${order.customer.instagramUsername.replace(/^@/, '')}` : t('orders.noContact')); }
function deliveryLabel(order: OrderListItem, t: Translator) { return [order.delivery.city, order.delivery.novaPoshtaBranch ?? order.delivery.address].filter(Boolean).join(', ') || t('orders.notSpecified'); }
function shipmentLabel(order: OrderListItem, t: Translator) { if (!order.shipment) return t('orders.shipmentNotCreated'); const status = shipmentStatusLabel(order.shipment.status, t); return order.shipment.trackingNumber ? `${status} · ${order.shipment.trackingNumber}` : status; }
function confidenceLabel(order: OrderListItem, formatNumber: (value: number) => string) { return `${formatNumber(Math.round((order.overallConfidence ?? 0) * 100))}%`; }
function viewLabel(order: OrderListItem, t: Translator) { return t('orders.viewLabel', { customer: order.participantName ?? order.customer.name ?? t('orders.instagramCustomer'), product: productLabel(order, t) }); }
function dateLabel(value: string, formatDate: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string) { return formatDate(value, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function rowNumber(page: number, pageSize: number, index: number) { return (Math.max(1, page) - 1) * pageSize + index + 1; }
function statusLabel(status: OrderStatus, t: Translator) { return ({ AI_PROCESSING: t('orders.aiProcessing'), AI_FAILED: t('orders.aiFailed'), NEEDS_REVIEW: t('orders.needsReview'), AUTO_APPROVED: t('orders.autoApproved'), APPROVED: t('orders.approved'), CANCELLED: t('orders.cancelled') } satisfies Record<OrderStatus, string>)[status]; }
function procurementLabel(status: ProcurementSummary, t: Translator) { return ({ UNASSESSED: t('orders.unassessed'), READY: t('orders.ready'), PARTIALLY_READY: t('orders.partiallyReady'), NEEDS_ORDER: t('orders.needsOrder'), SENDING: t('orders.sending'), AWAITING_SUPPLIER: t('orders.awaitingSupplier'), BLOCKED: t('orders.blocked'), HANDED_OFF: t('orders.handedOff') } satisfies Record<ProcurementSummary, string>)[status]; }
function shipmentStatusLabel(status: ShipmentStatus, t: Translator) { return ({ DRAFT: t('orders.draft'), CREATING: t('orders.creating'), CREATED: t('orders.created'), ACCEPTED: t('orders.accepted'), IN_TRANSIT: t('orders.inTransit'), DELIVERED: t('orders.delivered'), RETURNING: t('orders.returning'), RETURNED: t('orders.returned'), CANCELLED: t('orders.cancelled'), FAILED: t('orders.failed') } satisfies Record<ShipmentStatus, string>)[status]; }
function paymentStatusLabel(status: OrderPaymentStatus, t: Translator) { return ({ UNPAID: t('orders.paymentUnpaid'), PARTIALLY_PAID: t('orders.paymentPartial'), PAID: t('orders.paymentPaid'), OVERPAID: t('orders.paymentOverpaid') } satisfies Record<OrderPaymentStatus, string>)[status]; }
function naturalDirection(sort: OrderSort): SortDirection { return sort === 'confidence' || sort === 'date' ? 'desc' : 'asc'; }
function ordersUrl(query: string, status: OrderStatus | '', procurementStatus: ProcurementSummary | '', shipmentStatus: ShipmentStatus | '', paymentStatus: OrderPaymentStatus | '', page: number, pageSize: number, sort: OrderSort, direction: SortDirection) { const params = new URLSearchParams(); if (query.trim()) params.set('search', query.trim()); if (status) params.set('status', status); if (procurementStatus) params.set('procurementStatus', procurementStatus); if (shipmentStatus) params.set('shipmentStatus', shipmentStatus); if (paymentStatus) params.set('paymentStatus', paymentStatus); if (sort !== 'date') params.set('sort', sort); if (direction !== naturalDirection(sort)) params.set('direction', direction); if (page > 1) params.set('page', String(page)); if (pageSize !== 25) params.set('pageSize', String(pageSize)); const value = params.toString(); return value ? `/orders?${value}` : '/orders'; }
function orderDetailUrl(orderId: string, returnTo: string) { return returnTo === '/orders' ? `/orders/${orderId}` : `/orders/${orderId}?returnTo=${encodeURIComponent(returnTo)}`; }
