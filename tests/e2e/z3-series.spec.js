// (z3) Multiplayer-Serienstand: nach Spielende Kasten "Serie", nach Revanche 2 Spiele, nur der Host sieht "Zuruecksetzen"
const { test, expect } = require('@playwright/test');
const { real, mpPair, mpStartRound, mpAnswerWrong, loadQuestions } = require('./helpers');

/** Host antwortet richtig (Antwort aus questions.json), damit es einen Sieger gibt: der Serienstand zaehlt nur Spiele mit Punkten > 0. */
async function mpAnswerRight(p, qmap) {
  const txt = ((await p.locator('#question-text').innerText().catch(() => '')) || '').trim();
  const q = qmap.get(txt);
  if (!q) return mpAnswerWrong(p);
  const num = p.locator('#num-input'), ent = p.locator('#entity-input');
  if (await num.isVisible().catch(() => false)) { await num.fill(String(q.answer)); await p.locator('.btn-ok').first().click(); }
  else if (await ent.isVisible().catch(() => false)) { await ent.fill(String(q.answer)); await ent.press('Enter'); }
  else { const c = p.locator('#answer-input-inner .choice-btn[data-opt="' + String(q.answer).replace(/"/g, '\\"') + '"]').first(); if (await c.count()) await c.click(); else await mpAnswerWrong(p); }
}

/** Spielt Runden, bis der Revanche-Knopf (Spielende) sichtbar ist. */
async function playToEnd(a, b, qmap) {
  const end = Date.now() + 150000;
  while (Date.now() < end) {
    if (await a.locator('#btn-rematch').isVisible().catch(() => false)) return true;
    for (const p of [a, b]) {
      if (await p.locator('#buzzer-btn').isVisible().catch(() => false)) { await p.locator('#buzzer-btn').click({ timeout: 2000 }).catch(() => {}); await (p === a ? mpAnswerRight(p, qmap) : mpAnswerWrong(p)).catch(() => {}); }
    }
    await a.waitForTimeout(700);
  }
  return false;
}

test('Serienstand: Kasten "Serie" nach Spiel 1 und 2, Host-Reset, Gast sieht keinen Reset', async ({ browser }) => {
  test.setTimeout(420_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 } });
  try {
    const qmap = await loadQuestions(a.context().request);
    await mpStartRound(a, b);
    expect(await playToEnd(a, b, qmap), 'Spiel 1 endet').toBe(true);
    await expect(a.locator('#series-box')).toBeVisible({ timeout: 10000 });
    await expect(b.locator('#series-box')).toBeVisible();
    const h1 = (await a.locator('#series-head').innerText()).trim(); console.log('SERIE nach Spiel 1: ' + h1);
    expect(h1).toMatch(/1/);
    await expect(a.locator('#series-reset')).toBeVisible();
    await expect(b.locator('#series-reset')).toBeHidden();                         // nur der Host
    // Revanche: beide bestaetigen, Spiel 2
    await a.locator('#btn-rematch').click(); await b.locator('#btn-rematch').click();
    await expect(a.locator('#buzzer-btn')).toBeVisible({ timeout: 45000 });   // nach der Revanche startet Spiel 2 ohne erneutes Bereit
    expect(await playToEnd(a, b, qmap), 'Spiel 2 endet').toBe(true);
    await expect(a.locator('#series-head')).toContainText('2', { timeout: 10000 });
    console.log('SERIE nach Spiel 2: ' + (await a.locator('#series-head').innerText()).trim() + ' | ' + (await a.locator('#series-list').innerText()).replace(/\s+/g, ' '));
    // Host setzt zurueck
    await a.locator('#series-reset').click();
    await expect(a.locator('#series-box')).toBeHidden({ timeout: 8000 });
    await expect(b.locator('#series-box')).toBeHidden({ timeout: 8000 });
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally { await close(); }
});
