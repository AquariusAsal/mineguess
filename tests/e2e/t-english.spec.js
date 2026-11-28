// (t) Englisch: Solo (Menue, Frage, Ergebnis) und Multiplayer (Beitritt, Lobby, Runde) ohne deutsche Reste im sichtbaren Text
const { test, expect } = require('@playwright/test');
const { watch, real, prep, startChallenge, waitNewQ, solveQ, resultShown, mpGroup, mpStartRound, openMenu } = require('./helpers');

const ALLOW = /Impressum|Datenschutz|Mojang|Cuma Asal|Aquarius|\w+s Raum/;           // rechtliche Seitennamen bleiben deutsch; Standard-Raumname "<Name>s Raum" ist ein bekannter Rest (E2E-FUNDE F9)
/** Sichtbare Textzeilen mit deutschen Resten (Umlaute/ss oder typische Funktionswoerter). */
async function germanLeft(page) {
  return page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const re = /[äöüÄÖÜß]|\b(der|die|das|und|nicht|ist|ein|eine|mit|für|wähle|wähl|spieler|raum|runde|frage|antwort|bereit|zurück|schließen|einstellungen|abbrechen|weiter|richtig|falsch)\b/i;
    while (walker.nextNode()) {
      const n = walker.currentNode, t = (n.nodeValue || '').trim(); if (t.length < 2) continue;
      const el = n.parentElement; if (!el || el.closest('script,style,noscript,[lang="de"],.sr-only')) continue;
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (re.test(t)) out.push(t.slice(0, 80));
    }
    return [...new Set(out)];
  });
}
const clean = (l) => l.filter((t) => !ALLOW.test(t));

test('Englisch Solo: Menue, Herausforderungs-Frage und Ergebnis ohne deutsche Reste', async ({ page, context }) => {
  test.setTimeout(120_000);
  await prep(context, { lang: 'en' });
  const errors = watch(page);
  await page.goto('/game.html');
  await openMenu(page);
  const menu = clean(await germanLeft(page));
  console.log('DE-REST menu: ' + JSON.stringify(menu));
  await page.goto('/game.html?c=3-e2e00001');
  const guest = page.locator('#btn-guest-play'); await guest.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {}); if (await guest.isVisible().catch(() => false)) await guest.click();
  await expect(page.locator('#ch-bar')).toBeVisible({ timeout: 25000 });
  const n = await waitNewQ(page, '');
  const quiz = clean(await germanLeft(page));
  console.log('DE-REST frage: ' + JSON.stringify(quiz));
  await solveQ(page, n.q);
  await resultShown(page);
  const res = clean(await germanLeft(page));
  console.log('DE-REST ergebnis: ' + JSON.stringify(res));
  expect.soft(menu, 'Menue').toEqual([]); expect.soft(quiz, 'Frage').toEqual([]); expect.soft(res, 'Ergebnis').toEqual([]);
  expect(real(errors)).toEqual([]);
});

test('Englisch Multiplayer: Beitritt, Lobby, Runde ohne deutsche Reste', async ({ browser }) => {
  test.setTimeout(170_000);
  const g = await mpGroup(browser, 2, { lang: 'en', viewport: { width: 1280, height: 720 } });
  const [a, b] = g.pages;
  try {
    const lobby = clean([...(await germanLeft(a)), ...(await germanLeft(b))]);
    console.log('DE-REST lobby: ' + JSON.stringify(lobby));
    await mpStartRound(a, b);
    const round = clean([...(await germanLeft(a)), ...(await germanLeft(b))]);
    console.log('DE-REST runde: ' + JSON.stringify(round));
    expect.soft(lobby, 'Lobby').toEqual([]); expect.soft(round, 'Runde').toEqual([]);
    g.errs.forEach((e) => expect(real(e)).toEqual([]));
  } finally { await g.close(); }
});
