import { expect, test } from '@playwright/test';
import { solutions } from '../../apps/web/src/marketing/content/solutions';

for (const locale of ['uk', 'en'] as const) {
  const alt = locale === 'uk' ? 'en' : 'uk';
  test(`store solutions are discoverable and actionable in ${locale}`, async ({ page, request }) => {
    test.setTimeout(90_000);
    await page.goto('/' + locale);
    await page.locator(`.marketing-nav a[href="/${locale}/solutions"]`).click();
    await expect(page.locator('.solution-index a')).toHaveCount(solutions.length);
    for (const entry of solutions) {
      const path = '/' + locale + '/' + entry.slug;
      const url = 'https://sales-aito.com' + path;
      await page.locator(`.solution-index a[href="${path}"]`).click();
      await expect(page.locator('h1')).toHaveText(entry[locale].title);
      await expect(page).toHaveTitle(entry[locale].seoTitle + ' | Sales AITO');
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', entry[locale].description);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
      const schema = JSON.parse(await page.locator('main script[type="application/ld+json"]').textContent() ?? '{}');
      expect(schema).toMatchObject({ '@type': 'WebPage', inLanguage: locale, url });
      expect(schema.breadcrumb.itemListElement.at(-1).item).toBe(url);
      await expect(page.locator('aside a').first()).toHaveAttribute('href', '/' + locale + '/blog/' + entry.guide);
      await expect(page.locator('aside a').last()).toHaveAttribute('href', '/' + locale + '/' + entry.related);
      const question = page.locator('summary').filter({ hasText: entry[locale].questions[0][0] });
      await question.focus();
      await page.keyboard.press('Enter');
      const answer = page.getByText(entry[locale].questions[0][1]);
      await expect(answer).toBeVisible();
      const questionBox = (await question.boundingBox())!;
      expect((await answer.boundingBox())!.y).toBeGreaterThanOrEqual(questionBox.y + questionBox.height + 6);
      await page.keyboard.press('Space');
      await expect(page.getByText(entry[locale].questions[0][1])).toBeHidden();
      await page.locator(`.marketing-header__actions .locale-link[href="/${alt}/${entry.slug}"]`).click();
      await expect(page.locator('h1')).toHaveText(entry[alt].title);
      await page.goto(path);
      await page.locator('main .primary-button').click();
      await expect(page.locator('main form')).toBeVisible();
      await page.goto(path);
      await page.locator('main .text-link').click();
      await expect(page.locator('.pricing-card')).toHaveCount(3);
      await page.goto('/' + locale + '/solutions');
    }
    const missing = await request.get('/' + locale + '/unknown-solution');
    expect(missing.status() === 404 || (await missing.text()).includes('noindex')).toBe(true);
  });

  test(`store links lead directly to matching solutions in ${locale}`, async ({ page }) => {
    test.setTimeout(90_000);
    const home = '/' + locale;
    const paths = [
      ['', solutions.map(entry => entry.slug)],
      ['/integrations', ['crm-instagram', 'order-management']],
      ['/blog/how-to-automate-instagram-orders', ['ai-sales-manager', 'instagram-automation']],
      ['/blog/choose-instagram-crm', ['crm-instagram']],
      ['/blog/product-sku-colour-size', ['crm-online-store']],
      ['/blog/ai-sales-assistant-test', ['ai-sales-manager']],
      ['/blog/measure-ai-sales-time-saved', ['instagram-automation']],
      ['/blog/instagram-orders-google-sheets', ['order-management']],
    ] as const;

    for (const [path, slugs] of paths) {
      for (const slug of slugs) {
        await page.goto(home + path);
        const link = page.locator(`main a.solution-link[href="${home}/${slug}"]`);
        await expect(link).toBeVisible();
        await link.click();
        await expect(page).toHaveURL(home + '/' + slug);
        await expect(page.locator('h1')).toHaveText(solutions.find(entry => entry.slug === slug)![locale].title);
      }
    }
  });

  test(`CRM solutions link to their guides and back in ${locale}`, async ({ page }) => {
    for (const entry of solutions.filter(item => item.slug.startsWith('crm-'))) {
      const path = '/' + locale + '/' + entry.slug;
      await page.goto(path);
      await page.locator('aside a').first().click();
      await expect(page).toHaveURL('/' + locale + '/blog/' + entry.guide);
      await page.locator('main aside a').first().click();
      await page.locator(`main a[href="${path}"]`).click();
      await expect(page.locator('h1')).toHaveText(entry[locale].title);
    }
  });

  test(`store solutions fit touch and enlarged text in ${locale}`, async ({ browser, baseURL }) => {
    test.setTimeout(90_000);
    const page = await browser.newPage({ baseURL, hasTouch: true, reducedMotion: 'reduce' });
    try {
      for (const slug of ['solutions', ...solutions.map(entry => entry.slug)]) {
        await page.goto('/' + locale + '/' + slug);
        for (const width of [1024, 768, 375, 320]) {
          await page.setViewportSize({ width, height: 810 });
          await page.evaluate(() => document.fonts.ready);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
        if (slug !== 'solutions') {
          await page.locator('details summary').last().tap();
          await expect(page.locator('details p').last()).toBeVisible();
          await page.addStyleTag({ content: 'main p, main summary, main dd, main dt { font-size: 200% !important; }' });
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        }
      }
    } finally {
      await page.close();
    }
  });
}
