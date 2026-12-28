const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../mg-after.js');
const R = require('../ranked.js');

test('Rekord nur gegenueber einer vorhandenen Bestmarke', () => {
  assert.strictEqual(A.isRecord(0, 500), false);      // erster Lauf
  assert.strictEqual(A.isRecord(500, 500), false);
  assert.strictEqual(A.isRecord(500, 400), false);
  assert.strictEqual(A.isRecord(500, 501), true);
});

test('naechstes Ziel nur mit Daten', () => {
  assert.strictEqual(A.toBeat(0, 5), 0);
  assert.strictEqual(A.toBeat(10, 9), 2);
  assert.strictEqual(A.toBeat(10, 11), 0);
  assert.strictEqual(A.rankGoal(R.rankInfo(960)), 'Noch 40 MMR bis Iron');
  assert.strictEqual(A.rankGoal(R.rankInfo(4500)), '');
});

test('Fehlerliste: jede falsche Frage einmal, unbekannte IDs fallen weg', () => {
  const qs = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const log = [{ id: 2, correct: false, format: 'craft-build' }, { id: 1, correct: true }, { id: 2, correct: false }, { id: 99, correct: false }, { id: 0, correct: false }];
  assert.deepStrictEqual(A.mistakes(log, qs), [{ index: 1, id: 2, build: true }]);
});

test('Uebungsrunde schreibt keine Wertung', () => {
  const html = ['game.html', 'game-main.js', 'game-late.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
  assert.match(html, /function recordCatStat\(cat, correct\) \{\s*if \(!cat \|\| gameMode === 'practice'\) return;/);
  assert.strictEqual((html.match(/if \(!isGuest && gameMode !== 'practice'\) \{ (?:const )?(?:s|stats) ?=/g) || []).length, 3);
  assert.strictEqual((html.match(/if \(gameMode !== 'practice'\) saveTodayState\(state\);/g) || []).length, 2);
});
