import { authenticatedApiFetch, getServerSession } from '../../../src/auth/session';
import type { GoogleSheetsSettings } from '../../../src/components/google-sheets-settings-form';
import { OrderSettingsForm, type OrderSettings } from '../../../src/components/order-settings-form';
import type { InstagramConnectionSummary } from '../../../src/components/instagram-settings-form';
import { DemoScenarioCard } from '../../../src/components/demo-scenario-card';
import type { CatalogueSourceConfiguration, CatalogueSourceHealth } from '../../../src/components/catalogue-source-settings';
import type { GoogleConnectionSummary } from '../../../src/components/google-connection-settings';
import { SettingsTabs, type SettingsTabId } from '../../../src/components/settings-tabs';
import type { TelegramConnectionSummary } from '../../../src/components/telegram-settings-card';
import { TelegramSupplierSettings } from '../../../src/components/telegram-supplier-settings';
import type { TelegramNotificationPreferences, TelegramSupplierSettings as TelegramSupplierConfiguration } from '../../../../../packages/contracts/src/telegram';
import type { DeliverySettingsSummary } from '../../../src/components/delivery-settings-card';
import type { MeestSettingsSummary } from '../../../src/components/meest-settings-card';
import type { UkrposhtaSettingsSummary } from '../../../src/components/ukrposhta-settings-card';
import { DeliveryCarrierHub } from '../../../src/components/delivery-carrier-hub';
import { SocialChannelHub } from '../../../src/components/social-channel-hub';
import { NotificationChannelHub } from '../../../src/components/notification-channel-hub';
import { DataIntegrationHub } from '../../../src/components/data-integration-hub';
import { createTranslator, type Translator } from '../../../src/i18n/translator';
import type { CommercialSettingsSummary } from '../../../../../packages/contracts/src/commercial';
import { CommercialSettingsHub } from '../../../src/components/commercial-settings-hub';
import type { FacebookConnectionSummary, FacebookPageCandidate } from '../../../../../packages/contracts/src/facebook';
import type { TikTokConnectionSummary } from '../../../../../packages/contracts/src/tiktok';
import type { ReplyStyle } from '../../../../../packages/contracts/src/reply-drafts';
import { ReplyStyleSettings } from '../../../src/components/reply-style-settings';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ searchParams = Promise.resolve({}) }: { searchParams?: Promise<{ tab?: string | string[]; action?: string | string[]; facebook?: string | string[]; attemptId?: string | string[] }> } = {}) {
  const session = await getServerSession();
  if (!session) return null;
  const t = createTranslator(session.locale ?? 'uk');
  const query = await searchParams;
  const role = session.membershipRole;
  if (role !== 'OWNER' && role !== 'MANAGER') return null;
  const isManager = role === 'MANAGER';
  const definitions: Array<{ id: SettingsTabId; label: string; description: string }> = [
    { id: 'data', label: t('settings.dataTab'), description: t('settings.dataTabDescription') },
    { id: 'social', label: t('settings.socialTab'), description: t('settings.socialTabDescription') },
    { id: 'orders', label: t('settings.ordersTab'), description: t('settings.ordersTabDescription') },
    { id: 'suppliers', label: t('settings.suppliersTab'), description: t('settings.suppliersTabDescription') },
    { id: 'delivery', label: t('settings.deliveryTab'), description: t('settings.deliveryTabDescription') },
    { id: 'payments', label: t('settings.paymentsTab'), description: t('settings.paymentsTabDescription') },
    { id: 'notifications', label: t('settings.notificationsTab'), description: t('settings.notificationsTabDescription') },
  ];
  const tabs = definitions.filter(({ id }) => !isManager || (id !== 'orders' && id !== 'suppliers'));
  const requested = textParam(query.tab);
  const target = requested === 'telegram' ? 'notifications'
    : requested === 'google' ? 'data'
    : requested === 'instagram' ? 'social'
    : requested;
  const active = tabs.find(({ id }) => id === target)?.id ?? 'data';
  const facebookAttempt = textParam(query.facebook) === 'select-page' ? textParam(query.attemptId) : '';
  const panel = await loadPanel(active, role, t, textParam(query.action), facebookAttempt);

  return (
    <main className="settings-layout-content">
      <section className="settings-content">
        <header className="settings-header"><h1>{t('settings.title')}</h1><p className="sr-only">{isManager ? t('settings.managerDescription') : t('settings.ownerDescription')}</p></header>
        <SettingsTabs initialTab={active} tabs={tabs}>{panel}</SettingsTabs>
      </section>
    </main>
  );
}

async function read<T>(path: string): Promise<T> {
  const response = await authenticatedApiFetch(path);
  if (!response.ok) throw new Error('Could not load settings');
  return response.json() as Promise<T>;
}

async function loadPanel(tab: SettingsTabId, role: 'OWNER' | 'MANAGER', t: Translator, pickerAction: string, facebookAttempt: string) {
  const isManager = role === 'MANAGER';
  switch (tab) {
    case 'data': {
      const data = isManager ? null : await loadDataSources();
      return (
        <section className="settings-section data-workspace">
          <div className="settings-section-heading"><h2>{t('settings.dataTitle')}</h2><p>{isManager ? t('settings.dataManagerDescription') : t('settings.dataOwnerDescription')}</p></div>
          {data ? (
            <DataIntegrationHub
              sources={data.sources}
              configurations={data.configurations}
              sheets={data.sheets}
              googleConnected={data.google.status === 'ACTIVE'}
              googleAccountEmail={data.google.email}
              autoOpenCatalogue={pickerAction === 'pick-catalogue'}
              autoOpenOrders={pickerAction === 'pick-orders'}
            />
          ) : <div className="settings-card"><p>{t('settings.ownerManagesData')}</p></div>}
        </section>
      );
    }
    case 'social': {
      const [instagram, facebook, tiktok, replyStyle, facebookSelection] = await Promise.all([
        read<InstagramConnectionSummary>('/api/integrations/instagram'),
        read<FacebookConnectionSummary>('/api/integrations/facebook'),
        read<TikTokConnectionSummary>('/api/integrations/tiktok'),
        read<ReplyStyle>('/api/settings/reply-style'),
        !isManager && facebookAttempt ? loadFacebookSelection(facebookAttempt) : null,
      ]);
      return (
        <section className="settings-section">
          <div className="settings-section-heading"><h2>{t('settings.socialTitle')}</h2><p>{t('settings.socialDescription')}</p></div>
          <SocialChannelHub instagram={instagram} facebook={facebook} tiktok={tiktok} facebookSelection={facebookSelection} membershipRole={role} /><ReplyStyleSettings initial={replyStyle} canEdit={role === 'OWNER'} />
        </section>
      );
    }
    case 'orders': {
      if (isManager) return null;
      const settings = await read<OrderSettings>('/api/settings/orders');
      return (
        <section className="settings-section">
          <div className="settings-section-heading"><h2>{t('settings.ordersTitle')}</h2><p>{t('settings.ordersDescription')}</p></div>
          <OrderSettingsForm initial={settings} /><DemoScenarioCard />
        </section>
      );
    }
    case 'suppliers': {
      if (isManager) return null;
      const supplier = await read<TelegramSupplierConfiguration>('/api/integrations/telegram/supplier');
      return (
        <section className="settings-section">
          <div className="settings-section-heading"><h2>{t('settings.suppliersTitle')}</h2><p>{t('settings.suppliersDescription')}</p></div>
          <TelegramSupplierSettings initial={supplier} />
        </section>
      );
    }
    case 'delivery': {
      const [delivery, meest, ukrposhta] = await Promise.all([
        read<DeliverySettingsSummary>('/api/integrations/delivery'),
        read<MeestSettingsSummary>('/api/integrations/delivery/meest'),
        read<UkrposhtaSettingsSummary>('/api/integrations/delivery/ukrposhta'),
      ]);
      return (
        <section className="settings-section delivery-settings-section">
          <div className="settings-section-heading"><h2>{t('settings.deliveryTitle')}</h2><p>{t('settings.deliveryDescription')}</p></div>
          <DeliveryCarrierHub delivery={delivery} meest={meest} ukrposhta={ukrposhta} role={role} />
        </section>
      );
    }
    case 'payments': {
      const [legalEntities, bankAccounts] = await Promise.all([
        read<CommercialSettingsSummary['legalEntities']>('/api/settings/legal-entities'),
        read<CommercialSettingsSummary['bankAccounts']>('/api/settings/bank-accounts'),
      ]);
      const commercialSettings = { legalEntities, bankAccounts };
      return (
        <section className="settings-section">
          <div className="settings-section-heading"><h2>{t('settings.paymentsTitle')}</h2><p>{t('settings.paymentsDescription')}</p></div>
          <CommercialSettingsHub initial={commercialSettings} role={role} />
        </section>
      );
    }
    case 'notifications': {
      const [telegram, telegramPreferences] = await Promise.all([
        read<TelegramConnectionSummary>('/api/integrations/telegram'),
        read<TelegramNotificationPreferences>('/api/integrations/telegram/preferences'),
      ]);
      return (
        <section className="settings-section">
          <div className="settings-section-heading"><h2>{t('settings.notificationsTitle')}</h2><p>{t('settings.notificationsDescription')}</p></div>
          <NotificationChannelHub telegram={telegram} telegramPreferences={telegramPreferences} />
        </section>
      );
    }
  }
}

async function loadDataSources() {
  const [google, sheets, catalogue] = await Promise.all([
    read<GoogleConnectionSummary>('/api/integrations/google'),
    read<GoogleSheetsSettings>('/api/settings/google-sheets'),
    loadCatalogueSources(),
  ]);
  return { google, sheets, ...catalogue };
}

async function loadCatalogueSources() {
  const sources = await read<CatalogueSourceHealth[]>('/api/catalogue/sources');
  const configurations = await Promise.all(sources.map(source =>
    read<CatalogueSourceConfiguration>(`/api/catalogue/sources/${encodeURIComponent(source.id)}`),
  ));
  return { sources, configurations };
}

function textParam(value: string | string[] | undefined) { return (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase() ?? ''; }

async function loadFacebookSelection(attemptId: string): Promise<{ attemptId: string; pages: FacebookPageCandidate[] } | null> {
  try {
    const response = await authenticatedApiFetch(`/api/integrations/facebook/selection?attemptId=${encodeURIComponent(attemptId)}`);
    if (!response.ok) return null;
    const payload = await response.json() as { attemptId?: unknown; pages?: unknown };
    if (payload.attemptId !== attemptId || !Array.isArray(payload.pages)) return null;
    return { attemptId, pages: payload.pages as FacebookPageCandidate[] };
  } catch {
    return null;
  }
}
