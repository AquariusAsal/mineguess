// (y) Startseite in TR/EN: Hero-Blasen uebersetzt, Titel bricht nicht mitten im Wort und hat das grosse Punkt-I (TR), keine deutschen Reste ausser Markennamen
const { test, expect } = require('@playwright/test');
const { prep } = require('./helpers');

for (const lang of ['tr', 'en']) for (const w of [390, 1900]) {
  test('Startseite ' + lang.toUpperCase() + ' bei ' + w + ' px', async ({ page, context }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await prep(context, { lang, extra: { mg_i18n_debug: '1' } });
    await page.goto('/index.html');
    await page.waitForTimeout(3500);
    const r = await page.evaluate(() => {
      const h = document.querySelector('.hero h1');
      const cs = getComputedStyle(h);
      const range = document.createRange();
      // jedes Wort darf in einer Zeile stehen: scrollWidth <= clientWidth (kein Ueberlauf, kein Umbruch mitten im Wort)
      return { over: h.scrollWidth > h.clientWidth + 1, wrap: cs.overflowWrap, tt: cs.textTransform, txt: h.textContent, nav: [...document.querySelectorAll('.mg-nav-link')].map((a) => a.textContent.trim()), miss: window.__i18nDump ? window.__i18nDump() : [], title: document.title };
    });
    expect(r.over).toBe(false);
    expect(r.wrap).not.toMatch(/anywhere|break-word/);
    if (lang === 'tr') { expect(r.tt).toBe('uppercase'); expect(r.nav.join(' ')).toMatch(/Dereceli/); expect(r.nav.join(' ')).not.toMatch(/Ranked/); }
    const GERMAN = /\b(und|nicht|oder|für|spielen|Frage|Fragen|ohne Anmeldung|Glocke|Wähle|Antwort)\b/;
    const bad = r.miss.filter((m) => GERMAN.test(m) && !/^Eine Kohle|Fact of the day/.test(m) && !/NOT AN OFFICIAL/.test(m));
    expect(bad, 'deutsche Reste: ' + bad.join(' | ')).toEqual([]);
    expect(r.title).not.toMatch(/Teste dein/);
    await page.waitForTimeout(2500);
    const bubble = await page.evaluate(() => [...document.querySelectorAll('#hero-scene .mg-bubble')].map((e) => e.textContent.trim()));
    for (const t of bubble) expect(t).not.toMatch(/Die Antwort|Es sind|Das ist ein|Ich läute/);
    await page.screenshot({ path: 'test-results/index-' + lang + '-' + w + '.png' });
  });
}
