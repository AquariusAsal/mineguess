// Advancements: Meldungen oben rechts (Stufen, Stapel), Start bei null, seltene Antworten, Liste
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

const shot = (page, name) => process.env.SHOTS ? page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }) : null;
const OLD = { mg_badges: '["first_correct","rank_diamond"]', mg_cat_stats: '{"Mobs":{"c":90,"t":100}}', mg_blitz_best: '20000', mg_hc_best: '30', mg_ranked: '{"mmr":3500,"peak":3500,"games":20}' };
const demo = (page) => page.evaluate(() => {
  const get = (id) => MGBadges.list.find((a) => a.id === id);
  ['first_correct', 'daily_7', 'streak_20'].forEach((id) => MGAdv.unlocked(get(id)));
});
const inside = async (page) => {   // in einem Zug messen, die Meldungen verschwinden nach 5 s
  const w = page.viewportSize().width;
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.mgadv')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right]; }));
  expect(boxes.length).toBe(3);
  for (const [left, top, right] of boxes) { expect(left).toBeGreaterThanOrEqual(0); expect(top).toBeGreaterThanOrEqual(0); expect(right).toBeLessThanOrEqual(w + 0.5); }
};

for (const [width, height, lang, heads] of [[1280, 720, 'en', ['Advancement Made!', 'Goal Reached!', 'Challenge Complete!']], [390, 844, 'de', ['Advancement erzielt!', 'Ziel erreicht!', 'Challenge geschafft!']]]) {
  test('Meldungen und Liste ' + width + ' ' + lang, async ({ page, context }) => {
    await H.prep(context, { lang, extra: { ...OLD, mg_reduce_motion: '1' } });
    await page.setViewportSize({ width, height });
    const errors = H.watch(page);
    await H.openMenu(page);
    await page.waitForTimeout(800);
    await expect(page.locator('.mgadv')).toHaveCount(0);                 // nichts aus alten Statistiken
    await page.evaluate(() => showBadges());
    await expect(page.locator('#badge-modal .adv-row')).toHaveCount(36);
    await expect(page.locator('#badge-modal .adv-row.got')).toHaveCount(0);
    await shot(page, 'list-' + width);
    await page.evaluate(() => document.getElementById('badge-modal').classList.remove('show'));
    await H.modeCard(page, 'tf').click();
    await H.waitNewQ(page);
    await demo(page);
    await shot(page, 'toasts-' + width);
    await demo(page);
    await expect(page.locator('.mgadv')).toHaveCount(3);
    await inside(page);
    expect(await page.locator('.mgadv-h').allTextContents()).toEqual(heads);
    expect(H.real(errors)).toEqual([]);
  });
}

test('Seltene Antwort: nur nach richtig, Quote nur mit echten Daten', async ({ page, context }) => {
  await H.prep(context, { extra: { mg_reduce_motion: '1' } });
  const errors = H.watch(page);
  let answer = { ok: true, enough: true, pct: 4 };
  await page.route('**/api/question-stats*', (r) => r.fulfill({ json: answer }));
  await H.openMenu(page);
  await page.evaluate(() => MGAdv.rare({ id: 1, tier: 2 }));
  await expect(page.locator('.mgadv.f-mythic .mgadv-s')).toHaveText('Nur 4 % wussten das');
  answer = { ok: true, enough: true, pct: 20 };
  await page.evaluate(() => MGAdv.rare({ id: 1, tier: 2 }));
  await expect(page.locator('.mgadv.f-epic .mgadv-s')).toHaveText('Nur 20 % wussten das');
  answer = { ok: true, enough: false };
  await page.evaluate(() => document.querySelectorAll('.mgadv.f-mythic').forEach((e) => e.remove()));
  await page.evaluate(() => MGAdv.rare({ id: 1, tier: 4 }));
  await expect(page.locator('.mgadv.f-rare')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.mgadv.f-rare .mgadv-s')).toHaveCount(0);
  await shot(page, 'rare');
  expect(await page.evaluate(() => MGAdv.rare({ id: 1, tier: 3 }))).toBeNull();
  // im Spiel: richtige Antwort auf eine schwere Frage
  await page.evaluate(() => { document.querySelectorAll('.mgadv').forEach((e) => e.remove()); window.__rare = []; const f = MGAdv.rare; MGAdv.rare = (q) => { window.__rare.push(q.id); return f(q); }; });
  await H.modeCard(page, 'tf').click();
  const a = await H.waitNewQ(page);
  await H.solveQ(page, a.q, { wrong: true });
  await H.resultShown(page);
  expect(await page.evaluate(() => window.__rare.length)).toBe(0);
  const b = await H.waitNewQ(page, a.key);
  await H.solveQ(page, b.q);
  await H.resultShown(page);
  expect(await page.evaluate(() => window.__rare)).toEqual([b.q.id]);
  await expect(page.locator('.mgadv').filter({ hasText: 'Erster Treffer' })).toBeVisible();
  expect(H.real(errors)).toEqual([]);
});

test('Ich-Ansicht und reduzierte Bewegung', async ({ page, context }) => {
  await H.prep(context, { extra: { mg_reduce_motion: '1' } });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = H.watch(page);
  await H.openMenu(page);
  await H.modeCard(page, 'tf').click();
  await H.waitNewQ(page);
  await page.getByRole('button', { name: 'Ich-Ansicht' }).click();
  await page.getByRole('button', { name: 'Trotzdem wechseln' }).click();
  await page.waitForTimeout(1500);
  await demo(page);
  await expect(page.locator('.mgadv')).toHaveCount(3);
  expect(await page.locator('.mgadv').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await inside(page);
  await shot(page, 'fpv-390');
  expect(H.real(errors)).toEqual([]);
});
