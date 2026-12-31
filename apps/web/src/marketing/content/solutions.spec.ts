import { describe, expect, it } from 'vitest';
import { findArticle } from './articles';
import { findSolution, solutions } from './solutions';

describe('store solutions', () => {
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
