import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ContentPage } from '../../../src/marketing/components/content-page';
import { contentPages } from '../../../src/marketing/content/pages';
import { solutions } from '../../../src/marketing/content/solutions';
import { isLocale, localizedPath } from '../../../src/marketing/routing/locales';
import { marketingMetadata } from '../../../src/marketing/seo/metadata';
import '../../styles/marketing/solutions.css';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const copy = contentPages.solutions[locale];
  return marketingMetadata(locale, '/solutions', copy.title, copy.description);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <ContentPage content={contentPages.solutions[locale]}>
      <nav className="solution-index" aria-label={locale === 'uk' ? 'Рішення для магазину' : 'Store solutions'}>
        {solutions.map(entry => (
          <Link key={entry.slug} href={localizedPath(locale, '/' + entry.slug)}>
            <strong>{entry[locale].title}</strong>
            <span>{entry[locale].summary}</span>
            <span aria-hidden="true">→</span>
          </Link>
        ))}
      </nav>
    </ContentPage>
  );
}
