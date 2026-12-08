// Hoeher/Tiefer: jeder Name aus pairs.json hat eine englische und tuerkische Fassung
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const json = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));

test('Hoeher/Tiefer: alle Itemnamen sind uebersetzt', () => {
  const names = [...new Set(json('pairs.json').measures.flatMap((m) => m.items.map((i) => i.name)))];
  for (const lang of ['en', 'tr']) {
    const a = json('assets/mc/answers.' + lang + '.json'), map = a.toEn || a.toTr, dict = json('i18n-' + lang + '.json');
    assert.deepStrictEqual(names.filter((n) => !map[n] && !dict[n]), [], lang);
  }
});
