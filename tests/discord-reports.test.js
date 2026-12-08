const test = require('node:test');
const assert = require('node:assert');
const discord = require('../lib/discord.js');

const report = { category: 'name', mode: 'multiplayer', text: 'schau http://boese.example/x @everyone **jetzt**', player: 'Kurt', room: 'wildiron92', contact: 'kind@example.org', rk: 'geheim-pid', ts: Date.now(), ctx: { browser: 'chrome', os: 'android', device: 'mobil' } };

test('Discord-Meldung: keine E-Mail, keine Profil-Kennung, keine Links, keine Pings', () => {
  const body = discord.payload(report);
  const s = JSON.stringify(body);
  assert.ok(!s.includes('kind@example.org') && !s.includes('geheim-pid'));
  assert.ok(!s.includes('boese.example') && !s.includes('@everyone'));
  assert.deepStrictEqual(body.allowed_mentions, { parse: [] });
  assert.ok(s.includes('Kurt') && s.includes('wildiron92'));
});

test('Discord-Meldung: ohne Webhook passiert nichts', () => {
  let calls = 0;
  const d = discord.create({ env: {}, fetch: async () => { calls++; return { ok: true }; } });
  assert.strictEqual(d.enqueue(report), false);
  assert.strictEqual(calls, 0);
});

test('Discord-Meldung: senden, Fehler ohne Adresse im Log, Obergrenze je Stunde', async () => {
  const sent = [], logs = [];
  const d = discord.create({ env: { DISCORD_REPORT_WEBHOOK_URL: 'https://discord.invalid/api/webhooks/1/geheim' }, gapMs: 0,
    log: (...a) => logs.push(JSON.stringify(a)), fetch: async (url, o) => { sent.push(JSON.parse(o.body)); if (sent.length === 1) throw new Error('kaputt ' + url); return { ok: true }; } });
  for (let i = 0; i < discord.PER_HOUR + 5; i++) d.enqueue(report);
  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(sent.length, discord.PER_HOUR);
  assert.strictEqual(d.stats().failed, 1);
  assert.ok(logs.length === 1 && !logs[0].includes('geheim'));
});
