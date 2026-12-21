import Link from 'next/link';

import { authenticatedApiFetch, getServerSession } from '../../../src/auth/session';
import { createTranslator, type Translator } from '../../../src/i18n/translator';

export const dynamic = 'force-dynamic';

type OnboardingStep = {
  id: string;
  title: string;
  description: string;
  href: string;
  required: boolean;
  ready: boolean;
};

type CatalogueSource = { status?: string };
type InstagramSummary = { status?: string };
type FacebookSummary = { status?: string };
type TikTokSummary = { status?: string };
type OrderSettings = { intentDetectionMode?: string; approvalMode?: string };
type DeliveryConnection = { status?: string; senderProfile?: unknown };
type DeliverySummary = { connections?: DeliveryConnection[] };
type SingleDeliverySummary = { connection?: DeliveryConnection | null };
type SupplierSummary = { selectedDestinationId?: string | null; destinations?: Array<{ id?: string }> };
type TelegramSummary = { personal?: { connected?: boolean } };
type LegalEntity = { id?: string; active?: boolean };
type BankAccount = { legalEntityId?: string; active?: boolean };

export default async function OnboardingPage() {
  const session = await getServerSession();
  if (!session) return null;
  const t = createTranslator(session.locale ?? 'uk');
  const snapshot = await loadOnboardingSnapshot();
  const required = requiredSteps(t, snapshot);
  const optional = optionalSteps(t, snapshot);
  const completedRequired = required.filter((step) => step.ready).length;
  const progress = t('onboarding.progress', { completed: completedRequired, total: required.length });
  const next = required.find((step) => !step.ready) ?? null;

  return <main className="onboarding-page">
    <header className="onboarding-header">
      <h1>{t('onboarding.title')}</h1>
      <div className="onboarding-progress" aria-label={t('onboarding.progressLabel')} aria-valuemax={required.length} aria-valuemin={0} aria-valuenow={completedRequired} aria-valuetext={progress} role="progressbar">
        <strong>{progress}</strong>
        <span className="onboarding-progress-segments" aria-hidden="true">
          {required.map((step) => <i className={step.ready ? 'is-ready' : ''} key={step.id} />)}
        </span>
      </div>
    </header>

    <aside className="onboarding-next" aria-labelledby="onboarding-next-title">
      <div>
        <span className="onboarding-next-state">{next ? t('onboarding.next') : t('onboarding.ready')}</span>
        <h2 id="onboarding-next-title">{next?.title ?? t('onboarding.completeTitle')}</h2>
        <p>{next ? t('onboarding.resumeHint') : t('onboarding.completeDescription')}</p>
      </div>
      <Link className="primary-button" href={next?.href ?? '/orders'} prefetch={false} aria-describedby="onboarding-next-title">
        {next ? t('onboarding.continue') : t('onboarding.openOrders')}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 12h16m-7-7 7 7-7 7" />
        </svg>
      </Link>
    </aside>

    <div className="onboarding-checklist">
      <StepGroup heading={t('onboarding.requiredTitle')} steps={required} nextId={next?.id} t={t} />
      <StepGroup heading={t('onboarding.optionalTitle')} steps={optional} t={t} />
    </div>
  </main>;
}

function StepGroup({ heading, nextId, steps, t }: { heading: string; nextId?: string | undefined; steps: OnboardingStep[]; t: Translator }) {
  return <section className="onboarding-group" aria-labelledby={`onboarding-${steps[0]!.required ? 'required' : 'optional'}-title`}>
    <div className="onboarding-group-heading">
      <h2 id={`onboarding-${steps[0]!.required ? 'required' : 'optional'}-title`}>{heading}</h2>
    </div>
    <ol className="onboarding-steps">
      {steps.map((step, index) => <li className={`onboarding-step ${step.ready ? 'is-ready' : ''}`} data-testid={`onboarding-step-${step.id}`} aria-current={step.id === nextId ? 'step' : undefined} key={step.id}>
        <span className="onboarding-step-number" aria-hidden="true">
          {step.ready ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m4 12 5 5L20 6" />
          </svg> : index + 1}
        </span>
        <div className="onboarding-step-copy">
          <h3 id={`step-${step.id}`}>{step.title}</h3>
          <p>{step.description}</p>
        </div>
        <div className="onboarding-step-action">
          <span className={`onboarding-step-status ${step.ready ? 'is-ready' : step.required ? 'is-required' : 'is-optional'}`}>
            {step.ready ? t('onboarding.ready') : step.required ? t('onboarding.needsSetup') : t('onboarding.optional')}
          </span>
          <Link className="text-button" href={step.href} prefetch={false} aria-describedby={`step-${step.id}`}>{step.ready ? t('onboarding.review') : t('onboarding.configure')}</Link>
        </div>
      </li>)}
    </ol>
  </section>;
}

function requiredSteps(t: Translator, snapshot: Awaited<ReturnType<typeof loadOnboardingSnapshot>>): OnboardingStep[] {
  return [
    step('catalogue', t('onboarding.steps.catalogue.title'), t('onboarding.steps.catalogue.description'), '/settings?tab=data&action=pick-catalogue', true, snapshot.catalogueReady),
    step('channel', t('onboarding.steps.channel.title'), t('onboarding.steps.channel.description'), '/settings?tab=social', true, snapshot.salesChannelReady),
    step('orders', t('onboarding.steps.orders.title'), t('onboarding.steps.orders.description'), '/settings?tab=orders', true, snapshot.orderRulesReady),
  ];
}

function optionalSteps(t: Translator, snapshot: Awaited<ReturnType<typeof loadOnboardingSnapshot>>): OnboardingStep[] {
  return [
    step('delivery', t('onboarding.steps.delivery.title'), t('onboarding.steps.delivery.description'), '/settings?tab=delivery', false, snapshot.deliveryReady),
    step('suppliers', t('onboarding.steps.suppliers.title'), t('onboarding.steps.suppliers.description'), '/settings?tab=suppliers', false, snapshot.supplierReady),
    step('notifications', t('onboarding.steps.notifications.title'), t('onboarding.steps.notifications.description'), '/settings?tab=notifications', false, snapshot.notificationsReady),
    step('payments', t('onboarding.steps.payments.title'), t('onboarding.steps.payments.description'), '/settings?tab=payments', false, snapshot.paymentsReady),
  ];
}

function step(id: string, title: string, description: string, href: string, required: boolean, ready: boolean): OnboardingStep {
  return { id, title, description, href, required, ready };
}

async function loadOnboardingSnapshot() {
  const [catalogue, instagram, facebook, tiktok, orders, delivery, meest, ukrposhta, supplier, telegram, legalEntities, bankAccounts] = await Promise.all([
    safeApiJson<CatalogueSource[]>('/api/catalogue/sources'),
    safeApiJson<InstagramSummary>('/api/integrations/instagram'),
    safeApiJson<FacebookSummary>('/api/integrations/facebook'),
    safeApiJson<TikTokSummary>('/api/integrations/tiktok'),
    safeApiJson<OrderSettings>('/api/settings/orders'),
    safeApiJson<DeliverySummary>('/api/integrations/delivery'),
    safeApiJson<SingleDeliverySummary>('/api/integrations/delivery/meest'),
    safeApiJson<SingleDeliverySummary>('/api/integrations/delivery/ukrposhta'),
    safeApiJson<SupplierSummary>('/api/integrations/telegram/supplier'),
    safeApiJson<TelegramSummary>('/api/integrations/telegram'),
    safeApiJson<LegalEntity[]>('/api/settings/legal-entities'),
    safeApiJson<BankAccount[]>('/api/settings/bank-accounts'),
  ]);
  const activeLegalEntityIds = new Set((legalEntities ?? []).filter((entity) => entity.active && entity.id).map((entity) => entity.id!));
  const deliveryConnections = [
    ...(delivery?.connections ?? []),
    ...(meest?.connection ? [meest.connection] : []),
    ...(ukrposhta?.connection ? [ukrposhta.connection] : []),
  ];
  const selectedSupplier = supplier?.selectedDestinationId;
  return {
    catalogueReady: (catalogue ?? []).some((source) => source.status === 'ACTIVE'),
    salesChannelReady: instagram?.status === 'ACTIVE' || facebook?.status === 'ACTIVE' || tiktok?.status === 'ACTIVE' || tiktok?.status === 'INBOUND_ONLY',
    orderRulesReady: Boolean(orders?.intentDetectionMode && orders?.approvalMode),
    deliveryReady: deliveryConnections.some((connection) => connection.status === 'ACTIVE' && connection.senderProfile),
    supplierReady: Boolean(selectedSupplier && supplier?.destinations?.some((destination) => destination.id === selectedSupplier)),
    notificationsReady: telegram?.personal?.connected === true,
    paymentsReady: (bankAccounts ?? []).some((account) => account.active && account.legalEntityId && activeLegalEntityIds.has(account.legalEntityId)),
  };
}

async function safeApiJson<T>(path: string): Promise<T | null> {
  try {
    const response = await authenticatedApiFetch(path);
    return response.ok ? await response.json() as T : null;
  } catch {
    return null;
  }
}
