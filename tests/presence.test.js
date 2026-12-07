const test = require('node:test');
const assert = require('node:assert');
const { createPresence, MODES } = require('../lib/presence.js');
const { startServer } = require('./helpers.js');

test('presence: zaehlen, Moduswechsel, Verlassen, Ablauf', () => {
  let t = 1000;
  const p = createPresence({ now: () => t });
  assert.strictEqual(p.beat('aaaaaaaa1', 'endless', '1.1.1.1'), null);
  assert.strictEqual(p.beat('aaaaaaaa2', 'competition', '1.1.1.1'), null);
  assert.strictEqual(p.beat('aaaaaaaa1', 'endless', '1.1.1.1'), null);     // kein Doppelzaehlen
  let c = p.counts(3);
  assert.deepStrictEqual(Object.keys(c).sort(), [...MODES].sort());
  assert.strictEqual(c.endless, 1); assert.strictEqual(c.ranked, 1); assert.strictEqual(c.multiplayer, 3);
  p.beat('aaaaaaaa1', 'blitz', '1.1.1.1');
  c = p.counts(); assert.strictEqual(c.endless, 0); assert.strictEqual(c.blitz, 1);
  p.beat('aaaaaaaa1', 'menu', '1.1.1.1'); assert.strictEqual(p.counts().blitz, 0);
  t += 51000; assert.strictEqual(p.counts().ranked, 0); assert.strictEqual(p.size(), 0);
});

test('presence: Eingaben, Rate-Limit und Obergrenzen', () => {
  const p = createPresence({ maxIdsPerSource: 3, maxPostsPerMin: 10, maxEntries: 5 });
  for (const bad of [['kurz', 'endless'], ['aaaaaaaa1', 'multiplayer'], ['aaaaaaaa1', 'xyz'], ['<script>aaaa', 'endless'], [42, 'endless']]) assert.strictEqual(p.beat(bad[0], bad[1], 'x'), 'bad_request');
  for (let i = 0; i < 3; i++) assert.strictEqual(p.beat('bbbbbbbb' + i, 'tf', 'a'), null);
  assert.strictEqual(p.beat('bbbbbbbb9', 'tf', 'a'), 'too_many');
  assert.strictEqual(p.beat('cccccccc1', 'tf', 'b'), null);
  assert.strictEqual(p.beat('cccccccc2', 'tf', 'b'), null);
  assert.strictEqual(p.beat('dddddddd1', 'tf', 'c'), 'too_many');          // Gesamtgrenze
  let last = null; for (let i = 0; i < 12; i++) last = p.beat('cccccccc1', 'tf', 'b');
  assert.strictEqual(last, 'rate_limited');
});

test('presence: HTTP GET/POST', async () => {
  const S = await startServer({});
  try {
    const post = (body) => fetch(S.url + '/api/presence', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    let j = await (await post({ id: 'tab_12345678', mode: 'daily' })).json();
    assert.strictEqual(j.ok, true); assert.strictEqual(j.modes.daily, 1);
    j = await (await fetch(S.url + '/api/presence')).json();
    assert.strictEqual(j.modes.daily, 1); assert.strictEqual(j.modes.multiplayer, 0); assert.strictEqual(j.interval, 20);
    assert.ok(!JSON.stringify(j).includes('tab_12345678'), 'keine IDs in der Antwort');
    assert.strictEqual((await post({ id: 'x', mode: 'daily' })).status, 400);
    assert.strictEqual((await fetch(S.url + '/lib/presence.js')).status, 404);
  } finally { await S.stop(); }
});
