// (s) Meldedialog: Kategorie Pflicht, Honeypot leer und unsichtbar, Senden liefert 200, Dialog schliesst
const { test, expect } = require('@playwright/test');
const { watch, real, prep, startChallenge, waitNewQ } = require('./helpers');

test('Melden: Senden erst mit Kategorie, Honeypot leer, POST /api/report 200, Abbrechen/Esc schliesst', async ({ page, context }) => {
  test.setTimeout(100_000);
  await prep(context);
  const errors = watch(page);
  await startChallenge(page, '3-e2e00001');
  await waitNewQ(page, '');
  await page.locator('#report-btn').click();
  const dlg = page.locator('#mgr-title');
  await expect(dlg).toBeVisible({ timeout: 8000 });
  await expect(page.locator('#mgr-send')).toBeDisabled();                          // ohne Kategorie nicht sendbar
  await expect(page.locator('#mgr-website')).toHaveValue('');                       // Honeypot leer
  await expect(page.locator('.mgr-hp')).toHaveAttribute('aria-hidden', 'true');
  const cats = page.locator('#mgr-cats .mgr-opt-btn');
  expect(await cats.count()).toBeGreaterThanOrEqual(4);
  await cats.first().click();
  await expect(cats.first()).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#mgr-send')).toBeEnabled();
  await page.fill('#mgr-text', 'E2E-Test, bitte ignorieren');
  const resp = page.waitForResponse((r) => /\/api\/report$/.test(r.url()) && r.request().method() === 'POST', { timeout: 15000 });
  await page.locator('#mgr-send').click();
  const r = await resp;
  expect(r.status()).toBe(200);
  expect(JSON.parse(r.request().postData() || '{}').website || '').toBe('');        // Honeypot wurde leer gesendet
  await expect(page.locator('#mgr-msg')).not.toBeEmpty({ timeout: 8000 });
  // Zweiter Dialog: Abbrechen schliesst
  await page.keyboard.press('Escape');
  if (await dlg.isVisible()) await page.locator('#mgr-cancel').click();
  await expect(dlg).toBeHidden({ timeout: 8000 });
  expect(real(errors)).toEqual([]);
});
