// (w2) Gezielte Pruefung der Funde T1-T3: Platzhalter/aria-label/Meldedialog in EN und TR ohne deutsche Reste
const { test, expect } = require('@playwright/test');
const { watch, real, prep, startChallenge, waitNewQ } = require('./helpers');

for (const lang of ['en', 'tr']) {
  test(`T1-T3 ${lang.toUpperCase()}: Meldedialog-Platzhalter, Untertitel, aria-label der Antworten uebersetzt`, async ({ page, context }) => {
    test.setTimeout(100_000);
    await prep(context, { lang });
    const errors = watch(page);
    await startChallenge(page, '3-e2e00001');
    await waitNewQ(page, '');
    const ph1 = await page.locator('#report-text').getAttribute('placeholder').catch(() => null);
    const aria = await page.evaluate(() => [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).filter((t) => /w[aä]hlen|waehlen/i.test(t)));
    await page.locator('#report-btn').click();
    await expect(page.locator('#mgr-title')).toBeVisible({ timeout: 8000 });
    const ph2 = await page.locator('#mgr-text').getAttribute('placeholder');
    const sub = await page.locator('#mgr-sub').innerText();
    console.log('T123 ' + lang + ': ' + JSON.stringify({ ph1, ph2, sub, aria }));
    const DE = /Was stimmt|Was ist passiert|Frage \d|w[aä]hlen|waehlen|Wahr oder Mythos|Zahl|Aufgabe/;
    expect.soft(ph1 || '', 'T1 #report-text placeholder').not.toMatch(DE);
    expect.soft(ph2 || '', 'T2 #mgr-text placeholder').not.toMatch(DE);
    expect.soft(sub, 'T2 Untertitel').not.toMatch(DE);
    expect.soft(aria.join('|'), 'T3 aria-label Antwortliste').not.toMatch(DE);
    expect(real(errors)).toEqual([]);
  });
}
