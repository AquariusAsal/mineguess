// Schreibt docs/team/TR-OFFEN.md neu: Stand, nicht uebersetzte Fragen je Generator, ergaenzte/zusammengesetzte Begriffe mit Frage-IDs
const fs = require('fs'), path = require('path');
const D = require('./tr-dict.js');
const root = path.join(__dirname, '..');
const t = JSON.parse(fs.readFileSync(path.join(root, 'questions.tr.json'), 'utf8')).q;
const total = D.qs.length, done = Object.values(t).filter(Boolean).length;
const pend = {}; D.qs.forEach((x) => { if (!t[x.id]) (pend[x.gen || 'handgeschrieben'] = pend[x.gen || 'handgeschrieben'] || []).push(x.id); });
const used = {}; // Begriff -> IDs (nur erste 6)
D.qs.forEach((x) => { if (!t[x.id]) return; const names = new Set(); (x.question + ' ' + (x.funFact || '')).replace(/„([^“]+)“/g, (m, n) => names.add(n)); if (typeof x.answer === 'string') names.add(x.answer); (x.choices || []).forEach((c) => names.add(c)); names.forEach((n) => { (used[n] = used[n] || []).push(x.id); }); });
const lines = ['# Türkisch: offene Punkte (Backend/Übersetzung)', '', 'Stand: ' + done + ' von ' + total + ' Fragen übersetzt, ' + (total - done) + ' offen (null). Erzeugt mit `node tools/tr-offen.js`.', '',
  '## Noch nicht übersetzt (Generator/Gruppe: Anzahl)', ''];
Object.entries(pend).sort((a, b) => b[1].length - a[1].length).forEach(([k, v]) => lines.push('- ' + k + ': ' + v.length + ' (z. B. ' + v.slice(0, 4).join(', ') + ')'));
lines.push('', '## Begriffe, die NICHT wörtlich im Glossar stehen (eigene Ergänzung oder Zusammensetzung, bitte prüfen)', '', '| Deutsch | Türkisch | Art | Fragen-IDs (Auswahl) |', '|---|---|---|---|');
const rows = [];
Object.keys(used).forEach((n) => {
  const e = D.de2en.get(n); const viaExtra = D.extra[n] !== undefined || (e && D.extra['@' + e] !== undefined);
  const trv = D.tr(n); if (trv === null) return;
  const comp = [...D.composed].some((s) => s.startsWith(n + ' = '));
  if (viaExtra || comp) rows.push([n, trv, viaExtra ? 'ergänzt (eigenes Wissen)' : 'zusammengesetzt', used[n].slice(0, 5).join(', ')]);
});
rows.sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach((r) => lines.push('| ' + r.join(' | ') + ' |'));
lines.push('', '## Hinweise', '', '- Glossar-Begriffe mit Status UNSICHER (Strukturen, Einheiten wie stack/yuva, Doğru/Efsane) sind in docs/team/GLOSSAR-DE-EN-TR.md markiert; Fragen, die sie verwenden, erben die Unsicherheit.', '- Nicht übersetzbare Wortspiele (Eintrag null): bisher keine entdeckt.', '- Handübersetzungen liegen in tools/tr-manual/*.json (kompakte Zeilen, Format siehe tools/gen-tr.js `manualRow`).');
fs.writeFileSync(path.join(root, 'docs/team/TR-OFFEN.md'), lines.join('\n') + '\n');
console.log(done, total, rows.length);
