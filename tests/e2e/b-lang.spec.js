// (b) Sprachflagge: DE -> EN -> DE, mg_lang gespeichert, Menuetexte wechseln
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

/** Sprachflagge ist ein Menue (DE/EN/TR): oeffnen, Eintrag waehlen, auf das Neuladen warten. */
async function pickLang(code) {
  await page_.locator('button.mg-lang:visible').first().click();
  await Promise.all([page_.waitForEvent('load', { timeout: 20000 }), page_.locator('.mg-lang-menu [data-l="' + code + '"]').click()]);
}
let page_;
test('Sprachflagge wechselt DE -> EN -> DE, speichert mg_lang und uebersetzt das Menue', async ({ page, context }) => {
  await prep(context);
  page_ = page;
  const errors = watch(page);
  await openMenu(page);
  const card = page.locator('.mode-card').first();
  await expect(card).toContainText('Endlosmodus');
  const lsLang = () => page.evaluate(() => localStorage.getItem('mg_lang'));
  expect(await lsLang()).toBe('de');
  await pickLang('en');
  await openMenu(page);                                  // die Seite laedt neu (Anmeldefenster erscheint wieder)
  await expect.poll(lsLang).toBe('en');
  await expect(page.locator('.mode-card').first()).not.toContainText('Endlosmodus');
  await expect(page.locator('.mode-card').first()).toContainText(/endless/i);
  await expect(page.locator('button.mg-lang:visible').first()).toContainText('EN');
  await pickLang('de');
  await openMenu(page);
  await expect.poll(lsLang).toBe('de');
  await expect(page.locator('.mode-card').first()).toContainText('Endlosmodus');
  expect(real(errors)).toEqual([]);
});
