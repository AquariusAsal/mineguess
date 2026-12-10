/* MineGuess Lernstand, nur im Browser: Wissensluecken je Kategorie (aus mg_cat_stats minus Stand beim Zuruecksetzen,
   mg_cat_base) und Wochenrueckblick (mg_week = Tageswerte der letzten 7 Tage). Nichts davon geht an den Server. */
(function (global) {
  'use strict';
  var MIN = 10, DAYS = 7;
  function read(k) { try { var v = JSON.parse(localStorage.getItem(k) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function key(back) {
    var d = new Date(); d.setDate(d.getDate() - back);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function week() {   // liest und loescht alles ausserhalb der letzten 7 Tage
    var all = read('mg_week'), keep = {}, changed = false, i;
    for (i = 0; i < DAYS; i++) { var k = key(i); if (all[k]) keep[k] = all[k]; }
    changed = Object.keys(all).length !== Object.keys(keep).length;
    if (changed) write('mg_week', keep);
    return keep;
  }
  function record(cat, correct) {
    if (!cat) return;
    var w = week(), k = key(0), d = w[k] || { n: 0, c: 0, cats: {} };
    d.n++; if (correct) d.c++;
    var x = d.cats[cat] || [0, 0]; x[1]++; if (correct) x[0]++; d.cats[cat] = x;
    w[k] = d; write('mg_week', w);
  }
  function summary() {
    var w = week(), n = 0, c = 0, cats = {}, streak = 0, i;
    Object.keys(w).forEach(function (k) {
      n += w[k].n || 0; c += w[k].c || 0;
      Object.keys(w[k].cats || {}).forEach(function (cat) { var x = cats[cat] || [0, 0]; x[0] += w[k].cats[cat][0]; x[1] += w[k].cats[cat][1]; cats[cat] = x; });
    });
    // Serie: Tage in Folge bis heute (heute noch ohne Spiel zaehlt die Serie bis gestern)
    for (i = w[key(0)] ? 0 : 1; i < DAYS && w[key(i)]; i++) streak++;
    var best = Object.keys(cats).filter(function (k) { return cats[k][1] >= 3; })
      .sort(function (a, b) { return cats[b][0] / cats[b][1] - cats[a][0] / cats[a][1] || cats[b][1] - cats[a][1]; })[0] || null;
    return { answered: n, correct: c, rate: n ? c / n : 0, best: best, streak: streak };
  }
  function gaps() {   // schwaechste zuerst; unter MIN Antworten ohne Bewertung ans Ende
    var s = read('mg_cat_stats'), base = read('mg_cat_base');
    return Object.keys(s).map(function (k) {
      var b = base[k] || {}, total = Math.max(0, (Number(s[k].t) || 0) - (Number(b.t) || 0)), ok = Math.max(0, (Number(s[k].c) || 0) - (Number(b.c) || 0));
      ok = Math.min(ok, total);
      return { category: k, total: total, correct: ok, rated: total >= MIN, rate: total ? ok / total : 0 };
    }).filter(function (e) { return e.total > 0; }).sort(function (a, b) {
      if (a.rated !== b.rated) return a.rated ? -1 : 1;
      return a.rated ? a.rate - b.rate || b.total - a.total : b.total - a.total;
    });
  }
  function reset() { write('mg_cat_base', read('mg_cat_stats')); write('mg_week', {}); }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function catName(n) { return global.MGQ ? MGQ.cat(n) : n; }
  function render(box, onPractice) {
    box.textContent = '';
    var w = summary(), week_ = el('section', 'learn-week');
    week_.appendChild(el('h3', 'learn-h', t('Deine letzten 7 Tage')));
    if (!w.answered) week_.appendChild(el('p', 'learn-note', t('Noch keine Antworten in den letzten 7 Tagen.')));
    else {
      var grid = el('dl', 'learn-grid');
      [[t('Fragen'), String(w.answered)], [t('Richtig'), Math.round(w.rate * 100) + '%'], [t('Beste Kategorie'), w.best ? catName(w.best) : '–'], [t('Tage in Folge'), String(w.streak)]].forEach(function (p) {
        var d = el('div'); d.appendChild(el('dt', '', p[0])); d.appendChild(el('dd', '', p[1])); grid.appendChild(d);
      });
      week_.appendChild(grid);
    }
    box.appendChild(week_);
    var list = gaps(), sec = el('section', 'learn-gaps');
    sec.appendChild(el('h3', 'learn-h', t('Wissenslücken (schwächste zuerst)')));
    if (!list.length) sec.appendChild(el('p', 'learn-note', t('Noch keine Daten – spiel ein paar Runden!')));
    list.forEach(function (g) {
      var row = el('div', 'cat-stat-row'), name = el('span', 'cat-stat-name', catName(g.category));
      row.appendChild(name);
      if (g.rated) {
        var pct = Math.round(g.rate * 100), wrap = el('div', 'cat-stat-bar-wrap'), fill = el('div', 'cat-stat-bar-fill');
        fill.style.width = pct + '%'; wrap.appendChild(fill); row.appendChild(wrap);
        row.appendChild(el('span', 'cat-stat-pct', pct + '%'));
      } else row.appendChild(el('span', 'learn-few', t('noch zu wenig Antworten')));
      row.appendChild(el('span', 'learn-count', g.correct + '/' + g.total));
      if (onPractice) {
        var b = el('button', 'btn btn-ghost learn-go', t('Üben')); b.type = 'button';
        b.setAttribute('aria-label', t('Diese Kategorie üben') + ': ' + catName(g.category));
        b.addEventListener('click', function () { onPractice(g.category); });
        row.appendChild(b);
      }
      sec.appendChild(row);
    });
    box.appendChild(sec);
    box.appendChild(el('p', 'learn-note', t('Bewertet wird ab 10 Antworten. Alles bleibt in deinem Browser.')));
    var rs = el('button', 'btn btn-ghost learn-reset', t('Lernstand zurücksetzen')); rs.type = 'button';
    rs.addEventListener('click', function () { if (global.confirm(t('Wissenslücken und Wochenrückblick zurücksetzen? Advancements bleiben.'))) { reset(); render(box, onPractice); } });
    box.appendChild(rs);
  }
  global.MGLearn = { record: record, summary: summary, gaps: gaps, reset: reset, render: render, MIN: MIN };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.MGLearn;
})(typeof window !== 'undefined' ? window : this);
