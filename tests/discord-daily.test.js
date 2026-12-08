const test = require('node:test');
const assert = require('node:assert');
const { payload, LINES } = require('../tools/discord-daily.js');

test('Discord Daily: Datum, Link, wechselnder Text, keine Pings', () => {
  const a = payload(Date.UTC(2026, 11, 8, 15, 7)), b = payload(Date.UTC(2026, 11, 9, 15, 7));
  assert.strictEqual(a.embeds[0].title, 'Daily Challenge · 8 December');
  assert.ok(a.embeds[0].url.endsWith('/game.html'));
  assert.notStrictEqual(a.embeds[0].description, b.embeds[0].description);
  assert.deepStrictEqual(a.allowed_mentions, { parse: [] });
  assert.strictEqual(new Set(LINES).size, LINES.length);
});
