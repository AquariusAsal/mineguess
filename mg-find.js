/* MineGuess Namenssuche: eine Suche fuer Antwortfeld (mg-ac.js), Crafting-Bau (mg-craft-build.js) und Multiplayer.
   Findet Namen auch ohne exakte Schreibweise: Woerter in beliebiger Reihenfolge, gaengige Zweitnamen ("gold pressure plate" ->
   Light Weighted Pressure Plate), zusammen/getrennt geschrieben und kleine Tippfehler. Kennt keine Frage und keine Loesung.
   MGFind.rank(eintraege, text, max) -> [{ it, s }] (Eintrag: { keys:[gefalteter Name, ...] }), MGFind.score(name, text), MGFind.fold(text).
   Ab EXACT ist es der Name selbst, ab LITERAL steht der Text so im Namen, darunter ist es ein "Do you mean". */
(function (root) {
  'use strict';
  var EXACT = 95, LITERAL = 50;
  var STOP = { of: 1, the: 1, a: 1, an: 1, and: 1, 'with': 1, on: 1, 'in': 1, o: 1, s: 1, from: 1 };
  function fold(s) {
    return String(s == null ? '' : s).replace(/[İI]/g, 'i').toLowerCase().replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’`]/g, '').replace(/[^a-z0-9/]+/g, ' ').trim();
  }
  // Zweitname -> Name im Spiel (auf gefaltetem Text)
  var W = '(stairs|slab|door|trapdoor|fence|fence gate|button|pressure plate|sign|boat|log|planks)';
  var ALIAS = [
    [/\bgold(en)? (pressure )?plate\b/, 'light weighted pressure plate'], [/\biron (pressure )?plate\b/, 'heavy weighted pressure plate'],
    [/\bgold(ene)? druckplatte\b/, 'wageplatte niedrige gewichte'], [/\beisen(erne)? ?druckplatte\b/, 'wageplatte hohe gewichte'],
    [/\bwork ?bench\b/, 'crafting table'], [/\bbook ?case\b/, 'bookshelf'], [/\benchant(ment)? table\b/, 'enchanting table'],
    [/\b(xp|exp|experience) bottle\b|\bbottle of (xp|experience)\b/, 'bottle o enchanting'], [/\b(notch|god) apple\b/, 'enchanted golden apple'], [/\bgapple\b/, 'golden apple'],
    [/\bcooked beef\b/, 'steak'], [/\bleash\b/, 'lead'], [/\b(zombie )?pigm[ae]n\b/, 'zombified piglin'], [/\bsnow ?man\b/, 'snow golem'], [/\bmagma slime\b/, 'magma cube'],
    [/\b(mob|monster) spawner\b/, 'spawner'], [/\bfire ?ball\b/, 'fire charge'], [/\bgrey\b/, 'gray'], [/\barmour\b/, 'armor'], [/\b(pants|trousers)\b/, 'leggings'],
    [/\bchain (?=helmet|chestplate|leggings|boots)/, 'chainmail '], [/\bspeed potion\b|\bpotion of speed\b/, 'potion of swiftness'], [/\bjump(ing)? potion\b|\bpotion of jump(ing)?\b/, 'potion of leaping'],
    [/\b(redstone )?(daylight|light) sensor\b/, 'daylight detector'], [/\bhay (block|bundle)\b/, 'hay bale'], [/\bslime ?ball\b/, 'slimeball'], [/\bpumpkin lantern\b/, 'jack o lantern'],
    [new RegExp('\\bwood(en)? ' + W + '\\b'), 'oak $2']
  ];
  function variants(q) { var out = [q]; ALIAS.forEach(function (a) { var v = q.replace(a[0], a[1]); if (v !== q && out.indexOf(v) < 0) out.push(v); }); return out; }
  function words(s) { var w = s.split(' ').filter(Boolean), k = w.filter(function (x) { return !STOP[x]; }); return k.length ? k : w; }

  // Editierabstand mit Vertauschung, bricht ueber max ab
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 99;
    var p2 = null, p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var c = [i], low = i;
      for (j = 1; j <= b.length; j++) {
        var v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c[j] = v; if (v < low) low = v;
      }
      if (low > max) return 99;
      p2 = p; p = c;
    }
    return p[b.length] > max ? 99 : p[b.length];
  }
  function wordDist(q, n) {          // 0 = Anfang stimmt, sonst Zahl der Tippfehler, -1 = passt nicht
    if (n.indexOf(q) === 0) return 0;
    var max = q.length < 4 ? 0 : q.length < 7 ? 1 : 2; if (!max) return -1;
    var d = dist(q, n, max); if (n.length > q.length) d = Math.min(d, dist(q, n.slice(0, q.length), q.length < 6 ? 0 : max));
    return d <= max ? d : -1;
  }
  function byWords(name, q) {        // jedes getippte Wort braucht ein eigenes Wort im Namen
    var qs = words(q), ns = words(name), used = {}, hit = 0, typo = 0;
    qs.forEach(function (w) {
      var best = -1, at = -1;
      ns.forEach(function (n, i) { if (used[i]) return; var d = wordDist(w, n); if (d >= 0 && (best < 0 || d < best)) { best = d; at = i; } });
      if (at >= 0) { used[at] = 1; hit++; typo += best; }
    });
    return { all: hit === qs.length, hit: hit, n: qs.length, typo: typo, rest: ns.length - hit };
  }
  function one(name, q) {
    if (!name || !q) return 0;
    if (name === q) return 100;
    var sn = name.replace(/ /g, ''), sq = q.replace(/ /g, '');
    if (sn === sq) return 97;
    var at = name.indexOf(q), len = Math.min(6, name.length / 8);
    if (at === 0) return 86 - len;
    if (at > 0 && name[at - 1] === ' ') return 72 - len;
    if (sq.length > 3 && sn.indexOf(sq) === 0) return 70 - len;
    if (at > 0) return 60 - len;
    var w = byWords(name, q);
    if (w.all && !w.typo) return 48 - Math.min(8, w.rest * 2);
    var full = sq.length > 4 ? dist(sq, sn, sq.length < 8 ? 1 : 2) : 9, maxF = sq.length < 8 ? 1 : 2;
    if (full <= maxF) return 42 - full * 3;
    if (w.all) return 36 - w.typo * 4 - Math.min(6, w.rest * 2);
    if (w.n > 2 && w.hit >= w.n - 1 && w.rest <= 1) return 16 - w.typo * 2 - w.rest;
    return 0;
  }
  function score(name, text) {
    var n = fold(name), best = 0;
    variants(fold(text)).forEach(function (v, i) { var s = one(n, v); if (i && s > 0) s = Math.min(s, 100) * 0.4 + 9; if (s > best) best = s; });
    return best;
  }
  function rank(list, text, max) {
    var vs = variants(fold(text)), out = [];
    if (!vs[0]) return out;
    for (var i = 0; i < list.length; i++) {
      var best = 0, ks = list[i].keys;
      for (var k = 0; k < ks.length; k++) for (var v = 0; v < vs.length; v++) { var s = one(ks[k], vs[v]); if (v && s > 0) s = s * 0.4 + 9; if (s > best) best = s; }   // Zweitnamen immer unter woertlichen Treffern
      if (best > 0) out.push({ it: list[i], s: best });
    }
    out.sort(function (a, b) { return b.s - a.s; });
    if (out.length && out[0].s >= LITERAL) out = out.filter(function (x) { return x.s >= 38; });   // es gibt echte Treffer: keine Tippfehler-Vermutungen dazwischen
    return out.slice(0, max || 8);
  }
  var api = { fold: fold, rank: rank, score: score, EXACT: EXACT, LITERAL: LITERAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MGFind = api;
})(typeof window !== 'undefined' ? window : this);
