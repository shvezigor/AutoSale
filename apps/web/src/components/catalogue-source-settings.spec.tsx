import { cleanup, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { mutatingFetch } = vi.hoisted(() => ({ mutatingFetch: vi.fn() }));
vi.mock('../auth/csrf-fetch', () => ({ mutatingFetch }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('./google-picker-button', () => ({
  GooglePickerButton: ({ label = 'Обрати Google-таблицю', onSelected }: { label?: string; onSelected: (selection: { fileId: string; name: string }) => void }) =>
    <button type="button" onClick={() => onSelected({ fileId: 'sheet-new', name: 'Мої товари' })}>{label}</button>,
}));

import { CatalogueSourceSettings } from './catalogue-source-settings';
import { ActivityProvider } from './activity-provider';
import { ToastProvider } from './toast-provider';
import { I18nProvider } from '../i18n/i18n-provider';

function render(ui: React.ReactElement, locale: 'uk' | 'en' = 'uk') { return rtlRender(<I18nProvider locale={locale} authenticated={false}><ToastProvider><ActivityProvider>{ui}</ActivityProvider></ToastProvider></I18nProvider>); }

const source = {
  id: '44444444-4444-4444-8444-444444444444', type: 'GOOGLE_SHEETS', displayName: 'Каталог', status: 'ACTIVE',
  lastSyncedAt: '2026-09-01T08:00:00.000Z', lastErrorSummary: null, updatedAt: '2026-09-01T08:00:00.000Z',
};
const configuration = {
  ...source, spreadsheetId: 'sheet-id', sheetName: 'Товари',
  serviceAccountEmail: null, authorizationAction: 'GOOGLE_OAUTH', syncSchedule: 'MANUAL' as const,
};

afterEach(() => { cleanup(); mutatingFetch.mockReset(); vi.unstubAllGlobals(); });

describe('CatalogueSourceSettings', () => {
  it('renders English controls without translating the configured source name', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[configuration]} />, 'en');

    expect(screen.getByRole('heading', { name: 'Products' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose Google spreadsheet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload products' })).toBeInTheDocument();
    expect(screen.getByText('Каталог')).toBeInTheDocument();
  });

  it('presents Google Sheets and local file as the two product source actions', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} />);
    expect(screen.getByRole('heading', { name: 'Товари' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обрати Google-таблицю' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Завантажити CSV або Excel' }))
      .toHaveClass('settings-control', 'settings-control-secondary');
    expect(screen.queryByLabelText('Google таблиця')).not.toBeInTheDocument();
    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toHaveAttribute('aria-hidden', 'true');
    expect(fileInput).toHaveAttribute('tabindex', '-1');
  });

  it.each([
    ['uk', 'Завантажити шаблон Excel (.xlsx)', 'Sales-AITO-catalogue.xlsx', 'Обов’язкова лише назва товару.'],
    ['en', 'Download Excel template (.xlsx)', 'Sales-AITO-catalogue-en.xlsx', 'Only the product name is required.'],
  ] as const)('offers the %s workbook before connecting Google and keeps the example outside the file', (locale, name, file, help) => {
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} googleConnected={false} />, locale);
    const link = screen.getByRole('link', { name });
    expect(link).toHaveAttribute('href', '/templates/' + file);
    expect(link).toHaveAttribute('download', file);
    expect(screen.getByText(text => text.includes(help))).toBeVisible();
    expect(screen.getByText(/L01/)).toBeVisible();
    expect(mutatingFetch).not.toHaveBeenCalled();
  });

  it('uses the shared primary control style for catalogue import', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[configuration]} />);

    expect(screen.getByRole('button', { name: 'Завантажити товари' }))
      .toHaveClass('settings-control', 'settings-control-primary');
  });

  it('rejects files above 50 MiB before transfer and releases the picker on a timeout', async () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['fixture'], 'photos.xlsx');
    const choose = (size: number) => {
      Object.defineProperty(file, 'size', { configurable: true, value: size });
      fireEvent.change(input, { target: { files: [file] } });
    };
    choose(50 * 1024 * 1024 + 1);
    expect(screen.getByRole('alert')).toHaveTextContent('перевищує 50 МБ');
    expect(mutatingFetch).not.toHaveBeenCalled();
    mutatingFetch.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    choose(50 * 1024 * 1024);
    await screen.findAllByText(/Передавання файлу перервано/);
    expect(mutatingFetch).toHaveBeenCalledOnce();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Завантажити CSV або Excel' })).toBeEnabled();
  });

  it('uploads a local catalogue into the existing import pipeline', async () => {
    mutatingFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'UPLOADED' }) });
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['Name,Price\nСукня,1200'], 'products.csv', { type: 'text/csv' });
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(mutatingFetch).toHaveBeenCalledWith('/api/catalogue/imports/upload', expect.objectContaining({ method: 'POST', body: expect.any(FormData) })));
    expect((await screen.findAllByText(/Sales AITO розпізнає колонки/)).length).toBeGreaterThan(0);
  });

  it('tracks a local workbook all the way to an actionable mapping review', async () => {
    mutatingFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'file-run', status: 'UPLOADED' }) });
    const poll = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'file-run', status: 'MAPPING_REVIEW' }) });
    vi.stubGlobal('fetch', poll);
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['demo'], 'products.xlsx')] } });
    await screen.findByText('Перевіряємо товари й фото');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(await screen.findByRole('dialog', {}, { timeout: 5000 })).toHaveAccessibleName(/products.xlsx/);
    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Перевірити колонки' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(poll).toHaveBeenCalledWith('/api/catalogue/imports/file-run', expect.anything());
  }, 7000);

  it('requires explicit tab selection and opens the review after Google sync', async () => {
    const run = { id: 'google-run', status: 'MAPPING_REVIEW', headers: ['[A] Про виробництво', '[B] Новий текст UA'], mapping: null };
    const sheet = { ...configuration, spreadsheetId: 'sheet-new', sheetName: 'Опис' };
    vi.stubGlobal('fetch', vi.fn(async (path: string) => ({ ok: true, json: async () => path.endsWith('/tabs')
      ? { spreadsheetId: 'sheet-new', tabs: [{ sheetId: 1, title: 'Опис' }, { sheetId: 2, title: 'Товари' }] }
      : path.includes('/sources/') ? { ...sheet, status: 'PAUSED', lastErrorSummary: 'ANALYSIS_REVIEW', updatedAt: 'later', latestRun: run } : run })));
    mutatingFetch.mockResolvedValue({ ok: true, json: async () => sheet });
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Обрати Google-таблицю' }));
    const picker = await screen.findByRole('combobox');
    expect(picker).toHaveValue('');
    const load = screen.getByRole('button', { name: 'Завантажити товари' });
    expect(load).toBeDisabled();
    fireEvent.change(picker, { target: { value: 'Опис' } });
    fireEvent.click(load);
    await screen.findByRole('dialog', {}, { timeout: 5000 });
    expect(await screen.findByText('Схоже, тут немає списку товарів')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Змінити аркуш' }));
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue(''));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }, 7500);

  it('starts synchronization immediately after a Google table is saved', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ spreadsheetId: 'sheet-new', tabs: [{ sheetId: 1, title: 'Товари' }] }) }));
    mutatingFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...configuration, id: 'source-new', spreadsheetId: 'sheet-new', displayName: 'Мої товари' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ queued: true }) });
    render(<CatalogueSourceSettings role="OWNER" sources={[]} configurations={[]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Обрати Google-таблицю' }));
    await screen.findByText(/Таблицю розпізнано/);
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити товари' }));

    await waitFor(() => expect(mutatingFetch).toHaveBeenLastCalledWith('/api/catalogue/sources/source-new/sync', { method: 'POST' }));
  });

  it('shows a concise completion summary and no preview for a completed import', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[{
      ...configuration,
      latestRun: { id: 'run-1', status: 'COMPLETED', createdRows: 12, updatedRows: 3, skippedRows: 1, failedRows: 0 },
    }]} />);
    expect(screen.getByText('Готово')).toBeInTheDocument();
    expect(screen.getByText('Додано: 12 · оновлено: 3 · пропущено: 1')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Перевірити/ })).not.toBeInTheDocument();
  });

  it('offers review only when the latest import is uncertain', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[{
      ...configuration,
      latestRun: { id: 'run-review', status: 'MAPPING_REVIEW', createdRows: 0, updatedRows: 0, skippedRows: 0, failedRows: 0 },
    }]} />);
    expect(screen.getByText('Потрібна перевірка')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Перевірити колонки' })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('button', { name: 'Завантажити товари' })).not.toBeInTheDocument();
  });

  it('polls queued work and replaces the loading state with its completed result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...configuration, updatedAt: '2026-09-05T12:00:00Z', latestRun: { id: 'new-run', status: 'COMPLETED', createdRows: 234, updatedRows: 0, skippedRows: 0, failedRows: 0 } }) }));
    mutatingFetch.mockResolvedValueOnce({ ok: true, json: async () => configuration }).mockResolvedValueOnce({ ok: true, json: async () => ({ queued: true }) });
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[configuration]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити товари' }));
    await screen.findByText('Читаємо таблицю');
    await screen.findByText('Готово', {}, { timeout: 4000 });
    expect(screen.getByText('Додано: 234 · оновлено: 0 · пропущено: 0')).toBeInTheDocument();
  });

  it('keeps polling while the worker has a scheduled retry', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...configuration,
          status: 'PENDING',
          lastErrorSummary: null,
          updatedAt: '2026-09-05T12:00:00Z',
          latestRun: null,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ...configuration,
          status: 'ACTIVE',
          lastErrorSummary: null,
          updatedAt: '2026-09-05T12:00:33Z',
          latestRun: { id: 'retried-run', status: 'COMPLETED', createdRows: 0, updatedRows: 46, skippedRows: 0, failedRows: 0 },
        }),
      }));
    mutatingFetch.mockResolvedValueOnce({ ok: true, json: async () => configuration }).mockResolvedValueOnce({ ok: true, json: async () => ({ queued: true }) });
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[configuration]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Завантажити товари' }));

    await screen.findByText('Готово', {}, { timeout: 7000 });
    expect(screen.getByText('Додано: 0 · оновлено: 46 · пропущено: 0')).toBeInTheDocument();
    expect(screen.queryByText('Не вдалося завантажити товари')).not.toBeInTheDocument();
  }, 8000);

  it('ends a failed sync even if Google failure is retryable and does not block navigation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      ...configuration, status: 'ERROR', lastErrorSummary: 'RETRYABLE', updatedAt: '2026-12-29T12:00:00Z', latestRun: null,
    }) }));
    mutatingFetch.mockResolvedValueOnce({ ok: true, json: async () => configuration }).mockResolvedValueOnce({ ok: true, json: async () => ({ queued: true }) });
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[configuration]} />);
    const submit = screen.getByRole('button', { name: 'Завантажити товари' });
    fireEvent.click(submit);
    await screen.findByText('Читаємо таблицю');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(submit).toBeDisabled();
    await screen.findByText(/Спроби завершено/, {}, { timeout: 4000 });
    expect(submit).toBeEnabled();
  });

  it('shows manual mapping when the paused source also has a review reason', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[source]} configurations={[{
      ...configuration, status: 'PAUSED', lastErrorSummary: 'ANALYSIS_REVIEW',
      latestRun: { id: 'review-id', status: 'MAPPING_REVIEW', createdRows: 0, updatedRows: 0, skippedRows: 0, failedRows: 0 },
    }]} />);
    expect(screen.getByRole('button', { name: 'Перевірити колонки' })).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('button', { name: 'Завантажити товари' })).not.toBeInTheDocument();
  });

  it('shows the current source error instead of a stale completed import', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[{ ...source, status: 'PAUSED', lastErrorSummary: 'TABLE_COLUMN_LIMIT' }]} configurations={[{
      ...configuration,
      status: 'PAUSED',
      lastErrorSummary: 'TABLE_COLUMN_LIMIT',
      latestRun: { id: 'run-old', status: 'COMPLETED', createdRows: 14, updatedRows: 0, skippedRows: 5, failedRows: 0 },
    }]} />);
    expect(screen.getByText('Забагато колонок у таблиці')).toBeInTheDocument();
    expect(screen.getByText(/до 500 колонок/)).toBeInTheDocument();
    expect(screen.queryByText('Готово')).not.toBeInTheDocument();
  });

  it('explains how to recover when the selected Google sheet is empty', () => {
    render(<CatalogueSourceSettings role="OWNER" sources={[{ ...source, status: 'PAUSED', lastErrorSummary: 'TABLE_HEADER_INVALID' }]} configurations={[{
      ...configuration, status: 'PAUSED', lastErrorSummary: 'TABLE_HEADER_INVALID', latestRun: null,
    }]} />);

    expect(screen.getByText('Аркуш порожній або не має заголовків')).toBeInTheDocument();
    expect(screen.getByText(/Оберіть аркуш із таблицею товарів/)).toBeInTheDocument();
  });

  it('hides an error from the old source after another Google table is selected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ spreadsheetId: 'sheet-new', tabs: [{ sheetId: 1, title: 'Товари' }] }) }));
    render(<CatalogueSourceSettings role="OWNER" sources={[{ ...source, status: 'PAUSED', lastErrorSummary: 'TABLE_HEADER_INVALID' }]} configurations={[{
      ...configuration, status: 'PAUSED', lastErrorSummary: 'TABLE_HEADER_INVALID', latestRun: null,
    }]} />);

    expect(screen.getByText('Аркуш порожній або не має заголовків')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Обрати Google-таблицю' }));
    await screen.findByText(/Таблицю розпізнано/);
    expect(screen.queryByText('Аркуш порожній або не має заголовків')).not.toBeInTheDocument();
  });

  it('shows managers only health without tenant data actions', () => {
    render(<CatalogueSourceSettings role="MANAGER" sources={[source]} configurations={[configuration]} />);
    expect(screen.getByText('Активне')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Excel/ })).not.toBeInTheDocument();
    expect(screen.queryByText('sheet-id')).not.toBeInTheDocument();
  });
});
