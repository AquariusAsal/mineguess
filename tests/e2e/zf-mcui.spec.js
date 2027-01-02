// Neue Minecraft-Oberflaeche (ab sw v487): Titelseite, Moduswahl, Pausenmenue, Raum erstellen/beitreten (Passwort), Rauswurf, Changelogs, 404, keine alte UI.
// Diese Tests laufen OHNE mg_dev_menu (echte Oberflaeche).
const { test, expect } = require('@playwright/test');
const { watch, real, prep } = require('./helpers');

const OLD = ['#mode-screen', '#join-screen', '.mg-nav', '.mg-footer'];
const noOld = async (page) => {
  for (const sel of OLD) expect(await page.locator(sel + ':visible').count(), sel + ' darf nicht sichtbar sein').toBe(0);
};
test.beforeEach(async ({ context }) => { await prep(context, { lang: 'en', devMenu: false }); });

test.describe('MC-UI Titelseite', () => {
  test('Titel, Hauptknoepfe, Splash, keine alte UI, keine Fehler @1280', async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    for (const id of ['b-sp', 'b-mp', 'b-cl', 'b-imp', 'b-pri', 'b-acc', 'b-lng', 'b-set', 'b-how', 'b-me']) await expect(page.locator('#' + id), id).toBeVisible();
    await expect(page.locator('#b-sp')).toContainText(/Singleplayer/i);
    await expect(page.locator('#b-mp')).toContainText(/Multiplayer/i);
    await expect(page.locator('#b-cl')).toContainText(/Changelog/i);
    await expect(page.locator('#mcui')).toContainText(/fan made Minecraft Quiz/i);
    await noOld(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    expect(real(errors)).toEqual([]);
  });
  test('Titelseite auf dem Handy: kein Overflow, Knoepfe >= 44 px @390', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('#b-sp')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    for (const id of ['b-sp', 'b-mp', 'b-cl', 'b-set']) expect((await page.locator('#' + id).boundingBox()).height, id).toBeGreaterThanOrEqual(43);
  });
  test('Navigation: jeder Knopf oeffnet seinen Bildschirm, Esc/Back kehrt zurueck', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    for (const [btn, scr] of [['b-sp', 'sp'], ['b-mp', 'mp'], ['b-cl', 'cl'], ['b-imp', 'imp'], ['b-pri', 'pri'], ['b-acc', 'acc'], ['b-set', 'set'], ['b-how', 'how'], ['b-lng', 'lng']]) {
      await page.locator('#' + btn).click();
      await expect(page.locator('#scr-' + scr), scr).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('#b-sp'), 'zurueck von ' + scr).toBeVisible();
    }
  });
  test('Speicherhinweis erscheint, Necessary Only merkt sich die Wahl', async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.removeItem('mg_consent'); } catch (e) {} });
    await page.context().clearCookies();
    await page.goto('/');
    const dlg = page.locator('.mc-modal');
    await expect(dlg).toBeVisible({ timeout: 8000 });
    await expect(dlg).toContainText(/Storage Notice/);
    await dlg.getByText('Necessary Only').click();
    await expect(dlg).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('mg_consent'))).toBe('necessary');
  });
});

test.describe('MC-UI Singleplayer und Spiel', () => {
  test('Moduswahl: Suche, Doppelklick startet Endless, Fragetext sichtbar, Pausenmenue per Esc und Knopf', async ({ page }) => {
    const errors = watch(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.locator('#b-sp').click();
    await expect(page.locator('#scr-sp')).toBeVisible();
    await page.locator('#sp-q').fill('zzzz');
    await expect(page.locator('#scr-sp')).toContainText(/No game mode found/i);
    await page.locator('#sp-q').fill('hard');
    await expect(page.locator('#sp-o-hardcore')).toBeVisible();
    await page.locator('#sp-q').fill('');
    await page.locator('#sp-o-endless').dblclick();
    await page.getByText('Play All Topics').click();                     // Endless fragt zuerst nach den Themen
    await page.waitForURL(/mode=endless/, { timeout: 15000 });
    await expect(page.locator('#question-text')).toBeVisible({ timeout: 20000 });
    await noOld(page);
    await expect(page.locator('#mcg-pause')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.mcg-pause, #mcg-pausemenu, .mc-screen:visible').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('#mcg-pause').click();
    await expect(page.locator('.mc-screen:visible, .mcg-pause:visible').first()).toBeVisible();
    expect(real(errors)).toEqual([]);
  });
  test('/play?mode=X startet jeden Modus direkt', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const m of ['endless', 'blitz', 'hardcore', 'daily']) {
      await page.goto('/play?mode=' + m);
      await expect(page.locator('#question-text'), m).toBeVisible({ timeout: 20000 });
      expect(page.url(), m).toMatch(new RegExp('mode=' + m));
    }
  });
  test('/play ohne Auftrag leitet auf die Titelseite (#sp)', async ({ page }) => {
    await page.goto('/play');
    await page.waitForURL(/#sp/, { timeout: 10000 });
    await expect(page.locator('#scr-sp')).toBeVisible();
  });
});

test.describe('MC-UI Changelogs und 404', () => {
  test('Changelogs: Liste aus /api/news, Detail mit Bild, Zurueck', async ({ page, request }) => {
    const news = await (await request.get('/api/news')).json();
    const list = Array.isArray(news) ? news : (news.items || news.news || []);
    expect(list.length).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.locator('#b-cl').click();
    await expect(page.locator('#scr-cl .mc-card').first()).toBeVisible();
    expect(await page.locator('#scr-cl .mc-card').count()).toBeGreaterThanOrEqual(Math.min(list.length, 5));
    await expect(page.locator('#scr-cl .mc-card .pic img').first()).toBeVisible();     // Bild in der Liste
    await page.locator('#scr-cl .mc-card').first().click();
    await expect(page.locator('#scr-cld')).toBeVisible();
    await expect(page.locator('#scr-cld img').first()).toBeVisible();              // Bild im Detail
    await page.locator('#cd-back').click();
    await expect(page.locator('#scr-cl')).toBeVisible();
  });
  test('404-Seite: Status 404 und lesbare Seite', async ({ page }) => {
    const r = await page.goto('/gibt-es-nicht-xyz');
    expect(r.status()).toBe(404);
    expect((await page.locator('body').innerText()).length).toBeGreaterThan(10);
  });
});

test.describe('MC-UI Multiplayer: Raum erstellen, beitreten, Rauswurf', () => {
  async function toMp(p) { await p.setViewportSize({ width: 1280, height: 800 }); await p.goto('/'); await p.locator('#b-mp').click(); await expect(p.locator('#scr-mp')).toBeVisible(); }
  async function createRoom(p, { pw = '', name = 'E2E Raum' } = {}) {
    await toMp(p);
    await p.locator('#mp-create').click();
    await expect(p.locator('#scr-cr')).toBeVisible();
    await p.locator('#scr-cr').getByText('More', { exact: true }).first().click();
    await p.locator('#scr-cr input').first().fill(name);
    if (pw) {
      await p.locator('#scr-cr .mc-opts button').filter({ hasText: /Visibility/ }).first().click();
      await p.locator('#scr-cr input[type=password], #scr-cr input[placeholder*=assword]').first().fill(pw);
    }
    await p.locator('#cr-create').click();
    await p.waitForURL(/multiplayer\.html|\/room/, { timeout: 15000 });
    await p.locator('#lobby-code').waitFor({ timeout: 20000 });
    return (await p.locator('#lobby-code').innerText()).trim();
  }
  test('Raum mit Passwort: falscher Code, falsches Passwort mit Meldung, richtiges Passwort, Rauswurf mit Meldung', async ({ browser }) => {
    test.setTimeout(150000);
    const mk = async () => { const c = await browser.newContext({ serviceWorkers: 'block' }); await prep(c, { lang: 'en', devMenu: false }); return c; };
    const ca = await mk(), cb = await mk();
    const a = await ca.newPage(), b = await cb.newPage();
    const errA = watch(a);
    const code = await createRoom(a, { pw: 'pw1' });
    expect(code.length).toBeGreaterThan(2);
    // B: Direct Connection
    await toMp(b);
    await b.locator('#mp-direct').click();
    await b.locator('#dc-code').fill('zzznope99');
    await b.locator('#dc-join').click();
    await expect(b.locator('#dc-err')).toContainText(/not found/i);
    await b.locator('#dc-code').fill(code);
    await b.locator('#dc-join').click();
    await expect(b.locator('#dc-pw')).toBeVisible();
    await expect(b.locator('#dc-err')).toContainText(/password/i);
    await b.locator('#dc-pw').fill('falsch');
    await b.locator('#dc-join').click();
    // falsches Passwort: Meldung sichtbar (auf der Titelseite oder im Direct-Connection-Bildschirm), NICHT in der Lobby
    await expect(b.locator('#dc-err, .mc-modal').filter({ hasText: /password/i }).first()).toBeVisible({ timeout: 10000 });
    expect(await b.locator('#lobby-code').isVisible().catch(() => false)).toBe(false);
    if (await b.locator('.mc-modal').count()) await b.locator('.mc-modal button').first().click();
    await b.locator('#dc-pw').fill('pw1').catch(async () => { await toMp(b); await b.locator('#mp-direct').click(); await b.locator('#dc-code').fill(code); await b.locator('#dc-join').click(); await b.locator('#dc-pw').fill('pw1'); });
    await b.locator('#dc-join').click();
    await b.waitForURL(/multiplayer\.html|\/room/, { timeout: 15000 });
    await b.locator('#btn-ready').waitFor({ timeout: 20000 });
    await expect(a.locator('#lobby-count')).toContainText('2', { timeout: 10000 });
    await noOld(a);
    // Rauswurf: Host entfernt B, B landet mit Meldung auf der Titelseite
    await a.locator('.kick-btn').filter({ hasText: /Entfernen|Remove|Kick/i }).first().click();
    await b.waitForURL(/#mp|\/$|index/, { timeout: 15000 });
    await expect(b.locator('.mc-modal')).toBeVisible({ timeout: 10000 });
    await expect(b.locator('.mc-modal')).toContainText(/remov|kick|host|Disconnected/i);
    expect(real(errA)).toEqual([]);
    await ca.close(); await cb.close();
  });
  test('Einladungslink /multiplayer.html?room=CODE landet auf Direct Connection', async ({ page }) => {
    await page.goto('/multiplayer.html?room=abc123');
    await page.waitForURL(/#/, { timeout: 10000 });
    await expect(page.locator('#dc-code')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#dc-code')).toHaveValue(/abc123/i);
  });
});
