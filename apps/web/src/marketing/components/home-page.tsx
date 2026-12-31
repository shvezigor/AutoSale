import { ArrowRightIcon } from '@phosphor-icons/react/dist/ssr/ArrowRight';
import Link from 'next/link';

import { integrations } from '../content/integrations';
import { pricingPlans, registrationPath, trialOffer, trialStart } from '../content/pricing';
import { siteCopy } from '../content/site';
import { localizedPath, type Locale } from '../routing/locales';
import { PlanLimits } from './plan-limits';
import { SolutionLink } from './solution-link';
import { StatusBadge } from './status-badge';
import { OrderStory } from './order-story';
import { HeroArtwork } from './hero-artwork';

const homeCopy = {
  uk: {
    cardNote: 'Без картки',
    titleLead: ['Продажі', 'з діалогів.'],
    titleAccent: 'Без ручної рутини.',
    proof: ['Instagram', 'AI-розпізнавання', 'Контроль менеджера', 'Google Sheets'],
    workflowEyebrow: 'Менше копіювання. Більше продажів.',
    lead: 'Sales AITO розпізнає замовлення в Instagram і\u00a0готує їх до перевірки менеджером.',
    proofTitle: 'Від повідомлення до готового замовлення',
    proofText: 'Система вже поєднує Instagram, AI-розпізнавання, каталог товарів і Google Sheets у контрольований процес.',
    steps: [
      ['01', 'Розуміє запит', 'Виділяє товар, кількість, контактні дані й адресу з живого діалогу.', 'ai-sales-manager'],
      ['02', 'Перевіряє замовлення', 'Зіставляє позиції з каталогом і показує, що потребує уваги менеджера.', 'crm-online-store'],
      ['03', 'Фіксує результат', 'Створює замовлення та експортує підтверджені дані без повторного введення.', 'instagram-automation'],
    ],
    aiTitle: 'Як працює AI для продажів в Instagram',
    aiText: 'Покупець просить замінити одну з двох футболок. Менеджер звіряє розмір, колір і кількість із діалогом перед підтвердженням замовлення.',
    now: 'Робота із замовленням',
    nowItems: ['Розпізнавання замовлень з Instagram', 'Каталог і перевірка товарів', 'Ручне підтвердження складних випадків', 'Експорт у Google Sheets'],
    integrationsTitle: 'Instagram і Google Таблиці',
    integrationsText: 'Звіряйте замовлення з діалогом у Direct і передавайте підтверджені дані в таблицю.',
    pricingTitle: '30 днів, щоб перевірити на власних замовленнях',
    perMonth: 'грн / місяць',
    planCta: 'Почати безкоштовно',
    pricingLink: 'Порівняти тарифи',
    faqTitle: 'Коротко про головне',
    faq: [
      ['Що можна підключити до Sales AITO?', 'Instagram для роботи зі зверненнями та Google Таблиці для експорту підтверджених замовлень.'],
      ['Хто перевіряє замовлення?', 'Менеджер звіряє розпізнані дані з діалогом і виправляє неточності перед підтвердженням.'],
      ['Коли починаються безкоштовні 30 днів?', trialStart.uk],
      ['Чи можна увійти в кабінет із цього сайту?', 'Так. Кнопка входу веде до наявного кабінету Sales AITO.'],
    ],
    finalTitle: 'Дайте AI рутинну частину продажів.',
    finalText: 'Підключіть робочий процес і перевірте Sales AITO на реальних зверненнях протягом 30 днів.',
  },
  en: {
    cardNote: 'No card required',
    titleLead: ['Turn conversations', 'into orders.'],
    titleAccent: 'Skip the manual work.',
    proof: ['Instagram', 'AI recognition', 'Manager control', 'Google Sheets'],
    workflowEyebrow: 'Less copying. More selling.',
    lead: 'Sales AITO turns Instagram messages into orders ready for manager review.',
    proofTitle: 'From first message to a ready order',
    proofText: 'The system already connects Instagram, AI recognition, your catalogue and Google Sheets in one controlled process.',
    steps: [
      ['01', 'Understands intent', 'Extracts products, quantity, contact details and address from a natural conversation.', 'ai-sales-manager'],
      ['02', 'Validates the order', 'Matches items against the catalogue and surfaces anything that needs a manager.', 'crm-online-store'],
      ['03', 'Records the outcome', 'Creates an order and exports confirmed data without duplicate entry.', 'instagram-automation'],
    ],
    aiTitle: 'How AI supports Instagram sales',
    aiText: 'A shopper wants to swap one of two shirts. The manager checks the size, colour and quantity against the conversation before confirming the order.',
    now: 'Order workflow',
    nowItems: ['Instagram order recognition', 'Catalogue and product validation', 'Human review for uncertain cases', 'Google Sheets export'],
    integrationsTitle: 'Instagram and Google Sheets',
    integrationsText: 'Check each order against the original DM and export confirmed details to your spreadsheet.',
    pricingTitle: '30 days to prove it with your own orders',
    perMonth: 'UAH / month',
    planCta: 'Start free',
    pricingLink: 'Compare plans',
    faqTitle: 'The essentials',
    faq: [
      ['What can I connect to Sales AITO?', 'Connect Instagram for conversations and Google Sheets for confirmed orders.'],
      ['Who reviews the order?', 'A manager checks the details against the conversation and corrects any mistakes before approval.'],
      ['When does the trial begin?', trialStart.en],
      ['Can I access the workspace from this site?', 'Yes. The sign-in action opens the existing Sales AITO workspace.'],
    ],
    finalTitle: 'Give the repetitive sales work to AI.',
    finalText: 'Connect your workflow and test Sales AITO on real enquiries for 30 days.',
  },
} as const;

function WorkflowIcon({ step }: { step: number }) {
  const paths = [
    'M4 3h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H10l-6 4v-4H3V4a1 1 0 0 1 1-1ZM8 8h8m-8 4h5',
    'M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M12 6l1.8 4.2L18 12l-4.2 1.8L12 18l-1.8-4.2L6 12l4.2-1.8Z',
    'M8 4h-3v17h14V4h-3M9 2h6v4H9Zm-1 11 3 3 5-6',
    'M4 3h16v18H4ZM4 9h16M4 15h16M10 9v12',
  ];
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[step]} /></svg>;
}

export function HomePage({ locale, headlineFont }: { locale: Locale; headlineFont?: string }) {
  const copy = homeCopy[locale];
  const site = siteCopy[locale];

  return (
    <main id="main-content" className="marketing-home">
      <section className="marketing-hero">
        <HeroArtwork locale={locale} />
        <div className="marketing-shell marketing-hero__grid">
          <div className="marketing-hero__copy">
            <h1 className={headlineFont}>{copy.titleLead[0]} <span>{copy.titleLead[1]}</span> <span>{copy.titleAccent}</span></h1>
            <p className="marketing-hero__lead">{copy.lead}</p>
            <div className="marketing-actions">
              <Link className="primary-button marketing-button" href={registrationPath(locale)}>{site.startFree}<ArrowRightIcon aria-hidden="true" weight="bold" /></Link>
              <Link className="secondary-button marketing-button marketing-button--secondary" href={localizedPath(locale, '/demo')}>{site.bookDemo}</Link>
            </div>
            <p className="marketing-hero__trial">{copy.cardNote}</p>
          </div>
        </div>
      </section>

      <div className="marketing-proof-strip">
        <ul className="marketing-shell">{copy.proof.map((item, step) => <li key={item}><WorkflowIcon step={step} />{item}</li>)}</ul>
      </div>

      <section className="marketing-section marketing-section--light">
        <div className="marketing-shell">
          <div className="section-heading section-heading--narrow">
            <p className="marketing-section-label">{copy.workflowEyebrow}</p>
            <h2>{copy.proofTitle}</h2>
            <p>{copy.proofText}</p>
          </div>
          <OrderStory locale={locale} />
          <ol className="workflow-steps">
            {copy.steps.map(([number, title, description, solution]) => (
              <li key={number}>
                <span>{number}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <SolutionLink locale={locale} slug={solution} />
                </div>
              </li>
            ))}
          </ol>
          <Link className="text-link text-link--dark" href={localizedPath(locale, '/blog')}>
            {locale === 'uk' ? 'Приклади відповідей у Direct і шаблон обліку замовлень' : 'DM reply examples and an order tracker template'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <section className="marketing-section marketing-ai-section">
        <div className="marketing-shell marketing-ai-grid">
          <div className="marketing-ai-intro">
            <h2>{copy.aiTitle}</h2>
            <p>{copy.aiText}</p>
            <Link className="text-link" href={localizedPath(locale, '/features/ai-sales-operator')}>
              {locale === 'uk' ? 'Як працює AI-оператор' : 'How the AI operator works'} <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="capability-columns">
            <div>
              <h3><span className="capability-signal capability-signal--live" aria-hidden="true" />{copy.now}</h3>
              <ul>{copy.nowItems.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          </div>
        </div>
      </section>

      <section className="marketing-section marketing-section--light">
        <div className="marketing-shell">
          <div className="section-heading">
            <h2>{copy.integrationsTitle}</h2>
            <p>{copy.integrationsText}</p>
          </div>
          <div className="integration-list">
            {integrations.map((integration) => (
              <article key={integration.id}>
                <div><h3>{integration.name}</h3><StatusBadge locale={locale} status={integration.status} /></div>
                <p>{integration.summary[locale]}</p>
                {integration.solution && <SolutionLink locale={locale} slug={integration.solution} />}
              </article>
            ))}
          </div>
          <Link className="text-link text-link--dark" href={localizedPath(locale, '/integrations')}>
            {locale === 'uk' ? 'Як працюють інтеграції' : 'How the integrations work'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <section className="marketing-section marketing-pricing-preview">
        <div className="marketing-shell">
          <div className="section-heading section-heading--center">
            <h2>{copy.pricingTitle}</h2>
            <p>{trialOffer[locale]}. {trialStart[locale]}</p>
          </div>
          <div className="pricing-preview-grid">
            {pricingPlans.map((plan) => (
              <article key={plan.id} className={plan.featured ? 'is-featured' : undefined}>
                <h3>{plan.name}</h3>
                <p>{plan.summary[locale]}</p>
                <strong>{plan.monthlyUah.toLocaleString(locale === 'uk' ? 'uk-UA' : 'en-US')} <small>{copy.perMonth}</small></strong>
                <PlanLimits plan={plan} locale={locale} />
                <Link className={plan.featured ? 'primary-button marketing-button' : 'secondary-button marketing-button marketing-button--secondary'} href={registrationPath(locale, plan.id)} aria-label={`${copy.planCta} · ${plan.name}`}>{copy.planCta}</Link>
              </article>
            ))}
          </div>
          <div className="pricing-preview-link"><Link className="text-link" href={localizedPath(locale, '/pricing')}>{copy.pricingLink} <span aria-hidden="true">→</span></Link></div>
        </div>
      </section>

      <section className="marketing-section marketing-section--light">
        <div className="marketing-shell faq-layout">
          <h2>{copy.faqTitle}</h2>
          <div className="faq-list">
            {copy.faq.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </div>
        </div>
      </section>

      <section className="marketing-final-cta">
        <div className="marketing-shell marketing-final-cta__inner">
          <div><h2>{copy.finalTitle}</h2><p>{copy.finalText}</p></div>
          <div className="marketing-actions">
            <Link className="primary-button marketing-button" href={registrationPath(locale)}>{site.startFree}</Link>
            <Link className="secondary-button marketing-button marketing-button--secondary" href={localizedPath(locale, '/demo')}>{site.bookDemo}</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
