import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProductEditor } from './product-editor';
import { ActivityProvider } from './activity-provider';
import { ToastProvider } from './toast-provider';
import { I18nProvider } from '../i18n/i18n-provider';

function render(ui: React.ReactElement) { return rtlRender(<ToastProvider><ActivityProvider>{ui}</ActivityProvider></ToastProvider>); }
function renderEnglish(ui: React.ReactElement) { return rtlRender(<I18nProvider locale="en" authenticated><ToastProvider><ActivityProvider>{ui}</ActivityProvider></ToastProvider></I18nProvider>); }

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); refresh.mockReset(); });

describe('ProductEditor', () => {
  it('rejects unsupported images and protects removals of saved photos on dismissal', () => {
    const onClose = vi.fn();
    renderEnglish(<ProductEditor product={{ id: 'test', sku: 'test', name: 'Demo', imageUrls: ['https://example.com/photo.jpg'] }} onClose={onClose} />);
    const input = document.querySelector('input[type=file]')!;
    expect(input).toHaveAttribute('multiple');
    fireEvent.change(input, { target: { files: [new File(['bad'], 'invalid.txt', { type: 'text/plain' })] } });
    expect(screen.getByRole('button', { name: 'Add photos' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Check your photos');
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Discard/i);
  });

  it('promotes a saved photo, reorders with the arrows and persists that exact order', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const urls = [1, 2, 3].map(index => location.origin + '/api/catalogue/photos/11111111-1111-4111-8111-11111111111' + index);
    const close = vi.fn();
    renderEnglish(<ProductEditor product={{ id: 'test', name: 'Sample', sku: 'TEST', imageUrls: urls }} onClose={close} />);
    const button = (name: string) => screen.getByRole('button', { name });
    fireEvent.click(button('Set photo 3 as cover'));
    expect(button('Set photo 1 as cover')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('img')[0]).toHaveAttribute('src', new URL(urls[2]!).pathname + '?size=thumb');
    fireEvent.click(button('Move photo 2 down'));
    fireEvent.click(button('Cancel'));
    expect(screen.getByRole('alert')).toHaveTextContent(/Discard/i);
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(button('Keep editing'));
    fireEvent.submit(document.querySelector('#product-editor')!);
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).imageUrls).toEqual([urls[2], urls[1], urls[0]]);
  });

  it('shows required SKU and name errors below the fields and focuses SKU without saving', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<ProductEditor onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));

    expect(screen.getByLabelText('Артикул')).toHaveFocus();
    expect(screen.getByLabelText('Артикул')).toHaveAttribute('aria-describedby', 'product-sku-error');
    expect(screen.getByLabelText('Назва товару')).toHaveAttribute('aria-describedby', 'product-name-error');
    expect(screen.getAllByText('Заповніть це поле.')).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps invalid price, stock and currency inline until individually corrected', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<ProductEditor onClose={vi.fn()} product={{ sku: 'TEST-1', name: 'Тест' }} />);
    const price = screen.getByLabelText('Ціна');
    const stock = screen.getByLabelText('Залишок');
    const currency = screen.getByLabelText('Валюта');
    fireEvent.change(price, { target: { value: '-2' } });
    fireEvent.change(stock, { target: { value: '1.5' } });
    fireEvent.change(currency, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));
    expect(price).toHaveFocus();
    fireEvent.change(price, { target: { value: '22' } });
    expect(price).not.toHaveAttribute('aria-invalid');
    expect(stock).toHaveAttribute('aria-invalid', 'true');
    expect(currency).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('attaches duplicate aliases to the aliases field and does not save', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<ProductEditor onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Артикул'), { target: { value: 'LUNA-01' } });
    fireEvent.change(screen.getByLabelText('Назва товару'), { target: { value: 'Сукня Luna' } });
    fireEvent.change(screen.getByLabelText('Аліаси'), { target: { value: 'luna, luna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));

    expect(screen.getByLabelText('Аліаси')).toHaveFocus();
    expect(screen.getByLabelText('Аліаси')).toHaveAttribute('aria-describedby', expect.stringContaining('product-aliases-error'));
    expect(screen.getByText('Аліаси не мають повторюватися.')).toHaveAttribute('id', 'product-aliases-error');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('edits aliases and saves an existing product with csrf protection', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);

    const close = vi.fn();
    render(<ProductEditor product={{
      id: 'b6c1a440-a39d-41d1-b9c2-ebdac84d4c48',
      sku: 'LUNA-01',
      name: 'Сукня Luna',
      description: null,
      price: 2499,
      currency: 'uah',
      stockQuantity: 7,
      category: null,
      brand: null,
      aliases: ['luna'],
      color: null,
      size: null,
      imageUrls: ['https://example.com/luna.jpg'],
      attributes: { season: 'summer' },
      sourceId: '0ef24563-a181-4d36-b2c7-e457f5d3ece3',
      sourceRowKey: 'row-42',
      sourceUpdatedAt: '2026-08-31T09:00:00.000Z',
      createdAt: '2026-08-30T09:00:00.000Z',
      updatedAt: '2026-08-31T09:00:00.000Z',
      active: true,
    }} onClose={close} />);

    fireEvent.change(screen.getByLabelText('Аліаси'), { target: { value: 'luna, літня сукня' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/catalogue/b6c1a440-a39d-41d1-b9c2-ebdac84d4c48',
      expect.objectContaining({ method: 'PATCH', headers: expect.objectContaining({ 'content-type': 'application/json', 'x-csrf-token': 'csrf-token' }) }),
    ));
    const request = fetchMock.mock.calls.find(([path]) => path === '/api/catalogue/b6c1a440-a39d-41d1-b9c2-ebdac84d4c48')?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toEqual(expect.objectContaining({
      aliases: ['luna', 'літня сукня'],
      imageUrls: ['https://example.com/luna.jpg'],
      attributes: { season: 'summer' },
      currency: 'UAH',
    }));
    expect(JSON.parse(String(request.body))).not.toEqual(expect.objectContaining({
      id: expect.any(String),
      sourceId: expect.any(String),
      sourceRowKey: expect.any(String),
      sourceUpdatedAt: expect.any(String),
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    }));
    expect(close).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalled();
  });

  it('resets the form when another catalogue product is selected', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    const firstProduct = {
      id: 'first-product', sku: 'FIRST-01', name: 'Перший товар', stockQuantity: 2, aliases: ['перший'],
    };
    const secondProduct = {
      id: 'second-product', sku: 'SECOND-02', name: 'Другий товар', stockQuantity: null, aliases: ['другий'],
    };

    const view = render(<ProductEditor onClose={onClose} product={firstProduct} />);
    view.rerender(<ToastProvider><ActivityProvider><ProductEditor onClose={onClose} product={secondProduct} /></ActivityProvider></ToastProvider>);

    expect(screen.getByLabelText('Артикул')).toHaveValue('SECOND-02');
    expect(screen.getByLabelText('Назва товару')).toHaveValue('Другий товар');
    expect(screen.getByLabelText('Аліаси')).toHaveValue('другий');
    fireEvent.change(screen.getByLabelText('Залишок'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/catalogue/second-product',
      expect.objectContaining({ method: 'PATCH' }),
    ));
    const request = fetchMock.mock.calls.find(([path]) => path === '/api/catalogue/second-product')?.[1] as RequestInit;
    expect(JSON.parse(String(request.body))).toEqual(expect.objectContaining({ sku: 'SECOND-02', stockQuantity: 8 }));
  });

  it('shows a safe error message when saving fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: false });
    vi.stubGlobal('fetch', fetchMock);
    render(<ProductEditor onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Артикул'), { target: { value: 'LUNA-01' } });
    fireEvent.change(screen.getByLabelText('Назва товару'), { target: { value: 'Сукня Luna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Не вдалося зберегти товар. Спробуйте ще раз.'));
  });

  it('puts a safe server SKU issue under the SKU field', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) }).mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 400, code: 'VALIDATION_FAILED', issues: [{ field: 'sku', code: 'INVALID_SKU' }] }), { status: 400 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<ProductEditor onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Артикул'), { target: { value: 'LUNA-01' } });
    fireEvent.change(screen.getByLabelText('Назва товару'), { target: { value: 'Сукня Luna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));
    await waitFor(() => expect(screen.getByText('Перевірте введене значення.')).toHaveAttribute('id', 'product-sku-error'));
    expect(screen.getByLabelText('Артикул')).toHaveFocus();
  });

  it('recovers to a safe error message after a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('connection reset by peer')));
    render(<ProductEditor onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Артикул'), { target: { value: 'LUNA-01' } });
    fireEvent.change(screen.getByLabelText('Назва товару'), { target: { value: 'Сукня Luna' } });
    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Не вдалося зберегти товар. Спробуйте ще раз.'));
  });

  it('translates the editor without changing product values', () => {
    renderEnglish(<ProductEditor product={{ id: 'product-1', sku: 'LUNA-01', name: 'Сукня Luna', stockQuantity: 7 }} onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Edit product' })).toBeInTheDocument();
    expect(screen.getByLabelText('SKU')).toHaveValue('LUNA-01');
    expect(screen.getByLabelText('Product name')).toHaveValue('Сукня Luna');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });
});
