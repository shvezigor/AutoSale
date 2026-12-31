import { describe, expect, it } from 'vitest';
import { articles, findArticle } from './articles';
import { findSolution, solutionLabels, solutions } from './solutions';

describe('store solutions', () => {
  it('gives each solution a contextual link from a bilingual guide', () => {
    const slugs = articles.flatMap(article => {
      const links = (locale: 'uk' | 'en') => article[locale].sections.flatMap(section => section.solution ?? []);
      expect(links('en')).toEqual(links('uk'));
      return links('uk');
    });
    expect([...new Set(slugs)].sort()).toEqual(Object.keys(solutionLabels).sort());
    for (const slug of slugs) expect(findSolution(slug)).toBeDefined();
  });

  it('keeps each commercial route distinct and its reading path complete', () => {
    expect(solutions.map(item => item.slug).sort()).toEqual([
      'ai-sales-manager', 'crm-instagram', 'crm-online-store', 'instagram-automation', 'order-management',
    ]);
    expect(findSolution('missing')).toBeUndefined();
    for (const item of solutions) {
      expect(findSolution(item.related)).toBeDefined();
      expect(item.related).not.toBe(item.slug);
      expect(findArticle(item.guide)).toBeDefined();
    }
  });

  it('gives both locales unique copy, metadata and examples', () => {
    const copies = solutions.flatMap(item => [item.uk, item.en]);
    for (const key of ['title', 'description', 'seoTitle', 'example', 'summary'] as const) {
      expect(new Set(copies.map(copy => copy[key])).size).toBe(copies.length);
    }
    for (const copy of copies) {
      expect((copy.seoTitle + ' | Sales AITO').length).toBeLessThanOrEqual(60);
      expect(copy.description.length).toBeLessThanOrEqual(160);
      expect(copy.steps.length).toBeGreaterThan(1);
      expect(copy.questions.length).toBeGreaterThan(0);
    }
  });
});
