const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'mg-badges.js'), 'utf8');
function load(seed) {
  const mem = new Map(Object.entries(seed || {}));
  const win = { localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } };
  vm.runInNewContext(SRC, { window: win, console, setTimeout });
  return { B: win.MGBadges, mem };
}
const OLD = {
  mg_badges: '["first_correct","rank_diamond"]', mg_badge_dates: '{"first_correct":"2026-01-01"}',
  mg_cat_stats: '{"Mobs":{"c":500,"t":900},"Crafting":{"c":300,"t":400}}', mg_stats: '{"streak":9,"best":40,"played":2000}',
  mg_bstats: '{"streak":30,"bestStreak":30,"hardCorrect":50,"perfectRuns":3,"mpGameWins":9,"totems":4,"bestRankUpStreak":5}',
  mg_blitz_games: '50', mg_blitz_best: '20000', mg_hc_best: '40', mg_hl_best: '40', mg_ranked: '{"mmr":3500,"peak":3600,"games":80}',
};
const ids = (list) => Array.from(list, (a) => a.id);   // Arrays aus der VM in eigene umwandeln

test('Alte Statistiken schalten nichts frei, Statistiken bleiben erhalten', () => {
  const { B, mem } = load(OLD);
  assert.deepStrictEqual(ids(B.check()), []);
  assert.strictEqual(B.earned().size, 0);
  assert.strictEqual(mem.has('mg_badges'), false);
  for (const k of ['mg_stats', 'mg_cat_stats', 'mg_ranked', 'mg_blitz_best', 'mg_hc_best', 'mg_hl_best']) assert.strictEqual(mem.get(k), OLD[k]);
  assert.strictEqual(B.summary().peakMmr, 3600);
  assert.ok(B.album().every((a) => !a.unlocked && a.progress.value === 0));
});

test('Nach der Umstellung zaehlt nur Neues, auch Serien', () => {
  const { B, mem } = load(OLD);
  const first = ids(B.record('answer', { correct: true, rating: 1500, category: 'Mobs' }));
  assert.deepStrictEqual(first, ['first_correct']);
  for (let i = 0; i < 3; i++) B.record('answer', { correct: true, category: 'Mobs' });
  assert.deepStrictEqual(ids(B.record('answer', { correct: true, category: 'Mobs' })), ['streak_5']);
  assert.strictEqual(JSON.parse(mem.get('mg_bstats')).bestStreak, 35);   // Spielstatistik laeuft unabhaengig weiter
  assert.deepStrictEqual(ids(B.record('blitz', { score: 100 })), ['blitz_rookie']);
});

test('Rang-Advancements nur beim Aufsteigen ueber die Grenze', () => {
  const { B } = load(OLD);
  assert.deepStrictEqual(ids(B.record('rank', { before: 3500, after: 3520, promoted: false })), []);
  assert.deepStrictEqual(ids(B.record('rank', { before: 1990, after: 2010, promoted: true })), ['rank_gold']);
});

test('Daily-Serie zaehlt nur Tage seit der Umstellung', () => {
  const day = new Date(); day.setDate(day.getDate() - 1);
  const k = 'mg_daily_' + day.getFullYear() + '-' + (day.getMonth() + 1) + '-' + day.getDate();
  const { B } = load({ [k]: '{"done":true}' });
  B.record('daily');
  assert.strictEqual(B.progress('daily_3').value, 1);
});

test('Stufen der Meldungen und der seltenen Antworten', () => {
  const A = require('../mg-adv.js');
  assert.strictEqual(A.level(4, null), 'rare');
  assert.strictEqual(A.level(3, null), null);
  assert.strictEqual(A.level(4, 80), 'rare');
  assert.strictEqual(A.level(2, 26), null);
  assert.strictEqual(A.level(2, 25), 'epic');
  assert.strictEqual(A.level(4, 11), 'epic');
  assert.strictEqual(A.level(1, 10), 'mythic');
  const { B } = load();
  const frames = new Set(B.list.map((a) => a.frame));
  assert.deepStrictEqual([...frames].sort(), ['challenge', 'goal', 'task']);
});

test('Server: alte Abzeichen, Vitrine und dadurch freigeschaltete Kosmetik werden nicht mehr gezeigt', async () => {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-adv-'));
  const { startServer, post } = require('./helpers.js');
  let S = await startServer({ DATA_DIR: dir, PROFILE_CREATE_BURST: '200', PROFILE_RATE_FACTOR: '30' });
  try {
    const tk = (await post(S.url + '/api/ranked/start', { gid: 'adv_' + Date.now() + 'abcdef', name: 'T' })).body.token;
    const made = await post(S.url + '/api/profile/create', { token: tk, name: 'adv_alt', age14: true });
    const pt = made.body.pt;
    const call = async (p, body) => (await fetch(S.url + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pt }, body: body ? JSON.stringify(body) : undefined })).json();
    // Zwischengespeicherte alte Seite: Liste ohne advV wird ignoriert
    let r = await call('/api/profile/update', { badges: ['craft_master'] });
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(r.me.badges, []);
    r = await call('/api/profile/update', { badges: ['craft_master'], advV: 2 });
    assert.deepStrictEqual(r.me.badges.map((b) => b.id), ['craft_master']);

    // Stand von vor der Umstellung nachstellen und Server neu starten
    const file = path.join(dir, 'profiles.json');
    for (let i = 0; i < 60 && !(fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('craft_master')); i++) await new Promise((res) => setTimeout(res, 100));
    await new Promise((res) => { S.child.once('exit', res); S.stop(); });
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const me = Object.values(data)[0];
    delete me.adv; me.badges = [{ id: 'craft_master', date: '2026-02-01' }]; me.showcase = ['craft_master']; me.title = 'baumeister'; me.banner = 'taiga';
    fs.writeFileSync(file, JSON.stringify(data));
    S = await startServer({ DATA_DIR: dir, PROFILE_CREATE_BURST: '200', PROFILE_RATE_FACTOR: '30' });
    r = await call('/api/profile/me');
    assert.deepStrictEqual(r.me.badges, []);
    assert.deepStrictEqual(r.me.showcase || [], []);
    assert.strictEqual(r.me.title, '');
    assert.strictEqual(r.me.banner, 'taiga');   // ohne Abzeichen waehlbare Auswahl bleibt
  } finally { S.stop(); }
});

test('Titelbildschirm: erster Klick und geheimes Advancement (bis dahin verborgen)', () => {
  const { B } = load();
  const secret = () => B.album().find((a) => a.id === 'meadow_watcher');
  assert.strictEqual(secret().name, '???');
  assert.deepStrictEqual(ids(B.record('meadow', { hero: false })), ['meadow_alive']);
  assert.deepStrictEqual(ids(B.record('meadow', { hero: false })), []);
  assert.strictEqual(secret().unlocked, false);
  assert.deepStrictEqual(ids(B.record('meadow', { hero: true })), ['meadow_watcher']);
  assert.notStrictEqual(secret().name, '???');
  assert.ok(B.list.length <= 40);   // Obergrenze des Servers (BADGE_MAX)
});
