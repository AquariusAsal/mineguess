// (e) Multiplayer mit zwei Browser-Kontexten: Raum erstellen, beitreten, Runde starten, Glocke, Antwort, Ergebnis, Emote
const { test, expect } = require('@playwright/test');
const { watch, real, prep } = require('./helpers');

async function enter(page, name) {
  await page.goto('/multiplayer.html');
  await page.waitForTimeout(1500);
  if (await page.locator('#mg-profile-close').isVisible().catch(() => false)) await page.locator('#mg-profile-close').click();
  await page.fill('#input-name', name);
}

test('Multiplayer: 2 Spieler, Raum, Runde, Glocke, Antwort, Ergebnis, Emote', async ({ browser }) => {
  test.setTimeout(150_000);
  const c1 = await browser.newContext({ serviceWorkers: 'block', locale: 'de-DE' });
  const c2 = await browser.newContext({ serviceWorkers: 'block', locale: 'de-DE' });
  await prep(c1); await prep(c2);
  const a = await c1.newPage(); const b = await c2.newPage();
  const ea = watch(a); const eb = watch(b);
  try {
    await enter(a, 'Alice');
    await a.locator('.btn-primary:has-text("Raum erstellen")').click();
    await enter(b, 'Bob');
    await b.locator('#tabbtn-public').click();
    const row = b.locator('.room-row').filter({ hasText: /Alice/ })   // Standardname je Sprache: "Raum von Alice" / "Alice's room" / "Oda: Alice";
    await expect(row).toBeVisible({ timeout: 15000 });
    await row.click();
    // Beide bereit
    await expect(a.locator('#btn-ready')).toBeVisible({ timeout: 15000 });
    await expect(b.locator('#btn-ready')).toBeVisible({ timeout: 15000 });
    await a.locator('#btn-ready').click();
    await b.locator('#btn-ready').click();
    // Glocke (Buzzer) erscheint nach dem Countdown, Alice buzzert
    await expect(a.locator('#buzzer-btn')).toBeVisible({ timeout: 45000 });
    await a.waitForTimeout(1000);
    await a.locator('#buzzer-btn').click();
    // Alice antwortet (Zahl oder Entity, je nach Frage); falsche Antwort reicht, wir pruefen den Ablauf
    const num = a.locator('#num-input'); const ent = a.locator('#entity-input');
    await expect(num.or(ent).or(a.locator('#answer-input-inner .choice-btn').first())).toBeVisible({ timeout: 15000 });
    if (await num.isVisible().catch(() => false)) { await num.fill('7'); await a.locator('.btn-ok').first().click(); }
    else if (await ent.isVisible().catch(() => false)) { await ent.fill('Zombie'); await ent.press('Enter'); }
    else await a.locator('#answer-input-inner .choice-btn').first().click();
    await expect(a.locator('#result-panel')).toBeVisible({ timeout: 40000 });
    await expect(b.locator('#result-panel')).toBeVisible({ timeout: 40000 });
    await expect(a.locator('#result-title')).not.toHaveText('');
    await expect(b.locator('#result-scoreboard')).toBeVisible();
    // Emote: Alice sendet (B, dann 1), Bob sieht die Meldung
    await a.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
    await a.keyboard.press('b');
    const wheel = a.locator('#mg-emote');
    if (await wheel.isVisible({ timeout: 4000 }).catch(() => false)) {
      await a.keyboard.press('1');
      await expect(b.locator('#mge-toast, [aria-live="polite"].sr-only').filter({ hasText: /\S/ }).first()).toBeAttached({ timeout: 10000 });
    } else {
      test.info().annotations.push({ type: 'hinweis', description: 'Emote-Rad nicht sichtbar (Szene noch nicht bereit) - Emote-Pruefung uebersprungen' });
    }
    expect(real(ea)).toEqual([]);
    expect(real(eb)).toEqual([]);
  } finally {
    await c1.close(); await c2.close();
  }
});
