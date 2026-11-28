// (o) Klassenraum: Lehrkraft + 2 Schueler (feste Tiernamen, kein Freitext), Start, Antwort, Ergebnis beim Lehrer
const { test, expect } = require('@playwright/test');
const { watch, real, prep, mpAnswerWrong } = require('./helpers');

test('Klassenraum: Lehrkraft erstellt, 2 Schueler treten mit festen Namen bei, Start, Antwort, Punkte beim Lehrer', async ({ browser }) => {
  test.setTimeout(200_000);
  const o = { serviceWorkers: 'block', locale: 'de-DE', viewport: { width: 1280, height: 720 } };
  const ctxs = [await browser.newContext(o), await browser.newContext(o), await browser.newContext(o)];
  const pages = [];
  for (const c of ctxs) { await prep(c); pages.push(await c.newPage()); }
  const [T, S1, S2] = pages; const errs = pages.map(watch);
  try {
    for (const p of pages) { await p.goto('/multiplayer.html'); await p.waitForTimeout(1200); if (await p.locator('#mg-profile-close').isVisible().catch(() => false)) await p.locator('#mg-profile-close').click(); }
    // Lehrkraft
    await T.locator('#mp2-class-open').click();
    await T.locator('#mp2-class button[data-a="teacher"]').click();
    await T.locator('#cl-make').click();
    await expect(T.locator('.mp2-code')).toHaveText(/^[A-Z0-9]{6}$/, { timeout: 15000 });
    const code = (await T.locator('.mp2-code').innerText()).trim();
    await expect(T.locator('#mp2-class button[data-a="start"]')).toBeDisabled();           // ohne Schueler kein Start
    // Schueler: nur feste Namen zur Auswahl (kein Namensfeld)
    const names = [];
    for (const S of [S1, S2]) {
      await S.locator('#mp2-class-open').click();
      await S.locator('#mp2-class button[data-a="student"]').click();
      await expect(S.locator('#mp2-class input')).toHaveCount(1);              // nur das Code-Feld
      await S.locator('#cl-code').fill(code);
      await S.locator('#cl-next').click();
      const chip = S.locator('#cl-names button[data-name]').first();
      await expect(chip).toBeVisible({ timeout: 10000 });
      names.push(await chip.getAttribute('data-name'));
      await chip.click();
      await S.locator('#cl-join').click();
      await expect(S.locator('#mp2-classnote')).toBeVisible({ timeout: 15000 });
      await expect(S.locator('#btn-ready')).toHaveAttribute('hidden', '');                  // kein Bereit-Knopf (sichtbar bleibt er wegen CSS: E2E-FUNDE F3)
    }
    expect(new Set(names).size).toBe(2);
    // Lehrkraft sieht beide, startet
    await expect(T.locator('#mp2-class .mp2-flist li')).toHaveCount(2, { timeout: 15000 });
    await T.locator('#mp2-class button[data-a="start"]').click();
    // Schueler: Frage erscheint, Glocke oder Eingabe; antworten
    for (const S of [S1, S2]) {
      const bz = S.locator('#buzzer-btn');
      const inp = S.locator('#num-input, #entity-input, #answer-input-inner .choice-btn').first();
      await expect(bz.or(inp)).toBeVisible({ timeout: 60000 });
    }
    await S1.waitForTimeout(800);
    if (await S1.locator('#buzzer-btn').isVisible()) await S1.locator('#buzzer-btn').click();
    await mpAnswerWrong(S1);
    // Ergebnis beim Schueler und Punkte-Liste beim Lehrer (Live-Update, siehe Notiz in CLAUDE.md)
    await expect(S1.locator('#result-panel')).toBeVisible({ timeout: 60000 });
    await expect(T.locator('#mp2-class .mp2-flist li b')).toHaveCount(2, { timeout: 20000 });     // "<n> Pkt." je Schueler
    await expect(T.locator('#mp2-class .mp2-flist')).toContainText(names[0]);
    await expect(T.locator('#mp2-class .mp2-flist')).toContainText(names[1]);
    errs.forEach((e) => expect(real(e)).toEqual([]));
  } finally { for (const c of ctxs) await c.close().catch(() => {}); }
});
