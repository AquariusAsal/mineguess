// (z3) Multiplayer-Serienstand: nach Spielende Kasten "Serie", nach Revanche 2 Spiele, nur der Host sieht "Zuruecksetzen"
const { test, expect } = require('@playwright/test');
const { real, mpPair, mpStartRound, mpAnswerWrong } = require('./helpers');

/** Spielt Runden, bis der Revanche-Knopf (Spielende) sichtbar ist. */
async function playToEnd(a, b) {
  const end = Date.now() + 150000;
  while (Date.now() < end) {
    if (await a.locator('#btn-rematch').isVisible().catch(() => false)) return true;
    for (const p of [a, b]) {
      if (await p.locator('#buzzer-btn').isVisible().catch(() => false)) { await p.locator('#buzzer-btn').click({ timeout: 2000 }).catch(() => {}); await mpAnswerWrong(p).catch(() => {}); }
    }
    await a.waitForTimeout(700);
  }
  return false;
}

test('Serienstand: Kasten "Serie" nach Spiel 1 und 2, Host-Reset, Gast sieht keinen Reset', async ({ browser }) => {
  test.setTimeout(420_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 } });
  try {
    await mpStartRound(a, b);
    expect(await playToEnd(a, b), 'Spiel 1 endet').toBe(true);
    await expect(a.locator('#series-box')).toBeVisible({ timeout: 10000 });
    await expect(b.locator('#series-box')).toBeVisible();
    const h1 = (await a.locator('#series-head').innerText()).trim(); console.log('SERIE nach Spiel 1: ' + h1);
    expect(h1).toMatch(/1/);
    await expect(a.locator('#series-reset')).toBeVisible();
    await expect(b.locator('#series-reset')).toBeHidden();                         // nur der Host
    // Revanche: beide bestaetigen, Spiel 2
    await a.locator('#btn-rematch').click(); await b.locator('#btn-rematch').click();
    await expect(a.locator('#buzzer-btn')).toBeVisible({ timeout: 45000 });   // nach der Revanche startet Spiel 2 ohne erneutes Bereit
    expect(await playToEnd(a, b), 'Spiel 2 endet').toBe(true);
    await expect(a.locator('#series-head')).toContainText('2', { timeout: 10000 });
    console.log('SERIE nach Spiel 2: ' + (await a.locator('#series-head').innerText()).trim() + ' | ' + (await a.locator('#series-list').innerText()).replace(/\s+/g, ' '));
    // Host setzt zurueck
    await a.locator('#series-reset').click();
    await expect(a.locator('#series-box')).toBeHidden({ timeout: 8000 });
    await expect(b.locator('#series-box')).toBeHidden({ timeout: 8000 });
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally { await close(); }
});
