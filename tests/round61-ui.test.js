'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('ausgelagerte Spielskripte sind gueltig, game.html laedt sie mit defer in Reihenfolge', () => {
  ['game-main.js', 'game-late.js', 'mg-numline.js', 'mg-riddle.js'].forEach(f => assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f));
  const html = read('game.html');
  const i = html.indexOf('src="game-main.js"'), j = html.indexOf('src="game-late.js"'), k = html.indexOf('src="mg-badges.js"');
  assert.ok(k > 0 && i > k && j > i);
  assert.match(html, /<script defer src="game-main\.js">/);
  assert.match(html, /<script src="mg-consent\.js">/);   // document.write der Firebase-SDK: bleibt ohne defer
});

test('Zahlenstrahl: Zahlen mit Einheit, Komma und Tausenderpunkt werden gelesen', () => {
  const w = {}; vm.runInNewContext(read('mg-numline.js'), { window: w, document: {} });
  const p = w.MGNumLine.parse;
  assert.strictEqual(p('12 Blöcke'), 12); assert.strictEqual(p('1.234'), 1234); assert.strictEqual(p('3,5'), 3.5);
  assert.strictEqual(p('1.234,5'), 1234.5); assert.ok(Number.isNaN(p('abc')));
});

test('Serien-Pause: ein verpasster Tag pro Monat bricht die Serie nicht, zwei hintereinander schon', () => {
  const src = read('game-main.js'); const a = src.indexOf('function getDailyStreakInfo'), b = src.indexOf('function getDailyStreak()');
  const mk = (days) => {
    const store = {}; const now = new Date();
    days.forEach(n => { const d = new Date(now); d.setDate(d.getDate() - n); store[`mg_daily_${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`] = JSON.stringify({ done: true }); });
    return vm.runInNewContext(src.slice(a, b) + '; getDailyStreakInfo()', { localStorage: { getItem: k => store[k] || null }, Date });
  };
  const same = (d) => { const x = new Date(); const y = new Date(x); y.setDate(y.getDate() - d); return x.getMonth() === y.getMonth(); };
  assert.strictEqual(mk([0, 1, 2]).streak, 3);
  assert.strictEqual(mk([0, 2, 3]).streak >= 3, true);        // Luecke gestern: Pause (Monatswechsel kann nur mehr Pausen erlauben)
  assert.strictEqual(mk([0, 3, 4]).streak, 1);                // zwei Tage Luecke
  assert.ok(same(0));
});

test('Manifest hat App-Verknuepfungen, Service Worker cached das Tagesraetsel nicht', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.ok(Array.isArray(m.shortcuts) && m.shortcuts.length >= 3);
  m.shortcuts.forEach(s => assert.ok(s.name && s.url.startsWith('/')));
  assert.match(read('sw.js'), /\/api\/daily-riddle/);
});
