import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ContentPage } from '../../../../src/marketing/components/content-page';
import { contentPages } from '../../../../src/marketing/content/pages';
import { siteCopy } from '../../../../src/marketing/content/site';
import { isLocale, localizedPath } from '../../../../src/marketing/routing/locales';
import { marketingMetadata } from '../../../../src/marketing/seo/metadata';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { title, description } = contentPages.ai[locale];
  return marketingMetadata(locale, '/features/ai-sales-operator', title, description);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <ContentPage content={contentPages.ai[locale]}>
      <Link className="text-link text-link--dark" href={localizedPath(locale, '/blog/how-to-automate-instagram-orders')}>
        {locale === 'uk' ? 'Приклад перевірки замовлення з Direct' : 'Review a sample Instagram order'} <span aria-hidden="true">→</span>
      </Link>
      <Link className="text-link text-link--dark" href={localizedPath(locale, '/demo')}>
        {siteCopy[locale].bookDemo} <span aria-hidden="true">→</span>
      </Link>
    </ContentPage>
  );
}
