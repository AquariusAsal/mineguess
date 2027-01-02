// Erzeugt assets/mc/names.json: saubere Namenslisten je Fragekategorie fuer die Autovervollstaendigung (DE/EN/TR).
// Regeln: nur kurze Namen (keine Saetze, Zahlen, Satzzeichen), Mobs nur echte Mobs (Spawn-Ei-Icon oder Mob-Frage-Name),
// Duplikate nach Normalisierung (i/ı, Gross/Klein, Akzente) entfernt. Aufruf: node tools/gen-names.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const qs = J('questions.json');
const EN = J('questions.en.json'); const en = EN.q || EN;
const TRF = J('questions.tr.json'); const tr = TRF.q || TRF;
const icons = J('assets/mc/icons.json');
const ansEn = J('assets/mc/answers.en.json').toEn || {};
const ansTr = J('assets/mc/answers.tr.json').toTr || {};

const LANGS = ['de', 'en', 'tr'];
const fold = (s) => s.toLowerCase().replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ä/g, 'a').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
// Form eines Namens: kurz, keine Zahlen/Satzzeichen, kein Satzanfang
const shapeOk = (s) => typeof s === 'string' && s.length >= 2 && s.length <= 30 && s.trim().split(/\s+/).length <= 4 &&
  !/[0-9.,:;?!\/()+=%„“”"]/.test(s) && !/^(ein|eine|der|die|das|bir|a|an|the)\s/i.test(s) && /\p{L}/u.test(s) &&
  !/_/.test(s) && s.trim().split(/\s+/).slice(1).every((w) => /^(ve|and|und|of|the|on|a|with|mit|auf|einem|einer|o['’].*)$/i.test(w) || /^\p{Lu}/u.test(w));   // Satzfragmente ("Anında buharlaşır") raus

// Uebersetzungen aus gequoteten Namen in Frage/Fakt (DE „X“ <-> EN “X” <-> TR „X“, gleiche Position)
const Q = /[„“”]([^„“”]{1,40})[“”]/g;
const quotes = (s) => { const o = []; let m; Q.lastIndex = 0; while ((m = Q.exec(s || ''))) o.push(m[1]); return o; };
const toEn = Object.assign({}, ansEn), toTr = Object.assign({}, ansTr);
qs.forEach((x) => {
  const a = quotes(x.question), e = en[x.id], t = tr[x.id];
  if (e) { const b = quotes(e.question); if (a.length && a.length === b.length) a.forEach((n, i) => { if (!toEn[n]) toEn[n] = b[i]; }); }
  if (t) { const c = quotes(t.question); if (a.length && a.length === c.length) a.forEach((n, i) => { if (!toTr[n]) toTr[n] = c[i]; }); }
});

// Mob-Namen (DE)
const mobs = new Set();
Object.keys(icons).forEach((k) => { if (/spawn_egg/.test(icons[k]) && shapeOk(k)) mobs.add(k); });
qs.forEach((x) => {
  const g = (x.gen || '').replace(/^d2_/, '');
  if (['mob_height', 'mob_width', 'cmp_height', 'cmp_width', 'w2_mob_health'].includes(g)) quotes(x.question).forEach((n) => { if (shapeOk(n)) mobs.add(n); });
  if (g === 'mob_by_size' && shapeOk(x.answer)) mobs.add(x.answer);
});

const out = { v: 1, categories: {} };
function put(cat, de, enName, trName) {
  const c = (out.categories[cat] = out.categories[cat] || { de: [], en: [], tr: [], _seen: { de: new Set(), en: new Set(), tr: new Set() } });
  [['de', de], ['en', enName], ['tr', trName]].forEach(([l, n]) => {
    if (!n || !shapeOk(n)) return;
    const k = fold(n); if (!k || c._seen[l].has(k)) return;
    c._seen[l].add(k); c[l].push(n);
  });
}
// Mobs: nur echte Mobs
[...mobs].forEach((n) => put('Mobs', n, toEn[n], toTr[n]));
// uebrige Kategorien: Freitext-Antworten (keine Zahlen/Optionen/Wahr-Mythos) in Kurzform
qs.forEach((x) => {
  if (x.category === 'Mobs' || x.type === 'number' || typeof x.answer !== 'string' || Array.isArray(x.choices)) return;
  if (/^(wahr|mythos)$/i.test(x.answer) || !shapeOk(x.answer)) return;
  put(x.category, x.answer, (en[x.id] && en[x.id].answer) || toEn[x.answer], (tr[x.id] && tr[x.id].answer) || toTr[x.answer]);
});
// Items: alle Zutaten/Gegenstaende und die Nicht-Mob-Antworten der Kategorie Mobs (Drops, Futter), damit jede Antwort in der Liste steht
const craftTr = (J('assets/mc/craft-items.tr.json').names) || {};
J('assets/mc/craft-items.json').forEach((i) => put('Items', i.de, i.en, craftTr[i.key]));
qs.forEach((x) => {
  if (x.category !== 'Mobs' || x.type === 'number' || Array.isArray(x.choices) || mobs.has(x.answer) || !shapeOk(x.answer)) return;
  put('Items', x.answer, (en[x.id] && en[x.id].answer) || toEn[x.answer], (tr[x.id] && tr[x.id].answer) || toTr[x.answer]);
});
Object.keys(out.categories).forEach((k) => {
  const c = out.categories[k]; delete c._seen;
  LANGS.forEach((l) => c[l].sort((a, b) => a.localeCompare(b, l)));
});
fs.writeFileSync(path.join(root, 'assets/mc/names.json'), JSON.stringify(out));
Object.keys(out.categories).forEach((k) => console.log(k, out.categories[k].de.length, out.categories[k].en.length, out.categories[k].tr.length));
