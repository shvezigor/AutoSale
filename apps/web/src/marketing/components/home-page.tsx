import Link from 'next/link';

import { integrations } from '../content/integrations';
import { pricingPlans } from '../content/pricing';
import { siteCopy } from '../content/site';
import { localizedPath, type Locale } from '../routing/locales';
import { StatusBadge } from './status-badge';
import { OrderStory } from './order-story';
import { HeroArtwork } from './hero-artwork';

const homeCopy = {
  uk: {
    eyebrow: 'AI-оператор для social commerce',
    titleLead: 'Продажі з діалогів.',
    titleAccent: 'Без ручної рутини.',
    trial: '30 днів безкоштовно · Без картки',
    proof: ['Instagram', 'AI-розпізнавання', 'Контроль менеджера', 'Google Sheets'],
    workflowEyebrow: 'Менше копіювання. Більше продажів.',
    lead: 'Sales AITO розпізнає замовлення, перевіряє дані й веде покупця до оформлення.',
    proofTitle: 'Від повідомлення до готового замовлення',
    proofText: 'Система вже поєднує Instagram, AI-розпізнавання, каталог товарів і Google Sheets у контрольований процес.',
    steps: [
      ['01', 'Розуміє запит', 'Виділяє товар, кількість, контактні дані й адресу з живого діалогу.'],
      ['02', 'Перевіряє замовлення', 'Зіставляє позиції з каталогом і показує, що потребує уваги менеджера.'],
      ['03', 'Фіксує результат', 'Створює замовлення та експортує підтверджені дані без повторного введення.'],
    ],
    aiTitle: 'Не просто чат-бот. Оператор, що рухає продаж уперед.',
    aiText: 'Мета Sales AITO: самостійно підтримувати розмову, оформлювати замовлення, створювати накладну й залучати постачальника лише коли це справді потрібно.',
    now: 'Працює зараз',
    nowItems: ['Розпізнавання замовлень з Instagram', 'Каталог і перевірка товарів', 'Ручне підтвердження складних випадків', 'Експорт у Google Sheets'],
    next: 'Наступний рівень автоматизації',
    nextItems: ['Live-валідація Facebook Messenger, далі Threads, TikTok і Viber', 'Автоматичні відповіді в діалозі', 'Накладні поштових служб', 'Повідомлення постачальнику про відсутній товар'],
    integrationsTitle: 'Один процес для всіх каналів',
    integrationsText: 'Чітко показуємо, що доступно вже сьогодні, а що команда додає далі.',
    pricingTitle: '30 днів, щоб перевірити на власних замовленнях',
    pricingText: 'Без картки. Платний план обираєте лише після того, як побачили цінність.',
    perMonth: 'грн / місяць',
    planCta: 'Почати безкоштовно',
    pricingLink: 'Порівняти тарифи',
    faqTitle: 'Коротко про головне',
    faq: [
      ['Чи це лише для Instagram?', 'Ні. Instagram доступний зараз, а вхідні повідомлення Facebook Messenger проходять контрольовану перевірку. Threads, TikTok і Viber — наступні канали.'],
      ['AI відправляє замовлення без контролю?', 'Зараз менеджер може перевіряти складні випадки. Рівень автоматизації зростатиме разом із надійністю правил і даних.'],
      ['Коли починається trial?', '30 днів починаються після підключення першого підтримуваного каналу або завершення імпорту каталогу.'],
      ['Чи можна увійти в кабінет із цього сайту?', 'Так. Кнопка входу веде до наявного кабінету Sales AITO.'],
    ],
    finalTitle: 'Дайте AI рутинну частину продажів.',
    finalText: 'Підключіть робочий процес і перевірте Sales AITO на реальних зверненнях протягом 30 днів.',
  },
  en: {
    eyebrow: 'AI operator for social commerce',
    titleLead: 'Turn conversations into orders.',
    titleAccent: 'Skip the manual work.',
    trial: '30 days free · No card required',
    proof: ['Instagram', 'AI recognition', 'Manager control', 'Google Sheets'],
    workflowEyebrow: 'Less copying. More selling.',
    lead: 'Sales AITO recognises orders, validates details and guides each buyer towards completion.',
    proofTitle: 'From first message to a ready order',
    proofText: 'The system already connects Instagram, AI recognition, your catalogue and Google Sheets in one controlled process.',
    steps: [
      ['01', 'Understands intent', 'Extracts products, quantity, contact details and address from a natural conversation.'],
      ['02', 'Validates the order', 'Matches items against the catalogue and surfaces anything that needs a manager.'],
      ['03', 'Records the outcome', 'Creates an order and exports confirmed data without duplicate entry.'],
    ],
    aiTitle: 'More than a chatbot. An operator that moves the sale forward.',
    aiText: 'The Sales AITO direction is fully autonomous: hold the conversation, create the order, issue the shipping label and contact a supplier only when needed.',
    now: 'Available now',
    nowItems: ['Instagram order recognition', 'Catalogue and product validation', 'Human review for uncertain cases', 'Google Sheets export'],
    next: 'Next automation layer',
    nextItems: ['Live validation for Facebook Messenger, then Threads, TikTok and Viber', 'Autonomous customer replies', 'Postal service shipping labels', 'Supplier messages for unavailable products'],
    integrationsTitle: 'One process across every channel',
    integrationsText: 'A clear view of what is available now and what the team is building next.',
    pricingTitle: '30 days to prove it with your own orders',
    pricingText: 'No card required. Choose a paid plan only after you see the value.',
    perMonth: 'UAH / month',
    planCta: 'Start free',
    pricingLink: 'Compare plans',
    faqTitle: 'The essentials',
    faq: [
      ['Is this only for Instagram?', 'No. Instagram is available now, while Facebook Messenger inbound is in controlled validation. Threads, TikTok and Viber are next.'],
      ['Does AI send orders without control?', 'Managers can review uncertain cases today. Automation will increase as rules and data prove reliable.'],
      ['When does the trial begin?', 'The 30 days start after the first supported channel connection or a completed catalogue import.'],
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

export function HomePage({ locale }: { locale: Locale }) {
  const copy = homeCopy[locale];
  const site = siteCopy[locale];
  const highlightedIntegrations = integrations.slice(0, 6);

  return (
    <main id="main-content" className="marketing-home">
      <section className="marketing-hero">
        <div className="marketing-shell marketing-hero__grid">
          <div className="marketing-hero__copy">
            <p className="marketing-eyebrow">{copy.eyebrow}</p>
            <h1>{copy.titleLead} <span>{copy.titleAccent}</span></h1>
            <p className="marketing-hero__lead">{copy.lead}</p>
            <div className="marketing-actions">
              <Link className="primary-button marketing-button" href="/register">{site.startFree}<span aria-hidden="true">↗</span></Link>
              <Link className="secondary-button marketing-button marketing-button--secondary" href={localizedPath(locale, '/demo')}>{site.bookDemo}</Link>
            </div>
            <p className="marketing-hero__trial">{copy.trial}</p>
          </div>
          <HeroArtwork locale={locale} />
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
            {copy.steps.map(([number, title, description]) => (
              <li key={number}>
                <span>{number}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
              </li>
            ))}
          </ol>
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
            <div>
              <h3><span className="capability-signal capability-signal--next" aria-hidden="true" />{copy.next}</h3>
              <ul>{copy.nextItems.map((item) => <li key={item}>{item}</li>)}</ul>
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
            {highlightedIntegrations.map((integration) => (
              <article key={integration.id}>
                <div><h3>{integration.name}</h3><StatusBadge locale={locale} status={integration.status} /></div>
                <p>{integration.summary[locale]}</p>
              </article>
            ))}
          </div>
          <Link className="text-link text-link--dark" href={localizedPath(locale, '/integrations')}>
            {locale === 'uk' ? 'Усі інтеграції та статуси' : 'All integrations and statuses'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <section className="marketing-section marketing-pricing-preview">
        <div className="marketing-shell">
          <div className="section-heading section-heading--center">
            <h2>{copy.pricingTitle}</h2>
            <p>{copy.pricingText}</p>
          </div>
          <div className="pricing-preview-grid">
            {pricingPlans.map((plan) => (
              <article key={plan.id} className={plan.featured ? 'is-featured' : undefined}>
                <h3>{plan.name}</h3>
                <p>{plan.summary[locale]}</p>
                <strong>{plan.monthlyUah.toLocaleString(locale === 'uk' ? 'uk-UA' : 'en-US')} <small>{copy.perMonth}</small></strong>
                <Link className={plan.featured ? 'primary-button marketing-button' : 'secondary-button marketing-button marketing-button--secondary'} href={`/register?plan=${plan.id}`}>{copy.planCta}</Link>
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
            <Link className="primary-button marketing-button" href="/register">{site.startFree}</Link>
            <Link className="secondary-button marketing-button marketing-button--secondary" href={localizedPath(locale, '/demo')}>{site.bookDemo}</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
