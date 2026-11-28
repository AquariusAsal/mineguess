// (u) Mobile (390 px, Touch): Menue ohne Querscroll, Solo per Tippen, Crafting-Bau per Tippen und Drag ueber mehrere Slots
const { test, expect, devices } = require('@playwright/test');
const { watch, real, prep, openMenu, modeCard, startChallenge, waitNewQ, solveQ, resultShown, craftCatalog, solutionCells } = require('./helpers');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

test('Mobile: Menue ohne Querscroll, Karten antippbar', async ({ page, context }) => {
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  expect(await noHScroll(page)).toBe(true);
  const cards = page.locator('.mode-card');
  expect(await cards.count()).toBeGreaterThanOrEqual(9);
  await expect(cards.first()).toBeVisible();
  await modeCard(page, 'tf').tap();
  const n = await waitNewQ(page, '');
  expect(n.q.fmt).toBe('tf');
  expect(await noHScroll(page)).toBe(true);
  const btn = page.locator('#input-area .tf-true');
  const box = await btn.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(40);                                    // Touch-Ziel gross genug
  await page.locator('#input-area .choice-btn[data-opt="' + n.q.answer + '"]').tap();
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
  expect(real(errors)).toEqual([]);
});

test('Mobile: Solo-Herausforderung per Tippen (Zahl/Entity/ODER)', async ({ page, context }) => {
  test.setTimeout(100_000);
  await prep(context);
  const errors = watch(page);
  await startChallenge(page, '3-e2e00001');
  let key = '';
  for (let i = 0; i < 2; i++) {
    const n = await waitNewQ(page, key); key = n.key;
    expect(await noHScroll(page)).toBe(true);
    await solveQ(page, n.q);
    await resultShown(page);
    await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
  }
  expect(real(errors)).toEqual([]);
});

test('Mobile: Crafting bauen per Tippen und Drag ueber mehrere Slots', async ({ page, context, request }) => {
  test.setTimeout(120_000);
  await prep(context, { extra: { mg_craft_mode: 'build' } });
  const errors = watch(page);
  await openMenu(page);
  await modeCard(page, 'crafting').tap();
  await page.locator('#craft-mode-dialog .cm-opt[data-m="build"]').tap();
  await page.locator('#cm-go').tap();
  const { q } = await waitNewQ(page, '');
  await expect(page.locator('.cb-slot')).toHaveCount(9);
  expect(await noHScroll(page)).toBe(true);
  const cat = await craftCatalog(request);
  const cells = solutionCells(q); const keys = [...new Set(cells.map((c) => c.key))];
  // Drag-Test: erste Zutat waehlen und mit gedruecktem Zeiger ueber die ersten zwei Slots ziehen
  const first = keys[0], it = cat.get(first);
  await page.locator('#cb-q').fill((it && (it.de || it.en)) || first.replace(/_/g, ' '));
  await page.locator('#cb-results .cb-opt[data-k="' + first + '"]').first().tap();
  const s0 = await page.locator('.cb-slot[data-r="0"][data-c="0"]').boundingBox(), s1 = await page.locator('.cb-slot[data-r="0"][data-c="1"]').boundingBox();
  await page.mouse.move(s0.x + s0.width / 2, s0.y + s0.height / 2); await page.mouse.down();
  await page.mouse.move(s1.x + s1.width / 2, s1.y + s1.height / 2, { steps: 8 }); await page.mouse.up();
  await expect(page.locator('.cb-slot.full')).toHaveCount(2);                        // beide Slots beim Ziehen belegt
  await page.locator('#cb-clear').tap();
  await expect(page.locator('.cb-slot.full')).toHaveCount(0);
  // Richtig bauen per Tippen
  for (const k of keys) {
    const it2 = cat.get(k);
    await page.locator('#cb-q').fill((it2 && (it2.de || it2.en)) || k.replace(/_/g, ' '));
    await page.locator('#cb-results .cb-opt[data-k="' + k + '"]').first().tap();
    for (const c of cells.filter((x) => x.key === k)) await page.locator('.cb-slot[data-r="' + c.r + '"][data-c="' + c.c + '"]').tap();
  }
  await page.locator('#cb-check').tap();
  await resultShown(page);
  await expect(page.locator('#result-title')).toHaveClass(/correct-title/);
  expect(real(errors)).toEqual([]);
});
