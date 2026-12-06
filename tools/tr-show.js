// Zeigt unuebersetzte Fragen kompakt: node tools/tr-show.js <gen|?> <start> <count>
const q = require('../questions.json'), t = require('../questions.tr.json').q;
const gen = process.argv[2], from = +process.argv[3] || 0, n = +process.argv[4] || 50;
const p = q.filter(x => t[x.id] === null && (gen === '?' ? !x.gen : x.gen === gen || (gen.endsWith('*') && (x.gen || '').startsWith(gen.slice(0, -1)))));
console.log('offen:', p.length);
p.slice(from, from + n).forEach(x => console.log(JSON.stringify([x.id, x.type === 'number' ? 'n' : x.fmt === 'tf' ? 't' : 'e', x.question, x.answer, x.unit || '', x.choices || '', x.acceptedAnswers && x.acceptedAnswers.length > 1 ? x.acceptedAnswers.slice(0, 4) : '', x.funFact || '']).slice(0, 380)));
