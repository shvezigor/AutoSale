import { toOrderListItem } from '../../../src/api/order-list-item';
import { getOrders } from '../../../src/api/orders';
import { OrdersTable } from '../../../src/components/orders-table';
import type { OrderStatus } from '../../../../../packages/contracts/src/orders';
import type { ProcurementSummary } from '../../../../../packages/contracts/src/procurement';
import type { ShipmentStatus } from '../../../../../packages/contracts/src/delivery';
import type { OrderPaymentStatus } from '../../../../../packages/contracts/src/payments';
import { getServerSession } from '../../../src/auth/session';
import { createTranslator } from '../../../src/i18n/translator';
import { WorkspaceNavigationReady } from '../../../src/components/workspace-navigation-timing';

export const dynamic = 'force-dynamic';

type OrderSort = 'product' | 'customer' | 'status' | 'procurement' | 'confidence' | 'date';
type SortDirection = 'asc' | 'desc';
type OrdersPageProps = { searchParams: Promise<{ page?: string | string[]; pageSize?: string | string[]; search?: string | string[]; status?: string | string[]; procurementStatus?: string | string[]; shipmentStatus?: string | string[]; paymentStatus?: string | string[]; sort?: string | string[]; direction?: string | string[] }> };

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const params = await searchParams;
  const page = positiveInteger(params.page) ?? 1;
  const pageSize = allowedPageSize(params.pageSize);
  const search = textParam(params.search);
  const status = statusParam(params.status);
  const procurementStatus = procurementStatusParam(params.procurementStatus);
  const shipmentStatus = shipmentStatusParam(params.shipmentStatus);
  const paymentStatus = paymentStatusParam(params.paymentStatus);
  const sort = sortParam(params.sort);
  const direction = directionParam(params.direction, sort);
  const [session, orders] = await Promise.all([
    getServerSession(),
    getOrders({ page, pageSize, sort, direction, ...(search ? { search } : {}), ...(status ? { status } : {}), ...(procurementStatus ? { procurementStatus } : {}), ...(shipmentStatus ? { shipmentStatus } : {}), ...(paymentStatus ? { paymentStatus } : {}) }),
  ]);
  const t = createTranslator(session?.locale ?? 'uk');
  return <main className="orders-layout orders-layout-content">
    <WorkspaceNavigationReady route="orders" />
    <section className="orders-content">
      <header className="orders-header">
        <h1>{t('orders.title')}</h1>
        <span className="list-result-count">{orders.total}</span>
        <p className="sr-only">{t('orders.description')}</p>
      </header>
      <OrdersTable direction={direction} orders={orders.items.map(toOrderListItem)} page={orders.page} pageSize={orders.pageSize} search={search} sort={sort} {...(status ? { status } : {})} {...(procurementStatus ? { procurementStatus } : {})} {...(shipmentStatus ? { shipmentStatus } : {})} {...(paymentStatus ? { paymentStatus } : {})} total={orders.total} />
    </section>
  </main>;
}

function positiveInteger(value: string | string[] | undefined) { const parsed = Number(Array.isArray(value) ? value[0] : value); return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null; }
function allowedPageSize(value: string | string[] | undefined) { const parsed = positiveInteger(value); return parsed && [10, 25, 50, 100].includes(parsed) ? parsed : 25; }
function textParam(value: string | string[] | undefined) { return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 200) ?? ''; }
function statusParam(value: string | string[] | undefined): OrderStatus | undefined { const candidate = Array.isArray(value) ? value[0] : value; return candidate && ['AI_PROCESSING', 'AI_FAILED', 'NEEDS_REVIEW', 'AUTO_APPROVED', 'APPROVED', 'CANCELLED'].includes(candidate) ? candidate as OrderStatus : undefined; }
function procurementStatusParam(value: string | string[] | undefined): ProcurementSummary | undefined { const candidate = Array.isArray(value) ? value[0] : value; return candidate && ['UNASSESSED', 'READY', 'PARTIALLY_READY', 'NEEDS_ORDER', 'SENDING', 'AWAITING_SUPPLIER', 'BLOCKED', 'HANDED_OFF'].includes(candidate) ? candidate as ProcurementSummary : undefined; }
function shipmentStatusParam(value: string | string[] | undefined): ShipmentStatus | undefined { const candidate = Array.isArray(value) ? value[0] : value; return candidate && ['DRAFT', 'CREATING', 'CREATED', 'ACCEPTED', 'IN_TRANSIT', 'DELIVERED', 'RETURNING', 'RETURNED', 'CANCELLED', 'FAILED'].includes(candidate) ? candidate as ShipmentStatus : undefined; }
function paymentStatusParam(value: string | string[] | undefined): OrderPaymentStatus | undefined { const candidate = Array.isArray(value) ? value[0] : value; return candidate && ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERPAID'].includes(candidate) ? candidate as OrderPaymentStatus : undefined; }
function sortParam(value: string | string[] | undefined): OrderSort { const candidate = Array.isArray(value) ? value[0] : value; return candidate && ['product', 'customer', 'status', 'procurement', 'confidence', 'date'].includes(candidate) ? candidate as OrderSort : 'date'; }
function directionParam(value: string | string[] | undefined, sort: OrderSort): SortDirection { const candidate = Array.isArray(value) ? value[0] : value; return candidate === 'asc' || candidate === 'desc' ? candidate : naturalDirection(sort); }
function naturalDirection(sort: OrderSort): SortDirection { return sort === 'confidence' || sort === 'date' ? 'desc' : 'asc'; }
