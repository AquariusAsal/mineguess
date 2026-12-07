// Rechtsseiten in DE/EN/TR: nur die gewaehlte Sprache, Umschalten ohne Neuladen, Sprungmarken, kein Querscrollen bei 390 px.
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');

const PAGES = [
  { file: 'impressum.html', anchor: 'lizenzen', h1: { de: 'Impressum', en: 'Imprint', tr: 'Künye' } },
  { file: 'datenschutz.html', anchor: 'speicher', h1: { de: 'Datenschutzerklärung', en: 'Privacy Policy', tr: 'Gizlilik Politikası' } },
  { file: 'barrierefreiheit.html', anchor: null, h1: { de: 'Barrierefreiheit', en: 'Accessibility', tr: 'Erişilebilirlik' } },
];

for (const p of PAGES) {
  test(`Rechtsseite ${p.file}: drei Sprachen ohne Neuladen`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await h.prep(context);
    const page = await context.newPage();
    const errors = h.watch(page);
    await page.goto('/' + p.file);
    await page.evaluate(() => { window.__same = true; });
    const shape = {};
    for (const l of ['de', 'en', 'tr']) {
      if (l !== 'de') { await page.locator('.mg-lang').click(); await page.locator(`.mg-lang-item[data-l="${l}"]`).click(); }
      await expect(page.locator('h1:visible')).toHaveText(p.h1[l]);
      await expect(page.locator('h1:visible')).toHaveCount(1);
      await expect(page).toHaveTitle(new RegExp(p.h1[l]));
      expect(await page.evaluate(() => window.__same)).toBe(true);
      // gleiche Gliederung in jeder Sprache
      shape[l] = await page.locator(`[data-lg="${l}"]`).evaluate((b) => ['h2', 'h3', 'p', 'li', 'tr', 'a'].map((t) => t + b.querySelectorAll(t + ':not(.mg-legal-note)').length).join(' '));
      expect(shape[l]).toBe(shape.de);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), l + ' Querscrollen').toBeLessThanOrEqual(0);
      await page.screenshot({ path: test.info().outputPath(l + '.png') });
      await page.screenshot({ path: test.info().outputPath(l + '-ganz.png'), fullPage: true });
      if (p.anchor) {
        await page.goto('/' + p.file + '#' + p.anchor);
        await expect(page.locator('#' + p.anchor)).toBeInViewport();
        await expect(page.locator('#' + p.anchor)).toHaveCount(1);
        await expect(page.locator(`[data-lg="${l}"] #${p.anchor}`)).toBeVisible();
        await page.evaluate(() => { window.__same = true; window.scrollTo({ top: 0, behavior: 'instant' }); });
      }
    }
    await expect(page.locator('footer nav a').last()).toHaveText('Erişilebilirlik');
    expect(h.real(errors)).toEqual([]);
    await context.close();
  });
}
