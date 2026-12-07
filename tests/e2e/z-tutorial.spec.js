// (z) Tutorial beim Erstbesuch (mg_tut_done): erscheint automatisch, Esc/Ueberspringen setzt das Flag, kein erneutes Anzeigen,
// "Wie spielt man?" oeffnet erneut, Uebungsfrage mit Autovervollstaendigung "cre" -> Creeper, danach alle Modus-Schritte mit je einem Beispiel. DE/EN/TR, 390/1280 px.
const { test, expect } = require('@playwright/test');
const { watch, real, prep } = require('./helpers');

const TXT = { de: /So funktioniert es/, en: /How it works/i, tr: /Nasıl çalışır|Nasil calisir/i };
async function guestIn(page) {
  const g = page.locator('#btn-guest-play'); await g.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {});
  if (await g.isVisible().catch(() => false)) await g.click();
}
async function walk(page, vp) {
  const steps = await page.evaluate(() => window.MGTutorial.steps.map((x) => ({ id: x.id, type: x.type || (x.choice ? 'choice' : '') })));
  expect(steps.map((x) => x.id)).toEqual(['intro', 'endless', 'blitz', 'daily', 'joker', 'cats', 'hardcore', 'challenge', 'ranked', 'hl', 'tf', 'guess', 'build', 'mp', 'teams', 'end']);
  const next = page.locator('#tu-next');
  for (const st of steps) {
    if (st.id === 'end') break;
    if (st.type) await expect(next, st.id + ': erst nach dem Beispiel').toBeDisabled();
    if (st.type === 'input') { await page.locator('#tu-input').fill('creeper'); await page.locator('#tu-input').press('Enter'); }
    else if (st.type === 'build') { for (const k of [0, 1, 3, 4]) await page.locator(`.tu-body [data-cell="${k}"]`).click(); }
    else if (st.type) await page.locator('.tu-body .tu-point').first().click();
    if (st.type) await expect(page.locator('#tu-fb'), st.id).toHaveClass(/ok/);
    await expect(next).toBeEnabled();
    const b = await next.boundingBox();
    expect.soft(b && b.y + b.height <= vp.height + 1, st.id + ': Weiter im Fenster').toBeTruthy();
    await next.click();
  }
  await expect(page.locator('#tu-play')).toBeVisible();
}
for (const lang of ['de', 'en', 'tr']) {
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    test(`Tutorial ${lang.toUpperCase()} ${vp.width}px: Erstbesuch, Esc, kein Wiederholen, "Wie spielt man?", Uebungsfrage`, async ({ browser }) => {
      test.setTimeout(120_000);
      const context = await browser.newContext({ viewport: vp, serviceWorkers: 'block', hasTouch: vp.width < 500, isMobile: vp.width < 500 });
      await prep(context, { lang, tutorial: true });           // OHNE mg_tut_done, aber mit mg_tutorial_done? -> altes Flag unterdrueckt: gezielt entfernen
      await context.addInitScript(() => { if (!sessionStorage.getItem('__e2e_tut_init')) { sessionStorage.setItem('__e2e_tut_init', '1'); localStorage.removeItem('mg_tutorial_done'); localStorage.removeItem('mg_tut_done'); } });
      const page = await context.newPage(); const errors = watch(page);
      try {
        await page.goto('/game.html'); await guestIn(page);
        const tut = page.locator('#mg-tutorial.open');
        await expect(tut).toBeVisible({ timeout: 25000 });                       // Schritt 1 automatisch
        await expect(page.locator('#tu-title')).toHaveText(TXT[lang]);
        // gesamte Karte im Fenster
        const box = await page.locator('.tu-card').boundingBox();
        expect.soft(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1, 'Tutorial-Karte passt ins Fenster').toBeTruthy();
        await expect(page.locator('.tu-progress')).toHaveAttribute('aria-valuenow', '1');
        // Schritt 2: Uebungsfrage mit Autovervollstaendigung
        await page.locator('#tu-next').click();
        const inp = page.locator('#tu-input'); await expect(inp).toBeVisible();
        await expect(page.locator('#tu-next')).toBeDisabled();                   // erst nach der Antwort
        await inp.fill(''); await inp.pressSequentially('cre', { delay: 60 });
        const item = page.locator('.mg-ac-item', { hasText: /creeper/i }).first();
        await expect(item, 'Autovervollstaendigung "cre" -> Creeper').toBeVisible({ timeout: 8000 });
        await item.click();
        await expect(page.locator('#tu-fb')).toHaveClass(/ok/, { timeout: 5000 });
        await expect(page.locator('#tu-next')).toBeEnabled();
        // Esc beendet und setzt das Flag
        await page.keyboard.press('Escape');
        await expect(tut).toBeHidden();
        expect(await page.evaluate(() => localStorage.getItem('mg_tut_done'))).toBe('1');
        // Neu laden: kein erneutes automatisches Tutorial
        await page.reload(); await guestIn(page);
        await expect(page.locator('.mode-card').first()).toBeVisible({ timeout: 15000 });
        await page.waitForTimeout(3500);
        await expect(page.locator('#mg-tutorial.open')).toHaveCount(0);
        // "Wie spielt man?" oeffnet erneut
        await page.locator('#play-how').click();
        await expect(page.locator('#mg-tutorial.open')).toBeVisible();
        await page.locator('#tu-skip').click();
        await expect(page.locator('#mg-tutorial.open')).toHaveCount(0);
        // Kompletter Durchlauf: je Schritt das Beispiel antippen, "Weiter" bleibt sichtbar
        await page.locator('#play-how').click();
        await walk(page, vp);
        await page.locator('#tu-menu').click();
        await expect(page.locator('#mg-tutorial.open')).toHaveCount(0);
        expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
        // "Sofort spielen" startet eine Frage
        await page.locator('#play-now').click();
        await expect(page.locator('#question-text')).toBeVisible({ timeout: 20000 });
        expect(real(errors)).toEqual([]);
      } finally { await context.close(); }
    });
  }
}
