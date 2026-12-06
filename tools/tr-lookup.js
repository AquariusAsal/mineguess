// node tools/tr-lookup.js "Name1" "Name2" ... (DE- oder EN-Namen) -> TR laut Glossar
const D = require('./tr-dict.js');
process.argv.slice(2).forEach((n) => { let t = D.tr(n); if (t === null) { const g = D.gl.terms[n] || Object.entries(D.gl.terms).find(([k]) => k.toLowerCase() === n.toLowerCase()); t = g ? (g.tr || g[1].tr) : null; } console.log(n, '=>', t); });
