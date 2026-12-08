// Profil-Kennung: mit Google darf nie die gespeicherte Gast-Kennung verwendet werden
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const source = fs.readFileSync(path.join(__dirname, '..', 'mg-social.js'), 'utf8');
const fn = source.slice(source.indexOf('function rankedToken()'), source.indexOf('// ── Rahmen'));

function run({ stored, user, answer }) {
  const mem = { mg_ranked_token: stored }, sent = [];
  const ls = (k, v) => { if (v === undefined) return mem[k] || null; mem[k] = v; return v; };
  const global = { rankedEnsure: () => ({ history: [] }), rankedGid: () => 'geraet-123' };
  const fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return { json: async () => answer || { token: 'neu' } }; };
  const rankedToken = new Function('ls', 'global', 'googleUser', 'fetch', fn + '; return rankedToken;')(ls, global, () => user || null, fetch);
  return rankedToken().then((token) => ({ token, sent, mem }));
}
const google = { uid: 'konto-1', getIdToken: async () => 'id-token' };

test('Profil-Kennung: Gast behaelt die gespeicherte Kennung', async () => {
  const r = await run({ stored: 'gast' });
  assert.strictEqual(r.token, 'gast');
  assert.strictEqual(r.sent.length, 0);
});

test('Profil-Kennung: mit Google wird trotz gespeicherter Gast-Kennung eine neue geholt', async () => {
  const r = await run({ stored: 'gast', user: google });
  assert.strictEqual(r.token, 'neu');
  assert.strictEqual(r.mem.mg_ranked_token, 'neu');
  assert.strictEqual(r.sent[0].uid, 'konto-1');
  assert.strictEqual(r.sent[0].idToken, 'id-token');
  assert.strictEqual(r.sent[0].token, 'gast');   // Server uebernimmt sie nur, wenn sie zum Konto passt
});

test('Profil-Kennung: mit Google kein Rueckfall auf die Gast-Kennung, wenn der Server ablehnt', async () => {
  const r = await run({ stored: 'gast', user: google, answer: { ok: false, error: 'id_token' } });
  assert.strictEqual(r.token, '');
});
