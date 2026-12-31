import type { MetadataRoute } from 'next';
import { articles } from '../src/marketing/content/articles';
import { solutions } from '../src/marketing/content/solutions';
import { locales } from '../src/marketing/routing/locales';
import { origin } from '../src/marketing/seo/metadata';

const paths = [
  '',
  '/platform',
  '/features/ai-sales-operator',
  '/integrations',
  '/solutions',
  ...solutions.map(({ slug }) => '/' + slug),
  '/about',
  '/pricing',
  '/demo',
  '/blog',
];

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = [
    ...paths.map(path => ({ path, lastModified: undefined })),
    ...articles.map(article => ({ path: `/blog/${article.slug}`, lastModified: article.updated })),
  ];
  return locales.flatMap((locale) => pages.map(({ path, lastModified }) => ({
    ...(lastModified && { lastModified }),
    url: `${origin}/${locale}${path}`,
    alternates: {
      languages: {
        uk: `${origin}/uk${path}`,
        en: `${origin}/en${path}`,
      },
    },
  })));
}
