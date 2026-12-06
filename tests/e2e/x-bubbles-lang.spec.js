// (x) Multiplayer-Sprechblasen in EN und TR: keine deutschen Blasentexte ("Die Antwort ist ...", "Zeit abgelaufen", "Keine Antwort", "hat geantwortet", "Totem eingesetzt")
const { test, expect } = require('@playwright/test');
const { real, mpPair, mpStartRound, mpAnswerWrong } = require('./helpers');

const DE_BUBBLE = /Die Antwort ist|Zeit abgelaufen|Keine Antwort|hat geantwortet|Totem eingesetzt|Richtig\.|Falsch\./;

for (const lang of ['en', 'tr']) {
  test('Multiplayer-Sprechblasen auf ' + lang.toUpperCase() + ': kein deutscher Blasentext', async ({ browser }) => {
    test.setTimeout(150_000);
    const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 }, lang });
    try {
      await mpStartRound(a, b);
      for (const p of [a, b]) await p.evaluate(() => { window.__bt = []; new MutationObserver(() => { document.querySelectorAll('.mg-bubble').forEach((e) => { const t = (e.textContent || '').trim(); if (t && !window.__bt.includes(t)) window.__bt.push(t); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
      await a.locator('#buzzer-btn').click();
      await expect(a.locator('#num-input, #entity-input, #answer-input-inner .choice-btn').first()).toBeVisible({ timeout: 15000 });
      await mpAnswerWrong(a);
      await expect(a.locator('#result-panel')).toBeVisible({ timeout: 40000 });
      await expect(b.locator('#result-panel')).toBeVisible({ timeout: 40000 });
      for (const [n, p] of [['a', a], ['b', b]]) {
        const texts = await p.evaluate(() => window.__bt);
        console.log('BUBBLES ' + lang + ' ' + n + ': ' + JSON.stringify(texts));
        for (const t of texts) expect(t, 'deutsche Blase auf ' + lang + ' bei ' + n + ': ' + t).not.toMatch(DE_BUBBLE);
      }
      for (const [n, p] of [['a', a], ['b', b]]) {   // sichtbarer Text der Aufloesung: keine deutschen Satzreste
        const body = await p.evaluate(() => document.querySelector('#game-screen').innerText.replace(/\s+/g, ' '));
        expect(body, 'deutscher Rest im Ergebnis auf ' + lang + ' bei ' + n).not.toMatch(/hat richtig geantwortet|Abzeichen:|Keine Antwort abgegeben|Die Antwort|Richtige Antwort|Stück/);
      }
      await a.screenshot({ path: 'test-results/bubbles-' + lang + '.png' });
      expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
    } finally { await close(); }
  });
}
