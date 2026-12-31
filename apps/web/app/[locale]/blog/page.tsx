import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { articles, blogCopy } from '../../../src/marketing/content/articles';
import { isLocale, localizedPath } from '../../../src/marketing/routing/locales';
import { marketingMetadata } from '../../../src/marketing/seo/metadata';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const copy = blogCopy[locale];
  return marketingMetadata(locale, '/blog', copy.seoTitle, copy.description);
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const copy = blogCopy[locale];

  return (
    <main id="main-content" className="marketing-blog">
      <header className="content-hero">
        <div className="marketing-shell content-hero__inner">
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
        </div>
      </header>
      <div className="content-section">
        <div className="marketing-shell article-list">
          {articles.map(article => (
            <article key={article.slug}>
              <h2>
                <Link href={localizedPath(locale, `/blog/${article.slug}`)}>
                  {article[locale].title} <span aria-hidden="true">→</span>
                </Link>
              </h2>
              <p>{article[locale].description}</p>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
