import { expect, test } from '@playwright/test';

test.describe('Sales AITO marketing site', () => {
  test('serves indexable Ukrainian content and a complete hero image', async ({ page }) => {
    await page.goto('/uk');
    await expect(page).toHaveTitle(/AI-оператор продажів/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://sales-aito.com/uk');
    await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', 'https://sales-aito.com/en');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Продажі з діалогів');
    const heroImage = page.locator('.hero-art__portrait');
    await expect(heroImage).toHaveJSProperty('complete', true);
    await expect(heroImage).toHaveAttribute('src', /sales-aito-owner/);
    await expect(heroImage).toHaveCSS('object-fit', 'cover');
    await expect.poll(() => heroImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  });

  test('switches to equivalent English content', async ({ page }) => {
    await page.goto('/uk/pricing');
    await page.getByRole('link', { name: 'Switch to English' }).click();
    await expect(page).toHaveURL(/\/en\/pricing$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('30 days free');
  });

  test('animates the new hero artwork with persistent pause and a static reduced-motion view', async ({ page }) => {
    await page.goto('/uk');
    const art = page.locator('.hero-art');
    const activity = page.locator('.hero-art__activity');
    await expect(art).toHaveAttribute('data-playing', 'true');
    await expect(activity).toHaveCSS('animation-play-state', 'running');
    const first = await activity.evaluate(element => getComputedStyle(element).transform);
    await expect.poll(() => activity.evaluate(element => getComputedStyle(element).transform)).not.toBe(first);
    await page.getByRole('button', { name: 'Зупинити анімацію' }).click();
    await expect(activity).toHaveCSS('animation-play-state', 'paused');
    await page.getByRole('figure').scrollIntoViewIfNeeded();
    await expect(art).toHaveAttribute('data-playing', 'false');
    await art.scrollIntoViewIfNeeded();
    await expect(art).toHaveAttribute('data-playing', 'false');
    await page.getByRole('button', { name: 'Відтворити анімацію' }).focus();
    await page.keyboard.press('Enter');
    await expect(art).toHaveAttribute('data-playing', 'true');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(activity).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.hero-art__control')).toBeHidden();
    await expect(page.locator('.hero-art__order')).toHaveCSS('opacity', '1');
  });

  test('keeps article browser titles concise without shortening editorial headings', async ({ page }) => {
    for (const [locale, heading] of [
      ['uk', 'Як автоматизувати замовлення з Instagram без втрати контролю'],
      ['en', 'How to automate Instagram orders without losing control'],
    ] as const) {
      await page.goto(`/${locale}/blog/how-to-automate-instagram-orders`);
      const title = await page.title();
      expect(title).toContain('Instagram');
      expect(title).toContain('Sales AITO');
      expect(title.length).toBeLessThanOrEqual(60);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    }
  });

  test('has no horizontal overflow across key viewports', async ({ page }) => {
    for (const locale of ['uk', 'en']) {
      await page.goto(`/${locale}`);
      for (const [width, height] of [
        [320, 812], [375, 812], [390, 844], [768, 1024],
        [1024, 900], [1366, 768], [1440, 900], [1920, 1080],
      ] as const) {
        const viewport = { width, height };
        await page.setViewportSize(viewport);
        const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
        expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
        const title = page.getByRole('heading', { level: 1 });
        await expect(title).toBeVisible();
        await page.evaluate(() => document.fonts.ready.then(() => true));
        const lines = await title.evaluate(el => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
        expect(lines, `${locale} at ${width}px`).toBe(3);
        const hero = page.locator('.marketing-hero');
        await expect(hero.getByRole('link').first()).toHaveAttribute('href', `/register?lang=${locale}`);
        await expect(hero.getByRole('link').last()).toHaveAttribute('href', `/${locale}/demo`);
        await expect(hero.getByRole('link').last()).toBeInViewport({ ratio: 1 });
      }
    }
  });

  test('keeps the example readable without JavaScript and supports touch and enlarged text', async ({ browser }) => {
    const staticContext = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await staticContext.newPage();
    await staticPage.goto(`${process.env.E2E_BASE_URL ?? 'http://localhost'}/uk`);
    await expect(staticPage.getByRole('figure').getByText('Очікує перевірки менеджером')).toBeVisible();
    await staticContext.close();

    const touchContext = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });
    const page = await touchContext.newPage();
    await page.goto(`${process.env.E2E_BASE_URL ?? 'http://localhost'}/en`);
    await page.locator('.marketing-menu summary').tap();
    await expect(page.locator('.marketing-menu__panel')).toBeVisible();
    await page.locator('.marketing-menu summary').tap();
    await page.locator('.faq-list summary').first().tap();
    await expect(page.locator('.faq-list details').first()).toHaveAttribute('open', '');
    await touchContext.close();

    // A 1440 px desktop at 200% browser zoom has a 720 CSS-pixel layout.
    // CSS `zoom` on body does not update media queries and is not browser zoom.
    const zoomContext = await browser.newContext({ viewport: { width: 720, height: 500 }, deviceScaleFactor: 2 });
    const zoomPage = await zoomContext.newPage();
    await zoomPage.goto(`${process.env.E2E_BASE_URL ?? 'http://localhost'}/en`);
    expect(await zoomPage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await expect(zoomPage.locator('.marketing-hero').getByRole('link', { name: 'Start 30-day trial' })).toBeVisible();
    await zoomContext.close();
  });

  test('explains the illustrated order with manager control in both languages', async ({ page }) => {
    for (const [locale, caption, review] of [
      ['uk', 'Ілюстрація процесу · вигадані дані', 'Очікує перевірки менеджером'],
      ['en', 'Workflow illustration · fictional data', 'Waiting for manager review'],
    ] as const) {
      await page.goto(`/${locale}`);
      const story = page.getByRole('figure');
      await story.scrollIntoViewIfNeeded();
      await expect(story.getByText(caption)).toBeVisible();
      await expect(story.getByText(review)).toBeVisible();
      await expect(story).toHaveAttribute('data-playing', 'true');
      await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
      await expect(story).toHaveAttribute('data-playing', 'false');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await story.scrollIntoViewIfNeeded();
      expect(await story.locator('li').first().evaluate((element) => getComputedStyle(element, '::before').animationName)).toBe('none');
      await page.reload();
      await expect(story.getByText(review)).toBeVisible();
    }
  });

  test('keeps hero navigation and FAQ usable by keyboard', async ({ page }) => {
    await page.goto('/uk');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Перейти до вмісту' })).toBeFocused();
    await page.keyboard.press('Enter');
    const trial = page.locator('.marketing-hero').getByRole('link', { name: /Спробувати/ });
    await trial.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/register\?lang=uk$/);
    await page.goto('/uk');
    await page.locator('.marketing-hero').getByRole('link', { name: 'Замовити демо' }).click();
    await expect(page).toHaveURL(/\/uk\/demo$/);
    await page.goto('/uk');
    const question = page.locator('.faq-list summary').first();
    await question.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.faq-list details').first()).toHaveAttribute('open', '');
  });

  test('submits the demo form with an idempotency key and shows success', async ({ page }) => {
    let receivedKey = '';
    await page.route('**/api/demo-leads', async (route) => { receivedKey = route.request().headers()['idempotency-key'] ?? ''; await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'lead', accepted: true }) }); });
    await page.goto('/en/demo');
    await page.getByLabel('Name').fill('Test User');
    await page.getByLabel('Company or store').fill('Test Store');
    await page.getByLabel('Email').fill('test@example.com');
    await page.getByLabel('Monthly orders').selectOption('50_TO_300');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Book a demo' }).click();
    await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible();
    expect(receivedKey.length).toBeGreaterThan(10);
  });

  test('explains invalid demo fields without overflow or losing entered values', async ({ page }) => {
    await page.goto('/uk/demo');
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      await page.getByLabel('Ім’я').fill('А');
      await page.getByLabel('Компанія або магазин').fill('Тестовий магазин');
      await page.getByRole('button', { name: 'Замовити демо' }).click();
      await expect(page.getByLabel('Ім’я')).toBeFocused();
      await expect(page.getByLabel('Ім’я')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#demo-name-error')).toBeVisible();
      await expect(page.locator('#demo-orderVolume-error')).toBeVisible();
      await expect(page.getByLabel('Компанія або магазин')).toHaveValue('Тестовий магазин');
      const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
      await page.getByLabel('Ім’я').fill('Олена');
      await expect(page.locator('#demo-name-error')).toHaveCount(0);
      await expect(page.locator('#demo-orderVolume-error')).toBeVisible();
    }
  });
});

for (const locale of ['uk', 'en'] as const) {
  for (const source of ['', '/pricing']) {
    test(`keeps plan and language from /${locale}${source} through registration and reload`, async ({ page }) => {
      for (const name of ['Start', 'Growth', 'Scale']) {
        await page.goto(`/${locale}${source}`);
        const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
        await expect(card.getByRole('listitem')).toHaveCount(source ? 4 : 3);
        const prices = { Start: 350, Growth: 1000, Scale: 1500 };
        const numberFormat = locale === 'uk' ? 'uk-UA' : 'en-US';
        const price = prices[name as keyof typeof prices];
        await expect(card.locator('strong').first()).toContainText(price.toLocaleString(numberFormat));
        if (source) {
          await expect(card.getByRole('listitem').last()).toContainText(Math.round(price * 12 * .8).toLocaleString(numberFormat));
          await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', new RegExp(price.toLocaleString(numberFormat)));
        }
        await expect(page.locator(source ? 'main' : '.marketing-pricing-preview')).not.toContainText(/канал|channel/i);
        await card.getByRole('link').click();
        await expect(page.locator('.registration-offer__plan')).toContainText(name);
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.locator('.registration-offer__plan')).toContainText(name);
        await expect(page.locator('.registration-offer')).not.toContainText(/канал|channel/i);
        await expect(page.locator('.registration-offer a')).toHaveAttribute('href', `/${locale}/pricing`);
        await expect(page.locator('.registration-offer')).toContainText(locale === 'uk' ? 'Без картки' : 'No card required');
      }
    });
  }
}

test('publishes only available integrations in both languages', async ({ page }) => {
  for (const locale of ['uk', 'en']) {
    for (const path of ['', '/integrations']) {
      await page.goto('/' + locale + path);
      const directory = page.locator(path ? '.integration-directory' : '.integration-list');
      await expect(directory.getByRole('heading')).toHaveText(['Instagram', 'Google Sheets']);
      await expect(page.locator('main')).not.toContainText(/Facebook|TikTok|Viber|Threads|у розробці|у планах|roadmap|in development/i);
    }
  }
});

test('keeps the English plan through errors and sends only account fields on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let submittedKeys: string[] = [];
  await page.route('**/api/auth/register', async (route) => {
    submittedKeys = Object.keys(route.request().postDataJSON()).sort();
    await route.fulfill({ status: 201, json: { ok: true } });
  });
  await page.goto('/en/pricing');
  await page.getByRole('link', { name: 'Start 30 days · Growth' }).click();
  const submit = page.getByRole('button', { name: 'Create account' });
  await submit.click();
  await expect(page.locator('#auth-name')).toBeFocused();
  await expect(page.locator('[aria-invalid=true]')).toHaveCount(4);
  await expect(page.locator('.registration-offer')).toContainText('Growth');
  await page.locator('#auth-name').fill('Fictional Tester');
  await expect(page.locator('[aria-invalid=true]')).toHaveCount(3);
  await page.locator('#auth-tenantName').fill('Fictional Shop');
  await page.locator('#auth-email').fill('fixture@example.test');
  await page.locator('#auth-password').fill('Fictional-input-2026');
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  expect(submittedKeys).toEqual(['email', 'name', 'password', 'tenantName']);
  await expect(page.locator('.registration-offer')).toHaveCount(0);
});

test('keeps the registration URL intact before scripts load', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto('/register?plan=growth&lang=en');
    const form = page.locator('.auth-form');
    await expect(form).toHaveAttribute('method', 'post');
    await expect(form.getByRole('button', { name: 'Create account' })).toBeDisabled();
    await form.locator('input[name="name"]').press('Enter');
    await expect(page).toHaveURL(/register\?plan=growth&lang=en$/);
    await expect(page.locator('.registration-offer__plan')).toContainText('Growth');
  } finally {
    await page.close();
  }
});
