import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { blogCopy, findArticle } from '../../../src/marketing/content/articles';
import { siteCopy } from '../../../src/marketing/content/site';
import { findSolution, solutions } from '../../../src/marketing/content/solutions';
import { isLocale, localizedPath } from '../../../src/marketing/routing/locales';
import { marketingMetadata, origin } from '../../../src/marketing/seo/metadata';
import '../../styles/marketing/solutions.css';

type Props = { params: Promise<{ locale: string; solution: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return solutions.map(({ slug }) => ({ solution: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, solution } = await params;
  const entry = findSolution(solution);
  if (!isLocale(locale) || !entry) return {};
  const copy = entry[locale];
  return marketingMetadata(locale, '/' + entry.slug, copy.seoTitle, copy.description);
}

export default async function Page({ params }: Props) {
  const { locale, solution } = await params;
  const entry = findSolution(solution);
  if (!isLocale(locale) || !entry) notFound();
  const guide = findArticle(entry.guide);
  const related = findSolution(entry.related);
  if (!guide || !related) notFound();
  const copy = entry[locale];
  const uk = locale === 'uk';
  const path = (part: string) => localizedPath(locale, part);
  const trail = [
    { name: blogCopy[locale].home, href: path('/') },
    { name: uk ? 'Рішення' : 'Solutions', href: path('/solutions') },
    { name: copy.title, href: path('/' + entry.slug) },
  ] as const;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: copy.title,
    description: copy.description,
    inLanguage: locale,
    url: origin + trail[2].href,
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: trail.map(({ name, href }, index) => ({
        '@type': 'ListItem', position: index + 1, name, item: origin + href,
      })),
    },
  };

  return (
    <main id="main-content" className="shop-solution">
      <header className="marketing-shell solution-intro">
        <div>
          <nav aria-label={uk ? 'Шлях до рішення' : 'Breadcrumb'}>
            <Link href={trail[0].href}>{trail[0].name}</Link>
            <span aria-hidden="true">/</span>
            <Link href={trail[1].href}>{trail[1].name}</Link>
          </nav>
          <h1>{copy.title}</h1>
          <p>{copy.description}</p>
          <div className="marketing-actions">
            <Link className="primary-button marketing-button" href={path('/demo')}>{siteCopy[locale].bookDemo}</Link>
            <Link className="text-link" href={path('/pricing')}>
              {uk ? 'Порівняти тарифи' : 'Compare plans'} <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <figure>
          <figcaption>{uk ? 'Приклад замовлення' : 'Example order'}</figcaption>
          <p>{copy.example}</p>
          <dl>
            {copy.fields.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </figure>
      </header>
      <section className="content-section">
        <div className="marketing-shell solution-flow">
          <h2>{copy.heading}</h2>
          <ol>
            {copy.steps.map(([title, body]) => (
              <li key={title}><h3>{title}</h3><p>{body}</p></li>
            ))}
          </ol>
        </div>
      </section>
      <section className="content-section">
        <div className="marketing-shell solution-flow">
          <h2>{uk ? 'Часті запитання' : 'Common questions'}</h2>
          <div>
            {copy.questions.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </div>
        </div>
      </section>
      <aside className="marketing-shell solution-next">
        <Link href={path('/blog/' + guide.slug)}>
          <span>{blogCopy[locale].name}</span>{guide[locale].title}
        </Link>
        <Link href={path('/' + related.slug)}>
          <span>{uk ? 'Інше рішення' : 'Related solution'}</span>{related[locale].title}
        </Link>
      </aside>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
    </main>
  );
}
