// (k) Profil und Spielerhaus: Profil anlegen (Haken 14+), Haus bauen, speichern, neu laden, Daten bleiben, Sichtbarkeit privat, Haus loeschen
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

async function openProfile(page) {
  await page.locator('#btn-profile').click();
  await expect(page.locator('#sc-title')).toBeVisible({ timeout: 10000 });
}

test('Profil: ohne Haken kein Profil, mit Haken angelegt; Haus bauen, speichern, nach Reload noch da, loeschen', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  page.on('dialog', (d) => d.accept());                                      // confirm() beim Loeschen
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
  await expect(page.locator('.hs-host .hs-grid')).toBeVisible({ timeout: 20000 });   // Profil da, Haus-Editor geladen
  await expect(page.locator('#sc-code')).toBeVisible();
  // Haus bauen: ersten freigeschalteten Block waehlen, 3 Zellen setzen
  const block = page.locator('.hs-pal button[data-id]:not([data-id=""]):not([disabled])').first();
  await expect(block).toBeVisible();
  await block.click();
  const cells = page.locator('.hs-grid button');
  await expect(cells).toHaveCount(25);
  for (const i of [0, 1, 6]) await cells.nth(i).click();
  await expect(page.locator('.hs-grid button img')).toHaveCount(3);
  await page.locator('#hs-undo').click();                                    // Rueckgaengig nimmt die letzte Aenderung zurueck
  await expect(page.locator('.hs-grid button img')).toHaveCount(2);
  await cells.nth(6).click();
  await expect(page.locator('.hs-grid button img')).toHaveCount(3);
  await page.locator('#hs-save').click();
  await expect(page.locator('#hs-msg')).not.toBeEmpty({ timeout: 8000 });
  const saved = await page.evaluate(async () => { const t = localStorage.getItem('mg_pt'); const r = await fetch('api/profile/house', { headers: { Authorization: 'Bearer ' + t } }); return r.ok ? r.json() : null; });
  expect(saved && saved.house && saved.house.layers, 'Haus muss serverseitig gespeichert sein').toBeTruthy();
  // Neu laden: Profil und Haus bleiben
  await page.reload();
  await openMenu(page);
  await openProfile(page);
  await expect(page.locator('.hs-host .hs-grid')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.hs-grid button img')).toHaveCount(3);
  // Haus loeschen (bestaetigt per Dialog)
  await page.locator('#hs-del').click();
  await expect(page.locator('.hs-grid button img')).toHaveCount(0, { timeout: 8000 });
  const gone = await page.evaluate(async () => { const t = localStorage.getItem('mg_pt'); const r = await fetch('api/profile/house', { headers: { Authorization: 'Bearer ' + t } }); return r.ok ? r.json() : null; });
  expect(gone && gone.house).toBeFalsy();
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
  for (const k of ['header', 'stats', 'badges', 'rank', 'house']) await expect(page.locator('#sc-v-' + k)).toHaveValue('private');   // kindersichere Voreinstellung
  await page.locator('#sc-v-house').selectOption('friends');
  await expect(page.locator('#sc-msg')).not.toBeEmpty({ timeout: 8000 });
  await page.reload();
  await openMenu(page);
  await openProfile(page);
  await page.locator('#sc-t-privat').click();
  await expect(page.locator('#sc-v-house')).toHaveValue('friends');
  await expect(page.locator('#sc-v-stats')).toHaveValue('private');
  await page.locator('#sc-allpriv').click();
  await expect(page.locator('#sc-v-house')).toHaveValue('private', { timeout: 8000 });
  expect(real(errors)).toEqual([]);
});
