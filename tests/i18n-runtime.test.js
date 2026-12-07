'use strict';
// Laufzeit-Texte (JS, Inline-Skripte, Template-Strings, Server-Meldungen) muessen in EN und TR uebersetzt werden.
// Neuer Text ohne Eintrag: in i18n-en.json und i18n-tr.json ergaenzen; nur Nicht-Oberflaechentexte in i18n-runtime.allow.json.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { collect, missing, translator, segments, joined } = require('./i18n-scan.js');

test('Sammler findet zusammengesetzte und HTML-Texte', () => {
  const lits = joined("x.textContent = 'Noch ' + n + ' Versuche'; y.innerHTML = `<b>${a}</b> hat gewonnen`; // 'Kommentar'");
  assert.deepStrictEqual(lits.map((l) => l.split('\u0001').join('{}')), ['Noch {} Versuche', '<b>{}</b> hat gewonnen']);
  assert.ok(segments('<p title="Zur Hilfe">Zu niedrig</p>').includes('Zu niedrig'));
  const found = collect();
  assert.ok(found.size > 1000, 'zu wenige Texte gefunden: ' + found.size);
  assert.ok(found.has('Zu niedrig') && found.has('Raum voll.'), 'Spiel- und Servertexte werden erfasst');
});

for (const lang of ['en', 'tr']) {
  test('alle Laufzeit-Texte haben eine Uebersetzung: ' + lang, async () => {
    const miss = await missing(lang);
    assert.strictEqual(miss.length, 0, miss.length + ' Texte ohne ' + lang + '-Eintrag:\n' + miss.slice(0, 60).map((m) => ' - ' + m.file + ': ' + m.text).join('\n'));
  });

  test('zusammengesetzte Saetze, wie sie im Spiel erscheinen: ' + lang, async () => {
    const { api } = await translator(lang);
    const shown = ['Zu niedrig', 'Zu hoch – aber nah dran!', 'Versuch 2/3', 'Falsch – versuch nochmal!', 'Zeit abgelaufen!', 'über 500', '150 Pkt. diese Frage',
      'Tipp 2: Die Antwort hat', '7 Buchstaben', '(-200 Pkt.)', 'Reihe 1, Spalte 2: Stock', '3 von 4 Slots richtig', 'Noch 2 Prüfungen übrig', 'Alex wirklich aus den Freunden entfernen?',
      'Serie 1/3 (noch 2 Gewinnrunden)', 'Alex gewinnt die Runde.', 'Alex hat ein Totem verdient', 'Einstellungen: 10 Runden · 20 s · Gemischt · max. 8 Spieler',
      'Raum "ABCD" nicht gefunden.', 'Antwort abgegeben: 12', 'Noch 40 MMR bis Iron', '12 Fragen in 2 Kategorie(n)', '3 von 5 richtig · 400 Punkte', 'Leben: 2 von 3',
      'Richtig. Kuh: 3, das ist höher als Huhn (1).', 'Der Skin ist zu groß (300,5 KB, erlaubt sind 256 KB). Bitte eine stärker komprimierte PNG wählen.'];
    const same = shown.filter((s) => api.t(s) === s);
    assert.deepStrictEqual(same, [], 'bleibt deutsch');
  });
}

test('tuerkisch: Knopftexte in Befehlsform, keine toten Schluessel', async () => {
  const { dict } = await translator('tr');
  assert.strictEqual(dict['Antworten@button'], 'Cevapla');
  assert.strictEqual(dict['Antworten'], 'Cevaplar');
  for (const lang of ['en', 'tr']) {
    const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'i18n-' + lang + '.json'), 'utf8'));
    const dead = Object.keys(d).filter((k) => k !== k.replace(/\s+/g, ' ').trim());
    assert.deepStrictEqual(dead, [], 'Schluessel mit ueberzaehligen Leerzeichen greifen nie (' + lang + ')');
  }
});
