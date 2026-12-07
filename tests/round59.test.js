const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { io } = require('socket.io-client');
const { startServer, post } = require('./helpers.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TOKEN = 'ein-langes-admin-token-1234567890';
function client(S, list) {
  const s = io(S.url, { transports: ['websocket'] });
  s.ev = []; s.onAny((e, d) => s.ev.push([e, d]));
  s.on('sync_ping', (cb) => { if (typeof cb === 'function') cb(); });
  s.last = (e) => { const a = s.ev.filter((x) => x[0] === e); return a.length ? a[a.length - 1][1] : undefined; };
  s.until = async (e, ms, pred) => { for (let i = 0; i < (ms || 5000) / 40; i++) { const v = s.last(e); if (v !== undefined && (!pred || pred(v))) return v; await wait(40); } throw new Error('Event fehlt: ' + e); };
  list.push(s);
  return s;
}
// Raum mit Host anlegen und bis zur ersten Frage starten
async function running(S, cl, opts) {
  const host = client(S, cl);
  host.emit('create_room', Object.assign({ playerName: 'Host', isPublic: true }, opts || {}));
  const j = await host.until('joined');
  host.emit('player_ready');
  await host.until('question', 8000);
  return { host, roomId: j.roomId };
}

test('R59 Spaeter einsteigen: wartet bis zur naechsten Frage, 0 Punkte, keine Aktion; abschaltbar', async () => {
  const S = await startServer({ MP_TEST_FAST: '1' }); const cl = [];
  try {
    const { host, roomId } = await running(S, cl);
    const late = client(S, cl);
    late.emit('join_room', { roomId, playerName: 'Spaet' });
    const j = await late.until('joined');
    assert.strictEqual(j.settings.lateJoin, 'on');
    const me = j.players.find((p) => p.id === j.playerId);
    assert.strictEqual(me.waiting, true); assert.strictEqual(me.score, 0);
    late.emit('buzz'); await wait(400);
    assert.ok(!host.ev.some((e) => e[0] === 'buzzer_won' && e[1].playerId === j.playerId));
    host.emit('buzz'); await host.until('answer_phase');
    late.emit('submit_answer', { answer: '1' });
    assert.strictEqual((await late.until('answer_rejected')).reason, 'wait');
    const rev = await (async () => { host.emit('submit_answer', { answer: 'x' }); return host.until('answers_revealed', 15000); })();
    assert.ok(!rev.answers.some((a) => a.playerId === j.playerId), 'Wartende bekommen keinen Eintrag/Abzug');
    // abgeschaltet: Beitritt waehrend des Spiels abgelehnt
    const r2 = await running(S, cl, { lateJoin: 'off' });
    const no = client(S, cl);
    no.emit('join_room', { roomId: r2.roomId, playerName: 'Nein' });
    assert.strictEqual((await no.until('join_error')).code, 'running');
  } finally { cl.forEach((s) => s.close()); S.stop(); }
});

test('R59 Zuschauer: keine Loesung vor der Aufloesung, keine Aktionen, zaehlt nicht, Passwort/Aus/Limit', async () => {
  const S = await startServer({ MP_TEST_FAST: '1' }); const cl = [];
  try {
    const { host, roomId } = await running(S, cl, { password: 'geheim' });
    const spec = client(S, cl);
    spec.emit('spectate_room', { roomId, password: 'falsch' });
    assert.strictEqual((await spec.until('spectate_error')).code, 'password');
    spec.emit('spectate_room', { roomId, password: 'geheim' });
    const on = await spec.until('spectating');
    assert.strictEqual(on.spectators, 1); assert.strictEqual(on.players.length, 1);
    const q = await spec.until('question');
    for (const k of ['answer', 'acceptedAnswers', 'funFact', 'solution']) assert.ok(!(k in q), 'Loesung im Fragepaket: ' + k);
    assert.ok(!spec.ev.some((e) => ['answers_revealed', 'result'].includes(e[0])));
    const info = await (await fetch(S.url + '/api/room-info?code=' + roomId)).json();
    assert.strictEqual(info.players, 1); assert.strictEqual(info.spectatorCount, 1); assert.strictEqual(info.running, true);
    // Aktionen ohne Wirkung
    spec.emit('buzz'); spec.emit('continue_game'); spec.emit('player_ready'); spec.emit('submit_answer', { answer: '1' }); spec.emit('update_settings', { rounds: 10 }); spec.emit('votekick_start', { id: on.hostId }); spec.emit('emote', { id: 'wave' });
    await wait(500);
    assert.ok(!host.ev.some((e) => ['buzzer_won', 'votekick_started', 'emote', 'settings_updated'].includes(e[0])));
    assert.strictEqual(host.last('room_state').players.length, 1);
    spec.emit('leave_room');
    assert.strictEqual((await spec.until('spectate_ended')).reason, 'left');
    await host.until('room_state', 3000, (s) => s.spectators === 0);
    // Limit 10 und abgeschaltet
    const many = [];
    for (let i = 0; i < 11; i++) { const s = client(S, cl); many.push(s); s.emit('spectate_room', { roomId, password: 'geheim' }); await s.until(i < 10 ? 'spectating' : 'spectate_error'); }
    assert.strictEqual(many[10].last('spectate_error').code, 'full');
    // letzter Spieler geht: Zuschauer werden informiert
    host.emit('leave_room');
    assert.strictEqual((await many[0].until('room_closed')).reason, 'empty');
    const off = client(S, cl); const host2 = client(S, cl);
    host2.emit('create_room', { playerName: 'H2', spectators: 'off' });
    const j2 = await host2.until('joined');
    off.emit('spectate_room', { roomId: j2.roomId });
    assert.strictEqual((await off.until('spectate_error')).code, 'off');
    // Klassenraum: Standard aus
    const teacher = client(S, cl); teacher.emit('create_class', {});
    const c = await teacher.until('class_created');
    assert.strictEqual(c.settings.spectators, 'off');
  } finally { cl.forEach((s) => s.close()); S.stop(); }
});

test('R59 Ping und Neustart-Hinweis aus dem Admin-Panel (feste Auswahl, Bestaetigung)', async () => {
  const S = await startServer({ ADMIN_TOKEN: TOKEN }); const cl = [];
  const H = { Authorization: 'Bearer ' + TOKEN };
  try {
    const a = client(S, cl);
    const p = await a.until('ping_info', 4000);
    assert.ok(Number.isInteger(p.rtt) && p.rtt >= 0);
    assert.strictEqual((await post(S.url + '/api/admin/announce', { code: 'restart_5', confirm: true })).status, 401);
    assert.strictEqual((await post(S.url + '/api/admin/announce', { code: 'restart_5' }, H)).body.error, 'confirm_required');
    assert.strictEqual((await post(S.url + '/api/admin/announce', { code: '<b>frei</b>', confirm: true }, H)).status, 400);
    const r = await post(S.url + '/api/admin/announce', { code: 'restart_5', confirm: true }, H);
    assert.ok(r.body.ok && r.body.reached >= 1);
    assert.deepStrictEqual(await a.until('server_notice'), { code: 'restart_5' });
  } finally { cl.forEach((s) => s.close()); S.stop(); }
});

test('R59 SIGTERM: Hinweis erreicht die Clients vor dem Beenden', async () => {
  // Windows kann SIGTERM nicht von aussen senden: das Signal wird im Prozess selbst ausgeloest
  const hook = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mg-term-')), 'term.js');
  fs.writeFileSync(hook, "setTimeout(() => process.emit('SIGTERM'), 2500);\n");
  const S = await startServer({ NODE_OPTIONS: '--require ' + hook.replace(/\\/g, '/') }); const cl = [];
  try {
    const a = client(S, cl);
    assert.deepStrictEqual(await a.until('server_notice', 6000), { code: 'restart_now' });
    await a.until('server_restart', 2000);
  } finally { cl.forEach((s) => s.close()); S.stop(); }
});
