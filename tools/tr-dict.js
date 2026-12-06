'use strict';
// Woerterbuch DE -> TR fuer die Uebersetzungs-Werkzeuge (Glossar docs/team/glossar-de-en-tr.json + Ergaenzungen tools/tr-extra.json)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const gl = J('docs/team/glossar-de-en-tr.json'), qs = J('questions.json'), en = J('questions.en.json').q, ae = J('assets/mc/answers.en.json');
let extra = {}; try { extra = J('tools/tr-extra.json'); } catch (e) { /* optional */ }
const de2tr = new Map(), en2tr = new Map(), de2en = new Map();
Object.entries(gl.terms).forEach(([k, t]) => { if (t.tr) { en2tr.set(k.toLowerCase(), t.tr); if (t.de) de2tr.set(t.de, t.tr); } });
Object.entries(ae.toEn || {}).forEach(([d, e]) => de2en.set(d, e));
// DE->EN aus der Position der Anfuehrungszeichen in Frage/funFact
const quoted = (s, o, c) => { const out = []; String(s || '').replace(new RegExp(o + '([^' + c + ']+)' + c, 'g'), (m, n) => out.push(n)); return out; };
qs.forEach((q) => {
  const e = en[q.id]; if (!e) return;
  [['question', 'question'], ['funFact', 'funFact']].forEach(([a, b]) => { const d = quoted(q[a], '„', '“'), n = quoted(e[b], '“', '”'); if (d.length && d.length === n.length) d.forEach((x, i) => { if (!de2en.has(x)) de2en.set(x, n[i]); }); });
  if (q.answer && e.answer && typeof q.answer === 'string' && !de2en.has(q.answer)) de2en.set(q.answer, e.answer);
  if (Array.isArray(q.choices) && Array.isArray(e.choices) && q.choices.length === e.choices.length) q.choices.forEach((x, i) => { if (!de2en.has(x)) de2en.set(x, e.choices[i]); });
});
const composed = new Set();       // zusammengesetzte Begriffe (nicht woertlich im Glossar) fuer TR-OFFEN
const G = (k) => extra['@' + k] || en2tr.get(String(k).toLowerCase()) || null;
const colorOf = (c) => { const w = G(c + ' Wool'); return w ? w.replace(/ Yün$/, '') : null; };
function compose(e) {
  let m;
  if ((m = /^(.+?) (Shulker Box|Banner|Concrete|Glazed Terracotta)$/.exec(e))) {
    const c = colorOf(m[1]); if (c) return m[2] === 'Glazed Terracotta' ? 'Sırlanmış ' + c + ' Terakota' : c + ' ' + ({ 'Shulker Box': 'Shulker Kutusu', Banner: 'Sancak', Concrete: 'Beton' })[m[2]];
  }
  if ((m = /^(.+?) (Stairs|Wall|Fence)$/.exec(e))) {
    const suf = { Stairs: 'Merdiven', Wall: 'Duvar', Fence: 'Çit' }[m[2]];
    const X = m[1]; let base = null;
    const wood = G(X + ' Planks'); if (wood) base = wood.replace(/ (Tahtası|Tahta)$/, '');
    if (!base) for (const k of [X + ' Slab', X + 's Slab', X + ' Bricks Slab', X + ' Brick Slab']) { const v = G(k); if (v) { base = v.replace(/ Basamak$/, ''); break; } }
    if (!base) for (const k of [X, X + 's', X + ' Block', X + ' Bricks']) { const v = G(k); if (v) { base = v; break; } }
    if (base) return base + ' ' + suf;
  }
  if ((m = /^Deepslate (.+ Ore)$/.exec(e))) { const o = G(m[1]); if (o) return 'Kayrak Taşında ' + o; }
  if ((m = /^Cracked (.+)$/.exec(e))) { const o = G(m[1]); if (o) return 'Çatlak ' + o; }
  if ((m = /^Polished (.+)$/.exec(e))) { const o = G(m[1]); if (o) return 'Cilalı ' + o; }
  return null;
}
function tr(de) {
  if (extra[de] !== undefined) return extra[de];
  if (de2tr.has(de)) return de2tr.get(de);
  const e = de2en.get(de); if (e && extra['@' + e] !== undefined) return extra['@' + e];
  if (e && en2tr.has(e.toLowerCase())) return en2tr.get(e.toLowerCase());
  if (e) { const c = compose(e); if (c) { composed.add(de + ' = ' + c); return c; } }
  return null;
}
module.exports = { composed, tr, de2en, gl, qs, en, extra };
