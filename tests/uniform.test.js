'use strict';
// Statische Einheits-Pruefung: gemeinsame Helfer statt Sonderloesungen, keine doppelten Renderer.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8') + (f === 'game.html' ? ['game-main.js', 'game-late.js'].map(x => '\n<script>' + fs.readFileSync(path.join(root, x), 'utf8') + '</script>').join('') : '');
const pages = ['game.html', 'multiplayer.html'];

function inline(html) {
  const out = []; const re = /<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/g; let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out.join('\n');
}

test('keine doppelt definierten Top-Level-Funktionen in Seiten-Skripten', () => {
  for (const p of pages) {
    const code = inline(read(p)); const seen = {}; const dup = [];
    const re = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm; let m;
    while ((m = re.exec(code))) { if (seen[m[1]]) dup.push(m[1]); seen[m[1]] = 1; }
    assert.deepStrictEqual(dup, [], p + ': doppelte Funktionen ' + dup.join(','));
  }
});

test('beide Seiten nutzen die gemeinsamen Helfer (MGQ, MGIso/Icons, Emote, i18n)', () => {
  for (const p of pages) {
    const h = read(p);
    for (const s of ['mg-qen.js', 'mg-i18n.js', 'mg-iso.js', 'mg-fpv.js', 'mg-emote.js'])
      assert.ok(h.includes(s), p + ' bindet ' + s + ' nicht ein');
    assert.ok(/MGQ\.unit\(/.test(h), p + ': Einheit nicht ueber MGQ.unit');
    assert.ok(/MGQ\.q\(/.test(h), p + ': Frage nicht ueber MGQ.q');
  }
});

test('Antwort-Reaktion falsch: Sprechblase + Pose in beiden Seiten', () => {
  for (const p of pages) {
    const code = inline(read(p));
    assert.ok(/say\([^;]*'wrong'/.test(code), p + ': keine Sprechblase wrong');
    assert.ok(/react\([^;]*'wrong'/.test(code) || /react\('player', tmo/.test(code), p + ': keine Pose wrong');
  }
});

test('keine eigenen Item-Renderer ausserhalb mg-iso/mg-icons', () => {
  for (const p of pages) {
    const code = inline(read(p));
    assert.ok(!/function\s+(renderIso|drawIso|isoIcon)\b/.test(code), p + ': eigener Iso-Renderer');
  }
});
