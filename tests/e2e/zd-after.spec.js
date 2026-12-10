// Rundenende: Rekord, Uebungsrunde ohne Wertung, Teilen, naechstes Ziel, Weiter spielen nach Daily
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

const catchShare = (context) => context.addInitScript(() => { window.__shared = []; navigator.share = (d) => { window.__shared.push(d.text); return Promise.resolve(); }; });
const lastShare = (page) => page.evaluate(() => window.__shared[window.__shared.length - 1]);
const snap = (page) => page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /^mg_(stats|cat_stats|today|daily|ranked|hc_best|hl_best|blitz|badges|bstats|week)/.test(k)).sort().map((k) => [k, localStorage.getItem(k)])));
const shot = (page, name) => process.env.SHOTS ? page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }) : null;

test('Ranked-Ende: Rekord nur gegenueber Bestmarke, Ziel und Teilen', async ({ page, context }) => {
  await catchShare(context); await H.prep(context);
  const errors = H.watch(page);
  await H.openMenu(page);
  const banner = page.locator('#ce-pb-banner');
  await page.evaluate(() => { gameMode = 'competition'; showCompEnd(500, 5, 10); });
  await expect(page.locator('#comp-end')).toBeVisible();
  await expect(banner).toBeHidden();                       // erster Lauf
  await page.evaluate(() => showCompEnd(400, 4, 10));
  await expect(banner).toBeHidden();
  await page.evaluate(() => showCompEnd(900, 9, 10));
  await expect(banner).toBeVisible();
  await expect(page.locator('#ce-goal')).toHaveText(/^Noch \d+ MMR bis \w+$/);
  await expect(page.locator('#comp-end .mg-practice-btn')).toBeHidden();   // keine Fehler protokolliert
  await page.locator('#ce-share').click();
  expect(await lastShare(page)).toMatch(/MineGuess · Ranked[\s\S]*9\/10[\s\S]*https:\/\/mineguess\.com$/);
  await shot(page, 'ranked');
  expect(H.real(errors)).toEqual([]);
});

test('Uebungsrunde aus den Fehlern, ohne Wertung', async ({ page, context }) => {
  await H.prep(context);
  const errors = H.watch(page);
  await H.openMenu(page);
  await H.modeCard(page, 'tf').click();
  const a = await H.waitNewQ(page);
  await H.solveQ(page, a.q, { wrong: true });
  await H.resultShown(page);
  await page.locator('#rounds-btn').click();
  await expect(page.locator('#mgro-practice')).toBeVisible();
  const before = await snap(page);
  await page.locator('#mgro-practice').click();
  await expect(page.locator('#pr-bar')).toBeVisible();
  const b = await H.waitNewQ(page, a.key);
  expect(b.q.id).toBe(a.q.id);
  await shot(page, 'practice');
  await H.solveQ(page, b.q, { wrong: true });
  await expect(page.locator('#pr-end')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#pr-end .hc-end-n')).toHaveText('0/1');
  expect(await snap(page)).toBe(before);
  await page.locator('#pr-again').click();
  const c = await H.waitNewQ(page, b.key);
  await H.solveQ(page, c.q);
  await expect(page.locator('#pr-end .hc-end-n')).toHaveText('1/1', { timeout: 15000 });
  await expect(page.locator('#pr-again')).toBeHidden();    // keine Fehler mehr
  expect(await snap(page)).toBe(before);
  await shot(page, 'practice-end');
  await page.locator('#pr-play').click();
  await H.waitNewQ(page, c.key);
  await expect(page.locator('#pr-bar')).toBeHidden();
  expect(H.real(errors)).toEqual([]);
});

test('Hardcore: Ziel, Teilen, Fehler ueben', async ({ page, context }) => {
  await catchShare(context); await H.prep(context, { lang: 'en', extra: { mg_hc_best: '5' } });
  const errors = H.watch(page);
  await H.openMenu(page);
  await H.modeCard(page, 'hardcore').click();
  let cur = await H.waitNewQ(page);
  for (let i = 0; i < 3 && await page.evaluate(() => hcVariant === 'build'); i++) { await page.evaluate(() => actualStartMode('hardcore')); cur = await H.waitNewQ(page, cur.key); }
  await H.solveQ(page, cur.q, { wrong: true });
  await expect(page.locator('#hc-end')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#hc-end .mg-goal')).toHaveText('6 more for a new best mark');
  await expect(page.locator('#hc-practice')).toHaveText('Retry only my mistakes');
  await page.locator('#hc-share').click();
  const text = await lastShare(page);
  expect(text).toMatch(/Hardcore[\s\S]*: 0\nhttps:\/\/mineguess\.com$/);
  expect(text).not.toContain(String(cur.q.question));
  await shot(page, 'hardcore-en');
  await page.locator('#hc-practice').click();
  await expect(page.locator('#hc-end')).toHaveCount(0);
  await expect(page.locator('#pr-bar')).toContainText('Practice round, not rated');
  expect((await H.waitNewQ(page, cur.key)).q.id).toBe(cur.q.id);
  expect(H.real(errors)).toEqual([]);
});

test('Hoeher/Tiefer: Ziel und Teilen', async ({ page, context }) => {
  await catchShare(context); await H.prep(context, { lang: 'tr', extra: { mg_hl_best: '40' } });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = H.watch(page);
  await H.openMenu(page);
  await page.locator('.mode-card[onclick="MGHL.open()"]').click();
  const end = page.locator('#hl-end');
  for (let i = 0; i < 40 && !(await end.isVisible()); i++) {
    if (await page.locator('#hl-next').isVisible()) await page.locator('#hl-next').click();
    else if (await page.locator('#hl-up').isEnabled().catch(() => false)) await page.locator('#hl-up').click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(700);
  }
  await expect(end).toBeVisible();
  await expect(end.locator('.mg-goal')).toContainText('Yeni en iyi seri için');
  await page.locator('#hl-share').click();
  expect(await lastShare(page)).toMatch(/https:\/\/mineguess\.com$/);
  await shot(page, 'hl-tr');
  expect(H.real(errors)).toEqual([]);
});

test('Blitz-Ziel und Daily: Weiter spielen und Fehler ueben', async ({ page, context }) => {
  await H.prep(context, { extra: { mg_blitz_best: '1000' } });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = H.watch(page);
  await H.openMenu(page);
  await page.evaluate(() => { gameMode = 'blitz'; blitzTotal = BLITZ_DURATION; blitzScore = 998; blitzAnswered = 2; showBlitzEnd(); });
  await expect(page.locator('#blitz-goal')).toHaveText('Noch 3 Punkte bis zu einer neuen Bestmarke');
  await shot(page, 'blitz');
  await page.evaluate(() => { closeEndScreens(); gameMode = 'daily'; MGRounds.reset(); MGRounds.add({ id: allQuestions[0].id, q: 'x', correct: false, answer: 'x', guesses: [], pts: 0 }); dailyCorrect = 4; showDailyEnd(); });
  await expect(page.locator('#daily-more')).toBeVisible();
  await expect(page.locator('#daily-end .mg-practice-btn')).toBeVisible();
  await shot(page, 'daily');
  await page.locator('#daily-more').click();
  await expect(page.locator('#daily-end')).toBeHidden();
  await H.waitNewQ(page);
  expect(await page.evaluate(() => gameMode)).toBe('endless');
  expect(H.real(errors)).toEqual([]);
});
