import Link from 'next/link';
import { getOrder, getOrders } from '../../../../src/api/orders';
import { OrderReviewPanel } from '../../../../src/components/order-review-panel';
import { getServerSession } from '../../../../src/auth/session';
import { createTranslator } from '../../../../src/i18n/translator';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params, searchParams = Promise.resolve({}) }: { params: Promise<{ id: string }>; searchParams?: Promise<{ returnTo?: string | string[] }> }) {
  const { id } = await params;
  const [session, order, list, query] = await Promise.all([getServerSession(), getOrder(id), getOrders(), searchParams]);
  const locale = session?.locale ?? 'uk';
  const t = createTranslator(locale);
  const formatNumber = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'uk-UA').format;
  const backHref = safeOrdersReturn(query.returnTo);
  return <main className="order-detail-layout order-detail-layout-content"><section className="orders-rail"><h1>{t('orders.title')}</h1>{list.items.map((item) => <Link prefetch={false} className="order-row" data-selected={item.id === id} href={detailHref(item.id, backHref)} key={item.id}><span><strong>{item.participantName ?? t('orders.instagramCustomer')}</strong><small>{item.items[0]?.productName ?? item.items[0]?.originalText ?? t('orders.noProducts')}</small></span><b>{formatNumber(Math.round((item.overallConfidence ?? 0) * 100))}%</b></Link>)}</section><OrderReviewPanel backHref={backHref} initialOrder={order} role={session?.membershipRole ?? null} /></main>;
}

function safeOrdersReturn(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate && candidate.length <= 1_000 && (candidate === '/orders' || candidate.startsWith('/orders?')) ? candidate : '/orders';
}

function detailHref(orderId: string, backHref: string): string {
  return backHref === '/orders' ? `/orders/${orderId}` : `/orders/${orderId}?returnTo=${encodeURIComponent(backHref)}`;
}
