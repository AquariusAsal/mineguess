// (k) Profil: anlegen (Haken 14+), nach Reload noch da, Sichtbarkeit privat
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

async function openProfile(page) {
  await page.locator('#btn-profile').click();
  await expect(page.locator('#sc-title')).toBeVisible({ timeout: 10000 });
}

test('Profil: ohne Haken kein Profil, mit Haken angelegt, nach Reload noch da', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  await openProfile(page);
  // Profil anlegen: erst ohne Haken (Fehler), dann mit Haken
  const name = 'e2e' + Math.random().toString(36).slice(2, 8);
  await page.locator('#sc-name').fill(name);
  await page.locator('#sc-create').click();
  await expect(page.locator('#sc-msg')).not.toBeEmpty();
  await expect(page.locator('#sc-create')).toBeVisible();                    // noch kein Profil
  await page.locator('#sc-age').check();
  await page.locator('#sc-create').click();
  await expect(page.locator('#sc-code')).toBeVisible({ timeout: 20000 });
  await page.reload();
  await openMenu(page);
  await openProfile(page);
  await expect(page.locator('#sc-code')).toBeVisible({ timeout: 20000 });
  expect(real(errors)).toEqual([]);
});

test('Profil: Sichtbarkeit ist standardmaessig privat, Aenderung bleibt nach Reload, Alles privat', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  await openProfile(page);
  await page.locator('#sc-name').fill('e2e' + Math.random().toString(36).slice(2, 8));
  await page.locator('#sc-age').check();
  await page.locator('#sc-create').click();
  await expect(page.locator('#sc-code')).toBeVisible({ timeout: 20000 });
  await page.locator('#sc-t-privat').click();
  for (const k of ['header', 'stats', 'badges', 'rank']) await expect(page.locator('#sc-v-' + k)).toHaveValue('private');   // kindersichere Voreinstellung
  await page.locator('#sc-v-rank').selectOption('friends');
  await expect(page.locator('#sc-msg')).not.toBeEmpty({ timeout: 8000 });
  await page.reload();
  await openMenu(page);
  await openProfile(page);
  await page.locator('#sc-t-privat').click();
  await expect(page.locator('#sc-v-rank')).toHaveValue('friends');
  await expect(page.locator('#sc-v-stats')).toHaveValue('private');
  await page.locator('#sc-allpriv').click();
  await expect(page.locator('#sc-v-rank')).toHaveValue('private', { timeout: 8000 });
  expect(real(errors)).toEqual([]);
});
