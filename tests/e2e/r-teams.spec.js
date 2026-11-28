// (r) Teams im Multiplayer: Host aktiviert, 2 Teams mit Name/Symbol/Farbe, Spieler waehlen Team, Team-Rangliste in der Runde
const { test, expect } = require('@playwright/test');
const { real, mpPair, mpStartRound, mpAnswerWrong } = require('./helpers');

test('Teams: Host aktiviert, Team-Auswahl pro Spieler, Auto-Ausgleich, Team-Rangliste in der Runde', async ({ browser }) => {
  test.setTimeout(170_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 } });
  try {
    const panel = a.locator('#mp2-teampanel');
    await expect(panel).toBeVisible({ timeout: 10000 });
    await expect(b.locator('#mp2-teampanel')).toHaveAttribute('hidden', '');           // nur der Host stellt Teams ein
    await expect(a.locator('#lobby-players .mp2-tsel')).toHaveCount(0);                // ohne Teams keine Auswahl
    await a.locator('#mp2-on').check();
    await expect(panel.locator('.mp2-trow2')).toHaveCount(2, { timeout: 10000 });
    await expect(panel.locator('.mp2-trow2 .mp2-name').first()).not.toHaveValue('');  // Standardname vorhanden
    await expect(panel.locator('.mp2-sym').first()).toBeVisible();
    await expect(panel.locator('.mp2-col').first()).toBeVisible();
    // Jeder Spieler hat ein Team; Bob waehlt selbst das andere Team
    await expect(b.locator('#lobby-players .mp2-tsel').first()).toBeVisible({ timeout: 10000 });
    const bobSel = b.locator('#lobby-players .player-row', { hasText: 'du' }).locator('.mp2-tsel');
    const cur = await bobSel.inputValue();
    const other = (await bobSel.locator('option').evaluateAll((os) => os.map((o) => o.value))).find((v) => v !== cur);
    await bobSel.selectOption(other);
    await expect(bobSel).toHaveValue(other);
    await a.locator('#mp2-bal').click();                                               // Auto-Ausgleich (keine Fehler)
    await mpStartRound(a, b);
    await expect(a.locator('#mp2-teambar .mp2-tb')).toHaveCount(2, { timeout: 10000 });
    await expect(b.locator('#mp2-teambar .mp2-tb')).toHaveCount(2);
    await a.locator('#buzzer-btn').click();
    await mpAnswerWrong(a);
    await expect(a.locator('#result-panel')).toBeVisible({ timeout: 40000 });
    await expect(a.locator('#mp2-teambar .mp2-tb b').first()).toHaveText(/^-?\d+$/);   // Team-Punkte sind Zahlen
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally { await close(); }
});
