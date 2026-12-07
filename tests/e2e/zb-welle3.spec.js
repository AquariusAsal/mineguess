// Welle 3: Lernstand (Wissensluecken, Wochenrueckblick), Vorlesen, anonyme Daten nur mit Einwilligung.
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');

async function open(browser, extra, width = 390) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
  await h.prep(context);
  await context.addInitScript((ex) => {
    if (!sessionStorage.getItem('__seed')) { sessionStorage.setItem('__seed', '1'); Object.keys(ex).forEach((k) => localStorage.setItem(k, ex[k])); }
    // Stimmen nachstellen: eine ferne und eine lokale deutsche Stimme
    window.__spoken = [];
    const voices = [{ lang: 'de-DE', localService: false, name: 'fern' }, { lang: 'de-DE', localService: true, name: 'lokal' }];
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voices, speak: (u) => window.__spoken.push([u.voice.name, u.text]), cancel: () => {}, addEventListener: () => {} } });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  }, extra);
  const page = await context.newPage();
  const errors = [], sent = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (/\/api\/(funnel|client-error)/.test(r.url())) sent.push([r.url().split('/api/')[1], r.postDataJSON()]); });
  return { context, page, errors, sent };
}

test('Welle 3: Lernstand, Ueben, Vorlesen; ohne Einwilligung wird nichts gesendet', async ({ browser }) => {
  const c = await open(browser, { mg_cat_stats: JSON.stringify({ Mobs: { c: 18, t: 20 }, Blöcke: { c: 3, t: 12 }, Items: { c: 1, t: 2 } }) });
  await h.openMenu(c.page);
  await c.page.click('button:has-text("Lernstand")');
  const names = c.page.locator('.learn-gaps .cat-stat-name');
  await expect(names).toHaveText(['Blöcke', 'Mobs', 'Items']);
  await expect(c.page.locator('.learn-few')).toHaveCount(1);
  expect(await c.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await c.page.screenshot({ path: test.info().outputPath('lernstand.png') });
  await c.page.locator('.learn-go').first().click();
  const text = await h.soloQuestion(c.page);
  await expect(c.page.locator('#category-pill')).toContainText('Blöcke');
  const speak = c.page.locator('#question-text + .mg-speak');
  await expect(speak).toBeVisible();
  expect(await c.page.evaluate(() => window.__spoken.length)).toBe(0);   // kein Autoplay
  await speak.click();
  expect(await c.page.evaluate(() => window.__spoken)).toEqual([['lokal', text]]);
  await c.page.screenshot({ path: test.info().outputPath('vorlesen.png') });
  await c.page.evaluate(() => { recordCatStat('Blöcke', true); window.MGTel.report(new Error('x'), '', location.origin + '/mg-x.js', 3); });
  expect(await c.page.evaluate(() => MGLearn.summary().answered)).toBe(1);
  // Zuruecksetzen laesst die Rohzaehler fuer Abzeichen stehen
  expect(await c.page.evaluate(() => { MGLearn.reset(); return [MGLearn.gaps().length, MGLearn.summary().answered, JSON.parse(localStorage.mg_cat_stats).Mobs.t]; })).toEqual([0, 0, 20]);
  expect(c.sent).toEqual([]);
  expect(c.errors).toEqual([]);
  await c.context.close();
});

test('Welle 3: alte Zustimmung zaehlt nicht, nach neuer Zustimmung bereinigte Daten', async ({ browser }) => {
  const c = await open(browser, { mg_consent: 'all' }, 1280);
  await c.page.goto('/game.html');
  await expect(c.page.locator('#mg-consent')).toBeVisible();
  await c.page.evaluate(() => MGTel.step('mode_selected'));
  expect(c.sent).toEqual([]);
  await c.page.click('#mgc-all');
  await c.page.reload();
  await expect.poll(() => c.sent.filter((s) => s[0] === 'funnel').length).toBeGreaterThan(0);
  expect(c.sent[0][1]).toEqual({ step: 'open', consent: true });
  await c.page.evaluate(() => MGTel.report(new TypeError('Name "Geheim" a@b.de 12345 https://x.test/?t=1'), '', location.origin + '/mg-x.js?token=abc', 7));
  await expect.poll(() => c.sent.some((s) => s[0] === 'client-error')).toBe(true);
  const e = c.sent.find((s) => s[0] === 'client-error')[1];
  expect(e.file).toBe('mg-x.js');
  expect(JSON.stringify(e)).not.toMatch(/Geheim|a@b|12345|token|x\.test/);
  await c.context.close();
});
