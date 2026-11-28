// (f) Ich-Ansicht solo: V -> Alpha-Dialog -> "Trotzdem wechseln" -> Karte sichtbar -> V zurueck; Biom wechseln ohne Fehler
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, loadQuestions, soloQuestion } = require('./helpers');

test('Ich-Ansicht: V schaltet um (Alpha-Dialog), Karte sichtbar, V zurueck, Biomwechsel ohne Fehler', async ({ page, context, request }) => {
  test.setTimeout(90_000);
  await prep(context);
  const errors = watch(page);
  const by = await loadQuestions(request);
  await openMenu(page);
  await page.locator('.mode-card').first().click();
  for (const c of ['Mobs', 'Blöcke', 'Items', 'Tränke', 'Biome', 'Redstone']) await page.locator('#cat-chips-solo >> text=' + c).first().click();
  await page.locator('.btn-cat-start').click();
  let text = await soloQuestion(page, '');
  let q = by.get(text);
  expect(q).toBeTruthy();
  await page.waitForTimeout(1500);                                   // Szene/Icons laden
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('v');
  const alpha = page.locator('#fpv-alpha');
  await expect(alpha).toBeVisible({ timeout: 8000 });
  await alpha.locator('[data-a="1"]').click();
  await expect(page.locator('body')).toHaveClass(/fpv-on/, { timeout: 8000 });
  await page.waitForTimeout(1500);
  await expect(page.locator('.fpv-map').first()).toBeVisible();
  await expect(page.locator('#question-text')).toBeVisible();
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('v');
  await expect(page.locator('body')).not.toHaveClass(/fpv-on/, { timeout: 8000 });
  // Biom wechseln (Einstellungen; das Zahnrad ist in der Ich-Ansicht ausgeblendet, daher danach), ohne Fehler
  const biome = page.locator('#mg-set-biome');
  await page.locator('button.mg-gear:visible').first().click();
  await page.locator('#mgs-q').fill('Biom');
  if (await biome.count()) {
    for (const v of ['plains', 'desert', 'snow']) { await biome.selectOption(v); await page.waitForTimeout(700); }
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.waitForTimeout(1000);
  expect(real(errors)).toEqual([]);
});
