import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

import type { ManagerOrder } from '../../../../packages/contracts/src/orders';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));
vi.mock('next/link', () => ({
  default: ({ prefetch, children, ...props }: { prefetch?: boolean; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) =>
    <a {...props} data-prefetch={String(prefetch)}>{children}</a>,
}));

import { toOrderListItem } from '../api/order-list-item';
import { OrdersTable } from './orders-table';
import { I18nProvider } from '../i18n/i18n-provider';

const order: ManagerOrder = {
  id: '11111111-1111-4111-8111-111111111111',
  publicNumber: 'AS-260918',
  status: 'NEEDS_REVIEW',
  participantName: 'Davida Shvets',
  channel: 'INSTAGRAM',
  overallConfidence: 0.95,
  validationIssues: [],
  customer: { name: 'Ігор Швець', phone: '0976536783', instagramUsername: 'davidashvets' },
  delivery: { city: 'Луцьк', address: null, novaPoshtaBranch: '22 Кравчука' },
  items: [{ id: 'item-1', catalogId: 'VIN-1200', productName: 'Авангард VINARIT', originalText: 'двері 1200x2050', quantity: 1, color: null, size: '1200x2050', confidence: 0.95, procurementStatus: 'TO_ORDER', procurementSource: 'AUTO', procurementReason: 'STOCK_UNKNOWN', stockAtDecision: null, availableAtDecision: null, reservation: null, unitPriceSnapshot: '4870.00', currencySnapshot: 'UAH', lineTotalSnapshot: '4870.00' }],
  procurementSummary: 'NEEDS_ORDER',
  procurementHandedOffAt: null,
  supplierDispatch: null,
  shipment: null,
  canCreateShipment: false,
  catalogueCandidates: [],
  createdAt: '2026-09-08T09:30:00.000Z',
  sheetsExport: null,
  commercialTerms: null,
  paymentSummary: null,
};

afterEach(() => { cleanup(); push.mockReset(); replace.mockReset(); });

describe('OrdersTable', () => {
  it('links an appended order back to its own filtered page in both layouts', async () => {
    const callbacks: (() => void)[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        callbacks.push(() => this.callback([{ target, isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
      }
      disconnect() {}
    });
    const more = { ...toOrderListItem(order), id: 'extra', publicNumber: 'TEST-11' };
    const request = vi.fn().mockResolvedValue(Response.json({ items: [more], page: 2, pageSize: 10, total: 11 }));
    vi.stubGlobal('fetch', request);
    try {
      const initial = Array.from({ length: 10 }, (_, i) => ({ ...toOrderListItem(order), id: 'test-' + i }));
      render(<OrdersTable orders={initial} page={1} pageSize={10} total={11} search="TEST" sort="customer" direction="asc" />);
      await act(async () => callbacks.forEach(callback => callback()));
      expect(request).toHaveBeenCalledTimes(1);
      const links = screen.getAllByRole('link').filter(link => link.getAttribute('href')?.startsWith('/orders/extra?'));
      expect(links).toHaveLength(2);
      for (const link of links) expect(decodeURIComponent(link.getAttribute('href')!)).toBe('/orders/extra?returnTo=/orders?search=TEST&sort=customer&page=2&pageSize=10');
      expect(screen.getByRole('status')).toHaveTextContent('1–11 із 11');
    } finally { vi.unstubAllGlobals(); }
  });
  it('starts at the first record when the results page changes', () => {
    const { rerender } = render(<OrdersTable orders={[order]} page={1} pageSize={25} total={50} />);
    const region = screen.getByRole('region');
    region.scrollTop = 400;
    rerender(<OrdersTable orders={[order]} page={2} pageSize={25} total={50} />);
    expect(region.scrollTop).toBe(0);
  });

  it('projects only displayed fields and retains unnamed product text as a fallback', () => {
    const item = order.items[0]!;
    const row = toOrderListItem({
      ...order,
      items: [item, { ...item, productName: null }],
      paymentSummary: { expectedAmount: '20', paidAmount: '20', remainingAmount: '0', currency: 'UAH', status: 'PAID', payments: [] },
    });
    expect(row.paymentSummary).toEqual({ status: 'PAID' });
    expect(row).not.toHaveProperty('supplierDispatch');
    expect(row.items[0]).toEqual({ catalogId: item.catalogId, productName: item.productName, originalText: '' });
    expect(row.items[1]?.originalText).toBe(item.originalText);
  });

  it('does not prefetch every order detail from the desktop and mobile list', () => {
    render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);

    const detailLinks = screen.getAllByRole('link', { name: /Переглянути замовлення/ });
    expect(detailLinks).toHaveLength(2);
    for (const link of detailLinks) expect(link).toHaveAttribute('data-prefetch', 'false');
  });

  it('opens an order by clicking its row while keeping a clear link action', () => {
    render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);

    fireEvent.click(screen.getByRole('row', { name: /Авангард VINARIT/ }));
    expect(push).toHaveBeenCalledWith(`/orders/${order.id}`);

    push.mockReset();
    const action = screen.getAllByRole('link', { name: 'AS-260918 · Переглянути замовлення Davida Shvets: Авангард VINARIT' })[0]!;
    action.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(action);
    expect(push).not.toHaveBeenCalled();
  });

  it('preserves the current table query as the return destination', () => {
    render(<OrdersTable orders={[order]} page={3} pageSize={50} total={120} search="Ігор" status="APPROVED" procurementStatus="NEEDS_ORDER" />);
    const returnTo = '/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=NEEDS_ORDER&page=3&pageSize=50';
    const expected = `/orders/${order.id}?returnTo=${encodeURIComponent(returnTo)}`;

    fireEvent.click(screen.getByRole('row', { name: /Авангард VINARIT/ }));
    expect(push).toHaveBeenCalledWith(expected);
    expect(screen.getAllByRole('link', { name: /Переглянути замовлення/ })[0]).toHaveAttribute('href', expected);
  });

  it('keeps search, approval, procurement and pagination in the URL without scrolling to the top', () => {
    render(<OrdersTable orders={[order]} page={2} pageSize={25} total={60} search="Авангард" status="NEEDS_REVIEW" procurementStatus="NEEDS_ORDER" />);

    fireEvent.change(screen.getByLabelText('Пошук замовлень'), { target: { value: 'Ігор' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=NEEDS_REVIEW&procurementStatus=NEEDS_ORDER', { scroll: false });

    fireEvent.change(screen.getByLabelText('Статус замовлення'), { target: { value: 'APPROVED' } });
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=NEEDS_ORDER', { scroll: false });

    fireEvent.change(screen.getByLabelText('Комплектація'), { target: { value: 'READY' } });
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=READY', { scroll: false });

    fireEvent.change(screen.getByLabelText('Статус відправлення'), { target: { value: 'IN_TRANSIT' } });
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=READY&shipmentStatus=IN_TRANSIT', { scroll: false });

    fireEvent.click(screen.getByRole('button', { name: 'Сторінка 3' }));
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=READY&shipmentStatus=IN_TRANSIT&page=3', { scroll: false });
  });

  it('opens applied filters, retains them when folded, and resets only filters and page', () => {
    render(<OrdersTable orders={[order]} page={3} pageSize={50} total={132} search="Luna" sort="customer" direction="asc" status="APPROVED" shipmentStatus="DELIVERED" />);
    const toggle = screen.getByRole('button', { name: /Фільтри.*2/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    expect(screen.getByLabelText('Статус відправлення')).not.toBeVisible();
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(toggle);
    expect(screen.getByLabelText('Статус відправлення')).toHaveValue('DELIVERED');
    fireEvent.click(screen.getByRole('button', { name: 'Скинути фільтри' }));
    expect(replace).toHaveBeenCalledWith('/orders?search=Luna&sort=customer&pageSize=50', { scroll: false });
    expect(toggle).toHaveFocus();
    expect(screen.getByLabelText('Статус відправлення')).toHaveValue('');
  });

  it('provides a compact mobile card representation and an informative filtered empty state', () => {
    const { rerender } = render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);
    expect(document.querySelector('.orders-cards')).not.toBeNull();
    expect(document.querySelectorAll('.order-table-status')).toHaveLength(2);

    rerender(<OrdersTable orders={[]} page={1} pageSize={25} total={0} search="неіснуючий" />);
    expect(screen.getByRole('status')).toHaveTextContent('Замовлень за цим запитом не знайдено.');
  });

  it('renders order dates in the workspace timezone', () => {
    render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);

    expect(screen.getAllByText('08.09.2026, 12:30')).toHaveLength(2);
  });

  it('keeps order row numbers continuous across paginated desktop and mobile views', () => {
    render(<OrdersTable orders={[order]} page={2} pageSize={25} total={26} />);

    expect(screen.getByRole('columnheader', { name: '№' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '26' })).toBeInTheDocument();
    expect(document.querySelector('.orders-card-index')).toHaveTextContent('№ 26');
  });

  it('shows the readable order number in desktop and mobile layouts', () => {
    render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);

    expect(screen.getByRole('columnheader', { name: 'Замовлення' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^AS-260918 · Переглянути замовлення/ })).toHaveTextContent('AS-260918');
    expect(document.querySelector('.orders-card-index')).toHaveTextContent('AS-260918');
  });

  it('shows procurement status in the desktop table and mobile card', () => {
    render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);

    expect(screen.getByRole('columnheader', { name: 'Комплектація' })).toBeInTheDocument();
    expect(document.querySelectorAll('.procurement-badge')).toHaveLength(2);
    expect([...document.querySelectorAll('.procurement-badge')].every((badge) => badge.textContent === 'Потрібно замовити')).toBe(true);
  });

  it('filters and renders payment status across desktop, mobile, and return navigation', () => {
    const paidOrder: ManagerOrder = { ...order, paymentSummary: { expectedAmount: '4870.00', paidAmount: '4870.00', remainingAmount: '0.00', currency: 'UAH', status: 'PAID', payments: [] } };
    render(<OrdersTable orders={[paidOrder]} page={2} pageSize={25} total={30} search="Ігор" status="APPROVED" paymentStatus="PAID" />);

    expect(screen.getByLabelText('Статус оплати')).toHaveDisplayValue('Оплачено');
    expect(screen.getAllByText('Оплачено')).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('Статус оплати'), { target: { value: 'PARTIALLY_PAID' } });
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&paymentStatus=PARTIALLY_PAID', { scroll: false });

    const returnTo = '/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&paymentStatus=PAID&page=2';
    expect(screen.getAllByRole('link', { name: /Переглянути замовлення/ })[0])
      .toHaveAttribute('href', `/orders/${order.id}?returnTo=${encodeURIComponent(returnTo)}`);
  });

  it('shows unavailable payment state and treats payment filtering as a filtered empty state', () => {
    const { rerender } = render(<OrdersTable orders={[order]} page={1} pageSize={25} total={1} />);
    expect(screen.getAllByLabelText(/Спочатку розрахуйте/)).toHaveLength(2);
    rerender(<OrdersTable orders={[]} page={1} pageSize={25} total={0} paymentStatus="UNPAID" />);
    expect(screen.getByRole('status')).toHaveTextContent('Замовлень за цим запитом не знайдено.');
  });

  it('sorts from desktop headers and mobile controls while preserving filters', () => {
    render(<OrdersTable orders={[order]} page={2} pageSize={50} total={80} search="Ігор" status="APPROVED" procurementStatus="NEEDS_ORDER" shipmentStatus="IN_TRANSIT" sort="date" direction="desc" />);

    expect(screen.getByRole('columnheader', { name: /Дата/ })).toHaveAttribute('aria-sort', 'descending');
    fireEvent.click(screen.getByRole('button', { name: /Клієнт/ }));
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=NEEDS_ORDER&shipmentStatus=IN_TRANSIT&sort=customer&pageSize=50', { scroll: false });

    fireEvent.change(screen.getByLabelText('Сортувати за'), { target: { value: 'confidence' } });
    expect(replace).toHaveBeenCalledWith('/orders?search=%D0%86%D0%B3%D0%BE%D1%80&status=APPROVED&procurementStatus=NEEDS_ORDER&shipmentStatus=IN_TRANSIT&sort=confidence&pageSize=50', { scroll: false });
  });

  it('translates table controls and system values while preserving customer and product data', () => {
    render(<I18nProvider locale="en" authenticated><OrdersTable orders={[order]} page={1} pageSize={25} total={1} /></I18nProvider>);

    expect(screen.getByRole('table', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByLabelText('Order status')).toHaveDisplayValue('All statuses');
    expect(screen.getAllByText('Needs review')).toHaveLength(3);
    expect(screen.getAllByText('Needs ordering')).toHaveLength(3);
    expect(screen.getAllByText('09/08/2026, 12:30 PM')).toHaveLength(2);
    expect(screen.getAllByText('Ігор Швець')).toHaveLength(2);
    expect(screen.getAllByText('Авангард VINARIT')).toHaveLength(2);
  });
});
