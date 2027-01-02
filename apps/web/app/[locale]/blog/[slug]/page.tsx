import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SolutionLink } from '../../../../src/marketing/components/solution-link';
import { publishedGuides } from '../../../../src/marketing/content/published-guides';
import { blogCopy } from '../../../../src/marketing/content/articles';
import { isLocale, localizedPath } from '../../../../src/marketing/routing/locales';
import { marketingMetadata, origin } from '../../../../src/marketing/seo/metadata';

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const article = publishedGuides(locale).find(guide => guide.slug === slug);
  if (!article) return {};
  const copy = article.copy;
  const metadata = marketingMetadata(locale, '/blog/' + slug, copy.seoTitle, copy.description, article.translated);
  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      type: 'article',
      publishedTime: article.published,
      modifiedTime: article.updated,
    },
  };
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const articles = publishedGuides(locale);
  const article = articles.find(guide => guide.slug === slug);
  if (!article) notFound();
  const copy = article.copy;
  const blog = blogCopy[locale];
  const author = { '@type': 'Organization', name: 'Sales AITO', url: origin + localizedPath(locale, '/about') };
  const trail = [
    { name: blog.home, path: localizedPath(locale) },
    { name: blog.name, path: localizedPath(locale, '/blog') },
    { name: copy.title, path: localizedPath(locale, '/blog/' + slug) },
  ] as const;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: copy.title,
        description: copy.description,
        mainEntityOfPage: origin + trail[2].path,
        inLanguage: locale,
        datePublished: article.published,
        dateModified: article.updated,
        author,
        publisher: author,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(({ name, path }, index) => ({
          '@type': 'ListItem', position: index + 1, name, item: origin + path,
        })),
      },
    ],
  };
  const date = new Intl.DateTimeFormat(locale === 'uk' ? 'uk-UA' : 'en-GB', {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(article.updated));

  return (
    <main id="main-content" className="marketing-blog">
      <article>
        <header className="content-hero">
          <div className="marketing-shell content-hero__inner">
            <nav aria-label={blog.breadcrumb}>
              <Link href={trail[0].path}>{blog.home}</Link>
              <span aria-hidden="true"> / </span>
              <Link href={trail[1].path}>{blog.name}</Link>
            </nav>
            <h1>{copy.title}</h1>
            <p>{copy.description}</p>
            <div className="article-byline">
              <Link href={localizedPath(locale, '/about')}>{author.name}</Link>
              <span>{article.published === article.updated ? blog.published : blog.updated} <time dateTime={article.updated}>{date}</time></span>
            </div>
          </div>
        </header>
        <div className="content-section">
          <div className="marketing-shell article-prose">
            {copy.sections.map(section => (
              <section key={section.title}>
                <h2>{section.title}</h2>
                {section.paragraphs.map(body => <p key={body}>{body}</p>)}
                {section.example && <blockquote>{section.example}</blockquote>}
                {section.solution && <SolutionLink locale={locale} slug={section.solution} />}
                {section.download && <a download href={section.download.href}>{section.download.label}</a>}
              </section>
            ))}
            <Link href={localizedPath(locale, copy.next.path)}>{copy.next.label}&nbsp;<span aria-hidden="true">→</span></Link>
            <aside>
              <h2>{blog.related}</h2>
              {articles.filter(other => other.topic === article.topic && other.slug !== slug).map(other => (
                <Link key={other.slug} href={localizedPath(locale, '/blog/' + other.slug)}>{other.copy.title}</Link>
              ))}
            </aside>
          </div>
        </div>
      </article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
    </main>
  );
}
