import type { Metadata } from 'next';
import { Golos_Text } from 'next/font/google';
import { notFound } from 'next/navigation';

import { HomePage } from '../../src/marketing/components/home-page';
import { isLocale } from '../../src/marketing/routing/locales';
import { marketingMetadata } from '../../src/marketing/seo/metadata';

const heroFont = Golos_Text({ subsets: ['latin', 'cyrillic'], weight: '800', variable: '--font-hero' });

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return locale === 'uk'
    ? marketingMetadata(locale, '', 'AI-оператор продажів в Instagram', 'Sales AITO знаходить замовлення в Instagram Direct, звіряє товари з каталогом і передає підтверджені дані в Google Таблиці. Спробуйте 30 днів без картки.')
    : marketingMetadata(locale, '', 'AI sales operator for Instagram shops', 'Turn Instagram DMs into orders with Sales AITO. Review items against your catalogue and export confirmed orders to Google Sheets. Try 30 days without a card.');
}

export default async function LocalizedHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const jsonLd = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Sales AITO', applicationCategory: 'BusinessApplication', operatingSystem: 'Web', description: locale === 'uk' ? 'AI-оператор продажів із соцмереж' : 'AI sales operator for social commerce' };
  return <><HomePage locale={locale} headlineFont={heroFont.variable} /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} /></>;
}
