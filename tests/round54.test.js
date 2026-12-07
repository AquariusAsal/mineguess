const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { startServer, post } = require('./helpers.js');
const Challenge = require('../challenge.js');
const qs = require('../questions.json');

const TOKEN = 'ein-langes-admin-token-1234567890';
const H = { Authorization: 'Bearer ' + TOKEN };
const getJ = async (url, headers) => { const r = await fetch(url, { headers: headers || {} }); let body = null; try { body = await r.json(); } catch (e) {} return { status: r.status, body }; };

test('R54: Sprachdateien ausgeliefert; Statistik erst ab 20; Raum-Pruefung', async () => {
  const S = await startServer();
  try {
    for (const f of ['facts.tr.json', 'facts.json', 'questions.tr.json', 'questions.en.json']) assert.strictEqual((await fetch(S.url + '/' + f)).status, 200, f);
    for (const f of ['server.tr.json', 'package.en.json', 'lib/admin.js']) assert.strictEqual((await fetch(S.url + '/' + f)).status, 404, f);
    const id = qs[0].id;
    for (let i = 0; i < 19; i++) await post(S.url + '/api/stats', { questionId: id, correct: i < 5, attempts: 1 });
    assert.deepStrictEqual((await getJ(S.url + '/api/question-stats?id=' + id)).body, { ok: true, id, enough: false });
    await post(S.url + '/api/stats', { questionId: id, correct: true, attempts: 1 });
    assert.deepStrictEqual((await getJ(S.url + '/api/question-stats?id=' + id)).body, { ok: true, id, enough: true, n: 20, pct: 30 });
    assert.strictEqual((await getJ(S.url + '/api/question-stats?id=999999')).status, 400);
    assert.strictEqual((await getJ(S.url + '/api/room-info?code=public-1')).body.state, 'ok');
    assert.strictEqual((await getJ(S.url + '/api/room-info?code=gibtsnicht')).body.state, 'not_found');
    assert.strictEqual((await getJ(S.url + '/api/room-info?code=__proto__')).body.state, 'not_found');
    // ohne ADMIN_TOKEN: alle neuen Admin-Routen 404
    for (const p of ['questions', 'players?q=ab', 'rooms', 'log']) assert.strictEqual((await getJ(S.url + '/api/admin/' + p, H)).status, 404, p);
    for (const p of ['question-block', 'player-action', 'room-close']) assert.strictEqual((await post(S.url + '/api/admin/' + p, { confirm: true }, H)).status, 404, p);
  } finally { S.stop(); }
});

test('R54 Admin: Token noetig, Bestaetigung noetig, Frage sperren, Spieler sperren/Name zuruecksetzen, Raum schliessen, Protokoll', async () => {
  const S = await startServer({ ADMIN_TOKEN: TOKEN });
  const A = (p) => getJ(S.url + '/api/admin/' + p, H);
  const P = (p, b) => post(S.url + '/api/admin/' + p, b, H);
  try {
    assert.strictEqual((await getJ(S.url + '/api/admin/rooms')).status, 401);
    assert.strictEqual((await post(S.url + '/api/admin/question-block', { questionId: qs[0].id, blocked: true, confirm: true })).status, 401);
    // Frage sperren
    assert.strictEqual((await P('question-block', { questionId: qs[0].id, blocked: true })).body.error, 'confirm_required');
    assert.strictEqual((await P('question-block', { questionId: qs[0].id, blocked: true, confirm: true })).body.blocked, 1);
    assert.deepStrictEqual((await getJ(S.url + '/api/blocked-questions')).body.ids, [qs[0].id]);
    const list = (await A('questions?filter=blocked')).body;
    assert.strictEqual(list.total, 1); assert.strictEqual(list.items[0].id, qs[0].id); assert.strictEqual(list.items[0].blocked, true);
    assert.strictEqual((await A('questions?q=' + qs[1].id)).body.items[0].id, qs[1].id);
    assert.strictEqual((await P('question-block', { questionId: qs[0].id, blocked: false, confirm: true })).body.blocked, 0);
    // Spieler
    const st = await post(S.url + '/api/ranked/start', { gid: 'r54_' + Date.now() + 'abcdef', name: 'X' });
    const made = await post(S.url + '/api/profile/create', { token: st.body.token, name: 'boeser_name', age14: true });
    const auth = { Authorization: 'Bearer ' + made.body.pt };
    const found = (await A('players?q=boeser')).body.players;
    assert.strictEqual(found.length, 1);
    assert.deepStrictEqual(Object.keys(found[0]).sort(), ['banned', 'createdDay', 'id', 'kind', 'lastDay', 'name']);
    const id = found[0].id;
    const reset = await P('player-action', { id, action: 'reset_name', confirm: true });
    assert.match(reset.body.name, /^spieler_[0-9a-f]{6}$/);
    assert.strictEqual((await P('player-action', { id, action: 'ban', confirm: true })).body.banned, true);
    assert.strictEqual((await getJ(S.url + '/api/profile/me', auth)).status, 401);
    assert.strictEqual((await post(S.url + '/api/profile/login', { token: st.body.token })).status, 403);
    assert.strictEqual((await P('player-action', { id, action: 'unban', confirm: true })).body.banned, false);
    assert.strictEqual((await getJ(S.url + '/api/profile/me', auth)).status, 200);
    // gesperrt loeschen bleibt moeglich, Neuanlage nicht
    await P('player-action', { id, action: 'ban', confirm: true });
    assert.strictEqual((await post(S.url + '/api/profile/delete', { confirm: 'LOESCHEN' }, auth)).status, 200);
    assert.strictEqual((await post(S.url + '/api/profile/create', { token: st.body.token, name: 'neuer_name', age14: true })).status, 403);
    assert.strictEqual((await P('player-action', { id: 'gibtsnicht', action: 'ban', confirm: true })).status, 404);
    // Raum schliessen (fester Raum wird neu angelegt), Spieler bekommt room_closed
    const sock = io(S.url, { transports: ['websocket'] });
    await new Promise((r) => sock.on('connect', r));
    sock.emit('join_room', { roomId: 'public-2', playerName: 'Gast' });
    await new Promise((r) => sock.once('room_state', r));
    assert.ok((await A('rooms')).body.rooms.some((r) => r.id === 'public-2' && r.players === 1));
    const closed = new Promise((r) => sock.once('room_closed', r));
    assert.strictEqual((await P('room-close', { roomId: 'public-2', confirm: true })).status, 200);
    assert.deepStrictEqual(await closed, { reason: 'admin' });
    assert.ok((await A('rooms')).body.rooms.some((r) => r.id === 'public-2' && r.players === 0));
    sock.close();
    // Protokoll ohne Namen/Token
    const log = (await A('log')).body.entries;
    assert.ok(log.some((e) => e.action === 'frage_gesperrt') && log.some((e) => e.action === 'raum_geschlossen') && log.some((e) => e.action === 'spieler_ban'));
    const txt = JSON.stringify(log); assert.ok(!txt.includes('boeser_name') && !txt.includes(TOKEN));
    const ov = (await A('overview')).body;
    assert.strictEqual(typeof ov.presence.endless, 'number'); assert.strictEqual(ov.blockedQuestions, 0);
  } finally { S.stop(); }
});

test('R54: Challenge ersetzt nur die gesperrte Frage, deterministisch', () => {
  const a = Challenge.select(qs, '3-abcdef12');
  const b = Challenge.select(qs, '3-abcdef12', undefined, [a.ids[3]]);
  const c = Challenge.select(qs, '3-abcdef12', undefined, [a.ids[3]]);
  assert.deepStrictEqual(b.ids, c.ids);
  assert.ok(!b.ids.includes(a.ids[3]));
  assert.deepStrictEqual(b.ids.filter((x, i) => i !== 3), a.ids.filter((x, i) => i !== 3));
  assert.strictEqual(new Set(b.ids).size, b.ids.length);
  assert.deepStrictEqual(Challenge.select(qs, '3-abcdef12', undefined, []).ids, a.ids);
});
