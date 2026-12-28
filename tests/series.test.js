const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { startServer } = require('./helpers.js');
const qs = require('../questions.json');

const wait = (ms) => new Promise(r => setTimeout(r, ms));
function client(S) {
  const s = io(S.url, { transports: ['websocket'] });
  s.ev = []; s.onAny((e, d) => s.ev.push([e, d]));
  s.all = (e) => s.ev.filter(x => x[0] === e).map(x => x[1]);
  s.last = (e) => { const a = s.all(e); return a[a.length - 1]; };
  s.until = async (e, ms, from) => { for (let i = 0; i < (ms || 8000) / 50; i++) { const a = s.all(e); if (a.length > (from || 0)) return a[a.length - 1]; await wait(50); } return undefined; };
  return s;
}
const solve = (q) => (q.type === 'number' ? String(q.answer) : q.answer);
const bad = (q) => (q.choices ? q.choices.find(c => c !== q.answer) : (q.type === 'number' ? String(Math.abs(q.answer) * 100 + 99999) : 'Voellig Falsch QQ'));
// Eine Runde: der Host loest, der Gast antwortet falsch
async function round(cs, k) {
  const qd = await cs[0].until('question', 8000, k);
  const q = qs.find(x => x.id === qd.id);
  cs[0].emit('buzz'); await cs[0].until('answer_phase', 5000, k);
  cs[0].emit('submit_answer', { answer: solve(q) }); cs[1].emit('submit_answer', { answer: bad(q) });
  await cs[0].until('result', 8000, k);
}

test('Serienstand: Siege zaehlen ueber Revanchen, nur der Host setzt zurueck, Zuruecksetzen leert', async () => {
  const S = await startServer({ MP_TEST_FAST: '1' });
  const cs = [client(S), client(S)];
  try {
    await wait(400);
    cs[0].emit('create_room', { playerName: 'Anna', rounds: 10 });
    const j = await cs[0].until('joined');
    cs[0].emit('update_settings', { rounds: 2 }); await wait(150);
    cs[1].emit('join_room', { roomId: j.roomId, playerName: 'Ben' }); await cs[1].until('joined');
    cs.forEach(c => c.emit('player_ready'));
    await round(cs, 0); await round(cs, 1);
    const go1 = await cs[0].until('game_over', 8000);
    assert.strictEqual(go1.series.games, 1);
    assert.deepStrictEqual(go1.series.wins.map(w => [w.name, w.wins]), [['Anna', 1]]);
    cs.forEach(c => c.emit('rematch'));
    await cs[0].until('rematch_start', 8000);
    assert.strictEqual(cs[0].last('series_state').games, 1);
    await round(cs, 2); await round(cs, 3);
    const go2 = await cs[0].until('game_over', 8000, 1);
    assert.strictEqual(go2.series.games, 2);
    assert.strictEqual(go2.series.wins.find(w => w.name === 'Anna').wins, 2);
    // Gast darf nicht zuruecksetzen
    const n = cs[0].all('series_state').length;
    cs[1].emit('series_reset'); await wait(300);
    assert.strictEqual(cs[0].all('series_state').length, n);
    cs[0].emit('series_reset'); await wait(300);
    const st = cs[0].last('series_state');
    assert.strictEqual(st.games, 0); assert.deepStrictEqual(st.wins, []);
  } finally { cs.forEach(c => c.close()); S.stop(); }
});
