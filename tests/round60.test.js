const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { startServer, post } = require('./helpers.js');
const T = require('../lib/telemetry.js');

const TOKEN = 'ein-langes-admin-token-1234567890';
const H = { Authorization: 'Bearer ' + TOKEN };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const getJ = async (url, headers) => { const r = await fetch(url, { headers: headers || {} }); let body = null; try { body = await r.json(); } catch (e) {} return { status: r.status, body }; };

test('R60 Meldungsbereinigung: keine URLs, Queries, Adressen, Eingaben, Codes oder Tokens', () => {
  const dirty = 'Fehler bei https://mineguess.example/game.html?room=ABC123&token=eyJhbGciOiJIUzI1NiJ9 fuer max@mail.de, Name "Geheimer Spieler", Code ABC123, Zahl 4711, abcdefghijklmnopqrstuvwxyzabc';
  const c = T.cleanMessage(dirty);
  for (const bad of ['mineguess.example', 'room=', 'eyJ', 'max@mail.de', 'Geheimer', 'ABC123', '4711', 'abcdefghijklmnopqrstuvwxyzabc']) assert.ok(!c.includes(bad), bad + ' in: ' + c);
  assert.strictEqual(T.cleanMessage("Cannot read properties of undefined (reading 'score')"), "Cannot read properties of undefined (reading 'score')");
  assert.ok(!T.cleanMessage('Unexpected token \'M\', "Mein Passwort" is not valid JSON').includes('Passwort'));
  assert.ok(T.cleanMessage('x '.repeat(500)).length <= 160);
});

test('R60 Zusammenzaehlen, Obergrenze, Loeschfristen 30/90 Tage, sparsames Schreiben', () => {
  const data = {}; let writes = 0, t = Date.parse('2026-12-07T12:00:00Z');
  const tel = T.create({ store: { get: (k) => data[k], set: (k, v) => { data[k] = v; writes++; } }, root: path.join(__dirname, '..'), now: () => t });
  const e = { type: 'TypeError', message: 'kaputt', file: 'https://x.test/mg-i18n.js?v=1', line: 5, page: '/game.html?c=geheim', version: 'v1' };
  tel.addError(e); tel.addError(e); tel.addError(Object.assign({}, e, { file: 'fremd.js', page: 'nix.html' }));
  tel.addStep('open'); tel.addStep('open');
  assert.strictEqual(writes, 0, 'erst beim Sammelschreiben');
  tel.flush(); assert.strictEqual(writes, 2); tel.flush(); assert.strictEqual(writes, 2);
  const list = tel.errorList().items;
  assert.strictEqual(list.length, 2);
  assert.deepStrictEqual([list[0].count, list[0].file, list[0].page], [2, 'mg-i18n.js', 'game.html']);
  assert.deepStrictEqual([list[1].file, list[1].page], ['', '']);
  assert.ok(!JSON.stringify(data).includes('geheim'));
  assert.strictEqual(tel.funnelList().days[0].counts.open, 2);
  assert.strictEqual(tel.addStep('frei_erfunden'), false);
  for (let i = 0; i < 400; i++) tel.addError({ message: 'm' + 'x'.repeat(i % 20) + ' y'.repeat(Math.floor(i / 20)) });
  assert.ok(tel.errorList().items.length <= T.MAX_ERRORS); assert.ok(tel.errorList().dropped > 0);
  t += 31 * 86400000; assert.strictEqual(tel.errorList().items.length, 0); assert.strictEqual(tel.funnelList().days.length, 1);
  t += 60 * 86400000; assert.strictEqual(tel.funnelList().days.length, 0);
  tel.flush(); assert.deepStrictEqual(data.funnel, {}); assert.deepStrictEqual(data.errlog, {});
});

test('R60 HTTP: nur mit Einwilligung, Groessenlimit, Drosselung still, Admin geschuetzt, nichts Persoenliches gespeichert', async () => {
  const S = await startServer({ ADMIN_TOKEN: TOKEN, TELEMETRY_FLUSH_MS: '300' });
  try {
    const err = { consent: true, type: 'TypeError', message: 'boom', file: 'mg-i18n.js', line: 3, page: 'game.html', version: 'v1', name: 'SpielerName', room: 'abc123' };
    assert.strictEqual((await post(S.url + '/api/client-error', Object.assign({}, err, { consent: undefined }))).status, 400);
    assert.strictEqual((await post(S.url + '/api/funnel', { step: 'open' })).status, 400);
    assert.strictEqual((await post(S.url + '/api/funnel', { consent: true, step: 'x' })).status, 400);
    assert.strictEqual((await post(S.url + '/api/client-error', err)).status, 204);
    assert.strictEqual((await post(S.url + '/api/funnel', { consent: true, step: 'room_joined' })).status, 204);
    assert.strictEqual((await post(S.url + '/api/client-error', Object.assign({}, err, { message: 'a'.repeat(4000) }))).status, 413);
    for (let i = 0; i < 25; i++) assert.strictEqual((await post(S.url + '/api/client-error', err)).status, 204);
    assert.strictEqual((await getJ(S.url + '/api/admin/errors')).status, 401);
    const list = (await getJ(S.url + '/api/admin/errors', H)).body;
    assert.strictEqual(list.items.length, 1);
    assert.ok(list.items[0].count <= 22, 'gedrosselt: ' + list.items[0].count);
    assert.strictEqual((await getJ(S.url + '/api/admin/funnel', H)).body.days[0].counts.room_joined, 1);
    await wait(2800);
    const stored = fs.readFileSync(path.join(S.dataDir, 'errlog.json'), 'utf8') + fs.readFileSync(path.join(S.dataDir, 'funnel.json'), 'utf8');
    for (const bad of ['SpielerName', 'abc123', '127.0.0.1']) assert.ok(!stored.includes(bad), bad);
    assert.strictEqual((await post(S.url + '/api/admin/errors-clear', {}, H)).body.error, 'confirm_required');
    assert.strictEqual((await post(S.url + '/api/admin/errors-clear', { confirm: true }, H)).status, 200);
    assert.strictEqual((await getJ(S.url + '/api/admin/errors', H)).body.items.length, 0);
    assert.strictEqual((await fetch(S.url + '/lib/telemetry.js')).status, 404);
  } finally { S.stop(); }
});

test('Startseite wird erst mit Einwilligung gezaehlt, auch nachtraeglich, mit YouTube-Herkunft', () => {
  const vm = require('vm');
  const run = (search) => {
    const sent = [], on = {};
    let consent = false;
    const w = {
      location: { pathname: '/', search, origin: 'https://x' },
      MGConsent: { statsAllowed: () => consent },
      fetch: (u, o) => { sent.push(JSON.parse(o.body).step); return Promise.resolve(); },
      addEventListener: () => {},
      document: { addEventListener: (n, f) => { on[n] = f; } },
    };
    w.window = w;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'mg-telemetry.js'), 'utf8'), w);
    on.DOMContentLoaded();
    assert.strictEqual(sent.length, 0);
    consent = true; on['mg-consent'](); on['mg-consent']();
    return sent;
  };
  assert.deepStrictEqual(run('?von=yt'), ['start_open', 'from_youtube']);
  assert.deepStrictEqual(run('?von=ytx'), ['start_open']);
  assert.ok(T.STEPS.includes('start_open') && T.STEPS.includes('from_youtube'));
});
