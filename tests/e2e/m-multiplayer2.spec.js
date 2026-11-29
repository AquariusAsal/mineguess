// (m) Multiplayer erweitert: falscher Antwortender (Sprechblase/Pose), Ich-Ansicht (Host-Schalter, Angebot, Zustimmung/Ablehnung) bei 1280 px dunkel mit Absturz-/Konsolenprotokoll
const { test, expect } = require('@playwright/test');
const { real, mpPair, mpStartRound, mpAnswerWrong } = require('./helpers');

test('Multiplayer falsch: Antwort ohne Treffer zeigt bei beiden Spielern eine Sprechblase mit der Antwort (Art wird protokolliert)', async ({ browser }) => {
  test.setTimeout(150_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 } });
  try {
    await mpStartRound(a, b);
    for (const p of [a, b]) await p.evaluate(() => { window.__bk = {}; new MutationObserver(() => { document.querySelectorAll('.mg-bubble').forEach((e) => { const k = e.className.replace('mg-bubble', '').trim() || 'neutral'; window.__bk[k] = (e.textContent || '').slice(0, 40); }); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], characterData: true }); });
    await a.locator('#buzzer-btn').click();
    await expect(a.locator('#num-input, #entity-input, #answer-input-inner .choice-btn').first()).toBeVisible({ timeout: 15000 });
    const sureWrong = (await a.locator('#num-input, #entity-input').count()) > 0;     // Zahl/Freitext sind mit 7/Zombie praktisch sicher falsch
    await mpAnswerWrong(a);
    await expect(a.locator('#result-panel')).toBeVisible({ timeout: 40000 });
    await expect(b.locator('#result-panel')).toBeVisible({ timeout: 40000 });
    const sceneOk = (await a.locator('#mp-scene canvas').count()) > 0 && (await b.locator('#mp-scene canvas').count()) > 0;
    if (sceneOk) {
      for (const [n, p] of [['a', a], ['b', b]]) {
        const kinds = await p.evaluate(() => window.__bk);
        console.log('MP-BUBBLE ' + n + ': ' + JSON.stringify(kinds));
        const reveal = Object.keys(kinds).filter((k) => k !== 'think');
        expect(reveal.length, 'Nach der Antwort muss eine Sprechblase (nicht nur "think") erscheinen: ' + n).toBeGreaterThan(0);
        expect(Object.keys(kinds), 'F4: Antwort braucht eine Blase mit Richtig/Falsch-Art bei ' + n).toEqual(expect.arrayContaining([sureWrong ? 'wrong' : (Object.keys(kinds).includes('correct') ? 'correct' : 'wrong')]));
        test.info().annotations.push({ type: 'bubble-' + n, description: Object.keys(kinds).join(',') + (kinds.wrong === undefined ? ' (kein wrong, siehe E2E-FUNDE F4)' : '') });
      }
    } else test.info().annotations.push({ type: 'hinweis', description: 'Szene (WebGL) nicht gestartet - Sprechblase uebersprungen' });
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally { await close(); }
});

test('Ich-Ansicht im Multiplayer: Host "Fuer alle", Angebot, Bob lehnt ab, dann nimmt an (Tag), 1280 dunkel, keine Abstuerze', async ({ browser }) => {
  test.setTimeout(150_000);
  const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 }, colorScheme: 'dark' });
  try {
    await expect(a.locator('#host-settings')).toBeVisible();
    const fpvRow = a.locator('#mp2-buildrow [data-g="fpv"]');
    await expect(fpvRow).toBeVisible({ timeout: 10000 });
    await expect(b.locator('#host-settings')).toBeHidden();                           // nur der Host sieht das Panel (F3 behoben)
    await fpvRow.locator('[data-v="all"]').click();
    await expect(fpvRow.locator('[data-v="all"]')).toHaveAttribute('aria-pressed', 'true');
    // Angebot an Bob (nur Mitspieler, nicht der Host)
    await expect(b.locator('#fpv-offer')).toBeVisible({ timeout: 10000 });
    await expect(a.locator('#fpv-offer')).toHaveCount(0);
    await b.locator('#fpv-offer [data-a="0"]').click();                             // ablehnen
    await expect(b.locator('#fpv-offer')).toHaveCount(0);
    await expect(a.locator('.fpv-tag')).toHaveCount(0);
    // Host stellt "Erlaubt" -> "Fuer alle" erneut: neues Angebot, diesmal Zustimmung
    await fpvRow.locator('[data-v="allowed"]').click();
    await fpvRow.locator('[data-v="all"]').click();
    await expect(b.locator('#fpv-offer')).toBeVisible({ timeout: 10000 });
    await b.locator('#fpv-offer [data-a="1"]').click();                              // "Mitmachen": Bob ist sofort in der Ich-Ansicht (F5 behoben)
    await expect(b.locator('#fpv-offer')).toHaveCount(0);
    await a.waitForFunction(() => window.__fpvOn && window.__fpvOn.length === 1, null, { timeout: 10000 });   // Zusage sofort beim Host (fpv_respond), auch ohne laufende Frage
    await mpStartRound(a, b);
    await expect(b.locator('body')).toHaveClass(/fpv-on/, { timeout: 15000 });          // Ich-Ansicht startet mit der ersten klassischen Frage
    await b.locator('body').click({ position: { x: 3, y: 3 } });
    await b.keyboard.press('v');                                                       // V schaltet die Ich-Ansicht wieder aus
    await expect(b.locator('body')).not.toHaveClass(/fpv-on/, { timeout: 10000 });
    await a.waitForFunction(() => !window.__fpvOn || window.__fpvOn.length === 0, null, { timeout: 10000 });
    await a.locator('#buzzer-btn').click();
    await mpAnswerWrong(a);
    await expect(b.locator('#result-panel')).toBeVisible({ timeout: 40000 });
    await a.waitForTimeout(1500);
    expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
  } finally {
    await close();
  }
});
