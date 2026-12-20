import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { authenticatedApiFetch, getServerSession, replace } = vi.hoisted(() => ({
  authenticatedApiFetch: vi.fn(), replace: vi.fn(),
  getServerSession: vi.fn(),
}));

vi.mock('../../../src/auth/session', () => ({ authenticatedApiFetch, getServerSession }));
vi.mock('next/navigation', () => ({ usePathname: () => '/settings', useRouter: () => ({ refresh: vi.fn(), replace }) }));

import SettingsPage from './page';
import WorkspaceLayout from '../layout';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
});

afterEach(() => {
  cleanup();
  replace.mockReset();
  authenticatedApiFetch.mockReset();
  getServerSession.mockReset();
  vi.unstubAllGlobals();
});

async function followTab(tab: string) {
  expect(replace).toHaveBeenLastCalledWith('/settings?tab=' + tab, { scroll: false });
  cleanup();
  render(await WorkspaceLayout({ children: await SettingsPage({ searchParams: Promise.resolve({ tab }) }) }));
}

describe('SettingsPage', () => {
  it.each([
    ['orders', ['/api/settings/orders']],
    ['suppliers', ['/api/integrations/telegram/supplier']],
    ['instagram', ['/api/integrations/instagram', '/api/integrations/facebook', '/api/integrations/tiktok', '/api/settings/reply-style']],
    ['social', ['/api/integrations/instagram', '/api/integrations/facebook', '/api/integrations/tiktok', '/api/settings/reply-style']],
    ['delivery', ['/api/integrations/delivery', '/api/integrations/delivery/meest', '/api/integrations/delivery/ukrposhta']],
    ['payments', ['/api/settings/legal-entities', '/api/settings/bank-accounts']],
    ['telegram', ['/api/integrations/telegram', '/api/integrations/telegram/preferences']],
    ['google', ['/api/integrations/google', '/api/settings/google-sheets', '/api/catalogue/sources']],
  ] as const)('loads only dependencies for %s', async (tab, paths) => {
    getServerSession.mockResolvedValue({ membershipRole: 'OWNER' });
    authenticatedApiFetch.mockResolvedValue({ ok: true, json: async () => [] });
    await SettingsPage({ searchParams: Promise.resolve({ tab }) });
    expect(authenticatedApiFetch.mock.calls.map(([path]) => path)).toEqual(paths);
  });

  it.each(['suppliers', 'orders', 'unknown'])('keeps manager requests out of privileged tab %s', async tab => {
    getServerSession.mockResolvedValue({ membershipRole: 'MANAGER' });
    await SettingsPage({ searchParams: Promise.resolve({ tab }) });
    expect(authenticatedApiFetch).not.toHaveBeenCalled();
  });

  it('loads the pending Facebook selection only in the owner social panel', async () => {
    const searchParams = Promise.resolve({ tab: 'social', facebook: 'select-page', attemptId: 'fixture-id' });
    authenticatedApiFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    getServerSession.mockResolvedValue({ membershipRole: 'MANAGER' });
    await SettingsPage({ searchParams });
    const path = '/api/integrations/facebook/selection?attemptId=fixture-id';
    expect(authenticatedApiFetch).not.toHaveBeenCalledWith(path);
    getServerSession.mockResolvedValue({ membershipRole: 'OWNER' });
    await SettingsPage({ searchParams });
    expect(authenticatedApiFetch).toHaveBeenCalledWith(path);
  });

  it('groups catalogue and order destinations in the Data section', async () => {
    getServerSession.mockResolvedValue({
      userId: '3e6855ae-48a2-4d4d-8c39-5bf7d10f1a03',
      email: 'owner@example.com',
      name: 'Олена',
      platformRole: 'USER',
      tenantId: '1f713392-fdbc-4e3c-9824-db207934bff4',
      membershipRole: 'OWNER',
    });
    const responses: Record<string, unknown> = {
      '/api/integrations/instagram': { ok: true, json: async () => ({ status: 'DISCONNECTED', accountId: null, username: null, tokenExpiresAt: null, lastVerifiedAt: null, lastErrorCode: null, cleanupStatus: 'NONE', cleanupErrorCode: null, cleanupAbandonEligible: false }) },
      '/api/integrations/facebook': { ok: true, json: async () => ({ status: 'NOT_CONNECTED', pageId: null, pageName: null, tokenExpiresAt: null, lastVerifiedAt: null, lastErrorCode: null, cleanupStatus: 'NONE', cleanupErrorCode: null }) },
      '/api/integrations/tiktok': { ok: true, json: async () => ({ status: 'NOT_CONNECTED', accountId: null, displayName: null, capabilities: null, tokenExpiresAt: null, lastVerifiedAt: null, lastErrorCode: null, cleanupStatus: 'NONE' }) },
      '/api/integrations/google': { ok: true, json: async () => ({ status: 'ACTIVE', email: 'owner@gmail.com', grantedScopes: ['drive.file'], connectedAt: '2026-09-01T08:00:00.000Z', lastVerifiedAt: '2026-09-01T08:00:00.000Z', lastErrorCode: null }) },
      '/api/integrations/telegram': { ok: true, json: async () => ({ available: true, botUsername: 'AutoSaleBot', personal: { connected: false, displayName: null, username: null, linkedAt: null } }) },
      '/api/integrations/telegram/preferences': { ok: true, json: async () => ({ ORDER_NEEDS_REVIEW: true, ORDER_AUTO_APPROVED: true, SUPPLIER_DELIVERY_FAILED: true }) },
      '/api/integrations/delivery': { ok: true, json: async () => ({ enabled: true, connections: [] }) },
      '/api/integrations/delivery/meest': { ok: true, json: async () => ({ enabled: true, connection: null }) },
      '/api/integrations/delivery/ukrposhta': { ok: true, json: async () => ({ enabled: true, connection: null }) },
      '/api/settings/legal-entities': { ok: true, json: async () => ([]) },
      '/api/settings/bank-accounts': { ok: true, json: async () => ([]) },
      '/api/settings/reply-style': { ok: true, json: async () => ({ tenantId: '1f713392-fdbc-4e3c-9824-db207934bff4', enabled: false, companyName: '', tone: 'NEUTRAL', addressForm: 'FORMAL_YOU', guidance: '' }) },
      '/api/integrations/telegram/supplier': { ok: true, json: async () => ({ businessConnected: true, selectedDestinationId: null, autoDispatch: false, destinations: [] }) },
      '/api/settings/orders': { ok: true, json: async () => ({ approvalMode: 'REVIEW', minimumConfidence: 0.8, promptVersion: 'v1' }) },
      '/api/settings/google-sheets': { ok: true, json: async () => ({ spreadsheetId: null, sheetName: 'Orders', status: 'NOT_CONFIGURED', requiredHeaders: ['order_id'], lastValidatedAt: null, errorSummary: null }) },
      '/api/catalogue/sources': { ok: true, json: async () => ([{ id: '44444444-4444-4444-8444-444444444444', type: 'GOOGLE_SHEETS', displayName: 'Каталог Google Sheets', status: 'PENDING', lastSyncedAt: null, lastErrorSummary: null, updatedAt: '2026-09-01T08:00:00.000Z' }]) },
      '/api/catalogue/sources/44444444-4444-4444-8444-444444444444': { ok: true, json: async () => ({ id: '44444444-4444-4444-8444-444444444444', type: 'GOOGLE_SHEETS', displayName: 'Каталог Google Sheets', status: 'PENDING', lastSyncedAt: null, lastErrorSummary: null, updatedAt: '2026-09-01T08:00:00.000Z', spreadsheetId: 'sheet-id', sheetName: 'Товари', syncSchedule: 'DAILY', serviceAccountEmail: 'autosale@example.iam.gserviceaccount.com', authorizationAction: 'SHARE_SPREADSHEET' }) },
    };
    authenticatedApiFetch.mockImplementation(async (path: string) => {
      if (!responses[path]) throw new Error('Unexpected request ' + path);
      return responses[path];
    });

    render(await WorkspaceLayout({ children: await SettingsPage({ searchParams: Promise.resolve({ tab: 'telegram' }) }) }));

    expect(screen.getByRole('tablist', { name: 'Розділи налаштувань' })).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.querySelector('span')?.textContent)).toEqual([
      'Дані', 'Соцмережі / клієнти', 'Замовлення', 'Постачальники', 'Доставка', 'Оплата', 'Сповіщення',
    ]);
    expect(screen.getByRole('tab', { name: /Соцмережі \/ клієнти/ })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tab', { name: /Сповіщення/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Постачальники/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Доставка/ })).toBeInTheDocument();
    const telegramChannel = screen.getByRole('button', { name: /Telegram.*Особисті сповіщення/i });
    expect(telegramChannel).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('heading', { name: 'Telegram' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Постачальник' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Google Sheets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Підтвердження замовлень' })).not.toBeInTheDocument();

    const picker = screen.getByRole('combobox', { name: 'Розділи налаштувань' });
    expect(picker).toHaveValue('notifications');
    fireEvent.change(picker, { target: { value: 'data' } });
    await followTab('data');

    const synchronizationStatus = screen.getByRole('complementary', { name: 'Стан синхронізації' });
    expect(within(synchronizationStatus).getByText('0 із 2')).toBeInTheDocument();
    expect(within(synchronizationStatus).getByText('owner@gmail.com')).toBeInTheDocument();
    expect(within(synchronizationStatus).getByText('Товари')).toBeInTheDocument();
    expect(within(synchronizationStatus).getByText('Експорт замовлень')).toBeInTheDocument();

    const catalogueIntegration = screen.getByRole('button', { name: /Товари.*Каталог/i });
    const ordersIntegration = screen.getByRole('button', { name: /Експорт замовлень.*таблицю/i });
    expect(catalogueIntegration).toHaveAttribute('aria-expanded', 'false');
    expect(ordersIntegration).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Обрати Google-таблицю' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Обрати таблицю для замовлень' })).not.toBeInTheDocument();

    fireEvent.click(catalogueIntegration);
    expect(catalogueIntegration).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Обрати Google-таблицю' })).toBeInTheDocument();

    fireEvent.click(ordersIntegration);
    expect(catalogueIntegration).toHaveAttribute('aria-expanded', 'false');
    expect(ordersIntegration).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('button', { name: 'Обрати Google-таблицю' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Обрати таблицю для замовлень' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Google-акаунт' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Підключення каналів' })).not.toBeInTheDocument();
    expect(authenticatedApiFetch).toHaveBeenCalledWith('/api/catalogue/sources/44444444-4444-4444-8444-444444444444');
    fireEvent.click(screen.getByRole('tab', { name: /Сповіщення/ }));
    await followTab('notifications');
    fireEvent.click(screen.getByRole('button', { name: /Telegram.*Особисті сповіщення/i }));
    expect(screen.getByRole('region', { name: 'Telegram' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Постачальник' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Постачальники/ }));
    await followTab('suppliers');
    expect(screen.getByRole('heading', { name: 'Постачальник' })).toBeInTheDocument();
  });

  it('shows a manager only the safe Instagram connection card', async () => {
    getServerSession.mockResolvedValue({
      userId: '3e6855ae-48a2-4d4d-8c39-5bf7d10f1a03',
      email: 'manager@example.com',
      name: 'Іван',
      platformRole: 'USER',
      tenantId: '1f713392-fdbc-4e3c-9824-db207934bff4',
      membershipRole: 'MANAGER',
    });
    const responses: Record<string, unknown> = {
      '/api/integrations/instagram': {
        ok: true,
        json: async () => ({
        status: 'ACTIVE',
        accountId: '17841400000000000',
        username: 'autosale_store',
        tokenExpiresAt: null,
        lastVerifiedAt: '2026-08-28T12:00:00.000Z',
        lastErrorCode: null,
        cleanupStatus: 'NONE',
        cleanupErrorCode: null,
        cleanupAbandonEligible: false,
        }),
      },
      '/api/integrations/facebook': { ok: true, json: async () => ({ status: 'NOT_CONNECTED', platformAvailability: 'AVAILABLE', pageId: null, pageName: null, tokenExpiresAt: null, lastVerifiedAt: null, lastErrorCode: null, cleanupStatus: 'NONE', cleanupErrorCode: null }) },
      '/api/integrations/tiktok': { ok: true, json: async () => ({ status: 'INBOUND_ONLY', platformAvailability: 'AVAILABLE', accountId: 'fictional-tiktok', displayName: 'Fictional TikTok', capabilities: { receiveMessages: true, sendText: false, sendImage: false }, tokenExpiresAt: null, lastVerifiedAt: null, lastErrorCode: null, cleanupStatus: 'NONE' }) },
      '/api/integrations/google': {
        ok: true,
        json: async () => ({ status: 'ACTIVE', email: null, grantedScopes: [], connectedAt: null, lastVerifiedAt: null, lastErrorCode: null }),
      },
      '/api/integrations/telegram': {
        ok: true,
        json: async () => ({ available: true, botUsername: 'AutoSaleBot', personal: { connected: true, displayName: 'Іван', username: 'ivan_manager', linkedAt: '2026-09-01T08:00:00.000Z' } }),
      },
      '/api/integrations/telegram/preferences': { ok: true, json: async () => ({ ORDER_NEEDS_REVIEW: true, ORDER_AUTO_APPROVED: true, SUPPLIER_DELIVERY_FAILED: true }) },
      '/api/integrations/delivery': { ok: true, json: async () => ({ enabled: true, connections: [{ provider: 'NOVA_POSHTA', status: 'ACTIVE', accountLabel: 'ТОВ Приклад', lastVerifiedAt: null, lastErrorCode: null, senderProfile: null }] }) },
      '/api/integrations/delivery/meest': { ok: true, json: async () => ({ enabled: true, connection: null }) },
      '/api/integrations/delivery/ukrposhta': { ok: true, json: async () => ({ enabled: true, connection: null }) },
      '/api/settings/legal-entities': { ok: true, json: async () => ([{ id: 'entity-1', displayName: 'AutoSale', legalName: 'ТОВ Авто Сейл', type: 'COMPANY', registrationId: '12345678', active: true, isDefault: true }]) },
      '/api/settings/bank-accounts': { ok: true, json: async () => ([{ id: 'account-1', legalEntityId: 'entity-1', label: 'Основний', maskedIban: 'UA12••••3456', bankName: 'Тест Банк', currency: 'UAH', active: true, isDefault: true }]) },
      '/api/settings/reply-style': { ok: true, json: async () => ({ tenantId: '1f713392-fdbc-4e3c-9824-db207934bff4', enabled: false, companyName: '', tone: 'NEUTRAL', addressForm: 'FORMAL_YOU', guidance: '' }) },
    };
    authenticatedApiFetch.mockImplementation(async (path: string) => {
      if (!responses[path]) throw new Error('Unexpected request ' + path);
      return responses[path];
    });

    render(await WorkspaceLayout({ children: await SettingsPage() }));

    expect(authenticatedApiFetch).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: /Дані/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: /Соцмережі \/ клієнти/ }));
    await followTab('social');
    expect(screen.getByRole('button', { name: /Instagram.*Активне/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Facebook.*Не підключено/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /TikTok.*Лише вхідні/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('@autosale_store')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Instagram.*Активне/ }));
    expect(screen.getByText('@autosale_store')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Підтвердження замовлень' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Дані/ }));
    await followTab('data');
    expect(screen.getByRole('heading', { name: 'Дані та синхронізація' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Instagram/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Постачальники/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Постачальники/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Сповіщення/ }));
    await followTab('notifications');
    fireEvent.click(screen.getByRole('button', { name: /Telegram.*Особисті сповіщення/i }));
    expect(screen.getByText('@ivan_manager')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Доставка/ }));
    await followTab('delivery');
    expect(screen.getByRole('button', { name: /Нова Пошта/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Укрпошта/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('ТОВ Приклад')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('API-ключ Нової Пошти')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Нова Пошта/ }));
    expect(screen.getByText('ТОВ Приклад')).toBeInTheDocument();
  });
});
