// (d) Solo Endlos: Modus starten, 3 Fragen ueber die echte UI beantworten, Score/Rundenuebersicht aendern sich, Tipp-Regel, keine Fehler
// Stabil: Die Antwort kommt aus dem Spielzustand (`question`), nicht aus einem Textvergleich mit questions.json; es wird explizit auf Zustaende gewartet.
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, modeCard, waitNewQ, solveQ, resultShown, hintCanShow } = require('./helpers');

test('Endlos: 3 Fragen beantworten (Zahl/Entity/ODER/Wahr-Mythos je nach Zufall), Score und Rundenuebersicht', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  await modeCard(page, 'endless').click();
  for (const c of ['Mobs', 'Blöcke', 'Items', 'Tränke', 'Biome', 'Redstone']) await page.locator('#cat-chips-solo >> text=' + c).first().click();   // ohne Crafting (eigene Spec g)
  await page.locator('.btn-cat-start').click();
  const formats = []; let key = '';
  for (let i = 0; i < 3; i++) {
    const n = await waitNewQ(page, key); key = n.key;
    const q = n.q;
    expect(q.type).not.toBe('crafting');
    const hint = page.locator('#hint-btn');
    if (hintCanShow(q)) await expect(hint).toBeVisible(); else await expect(hint).toBeHidden();
    formats.push(await solveQ(page, q));
    await resultShown(page);
    await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
    await expect(page.locator('#sess-total')).toHaveText(String(i + 1));
  }
  await expect(page.locator('#sess-correct')).toHaveText('3');
  expect(Number(await page.locator('#sess-points').innerText())).toBeGreaterThan(0);
  await expect(page.locator('#rounds-btn')).toBeVisible();
  await page.locator('#rounds-btn').click();
  await expect(page.locator('#mgro-title')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(real(errors)).toEqual([]);
  test.info().annotations.push({ type: 'formate', description: formats.join(',') });
});
