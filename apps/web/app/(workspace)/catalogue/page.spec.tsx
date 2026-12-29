import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { authenticatedApiFetch, getServerSession } = vi.hoisted(() => ({ authenticatedApiFetch: vi.fn(), getServerSession: vi.fn() }));
vi.mock('../../../src/auth/session', () => ({ authenticatedApiFetch, getServerSession }));
vi.mock('next/navigation', () => ({ usePathname: () => '/catalogue', useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

import CataloguePage from './page';
import WorkspaceLayout from '../layout';
import { I18nProvider } from '../../../src/i18n/i18n-provider';

beforeEach(() => { vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined))); });
afterEach(() => { cleanup(); authenticatedApiFetch.mockReset(); getServerSession.mockReset(); vi.unstubAllGlobals(); });

describe('CataloguePage', () => {
  it('loads the requested server page for the authenticated membership', async () => {
    getServerSession.mockResolvedValue({ name: 'Іван', email: 'manager@example.com', membershipRole: 'MANAGER' });
    authenticatedApiFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], page: 2, pageSize: 25, total: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ([{ id: '44444444-4444-4444-8444-444444444444', type: 'GOOGLE_SHEETS', displayName: 'Каталог', status: 'ACTIVE', lastSyncedAt: null, lastErrorSummary: null, updatedAt: '2026-09-01T08:00:00.000Z' }]) });

    render(await WorkspaceLayout({ children: await CataloguePage({ searchParams: Promise.resolve({ page: '2', search: 'Luna' }) }) }));

    expect(authenticatedApiFetch).toHaveBeenCalledWith('/api/catalogue?page=2&pageSize=25&search=Luna');
    expect(authenticatedApiFetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Оберіть джерело' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Обрати файл' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Налаштування → Дані' })).toHaveAttribute('href', '/settings?tab=data');
    expect(screen.getByText('Товарів за цим запитом не знайдено.')).toBeInTheDocument();
  });

  it('throws when the initial catalogue fetch fails so the route error boundary can render recovery UI', async () => {
    getServerSession.mockResolvedValue({ name: 'Іван', email: 'manager@example.com', membershipRole: 'MANAGER' });
    authenticatedApiFetch.mockResolvedValue({ ok: false });

    await expect(CataloguePage({ searchParams: Promise.resolve({}) })).rejects.toThrow('Не вдалося завантажити каталог');
  });

  it('passes an allowed page size to the catalogue API', async () => {
    getServerSession.mockResolvedValue({ name: 'Іван', email: 'manager@example.com', membershipRole: 'MANAGER' });
    authenticatedApiFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], page: 1, pageSize: 50, total: 0 }) });

    render(await WorkspaceLayout({ children: await CataloguePage({ searchParams: Promise.resolve({ pageSize: '50' }) }) }));

    expect(authenticatedApiFetch).toHaveBeenCalledWith('/api/catalogue?page=1&pageSize=50');
  });

  it.each(['MAPPING_REVIEW', 'PREVIEW_READY'])('opens a requested tenant-safe %s review for an owner', async (status) => {
    const id = 'af09af2a-5201-4009-a273-fb54885ea038';
    getServerSession.mockResolvedValue({ name: 'Іван', email: 'owner@example.com', membershipRole: 'OWNER' });
    authenticatedApiFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], page: 1, pageSize: 25, total: 0 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id, status, headers: ['Артикул', 'Назва'] }) });
    render(await WorkspaceLayout({ children: await CataloguePage({ searchParams: Promise.resolve({ review: id }) }) }));
    expect(authenticatedApiFetch).toHaveBeenCalledWith(`/api/catalogue/imports/${id}`);
    expect(screen.getByRole('heading', { name: 'Читаємо таблицю' })).toBeInTheDocument();
  });

  it('renders English page chrome while preserving catalogue search data', async () => {
    getServerSession.mockResolvedValue({ name: 'Ivan', email: 'manager@example.com', membershipRole: 'MANAGER', locale: 'en' });
    authenticatedApiFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ items: [], page: 1, pageSize: 25, total: 0 }) });

    render(<I18nProvider locale="en" authenticated>{await WorkspaceLayout({ children: await CataloguePage({ searchParams: Promise.resolve({ search: 'Сукня' }) }) })}</I18nProvider>);

    expect(screen.getByRole('heading', { name: 'Product catalogue' })).toBeInTheDocument();
    expect(screen.getByText('No products match this search.')).toBeInTheDocument();
    expect(authenticatedApiFetch).toHaveBeenCalledWith('/api/catalogue?page=1&pageSize=25&search=%D0%A1%D1%83%D0%BA%D0%BD%D1%8F');
  });
});
