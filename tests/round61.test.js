const test = require('node:test');
const assert = require('node:assert');
const { startServer, post } = require('./helpers.js');

test('R61 Raetsel des Tages: fuer alle gleich, 4 Optionen, Loesung nur bei richtiger Wahl/Aufgabe, Sprachen', async () => {
  const S = await startServer({});
  try {
    const a = await (await fetch(S.url + '/api/daily-riddle')).json();
    const b = await (await fetch(S.url + '/api/daily-riddle')).json();
    assert.deepStrictEqual(a, b);
    assert.strictEqual(a.options.length, 4); assert.ok(Array.isArray(a.grid)); assert.ok(!('answer' in a) && !JSON.stringify(a).includes('resultKey'));
    assert.strictEqual(new Set(a.options.map(o => o.label)).size, 4);
    const en = await (await fetch(S.url + '/api/daily-riddle?lang=en')).json();
    assert.strictEqual(en.questionId, a.questionId); assert.ok(en.options.length === 4);
    // alle falschen Optionen durchprobieren: genau eine ist richtig
    const res = [];
    for (let i = 0; i < 4; i++) res.push((await post(S.url + '/api/daily-riddle/check', { date: a.date, option: i })).body);
    assert.strictEqual(res.filter(r => r.correct).length, 1);
    res.forEach(r => { assert.strictEqual('answer' in r, r.correct); });
    const ok = res.find(r => r.correct);
    assert.strictEqual(a.options[ok.answerId].label, ok.answer);
    const give = (await post(S.url + '/api/daily-riddle/check', { date: a.date, giveUp: true })).body;
    assert.strictEqual(give.correct, false); assert.strictEqual(give.answer, ok.answer);
    assert.strictEqual((await post(S.url + '/api/daily-riddle/check', { date: '2000-01-01', option: 0 })).status, 409);
    assert.strictEqual((await post(S.url + '/api/daily-riddle/check', { date: a.date, option: 9 })).status, 400);
  } finally { S.stop(); }
});

test('R61 Start-Fragenpaket und 304 fuer gzip-Dateien', async () => {
  const S = await startServer({});
  try {
    const p = await (await fetch(S.url + '/api/start-pack?n=12')).json();
    assert.strictEqual(p.questions.length, 12);
    assert.ok(p.questions.every(q => q.type !== 'crafting' && q.id && q.question));
    const p2 = await (await fetch(S.url + '/api/start-pack?n=12')).json();
    assert.deepStrictEqual(p.questions.map(q => q.id), p2.questions.map(q => q.id));
    const r1 = await fetch(S.url + '/questions.json', { headers: { 'Accept-Encoding': 'gzip' } });
    const et = r1.headers.get('etag'); assert.ok(et); await r1.arrayBuffer();
    const r2 = await fetch(S.url + '/questions.json', { headers: { 'Accept-Encoding': 'gzip', 'If-None-Match': et } });
    assert.strictEqual(r2.status, 304);
  } finally { S.stop(); }
});

test('R61 Dauerraeume liefern roomNo (Client baut den Namen je Sprache)', async () => {
  const { io } = require('socket.io-client');
  const S = await startServer({});
  try {
    const rooms = await (await fetch(S.url + '/api/rooms')).json().catch(() => null);
    const sock = io(S.url, { transports: ['websocket'] });
    const list = await new Promise((res) => { sock.on('public_rooms_update', res); sock.emit('get_public_rooms'); setTimeout(() => res(null), 4000); });
    sock.close();
    const arr = Array.isArray(list) ? list : (list && list.rooms) || rooms;
    assert.ok(Array.isArray(arr) && arr.length >= 5);
    arr.filter(r => /^public-/.test(r.id)).forEach(r => assert.strictEqual(r.roomNo, Number(r.id.split('-')[1])));
  } finally { S.stop(); }
});

test('R61 Standard-Raumname: roomOwner + nameIsDefault in Liste/joined, eigener Name bleibt Name', async () => {
  const { io } = require('socket.io-client');
  const S = await startServer({}); const cl = [];
  const mk = () => { const s = io(S.url, { transports: ['websocket'] }); s.ev = []; s.onAny((e, d) => s.ev.push([e, d])); s.last = (e) => { const a = s.ev.filter(x => x[0] === e); return a.length ? a[a.length - 1][1] : undefined; }; cl.push(s); return s; };
  const until = async (s, e, f) => { for (let i = 0; i < 100; i++) { const v = s.last(e); if (v !== undefined && (!f || f(v))) return v; await new Promise(r => setTimeout(r, 40)); } throw new Error(e); };
  try {
    const a = mk(), b = mk(), c = mk(), d = mk();
    a.emit('create_room', { playerName: 'Alfp04', displayName: "Alfp04's room", isPublic: true });       // alter Client
    b.emit('create_room', { playerName: 'Bea', displayName: 'Bea', nameIsDefault: true, isPublic: true });  // neuer Client
    c.emit('create_room', { playerName: 'Cem', displayName: 'Mein Raum', isPublic: true });               // eigener Name
    d.emit('create_room', { playerName: 'Dora', displayName: '', isPublic: true });                        // leer
    const ja = await until(a, 'joined'); const jc = await until(c, 'joined'); await until(d, 'joined'); await until(b, 'joined');
    assert.strictEqual(ja.roomOwner, 'Alfp04'); assert.strictEqual(ja.nameIsDefault, true); assert.strictEqual(ja.displayName, "Alfp04's room");
    assert.strictEqual(jc.roomOwner, 'Cem'); assert.strictEqual(jc.nameIsDefault, false); assert.strictEqual(jc.displayName, 'Mein Raum');
    const list = await new Promise((res) => { a.on('public_rooms_update', res); a.emit('get_public_rooms'); setTimeout(() => res([]), 4000); });
    const by = (o) => list.find(r => r.roomOwner === o);
    assert.strictEqual(by('Alfp04').nameIsDefault, true); assert.strictEqual(by('Bea').nameIsDefault, true);
    assert.strictEqual(by('Cem').nameIsDefault, false); assert.strictEqual(by('Dora').nameIsDefault, true); assert.ok(by('Dora').displayName);
    assert.ok(list.filter(r => /^public-/.test(r.id)).every(r => !('roomOwner' in r)));
  } finally { cl.forEach(s => s.close()); S.stop(); }
});
