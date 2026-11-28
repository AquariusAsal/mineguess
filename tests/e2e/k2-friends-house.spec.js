// (k2) Freundesansicht mit 2 Konten: Das Haus ist nur sichtbar, wenn es freigegeben ist (Standard privat)
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

async function newUser(browser, name) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'de-DE' });
  await prep(ctx);
  const page = await ctx.newPage(); const errors = watch(page);
  await openMenu(page);
  await page.locator('#btn-profile').click();
  await expect(page.locator('#sc-title')).toBeVisible({ timeout: 10000 });
  await page.locator('#sc-name').fill(name);
  await page.locator('#sc-age').check();
  await page.locator('#sc-create').click();
  await expect(page.locator('#sc-code')).toBeVisible({ timeout: 20000 });
  return { ctx, page, errors };
}
/** B oeffnet die Freundesansicht von A (egal, ob gerade Liste oder Profil offen ist). */
async function viewA(b) {
  if (await b.locator('#sc-back').isVisible()) await b.locator('#sc-back').click();
  else await b.locator('#sc-t-freunde').click();
  await b.locator('#sc-list button[data-a="view"]').click();
  await b.waitForTimeout(1500);
}
async function setVis(page, area, value) {
  await page.locator('#sc-t-privat').click();
  const resp = page.waitForResponse((r) => /profile\/update/.test(r.url()) && r.request().method() === 'POST');
  await page.locator('#sc-v-' + area).selectOption(value);
  expect((await resp).ok()).toBe(true);
}

test('Haus in der Freundesansicht: privat unsichtbar, nach Freigabe sichtbar, nach Widerruf wieder weg', async ({ browser }) => {
  test.setTimeout(170_000);
  const sfx = Math.random().toString(36).slice(2, 7);
  const A = await newUser(browser, 'e2ea' + sfx), B = await newUser(browser, 'e2eb' + sfx);
  const a = A.page, b = B.page;
  try {
    // A: Freundescode erzeugen, Haus bauen und speichern
    await expect(a.locator('.hs-host .hs-grid')).toBeVisible({ timeout: 20000 });
    await a.locator('#sc-code-new').click();
    await expect(a.locator('#sc-code')).toHaveText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, { timeout: 10000 });
    const code = (await a.locator('#sc-code').innerText()).trim();
    await a.locator('.hs-pal button[data-id]:not([data-id=""]):not([disabled])').first().click();
    for (const i of [0, 1, 2, 6]) await a.locator('.hs-grid button').nth(i).click();
    await a.locator('#hs-save').click();
    await expect(a.locator('#hs-msg')).not.toBeEmpty({ timeout: 8000 });
    // B: A per Code finden und Anfrage senden, A nimmt an
    await b.locator('#sc-t-freunde').click();
    await b.locator('#sc-add').fill(code);
    await b.locator('#sc-find').click();
    await b.locator('#sc-found button[data-a="req"]').click();
    await expect(b.locator('#sc-found')).toBeEmpty({ timeout: 8000 });
    await a.locator('#sc-t-freunde').click();
    await a.locator('#sc-list button[data-a="yes"]').click();
    await expect(a.locator('#sc-list button[data-a="view"]')).toBeVisible({ timeout: 10000 });
    // Standard (alles privat): B sieht das Haus nicht
    await viewA(b);
    await expect(b.locator('.hs-host canvas')).toHaveCount(0);
    // A gibt Profilkopf und Haus fuer Freunde frei -> B sieht das Haus
    await setVis(a, 'header', 'friends');
    await setVis(a, 'house', 'friends');
    await viewA(b);
    await expect(b.locator('#sc-back')).toBeVisible({ timeout: 10000 });
    await expect(b.locator('.hs-host canvas')).toBeVisible({ timeout: 10000 });
    // A stellt das Haus wieder auf privat -> B sieht es nicht mehr
    await setVis(a, 'house', 'private');
    await viewA(b);
    await expect(b.locator('.hs-host canvas')).toHaveCount(0);
    expect(real(A.errors)).toEqual([]); expect(real(B.errors)).toEqual([]);
  } finally { await A.ctx.close().catch(() => {}); await B.ctx.close().catch(() => {}); }
});
