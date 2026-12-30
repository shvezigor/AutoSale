import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ManagerOrder } from '../../../../packages/contracts/src/orders';
import type { OrderCommercialTermsSummary } from '../../../../packages/contracts/src/commercial';
import type { OrderPaymentSummary } from '../../../../packages/contracts/src/payments';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { OrderReviewPanel } from './order-review-panel';
import { ActivityProvider } from './activity-provider';
import { ToastProvider } from './toast-provider';
import { ConfirmProvider } from './confirm-provider';
import { I18nProvider } from '../i18n/i18n-provider';

function render(ui: ReactElement) {
  return rtlRender(<ConfirmProvider><ToastProvider><ActivityProvider>{ui}</ActivityProvider></ToastProvider></ConfirmProvider>);
}

function renderEnglish(ui: ReactElement) {
  return rtlRender(<I18nProvider locale="en" authenticated><ConfirmProvider><ToastProvider><ActivityProvider>{ui}</ActivityProvider></ToastProvider></ConfirmProvider></I18nProvider>);
}

const order: ManagerOrder = {
  id: '11111111-1111-4111-8111-111111111111',
  publicNumber: 'AS-260918',
  status: 'NEEDS_REVIEW',
  participantName: 'Олена',
  channel: 'INSTAGRAM',
  overallConfidence: 0.82,
  validationIssues: [],
  customer: { name: 'Олена', phone: '+380671234567', instagramUsername: 'olena' },
  delivery: { city: 'Київ', address: null, novaPoshtaBranch: '24' },
  items: [{ id: 'item-1', catalogId: 'UB-038-BLK', productName: 'Кросівки Urban Black', originalText: 'чорна модель 38', quantity: 1, color: 'Чорний', size: '38', confidence: 0.82, procurementStatus: 'UNASSESSED', procurementSource: null, procurementReason: null, stockAtDecision: null, availableAtDecision: null, reservation: null, unitPriceSnapshot: '1299.00', currencySnapshot: 'UAH', lineTotalSnapshot: '1299.00' }],
  procurementSummary: 'UNASSESSED',
  procurementHandedOffAt: null,
  supplierDispatch: null,
  shipment: null,
  canCreateShipment: false,
  catalogueCandidates: [{ sku: 'UB-038-BLK', name: 'Кросівки Urban Black' }],
  createdAt: '2026-08-26T12:00:00.000Z',
  sheetsExport: null,
  commercialTerms: null,
  paymentSummary: null,
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('OrderReviewPanel', () => {
  it('shows payment entry immediately after saving the first commercial calculation', async () => {
    const terms: OrderCommercialTermsSummary = {
      pricingStatus: 'READY', issueCodes: [], currency: 'UAH', itemsSubtotal: '1299.00',
      discountAmount: '0.00', deliveryAmount: '0.00', totalAmount: '1299.00',
      legalEntity: null, bankAccount: null, eligibleAccounts: [], version: 1, legacy: false,
    };
    const paymentSummary: OrderPaymentSummary = {
      expectedAmount: '1299.00', paidAmount: '0.00', remainingAmount: '1299.00',
      currency: 'UAH', status: 'UNPAID', payments: [],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path === '/api/auth/csrf') return new Response(JSON.stringify({ token: 'csrf-token' }), { status: 200 });
      if (path.endsWith('/commercial-terms/preview')) return new Response(JSON.stringify({ ...terms, version: 0, legacy: true }), { status: 200 });
      if (path.endsWith('/commercial-terms')) return new Response(JSON.stringify(terms), { status: 200 });
      if (path === `/api/orders/${order.id}`) return new Response(JSON.stringify({ ...order, commercialTerms: terms, paymentSummary }), { status: 200 });
      throw new Error(`Unexpected request: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={order} />);

    fireEvent.click(screen.getByRole('button', { name: 'Розрахувати суму' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Зберегти розрахунок' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Додати факт оплати' }));
    expect(screen.getByRole('dialog', { name: 'Додати факт оплати' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Додати факт оплати' })).toBeInTheDocument();
    expect(screen.getByText('Оплат ще немає.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/orders/${order.id}`);
  });

  it('explains when AI proposed the order from the conversation', () => {
    render(<OrderReviewPanel initialOrder={{
      ...order,
      intentDetection: { mode: 'AI_SUGGESTION', reason: 'MANAGER_REVIEW_MODE' },
    }} />);

    expect(screen.getByText('AI знайшов у діалозі домовленість про покупку. Перевірте дані перед підтвердженням.')).toBeInTheDocument();
  });

  it('offers a clear return to the originating orders table', () => {
    render(<OrderReviewPanel initialOrder={order} backHref="/orders?page=3&status=APPROVED" />);

    expect(screen.getByRole('link', { name: 'До таблиці замовлень' }))
      .toHaveAttribute('href', '/orders?page=3&status=APPROVED');
  });

  it('hides the save action until editable order data changes', () => {
    render(<OrderReviewPanel initialOrder={order} />);

    expect(screen.queryByRole('button', { name: 'Зберегти зміни' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Телефон'), { target: { value: '+380501112233' } });

    expect(screen.getByRole('button', { name: 'Зберегти зміни' })).toBeInTheDocument();
  });

  it('shows progress while approval is pending', async () => {
    let completeApproval!: (value: { ok: boolean; json: () => Promise<ManagerOrder> }) => void;
    const approval = new Promise<{ ok: boolean; json: () => Promise<ManagerOrder> }>((resolve) => {
      completeApproval = resolve;
    });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockReturnValueOnce(approval));
    render(<OrderReviewPanel initialOrder={order} />);

    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));

    const pendingButton = await screen.findByRole('button', { name: 'Підтверджуємо…' });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveAttribute('aria-busy', 'true');

    completeApproval({ ok: true, json: async () => ({ ...order, status: 'APPROVED' }) });
    await waitFor(() => expect(screen.getByText('Підтверджено')).toBeInTheDocument());
  });

  it('approves a complete order and shows the new status', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...order, status: 'APPROVED' }) }));
    render(<OrderReviewPanel initialOrder={order} />);

    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));

    await waitFor(() => expect(screen.getByText('Підтверджено')).toBeInTheDocument());
    expect(fetch).toHaveBeenCalledWith(`/api/orders/${order.id}/approve`, expect.objectContaining({ method: 'POST' }));
  });

  it('shows a pending Sheets export immediately after approval', async () => {
    const sheetsExport: NonNullable<ManagerOrder['sheetsExport']> = {
      status: 'PENDING', attempts: 0, rowNumber: null, lastAttemptAt: null,
      lastSyncedAt: null, errorSummary: null, retryAllowed: false,
    };
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...order, status: 'APPROVED', sheetsExport }) }));
    render(<OrderReviewPanel initialOrder={order} />);

    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити' }));

    await waitFor(() => expect(screen.getByText('Очікує синхронізації')).toBeInTheDocument());
  });

  it('does not allow approval when validation issues remain', () => {
    render(<OrderReviewPanel initialOrder={{
      ...order,
      validationIssues: ['customer.phone'],
      customer: { ...order.customer, phone: null },
    }} />);
    expect(screen.getByRole('button', { name: 'Підтвердити' })).toBeDisabled();
    expect(screen.getByText('Додайте номер телефону клієнта')).toBeInTheDocument();
    expect(screen.queryByText('customer.phone')).not.toBeInTheDocument();
  });

  it('shows one clear product hint for duplicate legacy AI issue paths', () => {
    render(<OrderReviewPanel initialOrder={{
      ...order,
      validationIssues: ['items[0].catalogId', 'items.0.catalogId', 'delivery.address'],
      delivery: { ...order.delivery, novaPoshtaBranch: '24' },
      items: [{ ...order.items[0]!, catalogId: null }],
    }} />);

    expect(screen.getAllByText('Для товару 1 виберіть позицію з каталогу')).toHaveLength(1);
    expect(screen.queryByText(/delivery\.address|items\[0\]/)).not.toBeInTheDocument();
  });

  it('saves manager corrections before approval', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...order, customer: { ...order.customer, phone: '+380501112233' } }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={order} />);
    fireEvent.change(screen.getByLabelText('Телефон'), { target: { value: '+380501112233' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
    await waitFor(() => expect(screen.getByText('Зміни збережено')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Зберегти зміни' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/orders/${order.id}`, expect.objectContaining({ method: 'PATCH' }));
  });

  it('explains an invalid item quantity beside the item and does not save', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={order} />);

    fireEvent.change(screen.getByLabelText('Кількість'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));

    expect(screen.getByLabelText('Кількість')).toHaveFocus();
    expect(screen.getByText('Значення має бути не менше 1.')).toHaveAttribute('id', 'order-item-item-1-quantity-error');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('marks a cleared customer name directly under the field', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={order} />);
    fireEvent.change(screen.getByLabelText('Ім’я'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
    expect(screen.getByLabelText('Ім’я')).toHaveFocus();
    expect(screen.getByText('Заповніть це поле.')).toHaveAttribute('id', 'order-customer-name-error');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets a manager correct an auto-approved order before fulfillment', async () => {
    const autoApproved = { ...order, status: 'AUTO_APPROVED' as const };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...autoApproved, status: 'NEEDS_REVIEW', items: [{ ...order.items[0]!, quantity: 2 }] }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={autoApproved} />);

    fireEvent.change(screen.getByLabelText('Кількість'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));

    await waitFor(() => expect(screen.getByText('Потребує перевірки')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Підтвердити' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/orders/${order.id}`, expect.objectContaining({ method: 'PATCH' }));
  });

  it('shows a successful Google Sheets synchronization with its row number', () => {
    render(<OrderReviewPanel initialOrder={{ ...order, status: 'APPROVED', sheetsExport: { status: 'SUCCEEDED', attempts: 1, rowNumber: 8, lastAttemptAt: '2026-08-27T08:00:00.000Z', lastSyncedAt: '2026-08-27T08:00:01.000Z', errorSummary: null, retryAllowed: false } }} />);
    expect(screen.getByText('Синхронізовано з Google Sheets')).toBeInTheDocument();
    expect(screen.getByText('Рядок 8')).toBeInTheDocument();
  });

  it('retries a failed recoverable export and changes its visible state to pending', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'PENDING', attempts: 2, rowNumber: null, lastAttemptAt: '2026-08-27T08:00:00.000Z', lastSyncedAt: null, errorSummary: null, retryAllowed: false }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={{ ...order, status: 'APPROVED', sheetsExport: { status: 'FAILED', attempts: 1, rowNumber: null, lastAttemptAt: '2026-08-27T08:00:00.000Z', lastSyncedAt: null, errorSummary: 'Google Sheets API returned HTTP 503', retryAllowed: true } }} />);

    expect(screen.getByText('Не вдалося синхронізувати замовлення. Спробуйте ще раз.')).toBeInTheDocument();
    expect(screen.queryByText('Google Sheets API returned HTTP 503')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Повторити синхронізацію' }));

    await waitFor(() => expect(screen.getByText('Очікує синхронізації')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(`/api/orders/${order.id}/sheets-export/retry`, expect.objectContaining({ method: 'POST' }));
  });

  it('previews an approved supplier order and replaces its local procurement state after dispatch', async () => {
    let finishRequest!: (value: { ok: boolean; json: () => Promise<{ deliveryId: string; status: string }> }) => void;
    const pendingRequest = new Promise<{ ok: boolean; json: () => Promise<{ deliveryId: string; status: string }> }>((resolve) => { finishRequest = resolve; });
    const approved = {
      ...order,
      status: 'APPROVED' as const,
      procurementSummary: 'NEEDS_ORDER' as const,
      items: order.items.map((item) => ({ ...item, procurementStatus: 'TO_ORDER' as const, procurementReason: 'STOCK_UNKNOWN' as const })),
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ orderId: order.id, companyName: 'Магазин', supplierName: 'Постачальник', items: [{ orderItemId: 'item-1', productName: 'Кросівки Urban Black', sku: 'UB-038-BLK', quantity: 1, color: 'Чорний', size: '38' }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockReturnValueOnce(pendingRequest);
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={approved} />);

    fireEvent.click(screen.getByRole('button', { name: 'Надіслати постачальнику' }));
    expect(await screen.findByText('Постачальник')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    expect(screen.getByRole('button', { name: 'Надсилаємо…' })).toHaveAttribute('aria-busy', 'true');
    finishRequest({ ok: true, json: async () => ({ deliveryId: 'delivery-1', status: 'PENDING' }) });
    await waitFor(() => expect(screen.getAllByText('Відправляється постачальнику').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Надіслати постачальнику' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/integrations/telegram/supplier/orders/${order.id}`, expect.objectContaining({ method: 'POST' }));
  });

  it('offers hand-off only when every item is ready', async () => {
    const ready = {
      ...order,
      status: 'APPROVED' as const,
      procurementSummary: 'READY' as const,
      items: order.items.map((item) => ({ ...item, procurementStatus: 'IN_STOCK' as const, procurementReason: 'MANUAL_IN_STOCK' as const })),
    };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...ready, procurementSummary: 'HANDED_OFF', procurementHandedOffAt: '2026-09-10T12:00:00.000Z' }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<OrderReviewPanel initialOrder={ready} />);

    fireEvent.click(screen.getByRole('button', { name: 'Передати у виконання' }));

    expect(await screen.findByRole('button', { name: 'Передаємо…' })).toHaveAttribute('aria-busy', 'true');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Передати у виконання' })).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(`/api/orders/${order.id}/hand-off`, expect.objectContaining({ method: 'POST' }));
  });

  it('translates review controls while preserving customer and product values', () => {
    renderEnglish(<OrderReviewPanel initialOrder={order} />);

    expect(screen.getByRole('link', { name: 'Back to orders table' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Order AS-260918' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Олена');
    expect(screen.getByLabelText('Product 1')).toHaveDisplayValue('UB-038-BLK — Кросівки Urban Black');
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument();
  });
});
