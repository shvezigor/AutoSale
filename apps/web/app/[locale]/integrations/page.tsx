import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SolutionLink } from '../../../src/marketing/components/solution-link';
import { StatusBadge } from '../../../src/marketing/components/status-badge';
import { integrations } from '../../../src/marketing/content/integrations';
import { isLocale, localizedPath } from '../../../src/marketing/routing/locales';
import { marketingMetadata } from '../../../src/marketing/seo/metadata';

type Props = { params: Promise<{ locale: string }> };

const copy = {
  uk: {
    title: 'Інтеграції з Instagram і Google Sheets',
    description: 'Отримуйте замовлення з Instagram Direct, перевіряйте товари за каталогом і передавайте підтверджені замовлення в Google Таблиці.',
    guide: 'Як вести облік замовлень у Google Таблицях',
  },
  en: {
    title: 'Instagram and Google Sheets integrations',
    description: 'Review orders from Instagram DMs against your catalogue and export confirmed orders to Google Sheets, one row per order or per item.',
    guide: 'How to track orders in Google Sheets',
  },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return marketingMetadata(locale, '/integrations', copy[locale].title, copy[locale].description);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const content = copy[locale];
  return (
    <main id="main-content">
      <header className="content-hero">
        <div className="marketing-shell content-hero__inner">
          <h1>{content.title}</h1>
          <p>{content.description}</p>
        </div>
      </header>
      <section className="content-section">
        <div className="marketing-shell">
          <div className="integration-directory">
            {integrations.map(item => (
              <article key={item.id}>
                <h2>{item.name}</h2>
                <StatusBadge locale={locale} status={item.status} />
                <div>
                  <p>{item.summary[locale]}</p>
                  {item.solution && <SolutionLink locale={locale} slug={item.solution} />}
                </div>
              </article>
            ))}
          </div>
          <Link className="text-link text-link--dark" href={localizedPath(locale, '/blog/instagram-orders-google-sheets')}>
            {content.guide} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
