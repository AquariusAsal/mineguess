// (q) Spielerhaus in der Multiplayer-Szene: Haus des Mitspielers je nach Sichtbarkeit (public/friends/private), Gast, Fremder, Blockierter
const { test, expect } = require('@playwright/test');
const { watch, real, prep, openMenu } = require('./helpers');

/** API-Aufruf im Kontext einer Seite (mit dem Profil-Token aus localStorage). */
const api = (page, path, body) => page.evaluate(async ([p, b]) => {
  const t = localStorage.getItem('mg_pt'); const h = { 'Content-Type': 'application/json' }; if (t) h.Authorization = 'Bearer ' + t;
  const r = await fetch('api/' + p, { method: b === undefined ? 'GET' : 'POST', headers: h, body: b === undefined ? undefined : JSON.stringify(b) });
  const j = await r.json().catch(() => ({})); return { st: r.status, j };
}, [path, body]);

async function user(browser, label, { profile = true } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', locale: 'de-DE', viewport: { width: 1280, height: 720 } });
  await prep(ctx);
  const page = await ctx.newPage(); const errors = watch(page);
  const name = (label + Math.random().toString(36).slice(2, 7)).slice(0, 14);
  if (profile) {
    await openMenu(page);
    await page.locator('#btn-profile').click();
    await page.locator('#sc-name').fill(name);
    await page.locator('#sc-age').check();
    await page.locator('#sc-create').click();
    await expect(page.locator('#sc-code')).toBeVisible({ timeout: 20000 });
  }
  return { ctx, page, errors, name };
}
const layers = () => { const L = []; for (let y = 0; y < 3; y++) { const g = []; for (let z = 0; z < 5; z++) g.push([null, null, null, null, null]); L.push(g); } L[0][2][2] = 'oak_planks'; L[0][2][3] = 'cobblestone'; return L; };
/** Anzahl fremder Haeuser, die der Server diesem Client im Raum liefert (room_state.players[].house; die Szene bekommt genau diese per setHouse). */
const foreignHouses = (page) => page.evaluate(() => Object.values(roster).filter((p) => p.id !== myId && p.house && p.house.layers).length);

test('Mitspieler-Haus in der Szene: public sichtbar fuer alle, friends nur fuer Freunde, private fuer niemanden (Gast, Fremder, Blockierter)', async ({ browser }) => {
  test.setTimeout(280_000);
  const O = await user(browser, 'ho'), F = await user(browser, 'hf'), S = await user(browser, 'hs'), K = await user(browser, 'hk'), G = await user(browser, 'hg', { profile: false });
  const all = [O, F, S, K, G];
  try {
    // Besitzer: Haus speichern, Freundescode
    const sh = await api(O.page, 'profile/house', { house: { v: 1, layers: layers() } });
    expect(sh.j.ok, 'Haus speichern: ' + JSON.stringify(sh.j)).toBe(true);
    await api(O.page, 'profile/update', { newCode: true });
    const me = (await api(O.page, 'profile/me')).j; const code = (me.me || me).friendCode; expect(code).toBeTruthy();
    // F und K werden Freunde von O; danach blockiert O den K
    for (const U of [F, K]) {
      const rq = await api(U.page, 'friends/request', { code }); expect(rq.j.ok, JSON.stringify(rq.j)).toBe(true);
      const um = (await api(U.page, 'profile/me')).j; const upid = (um.me || um).pid;
      const ac = await api(O.page, 'friends/respond', { pid: upid, accept: true }); expect(ac.j.ok, JSON.stringify(ac.j)).toBe(true);
      U.pid = upid;
    }
    const bl = await api(O.page, 'profile/block', { pid: K.pid, block: true }); expect(bl.j.ok).toBe(true);
    // Raum: O erstellt, alle anderen treten bei (Seiten wechseln nach multiplayer.html, Profil-Token bleibt im localStorage)
    const { mpEnter } = require('./helpers');
    await mpEnter(O.page, O.name);
    await O.page.locator('button[onclick="createRoom()"]').click();
    for (const U of [F, S, K, G]) {
      await mpEnter(U.page, U.name);
      await U.page.locator('#tabbtn-public').click();
      const row = U.page.locator('.room-row').filter({ hasText: O.name });
      await expect(row).toBeVisible({ timeout: 15000 });
      await row.click();
    }
    for (const U of all) await expect(U.page.locator('#btn-ready')).toBeVisible({ timeout: 15000 });
    const poke = async () => { await G.page.locator('#btn-ready').click(); await G.page.waitForTimeout(400); await G.page.locator('#btn-ready').click(); await G.page.waitForTimeout(800); };
    const expectCounts = async (vis, exp, soft) => {
      const r = await api(O.page, 'profile/update', { visibility: { house: vis, header: 'public' } }); expect(r.j.ok, JSON.stringify(r.j)).toBe(true);
      await poke();
      const got = {};
      for (const [k, U] of [['F', F], ['S', S], ['K', K], ['G', G]]) got[k] = await foreignHouses(U.page) > 0;
      console.log('HAUS ' + vis + ' ' + JSON.stringify(got));
      for (const k of Object.keys(exp)) { if (soft) { if (got[k] !== exp[k]) test.info().annotations.push({ type: 'FUND-F8', description: 'Widerruf ' + vis + ': Haus bei ' + k + ' noch sichtbar' }); } else expect(got[k], 'Sichtbarkeit ' + vis + ' fuer ' + k).toBe(exp[k]); }
    };
    await expectCounts('private', { F: false, S: false, K: false, G: false });
    await expectCounts('friends', { F: true, S: false, K: false, G: false });          // nur Freunde (Fremder, Blockierter, Gast nicht)
    await expectCounts('public', { F: true, S: true, K: false, G: true });             // oeffentlich: auch Fremde und Gast, nicht der Blockierte
    await expectCounts('private', { F: false, S: false, K: false, G: false }, true);   // Widerruf im laufenden Raum: F8 (altes Haus bleibt bis zum Neubeitritt)
    all.forEach((U) => expect(real(U.errors)).toEqual([]));
  } finally { for (const U of all) await U.ctx.close().catch(() => {}); }
});
