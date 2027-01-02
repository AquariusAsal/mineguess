'use strict';
// Jede Antwort, Auswahl und Zutat hat ein fertiges Inventar-Bild (assets/mc/inv, gerendert aus den Minecraft-Modellen)
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), rd = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const Q = rd('questions.json'), IC = rd('assets/mc/icons.json'), ING = rd('assets/mc/ingredient-icons.json'), CAT = rd('assets/mc/craft-items.json');
const has = (p) => /^inv\//.test(p || '') && fs.existsSync(path.join(root, 'assets/mc', p.replace(/\.png$/, '') + '.png'));
test('Jede Antwort und jede Auswahl hat ein Bild', () => {
  const bad = new Set(); Q.forEach((q) => { if (q.type === 'number' || q.fmt === 'tf') return; [...(q.choices || []), q.answer].forEach((n) => { if (!has(IC[n])) bad.add(n); }); });
  assert.deepStrictEqual([...bad], []);
});
test('Jede Zutat und jedes Ergebnis beim Crafting hat ein Bild', () => {
  const bad = new Set(); Q.filter((q) => q.type === 'crafting').forEach((q) => { [...(q.grid || []).flat(), q.resultKey].forEach((k) => { if (k && !has((ING[k] || {}).icon)) bad.add(k); }); });
  assert.deepStrictEqual([...bad], []); assert.deepStrictEqual(CAT.filter((c) => !has(c.icon)).map((c) => c.key), []);
});
test('Zwei verschiedene Auswahlmoeglichkeiten einer Item-Frage sehen verschieden aus', () => {
  const bad = []; Q.filter((q) => q.choices && q.fmt !== 'tf' && /Blöcke|Items|Essen|Erze/.test(q.category)).forEach((q) => { const p = q.choices.map((c) => IC[c]); if (new Set(p).size < p.length) bad.push(q.id + ': ' + q.choices.join(' / ')); });
  assert.deepStrictEqual(bad, []);
});
test('Jeder Name der Vorschlagsliste hat ein Bild (DE und EN)', () => {
  const bad = new Set(), cats = rd('assets/mc/names.json').categories; for (const k in cats) for (const l of ['de', 'en']) (cats[k][l] || []).forEach((n) => { if (!has(IC[n])) bad.add(n); });
  assert.deepStrictEqual([...bad], []);
});
