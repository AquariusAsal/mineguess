'use strict';
// Landschaft (mg-world.js): jedes Biom laesst sich bauen, bleibt im Rahmen und verweist nur auf vorhandene Texturen
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const W = require('../mg-world.js'), dir = path.join(__dirname, '..', 'assets', 'mc', 'block');
test('Biome der Landschaft sind vollstaendig', () => assert.deepStrictEqual(W.biomes, ['plains', 'forest', 'cherry', 'desert', 'snow']));
for (const b of W.biomes) test('Landschaft ' + b + ': Texturen vorhanden, Dreiecke im Rahmen', () => {
  const r = W.build(b, 0), low = W.build(b, 2);
  const miss = Object.keys(r.mesh).filter((n) => n[0] !== '_' && n !== 'window' && !fs.existsSync(path.join(dir, (W.FILE[n] || n) + '.png')));
  assert.deepStrictEqual(miss, []); assert.ok(r.tris > 20000 && r.tris < 260000, String(r.tris)); assert.ok(low.tris < r.tris * 0.75, low.tris + ' gegen ' + r.tris);
});
