// (j) Tipp-Regeln: Tipp-Button nur bei Zahl und Entity-Freitext; nie bei ODER, Wahr/Mythos, Crafting, Hardcore, Challenge, Ranked
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, modeCard, waitNewQ, solveQ, resultShown, startChallenge, hintCanShow } = require('./helpers');

test('Tipp: Taeglich zeigt den Button nur bei Zahl/Entity, Klick zeigt den Tipp', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  await modeCard(page, 'daily').click();
  let key = ''; let clicked = false; const seen = [];
  for (let i = 0; i < 5; i++) {
    const n = await waitNewQ(page, key); key = n.key;
    const can = hintCanShow(n.q);
    seen.push(n.q.type + (n.q.choices ? ':choices' : ''));
    if (can) await expect(page.locator('#hint-btn')).toBeVisible(); else await expect(page.locator('#hint-btn')).toBeHidden();
    if (can && !clicked) {
      clicked = true;
      await page.locator('#hint-btn').click();
      await expect(page.locator('#hint-box')).not.toBeEmpty({ timeout: 8000 });
    }
    await solveQ(page, n.q);
    await resultShown(page);
  }
  test.info().annotations.push({ type: 'fragen', description: seen.join(',') });
  expect(clicked, 'Keine Zahl/Entity-Frage im Daily gesehen').toBe(true);
  expect(real(errors)).toEqual([]);
});

test('Tipp: Herausforderung zeigt nie einen Tipp (auch nicht bei Zahl/Entity)', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await startChallenge(page, '3-e2e00001');                                   // tf, ODER, Entity, ...
  let key = ''; const seen = [];
  for (let i = 0; i < 3; i++) {
    const n = await waitNewQ(page, key); key = n.key; seen.push(n.q.fmt || n.q.type);
    await expect(page.locator('#hint-btn')).toBeHidden();
    await solveQ(page, n.q);
    await resultShown(page);
  }
  expect(seen[2]).toBe('entity');                                             // mindestens ein Entity-Freitext war dabei
  expect(real(errors)).toEqual([]);
});
