// (z) Tutorial beim Erstbesuch (mg_tut_done): erscheint automatisch, Esc/Ueberspringen setzt das Flag, kein erneutes Anzeigen,
// "Wie spielt man?" oeffnet erneut, Uebungsfrage mit Autovervollstaendigung "cre" -> Creeper, danach alle Modus-Schritte mit je einem Beispiel.
// Seit Runde 55 im Design der Einstellungen: Liste links (frei waehlbar), Beispiele mit den Bauteilen des Spiels. DE/EN/TR, 390/1280 px.
const { test, expect } = require('@playwright/test');
const { watch, real, prep } = require('./helpers');

const TXT = { de: /So geht’s|So funktioniert es/, en: /How it works/i, tr: /Nasıl çalışır|Nasil calisir/i };
async function guestIn(page) {
  const g = page.locator('#btn-guest-play'); await g.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {});
  if (await g.isVisible().catch(() => false)) await g.click();
}
// "Wie spielt man?" am Handy beginnt (wie die Einstellungen) mit der Liste
async function pick(page, i) {
  const cat = page.locator('.mgs-cat[data-step="' + i + '"]');
  if (await cat.isVisible()) await cat.click();
}
async function walk(page, vp) {
  const steps = await page.evaluate(() => window.MGTutorial.steps.map((x) => ({ id: x.id, type: x.type || '', right: x.right || '' })));
  expect(steps.map((x) => x.id)).toEqual(['intro', 'endless', 'blitz', 'daily', 'joker', 'cats', 'hardcore', 'challenge', 'ranked', 'hl', 'tf', 'guess', 'build', 'mp', 'teams', 'end']);
  await pick(page, 0);
  const next = page.locator('#tu-next'), body = page.locator('.tu-body');
  for (const st of steps) {
    if (st.id === 'end') break;
    if (st.type === 'input' || st.type === 'number') { await page.locator('#tu-input').fill(st.type === 'input' ? 'creeper' : '10'); await page.locator('#tu-input').press('Enter'); }
    else if (st.type === 'choice' || st.type === 'guess') await body.locator('.choice-btn[data-opt="' + st.right + '"]').click();
    else if (st.type === 'hint') await page.locator('#tu-hint').click();
    else if (st.type === 'chips') await body.locator('.tu-chip').first().click();
    else if (st.type === 'share') await page.locator('#tu-share').click();
    else if (st.type === 'bell') await page.locator('#tu-bell').click();
    else if (st.type === 'hl') await body.locator('[data-up="1"]').click();
    else if (st.type === 'build') {
      await expect(body.locator('.cb-grid')).toBeVisible();
      await body.locator('.cb-rc[data-k="oak_planks"]').click();
      for (const [r, c] of [[0, 0], [0, 1], [1, 0], [1, 1]]) await body.locator('.cb-slot[data-r="' + r + '"][data-c="' + c + '"]').click();
      await page.locator('#cb-check').click();
    }
    if (st.type) await expect(page.locator('#tu-fb'), st.id).toHaveClass(/ok/);
    await expect(next).toBeEnabled();
    const b = await next.boundingBox();
    expect.soft(b && b.y + b.height <= vp.height + 1, st.id + ': Weiter im Fenster').toBeTruthy();
    expect.soft(await body.evaluate((e) => e.scrollWidth - e.clientWidth), st.id + ': kein Querscrollen').toBeLessThanOrEqual(1);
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
        await inp.fill(''); await inp.pressSequentially('cre', { delay: 60 });
        const item = page.locator('.mg-ac-item', { hasText: /creeper/i }).first();
        await expect(item, 'Autovervollstaendigung "cre" -> Creeper').toBeVisible({ timeout: 8000 });
        await item.click();
        await expect(page.locator('#tu-fb')).toHaveClass(/ok/, { timeout: 5000 });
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
        await page.locator('#tu-skip, #tu-close').filter({ visible: true }).first().click();
        await expect(page.locator('#mg-tutorial.open')).toHaveCount(0);
        // Links frei waehlbar; die Beispiele melden nichts an den Server
        const posts = []; page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url()); });
        await page.locator('#play-how').click();
        await pick(page, 10);
        await expect(page.locator('.tu-body .tf-btn')).toHaveCount(2);
        await page.keyboard.press('Escape');
        // Kompletter Durchlauf: je Schritt das Beispiel antippen, "Weiter" bleibt sichtbar
        await page.locator('#play-how').click();
        await walk(page, vp);
        expect(posts.filter((u) => /stats|ranked|report|profile/.test(u)), 'Beispiele rein lokal').toEqual([]);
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
