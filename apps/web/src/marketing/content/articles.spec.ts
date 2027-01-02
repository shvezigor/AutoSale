import { describe, expect, it } from 'vitest';
import { articles, topics } from './articles';
import { publishedGuides } from './published-guides';

describe('published guides', () => {
  it('keeps English originals out of Ukrainian listings and links them to shop resources', () => {
    const en = publishedGuides('en');
    const uk = publishedGuides('uk');
    expect(en).toHaveLength(33);
    expect(uk.map(item => item.slug)).toEqual(articles.map(item => item.slug));
    expect(new Set(en.map(item => item.slug)).size).toBe(en.length);
    for (const { slug, copy, translated, published, updated } of en) {
      if (translated) continue;
      expect(uk.some(item => item.slug === slug)).toBe(false);
      expect(copy.sections.flatMap(section => section.download?.href ?? [])).toEqual([
        expect.stringContaining('/en/blog/' + slug + '.'),
      ]);
      expect(copy.next.path).toMatch(/^\/(crm-instagram|crm-online-store|order-management|instagram-automation)$/);
      expect(Date.parse(updated)).toBeGreaterThanOrEqual(Date.parse(published));
    }
  });

  it('groups every guide with related reading and stable dates', () => {
    expect(new Set(articles.map(article => article.slug)).size).toBe(articles.length);
    for (const topic of topics) {
      expect(articles.filter(article => article.topic === topic.id).length).toBeGreaterThan(1);
    }
    for (const article of articles) {
      expect(topics.some(topic => topic.id === article.topic)).toBe(true);
      expect(article.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(Date.parse(article.updated)).toBeGreaterThanOrEqual(Date.parse(article.published));
    }
  });

  it.each([
    ['store-crm', '/crm-online-store'],
    ['instagram-crm', '/crm-instagram'],
  ])('links both translations of the %s guides to their CRM page', (topic, path) => {
    const guides = articles.filter(article => article.topic === topic);
    expect(guides.length).toBeGreaterThanOrEqual(5);
    for (const guide of guides) {
      expect(guide.uk.next.path).toBe(path);
      expect(guide.en.next.path).toBe(path);
    }
  });

  it('has unique localized headings and search metadata', () => {
    const copies = [...publishedGuides('uk'), ...publishedGuides('en')].map(article => article.copy);
    for (const key of ['title', 'seoTitle', 'description'] as const) {
      expect(new Set(copies.map(copy => copy[key].trim())).size).toBe(copies.length);
    }
    for (const copy of copies) {
      expect((copy.seoTitle + ' | Sales AITO').length).toBeLessThanOrEqual(60);
      expect(copy.sections.length).toBeGreaterThan(0);
    }
  });
});
