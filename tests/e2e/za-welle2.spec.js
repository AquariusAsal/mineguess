// Welle 2: QR-Code, Streamer-Ansicht, Ping, Zuschauen, spaeter einsteigen.
const { test, expect } = require('@playwright/test');
const h = require('./helpers.js');

async function client(browser, name, width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
  await h.prep(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await h.mpEnter(page, name);
  return { context, page, errors };
}

test('Welle 2: Raum-Werkzeuge, Zuschauen und spaeter einsteigen', async ({ browser }) => {
  test.setTimeout(150000);
  const a = await client(browser, 'Anna'), b = await client(browser, 'Bert', 390);
  await a.page.click('#tab-create button.btn-primary');
  await expect(a.page.locator('#lobby-screen')).toBeVisible();
  const code = (await a.page.locator('#lobby-code').textContent()).trim();

  // QR und Ping
  await a.page.click('#mg-qr-btn');
  await expect(a.page.locator('#mg-qr')).toBeVisible();
  await expect(a.page.locator('#mg-ping')).toHaveText(/Ping \d+ ms/, { timeout: 20000 });

  // zweiter Spieler
  const join = async (c) => { await c.page.click('#tabbtn-private'); await c.page.fill('#input-room-code', code); await c.page.click('button[onclick="joinPrivateRoom()"]'); };
  await join(b);
  await expect(b.page.locator('#lobby-screen')).toBeVisible();

  // Streamer-Ansicht: Code und QR weg, Namen ersetzt, danach wieder da
  await a.page.click('#mg-streamer-btn');
  await expect(a.page.locator('#lobby-code')).toBeHidden();
  await expect(a.page.locator('#mg-qr')).toBeHidden();
  await a.page.check('#mg-streamer-names');
  await expect(a.page.locator('#lobby-players')).not.toContainText('Bert');
  await expect(a.page.locator('#lobby-players')).toContainText('•••');
  await a.page.uncheck('#mg-streamer-names');
  await expect(a.page.locator('#lobby-players')).toContainText('Bert');
  await a.page.click('#mg-streamer-btn');
  await expect(a.page.locator('#lobby-code')).toBeVisible();

  // Spiel starten
  await a.page.click('#btn-ready');
  await b.page.click('#btn-ready');
  await expect(a.page.locator('#game-screen')).toBeVisible({ timeout: 20000 });

  // Zuschauen: keine Bedienung, sieht die Frage
  const z = await client(browser, 'Zora', 390);
  await z.page.click('#tabbtn-private');
  await z.page.fill('#input-room-code', code);
  await z.page.click('#mg-spec-join');
  await expect(z.page.locator('#mg-roominfo')).toContainText('Du schaust nur zu');
  await expect(z.page.locator('#game-screen')).toBeVisible({ timeout: 20000 });
  await expect(z.page.locator('#question-text')).not.toHaveText(/Warte auf Frage/);
  await expect(z.page.locator('#buzzer-area')).toBeHidden();

  // spaeter einsteigen: wartet bis zur naechsten Frage
  const c = await client(browser, 'Cleo');
  await join(c);
  await expect(c.page.locator('#mg-roominfo')).toContainText('ab der nächsten Frage', { timeout: 15000 });
  await expect(c.page.locator('#buzzer-area')).toBeHidden();

  // Ankuendigung: fester Text zum Code (der Server-Teil ist in den Unit-Tests)
  await z.page.evaluate(() => socket.listeners('server_notice').forEach((f) => f({ code: 'restart_5' })));
  await expect(z.page.locator('#mg-notice')).toContainText('in etwa 5 Minuten');

  await z.page.click('#mg-spec-leave');
  await expect(z.page.locator('#join-screen')).toBeVisible();

  for (const x of [a, b, z, c]) { expect(x.errors).toEqual([]); }
  expect(await b.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const x of [a, b, z, c]) await x.context.close();
});
