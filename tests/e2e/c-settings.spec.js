// (c) Einstellungen: Modal oeffnet, Suche findet "Kontrast", Hoher Kontrast bleibt nach Reload, Esc schliesst
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

test('Einstellungen: Suche, Hoher Kontrast bleibt nach Reload, Esc schliesst', async ({ page, context }) => {
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  const panel = page.locator('#mg-settings');
  await page.locator('button.mg-gear:visible').first().click();
  await expect(panel).toBeVisible();
  await page.locator('#mgs-q').fill('Kontrast');
  const row = panel.locator('#mg-set-contrast');
  await expect(row).toBeVisible();
  await expect(panel.locator('#mg-set-sound')).toBeHidden();              // Suche filtert die uebrigen Zeilen
  await row.check();
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.reload();
  await openMenu(page);
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await page.locator('button.mg-gear:visible').first().click();
  await expect(panel).toBeVisible();
  await page.locator('#mgs-q').fill('Kontrast');
  await expect(panel.locator('#mg-set-contrast')).toBeChecked();
  await panel.locator('#mg-set-contrast').uncheck();                      // aufraeumen
  await expect(page.locator('html')).not.toHaveAttribute('data-contrast', 'high');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  expect(real(errors)).toEqual([]);
});
