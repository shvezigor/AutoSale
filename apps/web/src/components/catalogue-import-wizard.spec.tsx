import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { mutatingFetch } = vi.hoisted(() => ({ mutatingFetch: vi.fn() }));
vi.mock('../auth/csrf-fetch', () => ({ mutatingFetch }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { CatalogueImportWizard } from './catalogue-import-wizard';
import { I18nProvider } from '../i18n/i18n-provider';

const runId = '11111111-1111-4111-8111-111111111111';
const upload = { id: runId, sourceId: '22222222-2222-4222-8222-222222222222', status: 'UPLOADED', totalRows: 2, validRows: 0, createdRows: 0, updatedRows: 0, skippedRows: 0, failedRows: 0, startedAt: null, completedAt: null, headers: ['sku', 'name', 'note'] };
const proposal = { ...upload, status: 'MAPPING_REVIEW', mapping: { columns: [{ source: 'sku', target: 'sku', confidence: 0.99 }, { source: 'name', target: 'name', confidence: 0.98 }, { source: 'note', target: 'ignore', confidence: 0.7 }], aiModel: 'gpt-5.4-mini', promptVersion: 'catalogue-column-mapping-v1', schemaVersion: 'catalogue-mapping-proposal-v1' }, mappingFailure: null };
const preview = { rows: [], totals: { created: 1, updated: 1, skipped: 0, failed: 0 } };

afterEach(() => { cleanup(); mutatingFetch.mockReset(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('CatalogueImportWizard', () => {
  it('attaches a missing or invalid source file error to the file picker', () => {
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Обрати файл' }));
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити каталог' }));

    const picker = screen.getByLabelText('Файл каталогу');
    expect(picker).toHaveFocus();
    expect(picker).toHaveAttribute('aria-describedby', 'catalogue-import-file-error');
    expect(screen.getByText('Оберіть CSV або XLSX файл каталогу.')).toHaveAttribute('id', 'catalogue-import-file-error');

    fireEvent.change(picker, { target: { files: [new File(['bad'], 'catalogue.txt', { type: 'text/plain' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити каталог' }));
    expect(screen.getByText('Оберіть CSV або XLSX файл каталогу.')).toHaveAttribute('id', 'catalogue-import-file-error');
    expect(mutatingFetch).not.toHaveBeenCalled();
  });
  it('translates the wizard chrome while preserving the customer source name', () => {
    render(
      <I18nProvider locale="en" authenticated={false}>
        <CatalogueImportWizard
          session={{ membershipRole: 'OWNER' }}
          reviewRuns={[{ id: runId, sourceName: 'Прайс постачальника', headers: ['Назва', 'Ціна'] }]}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole('region', { name: 'Catalogue import' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Choose a source' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review Прайс постачальника' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();
  });

  it('shows structural details only for a review that needs attention', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({
      ...proposal,
      analysis: { version: 2, headerRows: [21, 22], productRows: 40, skippedRows: 5, confidenceBand: 'LOW', reviewReasons: ['LOW_STRUCTURE_CONFIDENCE'] },
    })));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} initialReview={{ id: runId, headers: proposal.headers }} />);

    await screen.findByText('Перевірте колонки товарів');
    expect(screen.getByText('Рядки заголовків: 21–22')).toBeInTheDocument();
    expect(screen.getByLabelText('Назва товару')).toHaveValue('name');
  });

  it('shows backend-driven structure recognition progress without a cosmetic timer', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response({ ...upload, status: 'MAPPING', mapping: null, mappingFailure: null, analysis: null }))
      .mockResolvedValue(response(proposal)));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} initialReview={{ id: runId, headers: [] }} />);

    expect(await screen.findByText('Розпізнаємо структуру таблиці')).toBeInTheDocument();
    expect(screen.queryByText(/Рядки заголовків:/)).not.toBeInTheDocument();
    await screen.findByText('Перевірте колонки товарів', {}, { timeout: 2_500 });
  });

  it('allows a name-only source because AutoSale will generate stable SKUs', async () => {
    const nameOnlyProposal = { ...proposal, headers: ['ассортимент', 'оптовая цена €'], mapping: { ...proposal.mapping, columns: [
      { source: 'ассортимент', target: 'name', confidence: 0.96 },
      { source: 'оптовая цена €', target: 'price', confidence: 0.99 },
    ] } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(nameOnlyProposal)));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} reviewRuns={[{ id: runId, sourceName: 'Google catalogue', headers: nameOnlyProposal.headers }]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Переглянути Google catalogue' }));
    await screen.findByText('Перевірте колонки товарів');
    expect(screen.getByText(/Артикули створимо/)).toBeInTheDocument();
  });

  it('opens a pending Google run in the same owner review and confirmation workflow', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ ...proposal, headers: ['sku', 'name', 'note'] })));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} reviewRuns={[{ id: runId, sourceName: 'Google catalogue', headers: ['sku', 'name', 'note'] }]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Переглянути Google catalogue' }));
    await screen.findByText('Перевірте колонки товарів');
    expect(screen.queryByLabelText('Файл каталогу')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(`/api/catalogue/imports/${runId}`, expect.objectContaining({ cache: 'no-store' }));
  });

  it('moves an owner through source upload, reviewed mapping, preview, confirmation, and progress without persisting source rows', async () => {
    mutatingFetch
      .mockResolvedValueOnce(response(upload))
      .mockResolvedValueOnce(response(preview))
      .mockResolvedValueOnce(response({ ...upload, status: 'PROCESSING' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(proposal)));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} />);

    expect(screen.getByRole('heading', { name: 'Оберіть джерело' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Обрати файл' }));
    fireEvent.change(screen.getByLabelText('Файл каталогу'), { target: { files: [new File(['sku,name\nA,Alpha'], 'catalogue.csv', { type: 'text/csv' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити каталог' }));

    await screen.findByText('Перевірте колонки товарів');
    expect(screen.getByLabelText('Артикул')).toHaveValue('sku');
    fireEvent.change(screen.getByLabelText('Категорія'), { target: { value: 'note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Переглянути товари' }));
    await screen.findByText('Нових');
    expect(screen.getByText('Нових').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: 'Підтвердити імпорт' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Я перевірив товари й підсумки імпорту'));
    fireEvent.click(screen.getByRole('button', { name: 'Підтвердити імпорт' }));
    await screen.findByText('Імпорт обробляється');

    expect(mutatingFetch).toHaveBeenNthCalledWith(1, '/api/catalogue/imports/upload', expect.objectContaining({ method: 'POST' }));
    expect(mutatingFetch).toHaveBeenNthCalledWith(2, `/api/catalogue/imports/${runId}/mapping`, expect.objectContaining({ method: 'PATCH', body: expect.stringContaining('category') }));
    expect(mutatingFetch).toHaveBeenNthCalledWith(3, `/api/catalogue/imports/${runId}/confirm`, expect.objectContaining({ method: 'POST' }));
    expect(window.location.search).not.toContain('Alpha');
    expect(window.localStorage.length).toBe(0);
  });

  it('suggests unambiguous headers when the AI mapper is unavailable and blocks a missing required field', async () => {
    mutatingFetch.mockResolvedValueOnce(response(upload));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response({ ...upload, status: 'MAPPING_REVIEW', mapping: null, mappingFailure: 'MAPPING_UNAVAILABLE' })));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Обрати файл' }));
    fireEvent.change(screen.getByLabelText('Файл каталогу'), { target: { files: [new File(['sku,name\nA,Alpha'], 'catalogue.csv', { type: 'text/csv' })] } });
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити каталог' }));

    await screen.findByText('Перевірте колонки товарів');
    expect(screen.getByLabelText('Назва товару')).toHaveValue('name');
    fireEvent.change(screen.getByLabelText('Назва товару'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Переглянути товари' }));
    expect(screen.getByText('Виберіть колонку з назвою товару.')).toHaveAttribute('id', 'catalogue-mapping-error');
    expect(screen.getByRole('group', { name: 'Зіставлення' })).toHaveAttribute('aria-describedby', 'catalogue-mapping-error');
  });

  it('labels repeated headings, hides empty columns and keeps manual choices separate from confirmation', async () => {
    const headers = ['[A] Назва', '[B] Ціна', '[C] Ціна', '[D]'];
    const run = { ...proposal, headers, mapping: null };
    vi.stubGlobal('fetch', vi.fn(async (path: string) => response(path.endsWith('/review-samples')
      ? headers.map((source, index) => ({ source: source.toLowerCase(), kind: index === 3 ? 'empty' : 'text', value: ['Лампа', '24', '30'][index] }))
      : run)));
    mutatingFetch.mockResolvedValue(response({ ...preview, rows: [{ rowNumber: 2, product: { name: 'Лампа', price: 30 } }] }));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} initialReview={{ id: runId, headers }} />);
    await screen.findByText('Наприклад, Лампа');
    const price = screen.getByLabelText('Ціна') as HTMLSelectElement;
    expect(price.options).toHaveLength(4);
    expect(price.value).toBe('');
    expect(price.options[1]).toBeDisabled();
    expect(price.options[3]?.text).toContain('Колонка C · Ціна — 30');
    fireEvent.change(price, { target: { value: headers[2] } });
    fireEvent.click(screen.getByRole('button', { name: 'Переглянути товари' }));
    await screen.findByText('Лампа');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Змінити колонки' }));
    expect(screen.getByLabelText('Ціна')).toHaveValue(headers[2]);
    fireEvent.click(screen.getByRole('button', { name: 'Переглянути товари' }));
    expect(await screen.findByRole('checkbox')).not.toBeChecked();
    expect(mutatingFetch).toHaveBeenCalledTimes(2);
  });

  it('keeps polling confirmed work until a terminal completed status reports progress totals', async () => {
    mutatingFetch.mockResolvedValueOnce(response(upload)).mockResolvedValueOnce(response(preview)).mockResolvedValueOnce(response({ ...upload, status: 'PROCESSING' }));
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response(proposal))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce(response({ ...proposal, status: 'PROCESSING' }))
      .mockResolvedValueOnce(response({ ...proposal, status: 'COMPLETED', createdRows: 2, updatedRows: 1, skippedRows: 0, failedRows: 0 })));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} />);

    await reachConfirmation();
    await waitFor(() => expect(screen.getByText('Імпорт обробляється')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Імпорт завершено')).toBeInTheDocument(), { timeout: 2_500 });
    expect(screen.getByText('Створено: 2')).toBeInTheDocument();
  });

  it('shows a safe status error and lets the owner retry a terminal failure check', async () => {
    mutatingFetch.mockResolvedValueOnce(response(upload)).mockResolvedValueOnce(response(preview)).mockResolvedValueOnce(response({ ...upload, status: 'PROCESSING' }));
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response(proposal))
      .mockResolvedValueOnce(response([]))
      .mockResolvedValueOnce({ ok: false } as Response)
      .mockResolvedValueOnce(response({ ...proposal, status: 'FAILED', failedRows: 2 })));
    render(<CatalogueImportWizard session={{ membershipRole: 'OWNER' }} />);

    await reachConfirmation();
    await waitFor(() => expect(screen.getByText('Не вдалося оновити стан імпорту.')).toBeInTheDocument(), { timeout: 2_500 });
    fireEvent.click(screen.getByRole('button', { name: 'Оновити стан' }));
    await waitFor(() => expect(screen.getByText('Імпорт не завершено')).toBeInTheDocument());
    expect(screen.getByText('Помилок: 2')).toBeInTheDocument();
  });
});

async function reachConfirmation() {
  fireEvent.click(screen.getByRole('button', { name: 'Обрати файл' }));
  fireEvent.change(screen.getByLabelText('Файл каталогу'), { target: { files: [new File(['sku,name\nA,Alpha'], 'catalogue.csv', { type: 'text/csv' })] } });
  fireEvent.click(screen.getByRole('button', { name: 'Завантажити каталог' }));
  await screen.findByText('Перевірте колонки товарів');
  fireEvent.click(screen.getByRole('button', { name: 'Переглянути товари' }));
  await screen.findByText('Нових');
  expect(screen.getByText('Нових').nextElementSibling).toHaveTextContent('1');
  fireEvent.click(screen.getByLabelText('Я перевірив товари й підсумки імпорту'));
  fireEvent.click(screen.getByRole('button', { name: 'Підтвердити імпорт' }));
}

function response(body: unknown) { return { ok: true, json: async () => body } as Response; }
