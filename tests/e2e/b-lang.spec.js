// (b) Sprachflagge: DE -> EN -> DE, mg_lang gespeichert, Menuetexte wechseln
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

test('Sprachflagge wechselt DE -> EN -> DE, speichert mg_lang und uebersetzt das Menue', async ({ page, context }) => {
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  const card = page.locator('.mode-card').first();
  await expect(card).toContainText('Endlosmodus');
  const lsLang = () => page.evaluate(() => localStorage.getItem('mg_lang'));
  expect(await lsLang()).toBe('de');
  await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.locator('button.mg-lang:visible').first().click()]);   // Klick laedt die Seite neu: explizit auf das Laden warten
  await openMenu(page);                                  // die Seite laedt neu (Anmeldefenster erscheint wieder)
  await expect.poll(lsLang).toBe('en');
  await expect(page.locator('.mode-card').first()).not.toContainText('Endlosmodus');
  await expect(page.locator('.mode-card').first()).toContainText(/endless/i);
  await expect(page.locator('button.mg-lang:visible').first()).toContainText('EN');
  await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.locator('button.mg-lang:visible').first().click()]);   // Klick laedt die Seite neu: explizit auf das Laden warten
  await openMenu(page);
  await expect.poll(lsLang).toBe('de');
  await expect(page.locator('.mode-card').first()).toContainText('Endlosmodus');
  expect(real(errors)).toEqual([]);
});
