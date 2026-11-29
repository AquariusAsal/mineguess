// (h) Hoeher/Tiefer, Hardcore, Wahr oder Mythos (Tasten T/W und M)
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, modeCard, waitNewQ, solveQ, resultShown, buildSolution, isBuild } = require('./helpers');

test('Hoeher oder Tiefer: 3 Herzen, Tasten/Buttons, Ergebnis-Reveal, Ende nach 3 Fehlern', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  await page.emulateMedia({ reducedMotion: 'reduce' });     // Count-up ohne Animation, deterministisches Tempo
  const errors = watch(page);
  await openMenu(page);
  await page.locator('.mode-card[onclick*="MGHL.open"]').click();
  await expect(page.locator('#mg-hl')).toBeVisible();
  await expect(page.locator('#hl-hearts .hl-heart.full')).toHaveCount(3);
  await expect(page.locator('#hl-a .hl-val')).not.toHaveText('');
  await expect(page.locator('#hl-b .hl-q-mark')).toBeVisible();           // Wert von B verdeckt
  await expect(page.locator('#hl-next')).toBeHidden();                     // F1: Weiter erst nach der Antwort
  let rounds = 0;
  while (!(await page.locator('#hl-end').isVisible()) && rounds < 60) {
    await expect(page.locator('#hl-btns')).toBeVisible();
    if (rounds % 2 === 0) await page.keyboard.press('ArrowUp'); else await page.locator('#hl-down').click();
    await expect(page.locator('#hl-b.ok, #hl-b.bad')).toHaveCount(1, { timeout: 6000 });
    await expect(page.locator('#hl-b .hl-q-mark')).toHaveCount(0);         // Wert aufgedeckt
    rounds++;
    if ((await page.locator('#hl-hearts .hl-heart.full').count()) === 0) break;   // letztes Herz weg: Ende kommt automatisch
    await page.locator('#hl-next').click();
    await expect(page.locator('#hl-b.ok, #hl-b.bad')).toHaveCount(0);       // neue Runde
  }
  await expect(page.locator('#hl-end')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('#hl-hearts .hl-heart.full')).toHaveCount(0);
  await page.locator('#hl-menu').click();
  await expect(page.locator('#mg-hl')).toBeHidden();
  await expect(page.locator('.mode-card').first()).toBeVisible();
  expect(real(errors)).toEqual([]);
  test.info().annotations.push({ type: 'runden', description: String(rounds) });
});

test('Hardcore: richtige Antworten zaehlen die Serie, der erste Fehler beendet den Lauf', async ({ page, context, request }) => {
  test.setTimeout(150_000);
  await prep(context, { extra: { mg_craft_mode: 'guess' } });
  const errors = watch(page);
  await openMenu(page);
  await modeCard(page, 'hardcore').click();
  await expect(page.locator('#hc-bar')).toBeVisible();
  await expect(page.locator('#hc-streak')).toHaveText('0');
  let key = '';
  for (let i = 1; i <= 2; i++) {
    const n = await waitNewQ(page, key); key = n.key;
    if (await isBuild(page)) await buildSolution(page, request, n.q).then(() => page.locator('#cb-check').click()); else await solveQ(page, n.q);
    await resultShown(page);
    await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
    await expect(page.locator('#hc-streak')).toHaveText(String(i));
  }
  const n = await waitNewQ(page, key);
  if (await isBuild(page)) { await page.locator('#cb-q').fill('Erde'); await page.keyboard.press('Enter'); await page.locator('.cb-slot').first().click(); await page.locator('#cb-check').click(); }
  else await solveQ(page, n.q, { wrong: true });
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/wrong-title/);
  await expect(page.locator('#hc-end')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#hc-end .hc-end-n')).toHaveText('2');
  await expect(page.locator('#hint-btn')).toBeHidden();
  await page.locator('#hc-rounds').click();
  await expect(page.locator('#mgro-title')).toBeVisible();
  expect(real(errors)).toEqual([]);
});

test('Wahr oder Mythos: Tasten T/W und M, ein Versuch, Erklaerung', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  await modeCard(page, 'tf').click();
  let n = await waitNewQ(page, '');
  expect(n.q.fmt).toBe('tf');
  await expect(page.locator('#input-area .tf-true')).toBeVisible();
  await expect(page.locator('#input-area .tf-myth')).toBeVisible();
  await expect(page.locator('#hint-btn')).toBeHidden();
  // Frage 1: falsche Taste (ein Versuch -> Falsch)
  await page.locator('body').click({ position: { x: 3, y: 3 } });
  await page.keyboard.press(n.q.answer === 'Wahr' ? 'm' : 't');
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/wrong-title/);
  await expect(page.locator('#funfact-text')).not.toHaveText('');
  // Frage 2: richtige Taste (W bei Wahr, M bei Mythos)
  n = await waitNewQ(page, n.key, 30000);
  expect(n.q.fmt).toBe('tf');
  await page.locator('body').click({ position: { x: 3, y: 3 } });
  await page.keyboard.press(n.q.answer === 'Wahr' ? 'w' : 'm');
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
  await expect(page.locator('#sess-correct')).toHaveText('1');
  await expect(page.locator('#sess-total')).toHaveText('2');
  expect(real(errors)).toEqual([]);
});
