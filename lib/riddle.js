// Raetsel des Tages: ein Crafting-Raetsel pro Tag (Europe/Berlin), fuer alle gleich, deterministisch nach Datum.
// Nur Auswahlantworten (4 Optionen, keine Freitexteingabe), keine Personendaten. Der Server liefert die Loesung erst bei richtiger Wahl oder Aufgabe.
'use strict';
const hash = (str) => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const berlinDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d || new Date());

function create(getQuestions, isBlocked) {
  const cache = { day: null, data: null };
  function build(day) {
    const all = (getQuestions() || []).filter(q => q.type === 'crafting' && q.grid && q.answer && !isBlocked(q.id));
    const byAnswer = new Map();   // ein Vertreter je Antwortname (stabil: kleinste id)
    all.forEach(q => { const c = byAnswer.get(q.answer); if (!c || q.id < c.id) byAnswer.set(q.answer, q); });
    const names = [...byAnswer.keys()].sort();
    if (names.length < 4) return null;
    // Tagesraetsel: eher leichte bis mittlere Rezepte (tier <= 3), sonst alle
    let pool = names.filter(n => (byAnswer.get(n).tier || 0) <= 3); if (pool.length < 10) pool = names;
    const r = rng(hash('riddle|' + day));
    const answer = pool[Math.floor(r() * pool.length)];
    const others = names.filter(n => n !== answer);
    const picked = [];
    while (picked.length < 3) { const i = Math.floor(r() * others.length); picked.push(others.splice(i, 1)[0]); }
    const opts = [answer, ...picked];
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    const q = byAnswer.get(answer);
    return { day, q, answer, opts, reps: opts.map(n => byAnswer.get(n)) };
  }
  const today = () => { const day = berlinDay(); if (cache.day !== day) { cache.day = day; cache.data = build(day); } return cache.data; };
  const label = (rep, lang) => (lang === 'en' && rep.en && rep.en.answer) || (lang === 'tr' && rep.tr && rep.tr.answer) || rep.answer;
  const lang = (l) => (l === 'en' || l === 'tr' ? l : 'de');
  return {
    view(l) {
      const d = today(); if (!d) return null; const L = lang(l);
      return { ok: true, date: d.day, questionId: d.q.id, grid: d.q.grid, shapeless: !!d.q.shapeless, resultCount: d.q.resultCount || 1,
        options: d.opts.map((n, i) => ({ id: i, label: label(d.reps[i], L) })), maxTries: 3 };
    },
    // option: Index 0-3 (oder null bei giveUp); date muss "heute" sein (sonst date_changed)
    check(body, l) {
      const d = today(); if (!d) return { status: 503, body: { ok: false } };
      const b = body || {}, L = lang(l);
      if (String(b.date || '') !== d.day) return { status: 409, body: { ok: false, error: 'date_changed', date: d.day } };
      const giveUp = b.giveUp === true;
      const opt = Number.isInteger(b.option) && b.option >= 0 && b.option < d.opts.length ? b.option : null;
      if (!giveUp && opt === null) return { status: 400, body: { ok: false } };
      const correct = !giveUp && d.opts[opt] === d.answer;
      const out = { ok: true, date: d.day, correct };
      if (correct || giveUp) {
        const ff = (L === 'en' && d.q.en && d.q.en.funFact) || (L === 'tr' && d.q.tr && d.q.tr.funFact) || d.q.funFact || '';
        Object.assign(out, { answerId: d.opts.indexOf(d.answer), answer: label(d.q, L), funFact: ff, resultKey: d.q.resultKey || null });
      }
      return { status: 200, body: out };
    },
  };
}
module.exports = { create, berlinDay, hash };
