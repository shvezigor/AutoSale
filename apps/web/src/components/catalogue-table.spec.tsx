import { cleanup, fireEvent, render as rtlRender, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const { mutatingFetch } = vi.hoisted(() => ({ mutatingFetch: vi.fn() }));
vi.mock('../auth/csrf-fetch', () => ({ mutatingFetch }));

import { CatalogueTable } from './catalogue-table';
import { ActivityProvider } from './activity-provider';
import { ToastProvider } from './toast-provider';
import { ConfirmProvider } from './confirm-provider';
import { I18nProvider } from '../i18n/i18n-provider';

function render(ui: React.ReactElement) { return rtlRender(<ToastProvider><ActivityProvider><ConfirmProvider>{ui}</ConfirmProvider></ActivityProvider></ToastProvider>); }
function renderEnglish(ui: React.ReactElement) { return rtlRender(<I18nProvider locale="en" authenticated><ToastProvider><ActivityProvider><ConfirmProvider>{ui}</ConfirmProvider></ActivityProvider></ToastProvider></I18nProvider>); }

const product = {
  id: 'b6c1a440-a39d-41d1-b9c2-ebdac84d4c48',
  sku: 'LUNA-01',
  name: 'Сукня Luna',
  description: null,
  price: 2499,
  currency: 'UAH',
  stockQuantity: 7,
  category: null,
  brand: null,
  aliases: ['luna'],
  color: null,
  size: null,
  imageUrls: [],
  attributes: {},
  active: true,
};

// jsdom has the element but no native modal lifecycle. Browser acceptance exercises the real dialog.
const originalDialog = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);
beforeAll(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
});
afterAll(() => {
  for (const key of ['showModal', 'close'] as const) {
    if (originalDialog[key]) Object.defineProperty(HTMLDialogElement.prototype, key, originalDialog[key]);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

afterEach(() => { cleanup(); replace.mockReset(); mutatingFetch.mockReset(); });

describe('CatalogueTable', () => {
  it('shows the private cover in both layouts, opens only the selected photo and cycles with the keyboard', async () => {
    const manual = location.origin + '/api/catalogue/photos/' + product.id;
    const excel = location.origin + '/api/catalogue/imports/' + product.id + '/photos/image1.png';
    const other = 'https://example.com/third.jpg';
    const item = { ...product, imageUrls: [manual, excel, other, 'javascript:invalid', 'https://user:pass@example.com/'] };
    renderEnglish(<CatalogueTable session={{ membershipRole: 'MANAGER' }} products={[item]} page={1} pageSize={25} total={1} />);
    const covers = screen.getAllByRole('button', { name: 'View photos of ' + product.name });
    expect(covers).toHaveLength(2);
    expect(covers[0]).toHaveTextContent('+2');
    expect(covers[0]?.querySelector('img')).toHaveAttribute('src', manual + '?size=thumb');
    expect(document.querySelector('img[src="' + excel + '"]')).toBeNull();
    fireEvent.click(covers[0]!);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', manual);
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    expect(within(dialog).queryByRole('img')).toBeNull();
    expect(within(dialog).getByRole('link')).toHaveAttribute('href', other);
    expect(within(dialog).getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous photo' }));
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', excel);
    fireEvent.error(within(dialog).getByRole('img'));
    expect(within(dialog).getByRole('status')).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next photo' }));
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', manual);
  });

  it('keeps a single external entry as a link and ignores unsafe URLs', () => {
    const item = { ...product, imageUrls: ['https://example.com/a.jpg', 'file:///private', 'invalid'] };
    renderEnglish(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[item]} page={1} pageSize={25} total={1} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'View photos of ' + product.name })[1]!);
    expect(screen.getByRole('link')).toHaveAttribute('href', item.imageUrls[0]);
    expect(screen.queryByRole('button', { name: 'Next photo' })).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('returns to the first record after sorting while keeping the current column in view', () => {
    const table = (sort: 'name' | 'price') => (
      <ToastProvider><ActivityProvider><ConfirmProvider>
        <CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={1} sort={sort} />
      </ConfirmProvider></ActivityProvider></ToastProvider>
    );
    const { rerender } = rtlRender(table('name'));
    const region = screen.getByRole('region');
    region.scrollTop = 400;
    region.scrollLeft = 40;
    rerender(table('price'));
    expect(region.scrollTop).toBe(0);
    expect(region.scrollLeft).toBe(40);
  });

  it('orders catalogue columns as number, SKU, name, price, stock and status and keeps numbering across pages', () => {
    render(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={2} pageSize={25} total={26} />);

    const table = screen.getByRole('table', { name: 'Товари каталогу' });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent?.replace(/[↑↓↕]/g, ''))).toEqual(['№', 'Артикул', 'Назва', 'Ціна', 'Залишок', 'Статус', 'Дії']);
    expect(within(table).getByRole('cell', { name: '26' })).toBeInTheDocument();
    expect(document.querySelector('.catalogue-card-index')).toHaveTextContent('№ 26');
  });

  it('shows catalogue rows but no editing controls to a manager', () => {
    render(<CatalogueTable session={{ membershipRole: 'MANAGER' }} products={[product]} page={1} pageSize={25} total={1} />);

    expect(screen.getByText('LUNA-01')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Редагувати' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Додати товар' })).not.toBeInTheDocument();
  });

  it('lets an owner open the product editor and search the catalogue', () => {
    render(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={26} />);

    fireEvent.click(screen.getByRole('button', { name: 'Додати товар' }));
    expect(screen.getByRole('heading', { name: 'Новий товар' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }));
    fireEvent.change(screen.getByLabelText('Пошук товарів'), { target: { value: 'Luna' } });
    fireEvent.submit(screen.getByRole('search'));
    expect(replace).toHaveBeenCalledWith('/catalogue?search=Luna');
  });

  it('shows numbered pagination and lets the user change the rows per page', () => {
    render(<CatalogueTable session={{ membershipRole: 'MANAGER' }} products={[product]} page={2} pageSize={25} total={60} search="Luna" />);

    expect(screen.getByRole('navigation', { name: 'Сторінки каталогу' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Сторінка 2' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('26–50 із 60')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Сторінка 3' }));
    expect(replace).toHaveBeenCalledWith('/catalogue?search=Luna&page=3');

    fireEvent.change(screen.getByLabelText('Рядків на сторінці'), { target: { value: '50' } });
    expect(replace).toHaveBeenCalledWith('/catalogue?search=Luna&pageSize=50');
  });

  it('protects unsaved values and returns focus after an explicit discard', () => {
    render(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={1} />);
    const trigger = screen.getByRole('button', { name: 'Додати товар' });
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Новий товар' });
    fireEvent.change(screen.getByLabelText('Артикул'), { target: { value: 'TEST-99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }));
    fireEvent.click(screen.getByRole('button', { name: 'Продовжити' }));
    expect(screen.getByLabelText('Артикул')).toHaveValue('TEST-99');
    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }));
    fireEvent.click(screen.getByRole('button', { name: 'Відкинути' }));
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('moves focus to the selected editor and back to the originating row', () => {
    render(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={1} />);
    const edit = screen.getAllByRole('button', { name: 'Редагувати' })[1]!;
    fireEvent.click(edit);
    expect(document.getElementById('product-editor-title')).toHaveFocus();
    expect(screen.getByLabelText('Артикул')).toHaveValue('LUNA-01');
    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }));
    expect(edit).toHaveFocus();
  });

  it('keeps the action reachable during WebKit tap focus changes and closes on keyboard exit', () => {
    render(<div tabIndex={-1} data-testid="workspace"><CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={1} /></div>);
    const trigger = document.querySelector('summary')!;
    fireEvent.click(trigger);
    screen.getByTestId('workspace').focus();
    expect(trigger.parentElement).toHaveAttribute('open');
    screen.getByLabelText('Пошук товарів').focus();
    expect(trigger.parentElement).not.toHaveAttribute('open');
    expect(mutatingFetch).not.toHaveBeenCalled();
  });

  it('closes owner actions on Escape without touching the catalogue', () => {
    render(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={1} />);
    const trigger = document.querySelector('summary')!;
    fireEvent.click(trigger);
    expect(trigger.parentElement).toHaveAttribute('open');
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(trigger.parentElement).not.toHaveAttribute('open');
    expect(trigger).toHaveFocus();
    expect(mutatingFetch).not.toHaveBeenCalled();
  });

  it('clears the catalogue only after the owner confirms', async () => {
    mutatingFetch.mockResolvedValue({ ok: true, json: async () => ({ deleted: 14 }) });
    render(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={1} pageSize={25} total={14} />);

    fireEvent.click(document.querySelector('summary')!);
    fireEvent.click(screen.getByRole('button', { name: 'Очистити каталог' }));
    expect(screen.getByRole('dialog', { name: 'Очистити всі товари?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Скасувати' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/введіть/i)).not.toBeInTheDocument();
    expect(mutatingFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Так, очистити' }));
    await screen.findByText('Каталог очищено');
    expect(mutatingFetch).toHaveBeenCalledWith('/api/catalogue', { method: 'DELETE' });
  });

  it('keeps server sorting in the URL and resets pagination', () => {
    render(<CatalogueTable session={{ membershipRole: 'MANAGER' }} products={[product]} page={3} pageSize={25} total={80} search="Luna" sort="name" direction="asc" />);
    expect(screen.getByRole('columnheader', { name: /Назва/ })).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: 'Ціна' }));
    expect(replace).toHaveBeenCalledWith('/catalogue?search=Luna&sort=price&direction=desc');
  });

  it('translates catalogue controls while preserving product data', () => {
    renderEnglish(<CatalogueTable session={{ membershipRole: 'OWNER' }} products={[product]} page={2} pageSize={25} total={60} />);

    expect(screen.getByRole('table', { name: 'Catalogue products' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add product' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(2);
    expect(screen.getAllByText('Сукня Luna')).toHaveLength(2);
    expect(screen.getByText('LUNA-01')).toBeInTheDocument();
    expect(screen.getByText('26–50 of 60')).toBeInTheDocument();
    expect(screen.getByLabelText('Rows per page')).toBeInTheDocument();
  });
});
