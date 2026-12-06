// (y) Ich-Ansicht (POV) Solo: Wechsel per V/Knopf, Karte im Viewport, Optionen/Antwortfeld lesbar (Kontrast), Umsehen, Rueckwechsel. Funde -> E2E-FUNDE.md
const { test, expect } = require('@playwright/test');
const { watch, real, prep, startChallenge, waitNewQ } = require('./helpers');

/** Kontrast (WCAG) von Text gegen den ersten nicht transparenten Hintergrund. */
const contrastJs = () => {
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const rgba = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m.length > 3 ? m[3] : 1 }; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const x = rgba(getComputedStyle(e).backgroundColor); if (x.a > 0.6) return x.c; } return [255, 255, 255]; };
  const sel = '.fpv-map .choice-btn, .fpv-map #answer-input, .fpv-map #question-text, .fpv-map button, .fpv-map label';
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') return;
    const fg = rgba(cs.color).c, bg = bgOf(el), l1 = lum(fg), l2 = lum(bg), cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    out.push({ t: (el.innerText || el.placeholder || el.id || '').trim().slice(0, 28), cr: Math.round(cr * 10) / 10, fs: cs.fontSize, off: r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1 });
  });
  return out;
};

for (const cfg of [{ n: '1280 dunkel', w: 1280, h: 720, s: 'dark' }, { n: '1280 hell', w: 1280, h: 720, s: 'light' }, { n: '390 hell', w: 390, h: 844, s: 'light', m: true }, { n: '390 dunkel', w: 390, h: 844, s: 'dark', m: true }]) {
  test(`Ich-Ansicht Solo (${cfg.n}): Wechsel, Lesbarkeit der Karte, Umsehen, Zurueck`, async ({ browser }) => {
    test.setTimeout(150_000);
    const context = await browser.newContext({ viewport: { width: cfg.w, height: cfg.h }, colorScheme: cfg.s, hasTouch: !!cfg.m, isMobile: !!cfg.m, serviceWorkers: 'block' });
    await prep(context); const page = await context.newPage(); const errors = watch(page);
    try {
      await startChallenge(page, '3-e2e00001');
      const q = await waitNewQ(page, '');
      await page.waitForTimeout(1500);
      const btn = page.locator('.fpv-btn');
      console.log('POV ' + cfg.n + ' knopf sichtbar: ' + (await btn.isVisible().catch(() => false)));
      const fmt = await page.evaluate(() => { try { return question && (question.fmt || question.type); } catch (e) { return '?'; } });
      console.log('POV ' + cfg.n + ' fragetyp: ' + fmt);
      if (cfg.m) await btn.click().catch(() => {}); else { await page.locator('body').click({ position: { x: 3, y: 3 } }).catch(() => {}); await page.keyboard.press('v'); }
      const alpha = page.locator('#fpv-alpha');
      if (await alpha.isVisible({ timeout: 4000 }).catch(() => false)) await alpha.locator('[data-a="1"]').click();
      const on = await page.locator('body.fpv-on').count().catch(() => 0) ? true : await page.waitForFunction(() => document.body.classList.contains('fpv-on'), null, { timeout: 8000 }).then(() => true).catch(() => false);
      console.log('POV ' + cfg.n + ' fpv-on: ' + on);
      expect.soft(on, 'Ich-Ansicht startet').toBe(true);
      await page.waitForTimeout(1800);
      await page.screenshot({ path: 'test-results/pov-' + cfg.n.replace(' ', '-') + '-an.png' });
      const m = await page.evaluate(contrastJs);
      console.log('POV ' + cfg.n + ' kontrast: ' + JSON.stringify(m));
      expect.soft(m.filter((x) => x.cr < 4.5).map((x) => x.t + ' ' + x.cr), 'Kontrast < 4.5 auf der Karte').toEqual([]);
      expect.soft(m.filter((x) => x.off).map((x) => x.t), 'Elemente der Karte ausserhalb des Fensters').toEqual([]);
      // Frage und Antwort muessen sichtbar/gross genug sein
      const qb = await page.locator('#question-text').boundingBox(); console.log('POV ' + cfg.n + ' fragebox: ' + JSON.stringify(qb));
      expect.soft(qb && qb.height > 20 && qb.y >= 0 && qb.y + qb.height <= cfg.h, 'Frage im Fenster').toBeTruthy();
      // Umsehen: Ziehen mit Maus/Touch veraendert die Blickrichtung
      const yaw0 = await page.evaluate(() => { try { return scene.fpvYaw; } catch (e) { return null; } });
      if (!cfg.m) { await page.mouse.move(cfg.w * 0.5, cfg.h * 0.2); await page.mouse.down(); await page.mouse.move(cfg.w * 0.35, cfg.h * 0.22, { steps: 8 }); await page.mouse.up(); }
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400);
      const yaw1 = await page.evaluate(() => { try { return scene.fpvYaw; } catch (e) { return null; } });
      console.log('POV ' + cfg.n + ' yaw: ' + yaw0 + ' -> ' + yaw1);
      if (yaw0 !== null) expect.soft(yaw1 !== yaw0, 'Blickrichtung aendert sich beim Umsehen').toBe(true);
      // V zurueck (Fokus aus dem Eingabefeld nehmen)
      await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      if (cfg.m) await btn.click().catch(() => {}); else await page.keyboard.press('v');
      const off = await page.waitForFunction(() => !document.body.classList.contains('fpv-on'), null, { timeout: 6000 }).then(() => true).catch(() => false);
      expect.soft(off, 'V/Knopf schaltet zurueck').toBe(true);
      // V mit Fokus im Antwortfeld (Normalansicht -> Ich-Ansicht): Taste V tippt nur den Buchstaben
      const inp = page.locator('#answer-input'); 
      if (!cfg.m && await inp.isVisible().catch(() => false)) { await inp.click(); await page.keyboard.press('v'); const on2 = await page.evaluate(() => document.body.classList.contains('fpv-on')); console.log('POV ' + cfg.n + ' V im Antwortfeld wechselt: ' + on2); }
      await page.screenshot({ path: 'test-results/pov-' + cfg.n.replace(' ', '-') + '-zurueck.png' });
      expect(real(errors)).toEqual([]);
    } finally { await context.close(); }
  });
}
