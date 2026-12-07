// QR-Code: jeder erzeugte Code wird mit einem echten Decoder gelesen (ffmpeg-Filter quirc), falls vorhanden.
// Ohne ffmpeg (z. B. CI) gelten die festen Vergleichswerte, die mit quirc geprueft wurden.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { matrix } = require('../mg-qr.js');

const LINK = 'https://mineguess.onrender.com/multiplayer.html?room=epiccreeper42';
const SAMPLES = ['A', LINK, LINK + 'x'.repeat(20), 'ü'.repeat(40), 'y'.repeat(150), 'z'.repeat(213)];
const hash = (t) => crypto.createHash('sha256').update(matrix(t).map((r) => r.join('')).join('\n')).digest('hex').slice(0, 16);

function pgm(m) {
  const scale = 6, n = (m.length + 8) * scale, buf = Buffer.alloc(n * n, 255);
  m.forEach((row, y) => row.forEach((v, x) => {
    if (v) for (let i = 0; i < scale; i++) buf.fill(0, ((y + 4) * scale + i) * n + (x + 4) * scale, ((y + 4) * scale + i) * n + (x + 5) * scale);
  }));
  return Buffer.concat([Buffer.from(`P5\n${n} ${n}\n255\n`), buf]);
}
const hasQuirc = /\bquirc\b/.test(spawnSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8', timeout: 20000 }).stdout || '');

test('QR: echter Decoder liest genau den Text', { skip: !hasQuirc && 'ffmpeg mit quirc fehlt' }, () => {
  const file = path.join(os.tmpdir(), 'mg-qr-test-' + process.pid + '.pgm');
  try {
    for (const text of SAMPLES) {
      fs.writeFileSync(file, pgm(matrix(text)));
      const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'quirc,metadata=print:file=-', '-f', 'null', '-'], { encoding: 'utf8', timeout: 30000 });
      const found = /lavfi\.quirc\.0\.payload=(.*)/.exec(r.stdout || '');
      assert.ok(found, 'nicht lesbar: ' + text.slice(0, 30) + ' (' + text.length + ') ' + r.stderr);
      assert.strictEqual(found[1].trim(), text);
    }
  } finally { fs.rmSync(file, { force: true }); }
});

test('QR: Aufbau und Grenzen', () => {
  const m = matrix(LINK);
  assert.strictEqual(m.length, m[0].length);
  assert.strictEqual((m.length - 17) % 4, 0);
  assert.deepStrictEqual(m[0].slice(0, 8), [1, 1, 1, 1, 1, 1, 1, 0]);   // Suchmuster
  assert.strictEqual(matrix('z'.repeat(213)).length, 57);              // Version 10
  assert.throws(() => matrix('z'.repeat(214)));
});

test('QR: unveraendert gegenueber dem geprueften Stand', () => {
  assert.strictEqual(hash(LINK), 'f107013ea9e72a0e');
});
