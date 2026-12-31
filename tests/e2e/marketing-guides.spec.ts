import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { articles, topics } from '../../apps/web/src/marketing/content/articles';

for (const locale of ['uk', 'en'] as const) {
  test(`published guides link to their translations and product pages in ${locale}`, async ({ page, request }) => {
    test.setTimeout(120_000);
    const base = 'https://sales-aito.com';
    const other = locale === 'uk' ? 'en' : 'uk';
    await page.goto('/' + locale);
    await page.locator(`main a[href="/${locale}/blog"]`).click();
    await expect(page.locator('main article')).toHaveCount(articles.length);
    for (const topic of topics) {
      await page.locator('.topic-links').getByRole('link', { name: topic[locale] }).click();
      await expect(page.locator('#' + topic.id + ' h2')).toBeInViewport();
    }
    for (const article of articles) {
      const path = '/blog/' + article.slug;
      const copy = article[locale];
      await page.getByRole('link', { name: copy.title, exact: true }).click();
      await expect(page.locator('h1')).toHaveText(copy.title);
      await expect(page).toHaveTitle(copy.seoTitle + ' | Sales AITO');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', base + '/' + locale + path);
      await expect(page.locator(`link[hreflang="${other}"]`)).toHaveAttribute('href', base + '/' + other + path);
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
      const graph = JSON.parse(await page.locator('main script[type="application/ld+json"]').innerText())['@graph'];
      expect(graph[0]).toMatchObject({ '@type': 'Article', headline: copy.title, inLanguage: locale });
      expect(graph[1].itemListElement.at(-1).item).toBe(graph[0].mainEntityOfPage);
      await expect(page.locator('main aside a')).toHaveCount(articles.filter(other => other.topic === article.topic).length - 1);
      await expect(page.locator(`main a[href="/${locale}${copy.next.path}"]`)).toBeVisible();
      if (article.slug === 'instagram-orders-google-sheets') {
        const downloading = page.waitForEvent('download');
        await page.locator('main a[download]').click();
        const file = await downloading;
        expect(file.suggestedFilename()).toBe('orders.csv');
        const rows = (await readFile(await file.path(), 'utf8')).trim().split(/\r?\n/).slice(1).map(row => row.split(','));
        expect(rows.map(row => row[0])).toEqual(['DEMO-101', 'DEMO-101']);
        expect(rows.map(row => row[6])).toEqual(['1200', '']);
        expect(rows.reduce((sum, row) => sum + Number(row[5]), 0)).toBe(1200);
      }
      await page.locator(`.marketing-header__actions .locale-link[href="/${other}${path}"]`).click();
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await expect(page.locator('h1')).toHaveText(article[other].title);
      await page.locator(`main nav a[href="/${other}/blog"]`).click();
      await expect(page.locator('main article')).toHaveCount(articles.length);
      await page.locator(`.marketing-header__actions .locale-link[href="/${locale}/blog"]`).click();
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
    }
    const operatorPath = '/' + locale + '/features/ai-sales-operator';
    await page.goto(operatorPath);
    await page.locator('main a[href*="/blog/"]').click();
    await expect(page).toHaveURL(/\/blog\/how-to-automate-instagram-orders$/);
    await page.locator(`main a[href="${operatorPath}"]`).click();
    await page.locator(`main a[href="/${locale}/demo"]`).click();
    await expect(page.locator('main form')).toBeVisible();
    const missing = await request.get('/' + locale + '/blog/unknown-guide');
    expect(missing.status() === 404 || (await missing.text()).includes('noindex')).toBeTruthy();
  });
}
