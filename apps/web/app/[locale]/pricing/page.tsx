import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ConversionPageSignal, PlanInterestLink } from '../../../src/marketing/components/conversion-signal';
import { PlanLimits } from '../../../src/marketing/components/plan-limits';
import { annualPrice, pricingPlans, registrationPath, trialStart } from '../../../src/marketing/content/pricing';
import { isLocale, localizedPath } from '../../../src/marketing/routing/locales';
import { marketingMetadata } from '../../../src/marketing/seo/metadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return locale === 'uk'
    ? marketingMetadata(locale, '/pricing', 'Тарифи Sales AITO', '30 днів безкоштовно. Тарифи Start 599 грн, Growth 1999 грн і Scale 2999 грн на місяць.')
    : marketingMetadata(locale, '/pricing', 'Sales AITO pricing', 'A 30-day free trial. Start at 599 UAH, Growth at 1,999 UAH and Scale at 2,999 UAH per month.');
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const uk = locale === 'uk';
  return <main id="main-content">
    <ConversionPageSignal event="pricing_view" locale={locale} />
    <header className="content-hero"><div className="marketing-shell content-hero__inner">
      <h1>{uk ? '30 днів безкоштовно. Далі тариф за вашим обсягом.' : '30 days free. Then choose a plan for your volume.'}</h1>
      <p>{uk ? 'Без картки.' : 'No card required.'} {trialStart[locale]}</p>
    </div></header>
    <section className="content-section"><div className="marketing-shell">
      <div className="pricing-page-grid">{pricingPlans.map((plan) => <article className={`pricing-card${plan.featured ? ' is-featured' : ''}`} key={plan.id}>
        <h2>{plan.name}</h2><p>{plan.summary[locale]}</p>
        <strong className="pricing-card__price">{plan.monthlyUah.toLocaleString(uk ? 'uk-UA' : 'en-US')} <small>{uk ? 'грн / місяць' : 'UAH / month'}</small></strong>
        <PlanLimits plan={plan} locale={locale} annual={annualPrice(plan.monthlyUah)} />
        <PlanInterestLink
          className={plan.featured ? 'primary-button marketing-button' : 'secondary-button marketing-button marketing-button--secondary'}
          href={registrationPath(locale, plan.id)}
          locale={locale}
          planId={plan.id}
          label={uk ? `Почати 30 днів · ${plan.name}` : `Start 30 days · ${plan.name}`}
        >{uk ? 'Почати 30 днів' : 'Start 30 days'}</PlanInterestLink>
      </article>)}</div>
      <div className="pricing-terms">
        <p>{uk
          ? 'Зараз можна підключити Instagram. Експорт у Google Sheets не зараховується до ліміту каналів. Заплановані канали та канали в розробці поки недоступні на всіх тарифах.'
          : 'Instagram is the sales channel available today. Google Sheets exports do not count as a channel. Plan limits do not unlock channels in development or on the roadmap.'}</p>
        <p>{uk
          ? 'За річної оплати ви заощаджуєте 20%. Реєстрація не активує платний тариф автоматично. Щоб узгодити підключення з командою, залиште заявку на демо.'
          : 'Save 20% with annual billing. Signing up does not activate a paid plan. Request a demo to arrange access with our team.'}</p>
        <Link className="text-link text-link--dark" href={localizedPath(locale, '/demo')}>{uk ? 'Обговорити тариф з командою' : 'Discuss a plan with our team'} <span aria-hidden="true">→</span></Link>
      </div>
    </div></section>
  </main>;
}
