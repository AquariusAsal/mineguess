/* MineGuess uebersetzte Fragen (Anzeige), Sprachlader fuer EN und TR. Nur aktiv, wenn die Sprache nicht DE ist (MGI18n.lang). Deutsche Felder der Fragen bleiben unveraendert,
   die Fassung der Sprache L haengt als q[L] (q.en bzw. q.tr) = { question, answer?, acceptedAnswers?, choices?, funFact?, unit? } an der Frage (questions.<L>.json bzw. Server-Payload).
   Fehlt q[L] (null in der Datei), wird Deutsch angezeigt. Antworten prueft answer-check.js in allen Sprachen.
   MGQ.en bedeutet "uebersetzte Anzeige aktiv" (EN oder TR), MGQ.lang ist die Sprache. */
(function (global) {
  'use strict';
  var L = (global.MGI18n && MGI18n.lang) || 'de', en = (L === 'en' || L === 'tr'), EN = null, cats = {}, toEn = {}, toDe = {}, aliases = null, names = null;
  var ready = Promise.resolve();
  function get(u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  if (en) ready = Promise.all([get('questions.' + L + '.json'), get('assets/mc/answers.' + L + '.json')]).then(function (r) {
    if (r[0]) { EN = r[0].q || {}; cats = r[0].categories || {}; }
    if (r[1]) { names = r[1].names || null; toEn = r[1].toEn || r[1].toTr || {}; aliases = r[1].aliases || null; Object.keys(toEn).forEach(function (k) { toDe[String(toEn[k]).toLowerCase()] = k; }); }
  });
  var api = {
    en: en, lang: L, ready: ready,
    attach: function (arr) { if (!en || !EN || !Array.isArray(arr)) return arr; arr.forEach(function (q) { var e = EN[String(q.id)]; if (e) q[L] = e; }); return arr; },
    has: function (q) { return !!(en && q && q[L]); },
    cat: function (n) { return (en && cats[n]) || n; },
    q: function (q) { return (en && q && q[L] && q[L].question) || (q && q.question) || ''; },
    ff: function (q) { return (en && q && q[L] && q[L].funFact) || (q && q.funFact) || ''; },
    unit: function (q) { return (en && q && q[L] && q[L].unit) || (q && q.unit) || ''; },
    ans: function (q) { return (en && q && q[L] && q[L].answer) || (q && q.answer); },
    opt: function (q, n) { if (en && q && q[L] && Array.isArray(q[L].choices) && Array.isArray(q.choices)) { var i = q.choices.indexOf(n); if (i >= 0 && q[L].choices[i]) return q[L].choices[i]; } return n; },
    optEn: function (enOpts, deOpts, n) { if (en && Array.isArray(enOpts) && Array.isArray(deOpts)) { var i = deOpts.indexOf(n); if (i >= 0 && enOpts[i]) return enOpts[i]; } return n; },
    loc: function (n) { return en ? (toEn[n] || n) : n; },
    deName: function (n) { return en ? (toDe[String(n).toLowerCase()] || n) : n; },
    byId: function (id) { return (en && EN && id != null) ? (EN[String(id)] || null) : null; },
    names: function () { return en ? names : null; },
    aliases: function () { return en ? aliases : null; }
  };
  global.MGQ = api;
})(window);
