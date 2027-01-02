// (y) Startseite = Minecraft-Titelbildschirm (nur Englisch): keine deutschen Texte, kein waagerechtes Scrollen, alle Bildschirme der Oberflaeche oeffnen ohne Konsolenfehler
const { test, expect } = require('@playwright/test');
const { prep } = require('./helpers');

const SCREENS = ['sp', 'mp', 'cl', 'set', 'set-snd', 'set-acc', 'set-fpv', 'set-emo', 'set-priv', 'cred', 'how', 'me', 'lng', 'cr', 'dc', 'imp', 'pri', 'acc'];
for (const lang of ['de', 'en', 'tr']) for (const w of [390, 1900]) {
  test('Startseite (Minecraft-Oberflaeche) bei gespeicherter Sprache ' + lang.toUpperCase() + ' und ' + w + ' px', async ({ page, context }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: 900 });
    await prep(context, { lang });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|socket\.io|WebSocket|favicon/i.test(m.text())) errors.push(m.text()); });
    await page.goto('/index.html');
    await page.waitForTimeout(2500);
    const r = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      texts: [...document.querySelectorAll('#scr-title button, #scr-title .mc-edition, #scr-title .mc-splash, #scr-title .mc-legal')].map((e) => e.textContent.trim()).filter(Boolean),
      lang: document.documentElement.lang,
    }));
    expect(r.over).toBeLessThanOrEqual(2);
    expect(r.lang).toBe('en');
    const joined = r.texts.join(' | ');
    expect(joined).toMatch(/Singleplayer/); expect(joined).toMatch(/How well do you know Minecraft\?/); expect(joined).toMatch(/A fan made Minecraft Quiz/);
    expect(joined).not.toMatch(/\b(und|nicht|oder|f\u00fcr|Einzelspieler|Mehrspieler)\b/);
    for (const s of SCREENS) {
      await page.evaluate((n) => MCUI.show(n, true), s);
      await page.waitForTimeout(250);
      const vis = await page.evaluate(() => { const e = document.querySelector('.mc-screen:not([hidden])'); return e ? e.id : ''; });
      expect(vis, 'Bildschirm ' + s).toBe('scr-' + s);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'waagerechtes Scrollen in ' + s).toBeLessThanOrEqual(2);
    }
    await page.screenshot({ path: 'test-results/index-' + lang + '-' + w + '.png' });
    expect(errors).toEqual([]);
  });
}
