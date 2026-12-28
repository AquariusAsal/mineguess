/* MineGuess – Zahlenstrahl fuer die Aufloesung von Zahlfragen (Solo + Multiplayer).
   MGNumLine.render(host, { solution:Number, unit:String, guesses:[{label, value:Number|String, mine?:bool}], best:bool })
   Zeigt alle Tipps und die Loesung auf einer Linie (nur Anzeige, aria-hidden) und
   darunter eine Textliste fuer Screenreader. Keine Nutzerdaten ausser Anzeigenamen (textContent). */
(function (global) {
  'use strict';
  function t(s) { return (global.MGI18n && global.MGI18n.t) ? global.MGI18n.t(s) : s; }
  function lang() { return (document.documentElement.lang || 'de').slice(0, 2); }
  function fmt(n) {
    var l = lang() === 'tr' ? 'tr-TR' : lang() === 'en' ? 'en-US' : 'de-DE';
    try { return Number(n).toLocaleString(l, { maximumFractionDigits: 2 }); } catch (e) { return String(n); }
  }
  function parse(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v == null ? '' : v).trim().replace(/\s+/g, '');
    var m = s.match(/^-?[\d.,]+/);
    if (!m) return NaN;
    s = m[0];
    var hasD = s.indexOf('.') >= 0, hasC = s.indexOf(',') >= 0;
    if (hasD && hasC) s = s.replace(/\./g, '').replace(',', '.');
    else if (hasC) s = s.replace(',', '.');
    else if (hasD && /^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function render(host, o) {
    if (!host) return;
    host.textContent = '';
    host.hidden = true;
    var sol = parse(o && o.solution);
    if (isNaN(sol)) return;
    var unit = (o && o.unit) ? ' ' + o.unit : '';
    var gs = [];
    ((o && o.guesses) || []).slice(0, 12).forEach(function (g, i) {
      var v = parse(g.value);
      if (!isNaN(v)) gs.push({ v: v, label: String(g.label == null ? (i + 1) : g.label).slice(0, 24), mine: !!g.mine, i: i });
    });
    if (!gs.length) return;
    var vals = gs.map(function (g) { return g.v; }).concat([sol]);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var log = lo > 0 && hi / lo > 50;
    function f(v) { return log ? Math.log(v) : v; }
    var a = f(lo), b = f(hi);
    if (a === b) { a -= 1; b += 1; }
    var pad = (b - a) * 0.08; a -= pad; b += pad;
    function pos(v) { return Math.max(0, Math.min(100, (f(v) - a) / (b - a) * 100)); }

    var box = el('div', 'nl-box');
    box.appendChild(el('div', 'nl-title', t('Zahlenstrahl')));
    var line = el('div', 'nl-line'); line.setAttribute('aria-hidden', 'true');
    line.appendChild(el('div', 'nl-axis'));
    // Tipps in Bahnen legen, damit sich Beschriftungen nicht verdecken
    var lanes = [];
    gs.slice().sort(function (x, y) { return x.v - y.v; }).forEach(function (g) {
      var p = pos(g.v), lane = 0;
      while (lanes[lane] != null && p - lanes[lane] < 14) lane++;
      lanes[lane] = p;
      var m = el('div', 'nl-mark' + (g.mine ? ' mine' : ''));
      m.style.left = p + '%';
      m.style.setProperty('--lane', Math.min(lane, 5));
      m.appendChild(el('span', 'nl-lbl', g.label.length > 8 ? g.label.slice(0, 7) + '\u2026' : g.label));
      m.appendChild(el('span', 'nl-dot'));
      m.appendChild(el('span', 'nl-stem'));
      line.appendChild(m);
    });
    var above = 32 + Math.max(0, lanes.length - 1) * 15;
    line.style.height = (above + 48) + 'px';
    line.firstChild.style.top = above + 'px';
    var s = el('div', 'nl-sol'); s.style.left = pos(sol) + '%'; s.style.top = (above - 4) + 'px';
    s.appendChild(el('span', 'nl-pin')); s.appendChild(el('span', 'nl-sol-lbl', t('Lösung')));
    line.appendChild(s);
    box.appendChild(line);
    var ends = el('div', 'nl-ends'); ends.setAttribute('aria-hidden', 'true');
    ends.appendChild(el('span', '', fmt(lo))); ends.appendChild(el('span', '', fmt(hi)));
    box.appendChild(ends);

    // Beste eigene Naehe (Solo)
    if (o.best) {
      var mine = gs.filter(function (g) { return g.mine; });
      if (mine.length) {
        var best = mine.reduce(function (p, c) { return Math.abs(c.v - sol) < Math.abs(p.v - sol) ? c : p; });
        var d = Math.abs(best.v - sol);
        box.appendChild(el('div', 'nl-best', d === 0 ? t('Genau getroffen') : t('Dein bester Tipp: {n} daneben').replace('{n}', fmt(Math.round(d * 100) / 100) + unit)));
      }
    }
    // Textliste fuer Screenreader
    var ul = el('ul', 'sr-only nl-text');
    gs.forEach(function (g) { ul.appendChild(el('li', '', g.label + ': ' + fmt(g.v) + unit)); });
    ul.appendChild(el('li', '', t('Lösung') + ': ' + fmt(sol) + unit));
    box.appendChild(ul);
    host.appendChild(box);
    host.hidden = false;
  }
  global.MGNumLine = { render: render, parse: parse };
})(window);
