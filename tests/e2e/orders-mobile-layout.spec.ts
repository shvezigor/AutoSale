import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('keeps order search and filters together on a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const styles = await readFile('apps/web/app/globals.css', 'utf8');
  await page.setContent(`
    <style>${styles}</style>
    <div class="authenticated-shell">
      <div class="authenticated-workspace">
        <header class="app-header"><button class="mobile-menu-trigger"><span></span><span></span><span></span></button></header>
        <main class="orders-layout orders-layout-content">
          <section class="orders-content">
            <header class="orders-header"><h1>Замовлення</h1><p>Перевіряйте замовлення, які сформував AI.</p></header>
            <div class="orders-toolbar">
              <form><input aria-label="Пошук замовлень"><button class="secondary-button">Знайти</button></form>
              <label class="orders-status-filter"><select aria-label="Статус замовлення"><option>Усі статуси</option></select></label>
              <label class="orders-status-filter"><select aria-label="Комплектація"><option>Уся комплектація</option></select></label>
            </div>
            <div class="orders-cards"><a class="orders-card">Замовлення клієнта</a></div>
          </section>
        </main>
      </div>
    </div>
  `);

  const search = await page.getByLabel('Пошук замовлень').boundingBox();
  const status = await page.getByLabel('Статус замовлення').boundingBox();
  const card = await page.locator('.orders-card').boundingBox();
  const appHeader = await page.locator('.app-header').boundingBox();
  const pageHeading = await page.getByRole('heading', { name: 'Замовлення' }).boundingBox();

  expect(search).not.toBeNull();
  expect(status).not.toBeNull();
  expect(card).not.toBeNull();
  expect(appHeader).not.toBeNull();
  expect(pageHeading).not.toBeNull();
  expect(search!.height).toBeLessThan(60);
  expect(status!.y - (search!.y + search!.height)).toBeLessThan(40);
  expect(card!.y).toBeLessThan(500);
  expect(pageHeading!.y).toBeGreaterThanOrEqual(appHeader!.y + appHeader!.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  if (process.env.MOBILE_SCREENSHOT_PATH) await page.screenshot({ path: process.env.MOBILE_SCREENSHOT_PATH, fullPage: false });
});

for (const name of ['orders', 'catalogue', 'admin']) {
  test(`keeps ${name} headings aligned while only records scroll`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    const styles = await readFile('apps/web/app/globals.css', 'utf8');
    const rows = Array.from({ length: 40 }, (_, i) => `<tr><td>Item ${i}</td><td>Demo</td></tr>`).join('');
    const table = name === 'admin' ? 'admin-data-table' : `${name}-table`;
    await page.setContent(`
      <style>${styles}</style>
      <header class="app-header"></header>
      <main class="${name}-layout ${name}-layout-content">
        <section class="${name}-content">
          <header class="${name}-header">Demo</header>
          <div class="${name}-toolbar"></div>
          <div class="${name}-table-wrap" role="region" aria-label="Demo" tabindex="0">
            <table class="${table}">
              <thead><tr><th scope="col">Item</th><th scope="col">Name</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <nav class="table-pagination">1 / 2</nav>
        </section>
      </main>
    `);
    const region = page.getByRole('region');
    const y = (selector: string) => page.locator(selector).first().evaluate(el => el.getBoundingClientRect().top);
    const header = await y('th');
    const row = await y('td');
    const pager = await y('.table-pagination');
    await region.focus();
    await page.keyboard.press('PageDown');
    await expect.poll(() => y('td')).toBeLessThan(row);
    await region.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect.poll(() => y('th')).toBe(header);
    expect(await y('.table-pagination')).toBe(pager);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}
