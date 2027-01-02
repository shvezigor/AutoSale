import { describe, expect, it } from 'vitest';
import { englishGuideSlugs } from '../src/marketing/routing/english-guides';
import sitemap from './sitemap';

describe('public sitemap', () => {
  it('lists only localized public pages with reciprocal language URLs', () => {
    const entries = sitemap();
    expect(entries).toHaveLength(84);
    expect(new Set(entries.map(entry => entry.url)).size).toBe(entries.length);
    expect(entries.map((entry) => entry.url)).toContain('https://sales-aito.com/uk');
    expect(entries.map((entry) => entry.url)).toContain('https://sales-aito.com/en');

    for (const entry of entries) {
      expect(entry.url).toMatch(/^https:\/\/sales-aito\.com\/(uk|en)(\/|$)/);
      if (englishGuideSlugs.some(slug => entry.url.endsWith('/blog/' + slug))) {
        expect(entry.url).toContain('/en/blog/');
        expect(entry.alternates).toBeUndefined();
      } else expect(entry.alternates?.languages).toEqual({
        uk: entry.url.replace(/\/(uk|en)(?=\/|$)/, '/uk'),
        en: entry.url.replace(/\/(uk|en)(?=\/|$)/, '/en'),
      });
      if (entry.url.includes('/blog/')) {
        expect(entry.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      } else {
        expect(entry).not.toHaveProperty('lastModified');
      }
      expect(entry).not.toHaveProperty('changeFrequency');
      expect(entry).not.toHaveProperty('priority');
    }
  });
});
