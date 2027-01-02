import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { publishedGuides } from '../../../src/marketing/content/published-guides';
import { blogCopy, topics } from '../../../src/marketing/content/articles';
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

  const articles = publishedGuides(locale);
  return (
    <main id="main-content" className="marketing-blog">
      <header className="content-hero">
        <div className="marketing-shell content-hero__inner">
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
          <nav className="topic-links" aria-label={locale === 'uk' ? 'Теми статей' : 'Guide topics'}>
            {topics.map(topic => <a key={topic.id} href={'#' + topic.id}>{topic[locale]}</a>)}
          </nav>
        </div>
      </header>
      <div className="content-section">
        {topics.map(topic => (
          <section className="marketing-shell blog-topic" key={topic.id} id={topic.id}>
            <h2>{topic[locale]}</h2>
            <div className="article-list">
              {articles.filter(article => article.topic === topic.id).map(article => (
                <article key={article.slug}>
                  <h3>
                    <Link href={localizedPath(locale, '/blog/' + article.slug)}>
                      {article.copy.title} <span aria-hidden="true">→</span>
                    </Link>
                  </h3>
                  <p>{article.copy.description}</p>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
