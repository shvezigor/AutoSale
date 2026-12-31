import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./google-picker-button', () => ({
  GooglePickerButton: ({ label, onSelected }: { label: string; onSelected: (selection: { fileId: string; name: string }) => void }) =>
    <button type="button" onClick={() => onSelected({ fileId: 'orders-sheet', name: 'Продажі' })}>{label}</button>,
}));

import { GoogleSheetsSettingsForm } from './google-sheets-settings-form';
import { ActivityProvider } from './activity-provider';
import { ToastProvider } from './toast-provider';
import { I18nProvider } from '../i18n/i18n-provider';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

function renderForm(ui: React.ReactElement) { return render(<ToastProvider><ActivityProvider>{ui}</ActivityProvider></ToastProvider>); }

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('GoogleSheetsSettingsForm', () => {
  it('does not expose a raw provider error summary', () => {
    renderForm(<I18nProvider locale="en" authenticated={false}><GoogleSheetsSettingsForm initial={{ spreadsheetId: 'sheet-id', sheetName: 'Orders', status: 'ERROR', requiredHeaders: ['order_id'], lastValidatedAt: null, errorSummary: 'Google API stack trace' }} /></I18nProvider>);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.queryByText('Google API stack trace')).not.toBeInTheDocument();
  });

  it('translates export controls while preserving the selected sheet name', () => {
    renderForm(<I18nProvider locale="en" authenticated={false}><GoogleSheetsSettingsForm initial={{ spreadsheetId: 'sheet-id', sheetName: 'Продажі', status: 'ACTIVE', requiredHeaders: ['order_id'], lastValidatedAt: null, errorSummary: null }} /></I18nProvider>);
    expect(screen.getByRole('heading', { name: 'Order export' })).toBeInTheDocument();
    expect(screen.getByText('Продажі')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeInTheDocument();
  });
  it('uses a business-facing order export card without spreadsheet id input', () => {
    renderForm(<GoogleSheetsSettingsForm initial={{ spreadsheetId: null, sheetName: 'Orders', status: 'NOT_CONFIGURED', requiredHeaders: ['order_id'], lastValidatedAt: null, errorSummary: null }} />);

    expect(screen.getByRole('heading', { name: 'Експорт замовлень' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обрати таблицю для замовлень' })).toBeInTheDocument();
    expect(screen.queryByLabelText('ID Google таблиці')).not.toBeInTheDocument();
  });
  it('saves a selected destination without collecting credentials', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ spreadsheetId: 'sheet123', sheetName: 'Продажі', status: 'PENDING', requiredHeaders: ['order_id'] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token-2' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ valid: true, missingHeaders: [], status: 'ACTIVE', initialized: true }) });
    vi.stubGlobal('fetch', fetchMock);
    renderForm(<GoogleSheetsSettingsForm initial={{ spreadsheetId: null, sheetName: 'Orders', status: 'NOT_CONFIGURED', requiredHeaders: ['order_id'], lastValidatedAt: null, errorSummary: null }} />);

    expect(screen.getByRole('heading', { name: 'Експорт замовлень' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/private key/i)).not.toBeInTheDocument();
  });

  it('reviews a tab before saving, validates duplicates, and sends only the approved mapping', async ({ onTestFinished }) => {
    const proto = HTMLDialogElement.prototype;
    const saved = { showModal: proto.showModal, close: proto.close };
    proto.showModal = function () { this.open = true; };
    proto.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
    onTestFinished(() => { Object.assign(proto, saved); });
    const headers = ['Телефон', 'Вартість', 'Номер замовлення', 'Відтінок', 'Розмір виробу'];
    const reply = (data: unknown) => ({ ok: true, json: async () => data });
    const mock = vi.fn()
      .mockResolvedValueOnce(reply({ spreadsheetId: 'orders-sheet', tabs: [{ sheetId: 7, title: 'Замовлення' }] }))
      .mockResolvedValueOnce(reply({ token: 'test' }))
      .mockResolvedValueOnce(reply({ headers, fields: ['customer_phone', null, 'order_id', 'color', 'size'], source: 'ai' }))
      .mockResolvedValueOnce(reply({ token: 'test' }))
      .mockResolvedValueOnce(reply({ spreadsheetId: 'orders-sheet', sheetName: 'Замовлення', status: 'ACTIVE', requiredHeaders: [] }));
    vi.stubGlobal('fetch', mock);
    renderForm(<GoogleSheetsSettingsForm initial={{ spreadsheetId: 'old', sheetName: 'Old', status: 'ACTIVE', requiredHeaders: [], lastValidatedAt: null, errorSummary: null }} />);
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Обрати таблицю для замовлень' }));
    open();
    await screen.findByRole('dialog');
    expect(screen.getByRole('combobox', { name: /Відтінок/ })).toHaveDisplayValue('Колір товару');
    expect(screen.getByRole('combobox', { name: /Розмір виробу/ })).toHaveDisplayValue('Розмір товару');
    expect(screen.getByText('Old')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Один рядок на замовлення' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Один рядок на товар' }));
    expect(mock).toHaveBeenCalledTimes(3);
    const second = screen.getByRole('combobox', { name: /Вартість/ });
    const submit = screen.getByRole('button', { name: 'Підтвердити експорт' });
    fireEvent.change(second, { target: { value: 'customer_phone' } });
    fireEvent.click(submit);
    expect(second).toHaveFocus();
    expect(second).toHaveAttribute('aria-invalid', 'true');
    expect(mock).toHaveBeenCalledTimes(3);
    const first = screen.getByRole('combobox', { name: /Телефон/ });
    fireEvent.change(first, { target: { value: 'payment_method' } });
    expect(second).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(second, { target: { value: '' } });
    fireEvent.change(first, { target: { value: 'customer_phone' } });
    fireEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mock.mock.calls.at(-1)![0]).toBe('/api/settings/google-sheets/confirm');
    expect(JSON.parse(mock.mock.calls.at(-1)![1].body)).toMatchObject({
      spreadsheetId: 'orders-sheet', sheetName: 'Замовлення', layout: { rowMode: 'item', headers, fields: ['customer_phone', null, 'order_id', 'color', 'size'] },
    });
  });
});
