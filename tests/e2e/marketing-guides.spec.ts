import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { publishedGuides } from '../../apps/web/src/marketing/content/published-guides';
import { articles, topics } from '../../apps/web/src/marketing/content/articles';

async function expectCanonical(page: import('@playwright/test').Page, href: string) {
  // During a client transition Next can briefly retain the previous route's head.
  await expect.poll(() => page.locator('link[rel="canonical"]').evaluateAll(
    links => links.map(link => link.getAttribute('href')),
  )).toEqual([href]);
}

test('English-only guides have working downloads, clean metadata and a Ukrainian blog fallback', async ({ page, request }) => {
  test.setTimeout(180_000);
  const guides = publishedGuides('en').filter(guide => !guide.translated);
  expect(guides).toHaveLength(10);
  await page.goto('/en/blog');
  for (const { slug, copy } of guides) {
    const path = '/en/blog/' + slug;
    await page.locator(`main article a[href="${path}"]`).click();
    await expect(page.locator('h1')).toHaveText(copy.title);
    await expect(page).toHaveTitle(copy.seoTitle + ' | Sales AITO');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', copy.description);
    await expect(page.locator('meta[name="robots"]')).not.toHaveAttribute('content', /noindex/);
    await expectCanonical(page, 'https://sales-aito.com' + path);
    await expect(page.locator('link[hreflang]')).toHaveCount(0);
    const graph = JSON.parse(await page.locator('main script[type="application/ld+json"]').innerText())['@graph'];
    expect(graph[0]).toMatchObject({ '@type': 'Article', headline: copy.title, inLanguage: 'en' });
    expect(graph[1].itemListElement.at(-1).item).toBe('https://sales-aito.com' + path);
    await expect(page.locator('.marketing-header__actions .locale-link')).toHaveAttribute('href', '/uk/blog');
    await expect(page.locator(`main a[href="/en${copy.next.path}"]`)).toBeVisible();
    const file = page.waitForEvent('download');
    await page.locator('main a[download]').click();
    const asset = await file;
    expect(asset.suggestedFilename().split('.')[0]).toBe(slug);
    expect((await readFile(await asset.path(), 'utf8')).length).toBeGreaterThan(100);
    await page.locator('main nav a[href="/en/blog"]').click();
  }
  const missing = await request.get('/uk/blog/' + guides[0]!.slug);
  expect(missing.status() === 404 || (await missing.text()).includes('noindex')).toBeTruthy();
});

for (const locale of ['uk', 'en'] as const) {
  test(`published guides link to their translations and product pages in ${locale}`, async ({ page, request }) => {
    test.setTimeout(240_000);
    const base = 'https://sales-aito.com';
    const other = locale === 'uk' ? 'en' : 'uk';
    await page.goto('/' + locale);
    await page.locator(`main a[href="/${locale}/blog"]`).click();
    await expect(page.locator('main article')).toHaveCount(publishedGuides(locale).length);
    await expectCanonical(page, base + '/' + locale + '/blog');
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
      await expectCanonical(page, base + '/' + locale + path);
      await expect(page.locator(`link[hreflang="${other}"]`)).toHaveAttribute('href', base + '/' + other + path);
      await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
      const graph = JSON.parse(await page.locator('main script[type="application/ld+json"]').innerText())['@graph'];
      expect(graph[0]).toMatchObject({ '@type': 'Article', headline: copy.title, inLanguage: locale });
      expect(graph[1].itemListElement.at(-1).item).toBe(graph[0].mainEntityOfPage);
      await expect(page.locator('main aside a')).toHaveCount(publishedGuides(locale).filter(other => other.topic === article.topic).length - 1);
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
      await expect(page.locator('main article')).toHaveCount(publishedGuides(other).length);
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
