const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { startServer, post } = require('./helpers.js');
const WWE = require('../lib/wwe.js');

const wait = (ms) => new Promise(r => setTimeout(r, ms));
function client(url) {
  const s = io(url, { transports: ['websocket'] }); s.ev = [];
  s.onAny((e, d) => s.ev.push([e, d]));
  s.all = (e) => s.ev.filter(x => x[0] === e).map(x => x[1]);
  s.last = (e) => { const a = s.all(e); return a[a.length - 1]; };
  s.until = async (e, ms, from) => { for (let i = 0; i < (ms || 5000) / 50; i++) { const a = s.all(e); if (a.length > (from || 0)) return a[a.length - 1]; await wait(50); } return undefined; };
  return s;
}
async function room(S, n) {
  const cs = []; for (let i = 0; i < n; i++) cs.push(client(S.url)); await wait(400);
  cs[0].emit('create_room', { playerName: 'Host', rounds: 10 }); const j = await cs[0].until('joined');
  for (let i = 1; i < n; i++) { cs[i].emit('join_room', { roomId: j.roomId, playerName: 'Gast' + i }); await cs[i].until('joined'); }
  return { cs, rid: j.roomId };
}
const FAST = { MP_TEST_FAST: '1' };

test('wwe-Logik: Datei, Auswahl ohne Wiederholung, Tag-Filter, Zaehlung mit Gleichstand, Titel', () => {
  const st = WWE.load();
  assert.strictEqual(st.length, 260);
  const cats = new Set(st.map(s => s.kategorie)); assert.strictEqual(cats.size, 9); cats.forEach(c => assert.ok(WWE.TITLES[c], 'Titel fehlt: ' + c));
  st.forEach(s => { assert.ok(s.de.length <= 120 && s.en.length <= 120, s.id); assert.ok(s.en && s.en !== s.de, s.id); assert.ok(!/[äöüß]/i.test(s.en), 'Umlaut in EN ' + s.id); assert.ok(!/(^|[^a-z])(der|die|das|und|ein|wer|würde|nicht)([^a-z]|$)/i.test(s.en), 'deutsches Wort in EN ' + s.id); });
  assert.ok(st.filter(s => s.tag === 'familie').length > 100 && st.filter(s => s.tag === 'freunde').length > 20); st.forEach(s => { assert.ok(s.id && s.de && s.en); assert.ok(['familie', 'freunde', 'alle'].includes(s.tag)); });
  assert.strictEqual(new Set(st.map(s => s.id)).size, st.length, 'IDs eindeutig');
  const used = new Set(); const seen = new Set();
  for (let i = 0; i < st.length; i++) { const s = WWE.pick(st, used, 'all'); assert.ok(!seen.has(s.id)); seen.add(s.id); }
  assert.ok(WWE.pick(st, used, 'all'), 'Pool erschoepft -> beginnt von vorn');
  const fam = new Set(); for (let i = 0; i < 40; i++) { const s = WWE.pick(st, fam, 'familie'); assert.ok(s.tag === 'familie' || s.tag === 'alle'); }
  const t = WWE.tally(new Map([['a', 'x'], ['b', 'x'], ['c', 'y'], ['d', 'y'], ['e', 'zzz']]), ['x', 'y', 'z']);
  assert.deepStrictEqual(t.counts, { x: 2, y: 2, z: 0 }); assert.deepStrictEqual(t.winners, ['x', 'y']);
  assert.deepStrictEqual(WWE.tally(new Map(), ['x']).winners, []);
  const ti = WWE.titles(['p', 'q', 'r'], { p: { bauen: 3, kampf: 1 }, q: { kampf: 2 } });
  assert.strictEqual(ti[0].title.de, 'Baumeister des Chaos'); assert.strictEqual(ti[1].title.de, 'Creeper-Magnet'); assert.strictEqual(ti[2].title.de, 'Stiller Beobachter');
  ti.forEach(x => assert.ok(x.title.de && x.title.en));
});

test('wwe-Raum: Einstellungen, Start nur mit 2 Spielern, geheime Stimmen, Ergebnis nur Zahlen, Titel am Ende, Revanche', async () => {
  const S = await startServer(FAST); const all = [];
  try {
    const { cs } = await room(S, 3); all.push(...cs);
    assert.strictEqual(cs[0].all('joined')[0].settings.mode, 'quiz', 'Standard = Quiz');
    cs[1].emit('update_settings', { mode: 'wwe' }); await wait(150);
    assert.strictEqual(cs[1].last('settings_denied').reason, 'host');
    for (const bad of [{ mode: 'x' }, { wweRounds: 7 }, { wweTime: 5 }, { wweTag: 'alle' }]) { const n = cs[0].all('settings_denied').length; cs[0].emit('update_settings', bad); await wait(120); assert.strictEqual(cs[0].all('settings_denied').length, n + 1, JSON.stringify(bad)); }
    cs[0].emit('update_settings', { mode: 'wwe', wweRounds: 2, wweTime: 2, wweTag: 'familie' });
    const su = await cs[0].until('settings_updated'); assert.strictEqual(su.mode, 'wwe'); assert.strictEqual(su.wweRounds, 2); assert.strictEqual(su.wweTag, 'familie');
    cs.forEach(c => c.emit('player_ready'));
    const r1 = await cs[0].until('wwe_round', 8000);
    assert.ok(r1, 'Runde startet');
    assert.strictEqual(r1.options.length, 3); assert.ok(r1.text.de && r1.text.en); assert.strictEqual(r1.of, 2);
    const ids = cs.map(c => c.id); r1.options.forEach(o => assert.ok(ids.includes(o.pid)));
    // ungueltige Stimmen, geheime gueltige Stimmen
    cs[0].emit('wwe_vote', { id: 'falsch', pid: ids[1] }); cs[0].emit('wwe_vote', { id: r1.id, pid: 'nix' }); await wait(150);
    assert.ok(cs[0].all('wwe_denied').filter(d => d.reason === 'vote').length >= 2);
    cs[0].emit('wwe_vote', { id: r1.id, pid: ids[1] }); cs[0].emit('wwe_vote', { id: r1.id, pid: ids[0] });   // aendern erlaubt, auch fuer sich selbst
    cs[1].emit('wwe_vote', { id: r1.id, pid: ids[2] }); await wait(200);
    assert.strictEqual(cs[1].all('wwe_voted').length, 1); assert.strictEqual(cs[2].all('wwe_voted').length, 0, 'keine Rueckmeldung ueber fremde Stimmen');
    const vs = cs[2].last('wwe_vote_state'); assert.deepStrictEqual(Object.keys(vs).sort(), ['id', 'total', 'voted']);
    cs[2].emit('wwe_vote', { id: r1.id, pid: ids[2] });
    const res = await cs[0].until('wwe_result', 5000); assert.ok(res, 'alle gestimmt -> sofort Ergebnis');
    assert.deepStrictEqual(res.counts, { [ids[0]]: 1, [ids[1]]: 0, [ids[2]]: 2 }); assert.deepStrictEqual(res.winners, [ids[2]]);
    assert.deepStrictEqual(Object.keys(res).sort(), ['counts', 'id', 'point', 'voted', 'winners']);
    // zweite Runde: niemand stimmt -> Ablauf nach 2 s, Gleichstand 0 = keine Gewinner
    const r2 = await cs[0].until('wwe_round', 6000, 1); assert.ok(r2 && r2.id !== r1.id, 'ohne Wiederholung');
    cs[1].emit('wwe_vote', { id: r2.id, pid: ids[0] });
    const res2 = await cs[0].until('wwe_result', 8000, 1); assert.ok(res2);
    const fin = await cs[2].until('wwe_final', 6000); assert.ok(fin, 'Ende mit Titeln');
    assert.strictEqual(fin.titles.length, 3); fin.titles.forEach(t => assert.ok(t.title.de && t.title.en && ids.includes(t.pid)));
    assert.deepStrictEqual(Object.keys(fin).sort(), ['rounds', 'titles']); fin.titles.forEach(t => assert.deepStrictEqual(Object.keys(t).sort(), ['pid', 'title']), 'keine Punkte/Platzierungen');
    assert.ok(!cs.some(c => c.all('game_over').length), 'kein Quiz-game_over');
    // Revanche: Modus bleibt, neue Runde
    cs.forEach(c => c.emit('rematch', {})); await wait(500);
    const r3 = await cs[0].until('wwe_round', 8000, 2); assert.ok(r3, 'Revanche startet wieder wwe');
  } finally { all.forEach(c => c.close()); S.stop(); }
});

test('wwe: weniger als 2 Spieler -> kein Start; Klassenraum nur mit Bestaetigung; Lehrkraft nie Option; Wegfall nach der Runde', async () => {
  const S = await startServer(FAST); const all = [];
  try {
    const { cs } = await room(S, 2); all.push(...cs);
    cs[0].emit('update_settings', { mode: 'wwe', wweRounds: 2, wweTime: 2 }); await cs[0].until('settings_updated');
    // einer geht vor dem Start: nur 1 Spieler -> kein Start
    cs[1].emit('leave_room'); await wait(300);
    cs[0].emit('player_ready'); await wait(2500);
    assert.strictEqual(cs[0].all('wwe_round').length, 0);
    // Klassenraum
    const t = client(S.url); const st = client(S.url), st2 = client(S.url); all.push(t, st, st2); await wait(300);
    t.emit('create_class', {}); const cc = await t.until('class_created'); assert.ok(cc, 'Klasse'); assert.strictEqual(cc.settings.mode, 'quiz');
    t.emit('update_settings', { mode: 'wwe' }); await wait(200); assert.strictEqual(t.last('settings_denied').reason, 'confirm');
    t.emit('update_settings', { mode: 'wwe', confirm: true, wweRounds: 2, wweTime: 2 }); const su = await t.until('settings_updated'); assert.strictEqual(su.mode, 'wwe');
    st.emit('join_class', { code: cc.code, playerName: 'Schueler1' }); st2.emit('join_class', { code: cc.code, playerName: 'Schueler2' });
    await st.until('joined'); await st2.until('joined');
    t.emit('class_start'); const r = await st.until('wwe_round', 8000); assert.ok(r, 'Klassen-Runde');
    assert.strictEqual(r.options.length, 2); assert.ok(!r.options.some(o => o.pid === t.id), 'Lehrkraft ist keine Option');
    // Spieler verlaesst die Runde -> naechste Runde ohne ihn / Spiel endet
    st2.emit('leave_room'); await wait(300);
    const fin = await st.until('wwe_final', 9000); assert.ok(fin, 'weniger als 2 Spieler -> Ende');
  } finally { all.forEach(c => c.close()); S.stop(); }
});

test('Meldung "Aussage unpassend": Kategorie aussage mit bekannter Aussage-ID', async () => {
  const S = await startServer({ REPORT_RATE_BURST: '200' });
  try {
    const id = WWE.load()[0].id;
    const ok = await post(S.url + '/api/report', { category: 'aussage', mode: 'wwe', statementId: id, text: 'unpassend', elapsed: 5000 });
    assert.strictEqual(ok.status, 200);
    for (const bad of [{ category: 'aussage', mode: 'wwe' }, { category: 'aussage', mode: 'wwe', statementId: 'gibtsnicht' }, { category: 'aussage', mode: 'wwe', statementId: '../x' }]) {
      const r = await post(S.url + '/api/report', Object.assign({ elapsed: 5000 }, bad)); assert.strictEqual(r.status, 400, JSON.stringify(bad));
    }
  } finally { S.stop(); }
});

test('wwe mix: jede share-te Runde, nie zwei hintereinander; Zeige-Anweisungen ohne Einzelstimmen im Standard', () => {
  for (const share of [3, 4, 5]) {
    let prev = false; const hits = [];
    for (let n = 1; n <= 60; n++) { const m = WWE.isMixRound(n, share, prev); if (m) hits.push(n); assert.ok(!(m && prev), 'nie zwei hintereinander'); prev = m; }
    assert.deepStrictEqual(hits, Array.from({ length: Math.floor(60 / share) }, (_, i) => (i + 1) * share), 'Anteil 1 von ' + share);
  }
  assert.strictEqual(WWE.isMixRound(4, 7, false), false, 'ungueltiger Anteil');
  const votes = new Map([['a', 'x'], ['b', 'y'], ['c', 'x']]);
  assert.deepStrictEqual(WWE.pointing(votes, ['x'], null), [{ from: 'all', to: 'x' }], 'Standard: nur Gruppenzeigen');
  assert.deepStrictEqual(WWE.pointing(votes, ['x'], new Set(['b'])), [{ from: 'b', to: 'y' }, { from: 'all', to: 'x' }], 'offen: nur Zustimmende einzeln');
  assert.deepStrictEqual(WWE.pointing(new Map(), [], null), []);
});

test('wwe: Standard geheim (keine votes im Ergebnis); offene Abstimmung nur mit Einverstaendnis je Spieler; Mix-Einstellungen', async () => {
  const S = await startServer(FAST); const all = [];
  try {
    const { cs } = await room(S, 3); all.push(...cs);
    for (const bad of [{ wwe: 'x' }, { wweShare: 6 }, { wwe_open: 'ja' }]) { const n = cs[0].all('settings_denied').length; cs[0].emit('update_settings', bad); await wait(120); assert.strictEqual(cs[0].all('settings_denied').length, n + 1, JSON.stringify(bad)); }
    cs[0].emit('update_settings', { wwe: 'mix', wweShare: 3 }); const m = await cs[0].until('settings_updated');
    assert.strictEqual(m.wwe, 'mix'); assert.strictEqual(m.wweShare, 3); assert.strictEqual(m.mode, 'quiz'); assert.strictEqual(m.wwe_open, false);
    // Standard geheim
    cs[0].emit('update_settings', { wwe: 'only', wweRounds: 2, wweTime: 2 }); await cs[0].until('settings_updated', 3000, 1);
    cs.forEach(c => c.emit('player_ready'));
    const r1 = await cs[0].until('wwe_round', 8000); const ids = cs.map(c => c.id);
    cs.forEach((c, i) => c.emit('wwe_vote', { id: r1.id, pid: ids[1] }));
    const res = await cs[0].until('wwe_result', 5000);
    assert.strictEqual(res.votes, undefined, 'keine Einzelstimmen'); assert.deepStrictEqual(res.point, [{ from: 'all', to: ids[1] }]);
    assert.strictEqual(cs[0].all('wwe_open_offer').length, 0, 'ohne Einstellung keine Abfrage');
  } finally { all.forEach(c => c.close()); S.stop(); }
  const S2 = await startServer(FAST); const all2 = [];
  try {
    const { cs } = await room(S2, 3); all2.push(...cs);
    cs[0].emit('update_settings', { wwe: 'only', wweRounds: 2, wweTime: 2, wwe_open: true }); await cs[0].until('settings_updated');
    cs.forEach(c => c.emit('player_ready'));
    const offer = await cs[2].until('wwe_open_offer', 6000); assert.ok(offer, 'Abfrage vor dem Start');
    cs[0].emit('wwe_open_respond', { accept: true }); cs[1].emit('wwe_open_respond', { accept: true }); cs[2].emit('wwe_open_respond', { accept: false });
    const st = await cs[0].until('wwe_open_state', 5000); assert.deepStrictEqual(st.consent.sort(), [cs[0].id, cs[1].id].sort());
    const r1 = await cs[0].until('wwe_round', 8000); const ids = cs.map(c => c.id);
    cs[0].emit('wwe_vote', { id: r1.id, pid: ids[2] }); cs[1].emit('wwe_vote', { id: r1.id, pid: ids[2] }); cs[2].emit('wwe_vote', { id: r1.id, pid: ids[0] });
    const res = await cs[0].until('wwe_result', 5000);
    assert.deepStrictEqual(res.votes, { [ids[0]]: ids[2], [ids[1]]: ids[2] }, 'Ablehner bleibt geheim');
    assert.ok(!JSON.stringify(res).includes('"' + ids[2] + '":"' + ids[0]), 'Stimme des Ablehners nicht im Netz');
    assert.deepStrictEqual(res.point.filter(p => p.from !== 'all').map(p => p.from).sort(), [ids[0], ids[1]].sort());
  } finally { all2.forEach(c => c.close()); S2.stop(); }
});

const qs = require('../questions.json');
const solveA = (q) => (q.type === 'number' ? String(q.answer) : q.answer);
const badA = (q) => (q.choices ? q.choices.find(c => c !== q.answer) : (q.type === 'number' ? String(Math.abs(q.answer) * 100 + 99999) : 'Voellig Falsch QQ'));

test('wwe mix (3 Clients, wweShare 3): Runden 1-6 = Q Q W Q Q W, Quiz laeuft weiter, WWE-Runden ohne Punkte', async () => {
  const S = await startServer(FAST); const all = [];
  try {
    const { cs } = await room(S, 3); all.push(...cs);
    cs[0].emit('update_settings', { rounds: 10, wwe: 'mix', wweShare: 3, wweTime: 2 }); await cs[0].until('settings_updated');
    cs.forEach(c => c.emit('player_ready'));
    const a = cs[0]; const kinds = []; let seen = 0; const scoresAt = [];
    const scores = () => { const rs = a.last('room_state'); return rs ? JSON.stringify(rs.players.map(p => [p.id, p.score]).sort()) : ''; };
    for (let r = 1; r <= 6; r++) {
      let ev = null;
      for (let i = 0; i < 400 && !ev; i++) { ev = a.ev.slice(seen).find(e => e[0] === 'question' || e[0] === 'wwe_round'); if (!ev) await wait(50); }
      assert.ok(ev, 'Runde ' + r + ' beginnt');
      seen = a.ev.indexOf(ev) + 1;
      if (ev[0] === 'question') {
        kinds.push('Q'); const q = qs.find(x => x.id === ev[1].id);
        a.emit('buzz'); let ap = null; for (let i = 0; i < 100 && !ap; i++) { ap = a.ev.slice(seen).find(e => e[0] === 'answer_phase'); if (!ap) await wait(50); }
        assert.ok(ap, 'Antwortphase');
        a.emit('submit_answer', { answer: solveA(q) }); cs.slice(1).forEach(c => c.emit('submit_answer', { answer: badA(q) }));
        let rs = null; for (let i = 0; i < 200 && !rs; i++) { rs = a.ev.slice(seen).find(e => e[0] === 'result'); if (!rs) await wait(50); }
        assert.ok(rs, 'Quiz-Ergebnis');
        seen = a.ev.indexOf(rs) + 1;
        await wait(100); scoresAt.push(scores());
      } else {
        kinds.push('W'); const before = scoresAt[scoresAt.length - 1];
        assert.strictEqual(ev[1].mix, true); assert.strictEqual(ev[1].n, r); assert.strictEqual(ev[1].of, 10);
        cs.forEach(c => c.emit('wwe_vote', { id: ev[1].id, pid: cs[1].id }));
        let rs = null; for (let i = 0; i < 100 && !rs; i++) { rs = a.ev.slice(seen).find(e => e[0] === 'wwe_result'); if (!rs) await wait(50); }
        assert.ok(rs); assert.deepStrictEqual(rs[1].winners, [cs[1].id]); seen = a.ev.indexOf(rs) + 1;
        await wait(100); assert.strictEqual(scores(), before, 'WWE-Runde aendert keine Punkte');
      }
    }
    assert.deepStrictEqual(kinds, ['Q', 'Q', 'W', 'Q', 'Q', 'W']);
    assert.strictEqual(a.all('wwe_final').length, 0, 'Mix hat kein wwe_final');
    const rs = a.last('room_state'); assert.ok(rs.players.find(p => p.id === a.id).score > 0, 'Quiz-Wertung bleibt (richtige Antworten zaehlen)');
  } finally { all.forEach(c => c.close()); S.stop(); }
});

test('wwe offene Abstimmung im Klassenraum: Abfrage beim Start, Rejoin eines Schuelers bekommt sie erneut', async () => {
  const S = await startServer(FAST); const all = [];
  try {
    const t = client(S.url), s1 = client(S.url), s2 = client(S.url); all.push(t, s1, s2); await wait(400);
    t.emit('create_class', {}); const cc = await t.until('class_created');
    t.emit('update_settings', { wwe: 'only', confirm: true, wweRounds: 2, wweTime: 2, wwe_open: true }); const su = await t.until('settings_updated'); assert.strictEqual(su.wwe_open, true);
    s1.emit('join_class', { code: cc.code, playerName: 'Eins' }); s2.emit('join_class', { code: cc.code, playerName: 'Zwei' });
    const j1 = await s1.until('joined'); await s2.until('joined');
    t.emit('class_start'); assert.ok(await s1.until('wwe_open_offer', 6000), 'Abfrage'); assert.ok(await s2.until('wwe_open_offer', 6000));
    s1.close(); await wait(300);
    const s1b = client(S.url); all.push(s1b); await wait(300);
    s1b.emit('rejoin_room', { roomId: j1.roomId, token: j1.token || j1.playerToken || j1.rejoinToken }); await wait(500);
    const offer = s1b.last('wwe_open_offer'); assert.ok(offer, 'Rejoin: Abfrage erneut ' + JSON.stringify(s1b.ev.map(e => e[0])));
    s1b.emit('wwe_open_respond', { accept: true }); s2.emit('wwe_open_respond', { accept: false });
    const st = await t.until('wwe_open_state', 5000); assert.ok(st && st.consent.length === 1, 'nur Zustimmende');
    assert.ok(await s2.until('wwe_round', 8000), 'danach startet die Runde');
  } finally { all.forEach(c => c.close()); S.stop(); }
});
