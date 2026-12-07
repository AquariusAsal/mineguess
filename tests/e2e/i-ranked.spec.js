// (i) Ranked per UI (als Gast): Start, Server-Frage ohne Loesung, kein Tipp-Button, Speed-Timer, Ergebnis mit MMR-Hinweis
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu, modeCard, waitNewQ, resultShown, noteExplanation } = require('./helpers');

test('Ranked: Start als Gast, Frage ohne Tipp, falsche Antworten, Ergebnis mit MMR', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context);
  const errors = watch(page);
  await openMenu(page);
  // Die Etiketten in 'Mehr Modi' sind seit der ruhigeren Oberflaeche ausgeblendet (CSS): geprueft wird die Karte selbst
  await expect(page.locator('#comp-mode-card .mode-desc')).toBeAttached();
  await modeCard(page, 'competition').click();
  const n = await waitNewQ(page, '', 40000);
  await expect(page.locator('#comp-bar')).toHaveClass(/show/);
  await expect(page.locator('#comp-q-num')).toHaveText('1');
  await expect(page.locator('#comp-q-of')).toHaveText('10');
  await expect(page.locator('#hint-btn')).toBeHidden();
  await expect(page.locator('#comp-speed-wrap')).toBeVisible();
  expect(n.q.answer, 'Server darf die Loesung nicht ausliefern').toBeUndefined();
  // falsch antworten, bis das Ergebnis da ist (max. 3 Versuche)
  for (let i = 0; i < 4 && !(await page.locator('#result-panel').isVisible()); i++) {
    if (n.q.type === 'number') { await page.fill('#answer-input', String(100000 + i)); await page.locator('#btn-submit-guess').click(); }
    else if (n.q.choices) { await page.locator('#input-area .choice-btn:not([aria-disabled="true"]):not(.tried)').first().click(); }
    else { await page.fill('#answer-input', 'Voellig Falsch ' + i); await page.press('#answer-input', 'Enter'); }
    await page.waitForTimeout(900);
  }
  await resultShown(page, 20000);
  await noteExplanation(page, 'ranked');
  await expect(page.locator('#ranked-note')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#ranked-note .rk-delta')).toContainText('MMR');
  await expect(page.locator('#sess-total')).toHaveText('1');
  expect(real(errors)).toEqual([]);
});
