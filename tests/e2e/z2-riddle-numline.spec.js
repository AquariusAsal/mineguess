// (z2) Neue Features: Raetsel des Tages (falsch, Aufgeben, Neuladen), Zahlenstrahl in der Aufloesung (Solo), ?mode=riddle, ?mode=daily
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, startChallenge, waitNewQ, solveQ, resultShown } = require('./helpers');

async function guest(page) {
  const g = page.locator('#btn-guest-play'); await g.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {});
  if (await g.isVisible().catch(() => false)) await g.click();
}

test('Raetsel des Tages: 4 Optionen, falsche Option, Aufgeben zeigt Loesung, Neuladen behaelt den Stand', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  await page.locator('#riddle-open').click();
  const ov = page.locator('.rd-ov');
  await expect(ov).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.rd-opt')).toHaveCount(4, { timeout: 15000 });
  await expect(page.locator('.rd-craft')).toBeVisible();
  // Eine Option: richtig oder falsch (die Loesung ist dem Test unbekannt)
  await page.locator('.rd-opt').first().click();
  const won = await page.locator('.rd-result.ok').waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
  if (!won) {
    await expect(page.locator('.rd-opt.rd-wrong')).toHaveCount(1);
    await expect(page.locator('.rd-info')).toContainText(/2/);                   // noch 2 Versuche
    await page.locator('.rd-give').click();
    await expect(page.locator('.rd-result.no')).toBeVisible({ timeout: 10000 });
  }
  const shownRes = (await page.locator('.rd-result').innerText()).trim();
  console.log('RAETSEL ergebnis: ' + shownRes + ' gewonnen=' + won);
  expect(shownRes.length).toBeGreaterThan(8);
  await expect(page.locator('.rd-next')).toBeVisible();                           // "Morgen gibt es ein neues Raetsel."
  await expect(page.locator('.rd-opt:not([disabled])')).toHaveCount(0);           // fertig: Optionen gesperrt
  // Neuladen: Stand bleibt (lokal gespeichert), Ergebnis sofort sichtbar
  await page.reload(); await guest(page);
  await expect(page.locator('.mode-card').first()).toBeVisible({ timeout: 15000 });
  await page.locator('#riddle-open').click();
  await expect(page.locator('.rd-result')).toBeVisible({ timeout: 10000 });
  expect((await page.locator('.rd-result').innerText()).trim()).toBe(shownRes);
  await expect(page.locator('.rd-opt:not([disabled])')).toHaveCount(0);
  await page.keyboard.press('Escape'); await expect(ov).toBeHidden();
  expect(real(errors)).toEqual([]);
});

test('?mode=riddle oeffnet das Raetsel, ?mode=daily startet die Tagesaufgabe', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const mode of ['riddle', 'daily']) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await prep(context);
    const page = await context.newPage(); const errors = watch(page);
    try {
      await page.goto('/game.html?mode=' + mode); await guest(page);
      if (mode === 'riddle') await expect(page.locator('.rd-ov')).toBeVisible({ timeout: 25000 });
      else { await expect(page.locator('#question-text')).toBeVisible({ timeout: 25000 }); await expect(page.locator('#question-text')).not.toContainText('Lade Frage', { timeout: 15000 }); }
      expect(real(errors)).toEqual([]);
    } finally { await context.close(); }
  }
});

test('Zahlenstrahl: bei Zahlfragen in der Aufloesung sichtbar (Loesung + Tipp), bei anderen Fragetypen ausgeblendet', async ({ page, context }) => {
  test.setTimeout(150_000);
  await prep(context);
  const errors = watch(page);
  await startChallenge(page, '3-e2e00001');
  let key = '', sawNumber = false, sawOther = false;
  for (let i = 0; i < 10 && !(sawNumber && sawOther); i++) {
    const n = await waitNewQ(page, key); key = n.key;
    if (n.q.type === 'number') { await solveQ(page, n.q, { wrong: true }); await page.waitForTimeout(900); }   // erst ein falscher Tipp, dann die Loesung
    if (!(await page.locator('#result-panel.show, #result-title').first().isVisible().catch(() => false)) || n.q.type !== 'number') await solveQ(page, n.q);
    await resultShown(page);
    const host = page.locator('#numline-host');
    if (n.q.type === 'number') {
      sawNumber = true;
      await expect(host).toBeVisible();
      await expect(host.locator('.nl-box')).toBeVisible();
      expect(await host.locator('.nl-mark').count()).toBeGreaterThanOrEqual(1);       // Loesung (+ Tipp, falls noch Versuche)
    } else { sawOther = true; await expect(host).toBeHidden(); }
  }
  console.log('ZAHLENSTRAHL zahl=' + sawNumber + ' andere=' + sawOther);
  expect.soft(sawNumber, 'Seed enthaelt eine Zahlfrage in den ersten 10').toBe(true);
  expect(real(errors)).toEqual([]);
});

test('Serien-Pause (Daily): ein verpasster Tag pro Monat bricht die Serie nicht, zwei in Folge oder eine zweite Luecke schon', async ({ page, context }) => {
  test.setTimeout(90_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  const run = (done) => page.evaluate((done) => {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.indexOf('mg_daily_') === 0) localStorage.removeItem(k); }
    const gapMonths = {};
    done.forEach((n) => { const d = new Date(); d.setDate(d.getDate() - n); localStorage.setItem('mg_daily_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), JSON.stringify({ done: true })); });
    return { info: getDailyStreakInfo(), months: [3, 6].map((n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getMonth(); }) };
  }, done);
  const a = await run([1, 2, 4, 5]);                                  // eine Luecke (Tag 3)
  console.log('SERIE A: ' + JSON.stringify(a));
  expect.soft(a.info, 'eine Luecke: Serie 4, Pause 1').toEqual({ streak: 4, pauses: 1 });
  const c = await run([1, 2, 5, 6]);                                  // zwei verpasste Tage hintereinander
  console.log('SERIE C: ' + JSON.stringify(c));
  expect.soft(c.info, 'zwei Luecken hintereinander beenden die Serie').toEqual({ streak: 2, pauses: 0 });
  const b = await run([1, 2, 4, 5, 7, 8]);                            // zwei Luecken (Tag 3 und 6)
  console.log('SERIE B: ' + JSON.stringify(b));
  if (b.months[0] === b.months[1]) expect.soft(b.info, 'zweite Luecke im selben Monat beendet die Serie').toEqual({ streak: 4, pauses: 1 });
  expect(real(errors)).toEqual([]);
});
