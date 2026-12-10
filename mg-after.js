/* Rundenende: echter Rekord, naechstes Ziel und die Fehlerliste fuer die Uebungsrunde. Reine Funktionen ohne DOM und ohne Speicher. */
(function (root) {
  'use strict';
  function n(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; }
  // Rekord nur gegenueber einer vorhandenen Bestmarke (der erste Lauf legt sie nur an)
  function isRecord(prevBest, score) { return n(prevBest) > 0 && n(score) > n(prevBest); }
  // Wie viel fehlt, um die Bestmarke zu uebertreffen (0 = nichts anzuzeigen)
  function toBeat(prevBest, score) { var p = n(prevBest), s = n(score); return p > 0 && s <= p ? p - s + 1 : 0; }
  // rank = Ergebnis von MGRanked.rankInfo
  function rankGoal(rank) { return rank && rank.nextName && rank.toNext > 0 ? 'Noch ' + rank.toNext + ' MMR bis ' + rank.nextName : ''; }
  // Jede falsch beantwortete Frage einmal (nach ID), mit dem Hinweis, ob sie als Bau-Aufgabe gestellt war
  function mistakes(log, questions) {
    var seen = {}, out = [], at = {};
    (questions || []).forEach(function (q, i) { if (q && n(q.id)) at[n(q.id)] = i; });
    (log || []).forEach(function (e) {
      var id = n(e && e.id);
      if (!id || e.correct || seen[id] || at[id] === undefined) return;
      seen[id] = true;
      out.push({ index: at[id], id: id, build: e.format === 'craft-build' });
    });
    return out;
  }
  var api = { isRecord: isRecord, toBeat: toBeat, rankGoal: rankGoal, mistakes: mistakes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MGAfter = api;
})(typeof window !== 'undefined' ? window : this);
