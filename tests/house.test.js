const test = require('node:test');
const assert = require('node:assert');
const { startServer, post } = require('./helpers.js');

const H = (pt) => ({ Authorization: 'Bearer ' + pt });
const get = async (S, p, pt) => { const r = await fetch(S.url + p, { headers: H(pt) }); return { status: r.status, body: await r.json().catch(() => null) }; };
const send = async (S, p, pt, body) => { const r = await fetch(S.url + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H(pt)), body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
const mk = async (S, name) => { const st = await post(S.url + '/api/ranked/start', { gid: 'hs_' + name + Date.now() + 'abcdefgh', name }); const pr = await post(S.url + '/api/profile/create', { token: st.body.token, name: 'hs_' + name, age14: true }); return { pt: pr.body.pt, pid: pr.body.me.pid }; };
const grid = (fill) => [0, 1, 2].map(l => [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => (typeof fill === 'function' ? fill(l, r, c) : fill))));

test('Spielerhaus: Katalog (24 Bloecke, 8 frei), Raster 3x5x5 aus Whitelist, Freischaltung serverseitig, strenge Validierung', async () => {
  const S = await startServer({ PROFILE_RATE_FACTOR: '20' });
  try {
    const A = await mk(S, 'anna');
    const g0 = await get(S, '/api/profile/house', A.pt); assert.strictEqual(g0.body.house, null);
    assert.strictEqual(g0.body.blocks.length, 24); assert.strictEqual(g0.body.blocks.filter(b => b.free).length, 8); assert.strictEqual(g0.body.blocks.filter(b => b.unlocked).length, 8);
    assert.ok(g0.body.blocks.every(b => b.id && b.de && b.en));
    // gueltiges Haus aus freien Bloecken
    const ok = grid((l, r, c) => (l === 0 ? 'cobblestone' : (r === 0 || r === 4 || c === 0 || c === 4) ? (l === 1 && r === 4 && c === 2 ? 'oak_door' : 'oak_planks') : null));
    const r1 = await send(S, '/api/profile/house', A.pt, { house: { layers: ok } }); assert.strictEqual(r1.status, 200); assert.ok(r1.body.ok);
    assert.strictEqual((await get(S, '/api/profile/me', A.pt)).body.me.house.layers[0][0][0], 'cobblestone');
    // ungueltig: Masse, unbekannter Block, Freitext, falsche Typen, Zusatzfelder, gesperrter Block
    const bad = [
      { house: { layers: grid(null).slice(0, 2) } }, { house: { layers: grid(null).map(l => l.slice(0, 4)) } }, { house: { layers: grid(null).map(l => l.map(r => r.slice(0, 4))) } },
      { house: { layers: grid('bedrock') } }, { house: { layers: grid('<script>') } }, { house: { layers: grid(5) } }, { house: { layers: grid('') } }, { house: 'haus' }, { house: [] }, { house: { layers: 'x' } },
      { house: { layers: ok, name: 'Villa' } }, { house: { layers: ok }, text: 'hallo' }, { nichts: 1 }, {},
    ];
    for (const b of bad) { const r = await send(S, '/api/profile/house', A.pt, b); assert.strictEqual(r.status, 400, JSON.stringify(b).slice(0, 80)); }
    const locked = await send(S, '/api/profile/house', A.pt, { house: { layers: grid((l, r, c) => (l === 0 && r === 0 && c === 0 ? 'glowstone' : null)) } });
    assert.strictEqual(locked.status, 400); assert.strictEqual(locked.body.error, 'house_gesperrt');
    assert.strictEqual((await get(S, '/api/profile/me', A.pt)).body.me.house.layers[1][4][2], 'oak_door', 'Haus unveraendert nach Fehlversuchen');
    // Freischaltung ueber Statistik (answered >= 50 -> Birkenholz), danach erlaubt
    const birch = { house: { layers: grid((l, r, c) => (l === 0 && r === 0 && c === 0 ? 'birch_planks' : null)) } };
    assert.strictEqual((await send(S, '/api/profile/house', A.pt, birch)).status, 400);
    const up = await send(S, '/api/profile/update', A.pt, { stats: { answered: 60, correct: 30, bestStreak: 4 } }); assert.strictEqual(up.status, 200, JSON.stringify(up.body));
    assert.strictEqual((await send(S, '/api/profile/house', A.pt, birch)).status, 200);
    assert.strictEqual((await get(S, '/api/profile/house', A.pt)).body.blocks.find(b => b.id === 'birch_planks').unlocked, true);
    // ohne Anmeldung nichts
    assert.strictEqual((await send(S, '/api/profile/house', 'x'.repeat(30), birch)).status, 401);
    // leeres Haus erlaubt, null loescht
    assert.strictEqual((await send(S, '/api/profile/house', A.pt, { house: { layers: grid(null) } })).status, 200);
    assert.strictEqual((await send(S, '/api/profile/house', A.pt, { house: null })).body.house, null);
  } finally { S.stop(); }
});

test('Spielerhaus: Sichtbarkeit (Standard privat, eigener Bereich "house"), Block-Regeln, Export, Konto loeschen', async () => {
  const S = await startServer({ PROFILE_RATE_FACTOR: '20' });
  try {
    const A = await mk(S, 'anna2'), B = await mk(S, 'bert2');
    await send(S, '/api/profile/house', A.pt, { house: { layers: grid((l, r, c) => (l === 0 ? 'stone' : null)) } });
    // Standard privat: Fremde sehen nichts (Profil privat -> 404)
    assert.strictEqual((await get(S, '/api/profile/house?pid=' + A.pid, B.pt)).status, 404);
    assert.strictEqual((await get(S, '/api/profile/me', A.pt)).body.me.visibility.house, 'private');
    // Kopf oeffentlich, Haus noch privat -> Profil sichtbar, aber ohne Haus
    await send(S, '/api/profile/update', A.pt, { visibility: { header: 'public' } });
    const p1 = await get(S, '/api/profile/house?pid=' + A.pid, B.pt); assert.strictEqual(p1.status, 200); assert.strictEqual(p1.body.house, null); assert.strictEqual(p1.body.blocks, undefined);
    assert.strictEqual((await get(S, '/api/profile/view?pid=' + A.pid, B.pt)).body.profile.house, undefined);
    // Haus oeffentlich
    assert.strictEqual((await send(S, '/api/profile/update', A.pt, { visibility: { house: 'public' } })).status, 200);
    const p2 = await get(S, '/api/profile/house?pid=' + A.pid, B.pt); assert.strictEqual(p2.body.house.layers[0][2][2], 'stone');
    assert.strictEqual((await get(S, '/api/profile/view?pid=' + A.pid, B.pt)).body.profile.house.layers[0][0][0], 'stone');
    assert.strictEqual((await send(S, '/api/profile/update', A.pt, { visibility: { house: 'alle' } })).status, 400);
    // Block: Geblockte sehen nichts (wie Skin/Vitrine)
    await send(S, '/api/profile/block', A.pt, { pid: B.pid, block: true });
    assert.strictEqual((await get(S, '/api/profile/house?pid=' + A.pid, B.pt)).status, 404);
    assert.strictEqual((await get(S, '/api/profile/house?pid=' + B.pid, A.pt)).status, 404);
    // Export enthaelt das Haus
    const ex = await get(S, '/api/profile/export', A.pt); assert.strictEqual(ex.body.profile.house.layers[0][1][1], 'stone');
    // Konto loeschen entfernt das Haus (Profil ist weg)
    const del = await send(S, '/api/profile/delete', A.pt, { confirm: 'LOESCHEN' }); assert.strictEqual(del.status, 200);
    assert.strictEqual((await get(S, '/api/profile/house', A.pt)).status, 401);
    assert.strictEqual((await get(S, '/api/profile/house?pid=' + A.pid, B.pt)).status, 404);
  } finally { S.stop(); }
});

test('Spielerhaus: Rate-Limit, Groesse, housefree.json passt zum Katalog', async () => {
  const S = await startServer();
  try {
    const A = await mk(S, 'anna3');
    const ok = { house: { layers: grid('stone') } };
    let limited = 0; for (let i = 0; i < 16; i++) { const r = await send(S, '/api/profile/house', A.pt, ok); if (r.status === 429) limited++; }
    assert.ok(limited >= 1, 'kein Rate-Limit');
    const big = await fetch(S.url + '/api/profile/house', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H(A.pt)), body: JSON.stringify({ house: { layers: grid('stone') }, x: 'a'.repeat(6000) }) });
    assert.ok([400, 413, 429].includes(big.status));
  } finally { S.stop(); }
  const D = require('../housefree.json'); assert.strictEqual(D.blocks.length, 24); assert.strictEqual(D.blocks.filter(b => b.free).length, 8);
  assert.strictEqual(new Set(D.blocks.map(b => b.id)).size, 24); D.blocks.filter(b => !b.free).forEach(b => assert.ok(b.requires && (b.requires.badge || b.requires.rank || b.requires.stat), b.id));
  const badges = fs_ids(); D.blocks.filter(b => b.requires && b.requires.badge).forEach(b => assert.ok(badges.has(b.requires.badge), 'unbekanntes Abzeichen ' + b.requires.badge));
});
function fs_ids() { const s = require('fs').readFileSync(require('path').join(__dirname, '..', 'mg-badges.js'), 'utf8'); return new Set([...s.matchAll(/id:\s*'([a-z0-9_]+)'/g)].map(m => m[1])); }

test('Spielerhaus im Raum: room_state.players[].house je Empfaenger (public/friends/private/Blockierte/Gast/eigenes), nichts im Raum gespeichert', async () => {
  const { io } = require('socket.io-client');
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const S = await startServer({ PROFILE_RATE_FACTOR: '20' }); const cl = [];
  const mkc = () => { const s = io(S.url, { transports: ['websocket'] }); s.ev = []; s.onAny((e, d) => s.ev.push([e, d])); cl.push(s); s.rs = () => { const a = s.ev.filter(x => x[0] === 'room_state'); return a.length ? a[a.length - 1][1] : null; }; return s; };
  try {
    const A = await mk(S, 'hausa'), B = await mk(S, 'freundb'), C = await mk(S, 'fremdc');
    const H = { layers: grid((l, r, c) => (l === 0 ? 'stone' : null)) };
    assert.strictEqual((await send(S, '/api/profile/house', A.pt, { house: H })).status, 200);
    await send(S, '/api/profile/update', A.pt, { visibility: { header: 'public' } });
    const code = (await get(S, '/api/profile/me', A.pt)).body.me.friendCode; assert.ok(code, 'Freundescode');
    assert.strictEqual((await send(S, '/api/friends/request', B.pt, { code })).status, 200); assert.strictEqual((await send(S, '/api/friends/respond', A.pt, { pid: B.pid, accept: true })).status, 200);
    const [a, b, c, g] = [mkc(), mkc(), mkc(), mkc()]; await wait(400);
    a.emit('create_room', { playerName: 'Haus' }); const j = await (async () => { for (let i = 0; i < 100; i++) { const x = a.ev.find(e => e[0] === 'joined'); if (x) return x[1]; await wait(50); } })();
    for (const [k, n] of [[b, 'Freund'], [c, 'Fremd'], [g, 'Gast']]) { k.emit('join_room', { roomId: j.roomId, playerName: n }); }
    await wait(500);
    a.emit('profile_auth', { pt: A.pt }); b.emit('profile_auth', { pt: B.pt }); c.emit('profile_auth', { pt: C.pt }); await wait(600);
    const houseOf = (viewer, owner) => { const rs = viewer.rs(); const p = rs.players.find(x => x.id === owner.id); return p ? p.house : undefined; };
    const seen = async (name, exp) => { for (let k = 0; k < 2; k++) { c.emit('profile_auth', { pt: C.pt }); b.emit('profile_auth', { pt: B.pt }); await wait(400); }
      assert.strictEqual(!!houseOf(a, a), exp.self, name + ' self'); assert.strictEqual(!!houseOf(b, a), exp.friend, name + ' Freund'); assert.strictEqual(!!houseOf(c, a), exp.other, name + ' Fremder'); assert.strictEqual(!!houseOf(g, a), exp.guest, name + ' Gast'); };
    await seen('private (Standard)', { self: true, friend: false, other: false, guest: false });
    await send(S, '/api/profile/update', A.pt, { visibility: { house: 'friends' } });
    await seen('friends', { self: true, friend: true, other: false, guest: false });
    await send(S, '/api/profile/update', A.pt, { visibility: { house: 'public' } });
    await seen('public', { self: true, friend: true, other: true, guest: true });
    assert.deepStrictEqual(houseOf(c, a).layers, H.layers, 'validiertes Raster 1:1'); assert.strictEqual(houseOf(c, a).v, 1);
    assert.strictEqual(houseOf(a, { id: b.id }), undefined, 'Spieler B ohne Haus: kein Feld');
    await send(S, '/api/profile/block', A.pt, { pid: C.pid, block: true });
    await seen('public + C blockiert', { self: true, friend: true, other: false, guest: true });
    // Gast ohne Profil: nie ein Feld
    assert.strictEqual(houseOf(a, g), undefined);
  } finally { cl.forEach(s => s.close()); S.stop(); }
});

test('Spielerhaus im Raum: Widerruf (private, Freundschaft beendet, Block, Haus geloescht) wirkt ohne Neubeitritt per neuem room_state', async () => {
  const { io } = require('socket.io-client');
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const S = await startServer({ PROFILE_RATE_FACTOR: '20' }); const cl = [];
  const mkc = () => { const s = io(S.url, { transports: ['websocket'] }); s.ev = []; s.onAny((e, d) => s.ev.push([e, d])); cl.push(s); s.rs = () => { const a = s.ev.filter(x => x[0] === 'room_state'); return a.length ? a[a.length - 1][1] : null; }; return s; };
  try {
    const A = await mk(S, 'wida'), B = await mk(S, 'widb'), C = await mk(S, 'widc');
    const H = { layers: grid((l, r, c) => (l === 0 ? 'stone' : null)) };
    await send(S, '/api/profile/house', A.pt, { house: H }); await send(S, '/api/profile/update', A.pt, { visibility: { header: 'public', house: 'public' } });
    const code = (await get(S, '/api/profile/me', A.pt)).body.me.friendCode;
    await send(S, '/api/friends/request', B.pt, { code }); await send(S, '/api/friends/respond', A.pt, { pid: B.pid, accept: true });
    const [a, b, c, g] = [mkc(), mkc(), mkc(), mkc()]; await wait(400);
    a.emit('create_room', { playerName: 'Haus' }); let j; for (let i = 0; i < 100 && !j; i++) { const x = a.ev.find(e => e[0] === 'joined'); if (x) j = x[1]; else await wait(50); }
    [[b, 'B'], [c, 'C'], [g, 'G']].forEach(([k, n]) => k.emit('join_room', { roomId: j.roomId, playerName: n })); await wait(500);
    a.emit('profile_auth', { pt: A.pt }); b.emit('profile_auth', { pt: B.pt }); c.emit('profile_auth', { pt: C.pt }); await wait(600);
    const has = (v) => { const p = v.rs().players.find(x => x.id === a.id); return !!(p && p.house); };
    const until = async (fn, ms) => { for (let i = 0; i < (ms || 3000) / 50; i++) { if (fn()) return true; await wait(50); } return false; };
    assert.ok(await until(() => has(b) && has(c) && has(g)), 'public: alle sehen es');
    await send(S, '/api/profile/update', A.pt, { visibility: { house: 'friends' } });         // Widerruf fuer Fremde ohne Zutun der Clients
    assert.ok(await until(() => has(b) && !has(c) && !has(g)), 'friends: Fremder und Gast verlieren es');
    await send(S, '/api/friends/remove', A.pt, { pid: B.pid });
    assert.ok(await until(() => !has(b)), 'Freundschaft beendet: B verliert es');
    await send(S, '/api/profile/update', A.pt, { visibility: { house: 'public' } });
    assert.ok(await until(() => has(b) && has(c) && has(g)), 'wieder public');
    await send(S, '/api/profile/block', A.pt, { pid: C.pid, block: true });
    assert.ok(await until(() => has(b) && !has(c) && has(g)), 'Blockierter verliert es');
    await send(S, '/api/profile/update', A.pt, { visibility: { house: 'private' } });
    assert.ok(await until(() => has(a) && !has(b) && !has(g)), 'private: nur noch der Besitzer');
    await send(S, '/api/profile/update', A.pt, { visibility: { house: 'public' } }); await send(S, '/api/profile/house', A.pt, { house: null });
    assert.ok(await until(() => !has(a) && !has(g)), 'Haus geloescht');
  } finally { cl.forEach(s => s.close()); S.stop(); }
});
