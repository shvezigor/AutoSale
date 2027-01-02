import type { MetadataRoute } from 'next';
import { publishedGuides } from '../src/marketing/content/published-guides';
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
  return locales.flatMap(locale => {
    const pages = [
      ...paths.map(path => ({ path, lastModified: undefined, translated: true })),
      ...publishedGuides(locale).map(article => ({
        path: '/blog/' + article.slug, lastModified: article.updated, translated: article.translated,
      })),
    ];
    return pages.map(({ path, lastModified, translated }) => ({
      ...(lastModified && { lastModified }),
      url: `${origin}/${locale}${path}`,
      ...(translated && {
        alternates: { languages: { uk: origin + '/uk' + path, en: origin + '/en' + path } },
      }),
    }));
  });
}
