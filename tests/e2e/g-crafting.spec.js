// (g) Crafting-Raetsel: erraten (Text) und selber bauen (Suche + Raster). Falsche und richtige Loesung, Ergebnis/Erklaerung.
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, modeCard, waitNewQ, solveQ, resultShown, buildSolution, buildPlace, solutionCells, isBuild, noteExplanation } = require('./helpers');

async function startCrafting(page, mode) {
  await openMenu(page);
  await modeCard(page, 'crafting').click();
  await expect(page.locator('#craft-mode-dialog')).toHaveClass(/show/);
  await page.locator('#craft-mode-dialog .cm-opt[data-m="' + mode + '"]').click();
  await page.locator('#cm-go').click();
}

test('Crafting erraten: Raster sichtbar, falsch dann richtig, Ergebnis mit Erklaerung', async ({ page, context }) => {
  test.setTimeout(100_000);
  await prep(context, { extra: { mg_craft_mode: 'guess' } });
  const errors = watch(page);
  await startCrafting(page, 'guess');
  const { q } = await waitNewQ(page, '');
  expect(q.type).toBe('crafting');
  expect(await isBuild(page)).toBe(false);
  await expect(page.locator('#craft-host .craft-slot')).toHaveCount(10);   // 3x3 + Ergebnis
  await expect(page.locator('#craft-host .craft-slot.full').first()).toBeVisible();
  await expect(page.locator('#hint-btn')).toBeHidden();                      // Tipp nur bei Zahl/Entity
  await solveQ(page, q, { wrong: true });
  await expect(page.locator('#guesses-list')).not.toBeEmpty();               // falscher Versuch steht in der Liste
  await expect(page.locator('#result-panel')).not.toBeVisible();             // noch Versuche uebrig
  await solveQ(page, q);
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
  await expect(page.locator('#funfact-text')).not.toHaveText('');
  await expect(page.locator('#sess-correct')).toHaveText('1');
  expect(real(errors)).toEqual([]);
});

test('Crafting bauen: falsche Belegung zeigt Fehlermarkierung, richtige Loesung gewinnt', async ({ page, context, request }) => {
  test.setTimeout(150_000);
  await prep(context, { extra: { mg_craft_mode: 'build' } });
  const errors = watch(page);
  await startCrafting(page, 'build');
  const { q } = await waitNewQ(page, '');
  expect(q.type).toBe('crafting');
  expect(await isBuild(page)).toBe(true);
  await expect(page.locator('.cb-slot')).toHaveCount(9);
  await expect(page.locator('#cb-check')).toBeDisabled();                    // leeres Raster
  // falsch: ein Item (nicht in der Loesung) in Slot (0,0)
  const used = new Set(solutionCells(q).map((c) => c.key));
  const wrongKey = ['dirt', 'cobblestone', 'sand', 'gravel'].find((k) => !used.has(k));
  await buildPlace(page, request, wrongKey, [{ r: 0, c: 0 }]);
  await expect(page.locator('.cb-slot.full')).toHaveCount(1);
  await expect(page.locator('#cb-check')).toBeEnabled();
  await page.locator('#cb-check').click();
  await expect(page.locator('.cb-slot.mk-bad').first()).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#result-panel')).not.toBeVisible();
  // leeren, richtig bauen
  await page.locator('#cb-clear').click();
  await expect(page.locator('.cb-slot.full')).toHaveCount(0);
  await buildSolution(page, request, q);
  await expect(page.locator('.cb-slot.full')).toHaveCount(solutionCells(q).length);
  await page.locator('#cb-check').click();
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
  await noteExplanation(page, 'bauen');
  await expect(page.locator('#sess-correct')).toHaveText('1');
  expect(real(errors)).toEqual([]);
});
