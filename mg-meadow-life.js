/* MineGuess Blumenwiese, Teil 2: alles Lebendige (Bienen, Huhn, gezaehmter Hund, zwei Figuren am Tisch mit Glocke, fallende Blaetter, Tag/Nacht).
   Wird von mg-meadow.js gestartet. Modelle: Masse und Textur-Aufteilung wie im Spiel (y nach unten, Blick nach -z, 16 Einheiten = 1 Block).
   Klicks: nur auf freie Stellen der Titelseite; Knoepfe, Texte und die Spielfigur haben immer Vorrang. Toene nur beim Klick (MGAudio prueft "Ton an"). */
(function (global) {
  'use strict';
  var d = document, PI = Math.PI;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function mul(a, b) { var o = new Float32Array(16), i, j; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return o; }
  function T(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }
  function S(x, y, z) { return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]); }
  function R(x, y, z) {   // wie im Spiel: erst x, dann y, dann z
    var m = null, c, s; if (z) { c = Math.cos(z); s = Math.sin(z); m = new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); }
    if (y) { c = Math.cos(y); s = Math.sin(y); var my = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); m = m ? mul(m, my) : my; }
    if (x) { c = Math.cos(x); s = Math.sin(x); var mx = new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); m = m ? mul(m, mx) : mx; }
    return m || S(1, 1, 1);
  }
  // Quader mit Spiel-Aufteilung: [u, v, x, y, z, breit, hoch, tief, aufblasen, gespiegelt]
  function box(out, b, tw, th) {
    var u = b[0], v = b[1], w = b[5], h = b[6], q = b[7], g = b[8] || 0, x0 = b[2] - g, y0 = b[3] - g, z0 = b[4] - g, x1 = b[2] + w + g, y1 = b[3] + h + g, z1 = b[4] + q + g, t;
    if (b[9]) { t = x0; x0 = x1; x1 = t; }
    var V = [[x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z0]], e = b[9] ? -1 : 1;
    function f(i, a, c, a2, c2, n) { var uv = [[a2, c], [a, c], [a, c2], [a2, c2]]; [0, 1, 2, 0, 2, 3].forEach(function (k) { var p = V[i[k]]; out.push(p[0], p[1], p[2], uv[k][0] / tw, uv[k][1] / th, n[0], n[1], n[2]); }); }
    if (w && q) { f([4, 3, 7, 0], u + q, v, u + q + w, v + q, [0, -1, 0]); f([1, 2, 6, 5], u + q + w, v + q, u + q + 2 * w, v, [0, 1, 0]); }
    if (h && q) { f([7, 3, 6, 2], u, v + q, u + q, v + q + h, [-e, 0, 0]); f([4, 0, 1, 5], u + q + w, v + q, u + 2 * q + w, v + q + h, [e, 0, 0]); }
    if (w && h) { f([0, 7, 2, 1], u + q, v + q, u + q + w, v + q + h, [0, 0, -1]); f([3, 4, 5, 6], u + 2 * q + w, v + q, u + 2 * q + 2 * w, v + q + h, [0, 0, 1]); }
  }
  // Quader aus einer Blocktextur (Masse in Bloecken, y nach oben)
  function pbox(out, x, y, z, w, h, q) {
    var F = [[[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0], [0, 1, 0], w, q], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1], w, h], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 0], q, h], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], [-1, 0, 0], q, h]];
    F.forEach(function (f) { var uv = [[0, f[6]], [f[5], f[6]], [f[5], 0], [0, 0]]; [0, 1, 2, 0, 2, 3].forEach(function (k) { out.push(x + f[k][0] * w, y + f[k][1] * h, z + f[k][2] * q, uv[k][0], uv[k][1], f[4][0], f[4][1], f[4][2]); }); });
  }

  global.MGMeadowLife = function (C) {
    var gl = C.gl, EYE = C.EYE, sp = Math.sin(C.PITCH), cp = Math.cos(C.PITCH), ui = d.getElementById('mcui'), time = 0;
    var loc = null, tex = {}, L = { night: ls('mg_night') === '1' ? 1 : 0, lamp: [0, -50, 0, 0], shake: [0, 0, 0], sun: C.SUN, moon: [0, -1, 0] }, want = L.night;
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function snd(n, r) { if (global.MGAudio) MGAudio.play(n, r); }
    function geo(fn) { var a = []; fn(a); var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); return { b: b, n: a.length / 8 }; }
    function g(tw, th, boxes) { return geo(function (a) { boxes.forEach(function (b) { box(a, b, tw, th); }); }); }

    // ── Modelle ──
    var BEE = { body: g(64, 64, [[0, 0, -3.5, -4, -5, 7, 7, 10], [26, 7, 0, -1, 5, 0, 1, 2], [2, 0, 1.5, -4, -8, 1, 2, 3], [2, 3, -2.5, -4, -8, 1, 2, 3], [26, 1, -3.5, 3, -2, 7, 2, 0], [26, 3, -3.5, 3, 0, 7, 2, 0], [26, 5, -3.5, 3, 2, 7, 2, 0]]), wr: g(64, 64, [[0, 18, -9, 0, 0, 9, 0, 6]]), wl: g(64, 64, [[0, 18, 0, 0, 0, 9, 0, 6, 0, 1]]) };
    var HEN = { head: g(64, 32, [[0, 0, -2, -6, -2, 4, 6, 3], [14, 0, -2, -4, -4, 4, 2, 2], [14, 4, -1, -2, -3, 2, 2, 2]]), body: g(64, 32, [[0, 9, -3, -4, -3, 6, 8, 6]]), leg: g(64, 32, [[26, 0, -1, 0, -3, 3, 5, 3]]), wr: g(64, 32, [[24, 13, 0, 0, -3, 1, 4, 6]]), wl: g(64, 32, [[24, 13, -1, 0, -3, 1, 4, 6]]) };
    var DOG = { head: g(64, 32, [[0, 0, -2, -3, -2, 6, 6, 4], [16, 14, -2, -5, 0, 2, 2, 1], [16, 14, 2, -5, 0, 2, 2, 1], [0, 10, -0.5, 0, -5, 3, 3, 4]]), body: g(64, 32, [[18, 14, -3, -2, -3, 6, 9, 6]]), mane: g(64, 32, [[21, 0, -3, -3, -3, 8, 6, 7]]), leg: g(64, 32, [[0, 18, 0, 0, -1, 2, 8, 2]]), tail: g(64, 32, [[9, 18, 0, 0, -1, 2, 8, 2]]) };
    var MAN = { head: g(64, 64, [[0, 0, -4, -8, -4, 8, 8, 8], [32, 0, -4, -8, -4, 8, 8, 8, 0.5]]), body: g(64, 64, [[16, 16, -4, 0, -2, 8, 12, 4], [16, 32, -4, 0, -2, 8, 12, 4, 0.25]]), ar: g(64, 64, [[40, 16, -2, -2, -2, 3, 12, 4], [40, 32, -2, -2, -2, 3, 12, 4, 0.25]]), al: g(64, 64, [[32, 48, -1, -2, -2, 3, 12, 4], [48, 48, -1, -2, -2, 3, 12, 4, 0.25]]), lr: g(64, 64, [[0, 16, -2, 0, -2, 4, 12, 4], [0, 32, -2, 0, -2, 4, 12, 4, 0.25]]), ll: g(64, 64, [[16, 48, -2, 0, -2, 4, 12, 4], [0, 48, -2, 0, -2, 4, 12, 4, 0.25]]) };
    var VIL = { head: g(64, 64, [[0, 0, -4, -10, -4, 8, 10, 8], [32, 0, -4, -10, -4, 8, 10, 8, 0.51], [24, 0, -1, -3, -6, 2, 4, 2]]), rim: g(64, 64, [[30, 47, -8, -8, -6, 16, 16, 1]]), body: g(64, 64, [[16, 20, -4, 0, -3, 8, 12, 6], [0, 38, -4, 0, -3, 8, 20, 6, 0.5]]), arms: g(64, 64, [[44, 22, -8, -2, -2, 4, 8, 4], [44, 22, 4, -2, -2, 4, 8, 4, 0, 1], [40, 38, -4, 2, -2, 8, 4, 4]]), lr: g(64, 64, [[0, 22, -2, 0, -2, 4, 12, 4]]), ll: g(64, 64, [[0, 22, -2, 0, -2, 4, 12, 4, 0, 1]]) };
    var WIDE = { ar: g(64, 64, [[40, 16, -3, -2, -2, 4, 12, 4]]), al: g(64, 64, [[32, 48, -1, -2, -2, 4, 12, 4]]) }, EYES = g(64, 64, [[0, 0, -3, -4, -4.06, 2, 1, 0], [0, 0, 1, -4, -4.06, 2, 1, 0]]);
    var RAB = { body: g(64, 64, [[0, 0, -4, -6, -9, 8, 6, 10]]), tail: g(64, 64, [[20, 16, -2, -3.01, -1.01, 4, 4, 4]]), head: g(64, 64, [[0, 16, -2.5, -3, -4, 5, 5, 5]]), el: g(64, 64, [[32, 0, -1, -4.29, -0.12, 2, 5, 1]]), er: g(64, 64, [[26, 0, -1, -4.29, -0.12, 2, 5, 1]]), fr: g(64, 64, [[36, 18, -0.9, -1, -0.9, 2, 4, 2]]), fl: g(64, 64, [[44, 18, -1, -1, -1, 2, 4, 2]]), hr: g(64, 64, [[20, 24, -1, 0, -5, 2, 1, 6]]), hl: g(64, 64, [[36, 24, -1, 0, -5, 2, 1, 6]]) };
    var KIT = { body: g(32, 32, [[0, 8, -2, -2, -3, 4, 3, 6]]), tail: g(32, 32, [[0, 21, -1.4, -2.03, -1.02, 3, 3, 3]]), head: g(32, 32, [[0, 0, -2.5, -3, -3, 5, 4, 4]]), er: g(32, 32, [[18, 0, -1, -3.5, -0.5, 2, 4, 1]]), el: g(32, 32, [[24, 0, -1, -3.5, -0.5, 2, 4, 1]]), fl: g(32, 32, [[18, 8, -0.5, -1.5, -0.5, 1, 3, 1]]), fr: g(32, 32, [[14, 8, -0.5, -1.5, -0.5, 1, 3, 1]]), hl: g(32, 32, [[10, 17, -2, -0.5, 0, 2, 1, 3]]), hr: g(32, 32, [[0, 17, -2, -0.5, 0, 2, 1, 3]]) };
    var BELL = g(32, 32, [[0, 0, -3, 0, -3, 6, 7, 6], [0, 13, -4, 7, -4, 8, 2, 8]]);
    var LAMP = geo(function (a) { var b = []; box(b, [0, 0, -3, 0, -3, 6, 7, 6], 1, 1); box(b, [0, 0, -2, -2, -2, 4, 2, 4], 1, 1);   // Seiten und Deckel aus der Blocktextur
      for (var i = 0, v; i < b.length; i += 8) { var q = (i / 48 | 0) % 6, small = i >= 288, k = (i / 8) % 6, c = [[1, 0], [0, 0], [0, 1], [1, 0], [0, 1], [1, 1]][k]; v = q < 2 ? (small ? [1 + c[0] * 4, 10 + c[1] * 4] : [c[0] * 6, 9 + c[1] * 6]) : (small ? [1 + c[0] * 4, c[1] * 2] : [c[0] * 6, 2 + c[1] * 7]); b[i + 3] = v[0] / 16; b[i + 4] = v[1] / 48; }
      Array.prototype.push.apply(a, b); });
    var TABLE = geo(function (a) { pbox(a, -0.8, 0.72, -0.45, 0.8, 0.125, 0.9); pbox(a, 0, 0.72, -0.45, 0.8, 0.125, 0.9); [[-0.72, -0.38], [0.56, -0.38], [-0.72, 0.22], [0.56, 0.22]].forEach(function (p) { pbox(a, p[0], 0, p[1], 0.16, 0.72, 0.16); }); });
    var QUAD = geo(function (a) { [[-.5, 0, .5], [.5, 0, .5], [.5, 0, -.5], [-.5, 0, .5], [.5, 0, -.5], [-.5, 0, -.5]].forEach(function (p) { a.push(p[0], 0, p[2], p[0] + .5, p[2] + .5, 0, 1, 0); }); });
    var LEAF = geo(function (a) { [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, -.5], [.5, .5], [-.5, .5]].forEach(function (p) { a.push(p[0], p[1], 0, (p[0] + .5) * 0.25, (p[1] + .5) * 0.25, 0, 1, 0); }); });

    // ── Texturen ──
    function upload(im, smooth) { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); var f = smooth ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
    function img(p) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error(p)); }; i.src = 'assets/mc/' + p + '.png'; }); }
    function canvas(w, h, fn) { var c = d.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c; }
    var E = 'entity/life/';
    L.ready = Promise.all([E + 'bee', E + 'chicken_temperate', E + 'wolf_tame', E + 'wolf_collar', E + 'villager', E + 'villager_plains', E + 'villager_librarian', 'entity/player/slim/alex', 'entity/bell/bell_body', 'block/lantern', 'block/oak_planks', 'block/birch_leaves', 'block/oak_leaves', 'entity/player/wide/steve', E + 'rabbit', E + 'rabbit_baby'].map(img)).then(function (i) {
      tex.bee = upload(i[0]); tex.hen = upload(i[1]); tex.alex = upload(i[7]); tex.bell = upload(i[8]); tex.lamp = upload(i[9]); tex.wood = upload(i[10]); tex.birch = upload(i[11]); tex.oak = upload(i[12]);
      var collar = canvas(64, 32, function (x) { x.drawImage(i[3], 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#d8332b'; x.fillRect(0, 0, 64, 32); x.globalCompositeOperation = 'destination-in'; x.drawImage(i[3], 0, 0); });
      tex.dog = upload(canvas(64, 32, function (x) { x.drawImage(i[2], 0, 0); x.drawImage(collar, 0, 0); }));
      tex.vil = upload(canvas(64, 64, function (x) { [4, 5, 6].forEach(function (k) { x.drawImage(i[k], 0, 0); }); }));
      tex.shadow = upload(canvas(32, 32, function (x) { var q = x.createRadialGradient(16, 16, 2, 16, 16, 16); q.addColorStop(0, 'rgba(0,0,0,.45)'); q.addColorStop(0.6, 'rgba(0,0,0,.25)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 32, 32); }), true);
      tex.rab = upload(i[14]); tex.kit = upload(i[15]);
      tex.hero = upload(canvas(64, 64, function (x) { x.drawImage(i[13], 0, 0); x.fillStyle = '#fff'; x.fillRect(9, 12, 2, 1); x.fillRect(13, 12, 2, 1); }));
      tex.white = upload(canvas(2, 2, function (x) { x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); }));
      tex.halo = upload(canvas(32, 32, function (x) { var q = x.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(235,245,255,.55)'); q.addColorStop(1, 'rgba(200,225,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 32, 32); }), true);
      L.on = true;
    });

    // ── Bildschirm <-> Welt ──
    var W = 1, H = 1, tn = [1, 1];
    function ray(px, py) { var nx = (px / W * 2 - 1) * tn[0], ny = (1 - py / H * 2) * tn[1]; return [nx, ny * cp + sp, -cp + ny * sp]; }
    function toScreen(p) { var x = p[0] - EYE[0], y = p[1] - EYE[1], z = p[2] - EYE[2], dz = -(z * cp) + y * sp, dy = y * cp + z * sp; if (dz < 0.1) return null; return { x: (x / dz / tn[0] + 1) / 2 * W, y: (1 - dy / dz / tn[1]) / 2 * H, k: H / 2 / tn[1] / dz }; }
    function floorAt(x, z) { var t = C.top(Math.floor(x), Math.floor(z)); return (t == null ? 0 : t) + 1; }
    function onGround(px, py) { var r = ray(px, py), k = (1 - EYE[1]) / Math.min(r[1], -0.05); return [r[0] * k + EYE[0], 1, r[2] * k + EYE[2]]; }
    function hitWorld(px, py, leaves) { var r = ray(px, py), i, x, y, z, t; for (i = 4; i < 340; i++) { x = EYE[0] + r[0] * i * 0.2; y = EYE[1] + r[1] * i * 0.2; z = EYE[2] + r[2] * i * 0.2; t = C.get(Math.floor(x), Math.floor(y), Math.floor(z)); if (t && t !== 'water') return leaves && !/_(leaves|log)$/.test(t) ? null : { t: t, p: [x, y, z] }; } return null; }

    // ── Anordnung je Bildschirm: Plaetze richten sich nach den Knoepfen ──
    var lay = { group: null, dog: null, hen: null }, rects = [], line = null, sunPx = null;
    L.layout = function (w, h, t) {
      if (w === W && h === H && lay.w) return; W = w; H = h; tn = t;
      var b0 = ui.getBoundingClientRect(), title = d.getElementById('scr-title'); if (!title || title.hidden) { if (lay.w) { W = -1; } lay.w = 0; return; }
      function rc(e) { var r = e.getBoundingClientRect(); return { l: r.left - b0.left, t: r.top - b0.top, r: r.right - b0.left, b: r.bottom - b0.top }; }
      var btn = [].map.call(title.querySelectorAll('.mc-btn'), rc).filter(function (r) { return r.r > r.l; }), logo = title.querySelector('.mc-logo img'), spl = title.querySelector('.mc-splash'), legal = title.querySelector('.mc-legal'), menu = title.querySelector('.mc-menu'), skin = title.querySelector('#mc-skin');
      if (!btn.length) return; lay.w = w;
      rects = btn.slice(); if (logo) rects.push(rc(logo)); if (skin && skin.offsetWidth) rects.push(rc(skin));
      var m = rc(menu), lg = rc(legal), mb = 0; btn.forEach(function (r) { if (r.l < m.r && r.r > m.l) mb = Math.max(mb, r.b); });
      if (spl) { var s = rc(spl), hh = Math.min(s.b - s.t, 26); line = [s.l, s.b - hh / 2, s.r, s.t + hh / 2]; }
      var low = h < 480, tall = w / h < 1, legTop = lg.t + (tall || low ? 0 : 6), strip = Math.max(0, legTop - mb), feet = Math.min(legTop - 2, mb + Math.max(strip * 0.62, 40));
      var wide = !tall && !low, acc = btn[btn.length - 1];
      lay.dog = onGround(wide ? Math.max(m.l - 0.085 * w, acc.r * 0.5 + m.l * 0.5) : w * 0.16, wide ? h * 0.775 : feet);
      lay.hen = onGround(wide ? m.l + (m.r - m.l) * 0.42 : w * 0.8, wide ? Math.min(legTop - 8, Math.max(feet, h * 0.83)) : feet);
      lay.rab = onGround(wide ? m.r - (m.r - m.l) * 0.07 : w * 0.5, wide ? Math.min(legTop - 14, h * 0.855) : feet);
      lay.roam = wide ? 1.3 : 0.35;
      // Tisch mit zwei Figuren rechts neben den Knoepfen, wenn dort genug Platz ist
      lay.group = null; var gap = w - m.r, gy, gp, gs;
      for (gy = 0.80; wide && !lay.group && gy > 0.69; gy -= 0.02) { gp = onGround(m.r + gap * 0.485, h * gy); gs = toScreen(gp); if (gs && gs.k * 3.5 < gap * 0.98) lay.group = gp; }   // enges Fenster: etwas weiter hinten, damit alles passt
      gp = lay.group; lay.size = 1; if (!wide) { gs = toScreen(lay.dog); lay.size = clamp((feet - mb - 3) / (gs.k * 0.98), 0.45, 1); }
      if (lay.group) L.lamp = [gp[0] + 0.55, 2.25, gp[2] - 0.15, 1]; else L.lamp[3] = 0;
      // Herobrine: Hochformat = freie Luecke rechts neben den kleinen Symbolen, sonst bei der Birke am Feld
      HERO[0] = 11.15; HERO[1] = 1; HERO[2] = -25.6; var ic = tall ? [].map.call(title.querySelectorAll('.mc-btn.icon'), rc) : [];
      if (ic.length) { var last = ic[ic.length - 1]; for (i = 0; i < 9; i++) { gp = onGround(lerp(last.r, w, 0.62 + (i % 3 - 1) * 0.14), last.b - (i / 3 | 0) * 2.5); gs = toScreen(gp); if (floorAt(gp[0], gp[2]) === 1 && gs) { HERO[0] = gp[0]; HERO[2] = gp[2]; HERO[1] = clamp((gs.y - last.t + 4) / (gs.k * 1.95), 0.5, 1); break; } } }
      placeSun(); lay.air = [];
      for (var i = 0; i < 60 && lay.air.length < 7; i++) { var ax = w * (0.08 + 0.84 * ((i * 0.618) % 1)), ay = h * (0.24 + 0.56 * ((i * 0.377 + 0.2) % 1)); if (free(ax, ay, 30) && !(sunPx && Math.hypot(ax - sunPx[0], ay - sunPx[1]) < sunPx[2] + 45)) { var r = ray(ax, ay), k = tall ? 11 : 8.5, p = [EYE[0] + r[0] * k, EYE[1] + r[1] * k, EYE[2] + r[2] * k]; if (p[1] > floorAt(p[0], p[2]) + 0.5) lay.air.push(p); } }
      spots = null; if (L.hen) { L.hen.p = lay.hen.slice(); L.hen.to = null; } if (L.dog) L.dog.p = lay.dog.slice(); if (rabs) { rabs[0].p = lay.rab.slice(); rabs[1].p = [lay.rab[0] - 0.95 * lay.size, 1, lay.rab[2] + 0.2 * lay.size]; rabs[0].to = rabs[1].to = null; }
    };
    function free(x, y, r) {
      for (var i = 0; i < rects.length; i++) { var q = rects[i]; if (x > q.l - r && x < q.r + r && y > q.t - r && y < q.b + r) return false; }
      if (line) { var dx = line[2] - line[0], dy = line[3] - line[1], k = clamp(((x - line[0]) * dx + (y - line[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); if (Math.hypot(x - line[0] - dx * k, y - line[1] - dy * k) < r + 16) return false; }
      return true;
    }
    function placeSun() {   // freie Himmelsstelle moeglichst nah an der rechten oberen Ecke
      var R0 = 0.043 / tn[1] * H / 2, best = null, bc = 1e9;
      for (var i = 0; i < 48; i++) for (var j = 0; j < 30; j++) {
        var x = W * (0.03 + 0.94 * i / 47), y = H * (0.07 + 0.40 * j / 29), st = 1 + Math.pow((x / W * 2 - 1) * tn[0], 2) * 0.9, r = R0 * st * 1.03, c = Math.hypot((x - W * 0.945) * 0.8, y - H * 0.09); if (c >= bc || x + r > W || x - r < 0 || y - r < 2 || !free(x, y, r)) continue;
        var hidden = false; for (var q0 = 0; q0 < 9 && !hidden; q0++) hidden = !!hitWorld(x + (q0 % 3 - 1) * r * 1.1, y + ((q0 / 3 | 0) - 1) * r * 1.1); if (hidden) continue; bc = c; best = [x, y, r];
      }
      sunPx = best; var v = best ? ray(best[0], best[1]) : C.SUN, q = Math.hypot(v[0], v[1], v[2]); L.home = [v[0] / q, v[1] / q, v[2] / q];
    }
    L.clear = function (x, z) { if (Math.abs(x - HERO[0]) < 1.3 && z > HERO[2] - 1 && z < HERO[2] + 4) return true; var q = lay.group; if (lay.dog && Math.hypot(x - lay.dog[0], z - lay.dog[2] - 0.3) < 0.95 || lay.hen && Math.hypot((x - lay.hen[0]) * 0.6, z - lay.hen[2] - 0.3) < 0.8 || lay.rab && Math.hypot((x - lay.rab[0]) * 0.7, z - lay.rab[2] - 0.3) < 0.9) return true; return !!q && Math.abs(x - q[0]) < 2.6 && z - q[2] > -1.6 && z - q[2] < 1.6; };

    // ── Zustaende ──
    var bees = [], leaves = [], spots = null, bell = 99, alex = { look: mkLook(), a: 99, r: 99 }, vil = { look: mkLook(), a: 99 }, still = false, HERO = [11.15, 1, -25.6], hero = { f: 1, gone: 0 };   // Herobrine neben der Birke am Feld
    function mkLook() { return { y: 0, x: 0, ty: 0, tx: 0, n: rnd(0, 2) }; }
    function look(o, dt, ry, rx) { o.n -= dt; if (o.n < 0) { o.n = rnd(1.6, 4.2); o.ty = Math.random() < 0.3 ? 0 : rnd(-ry, ry); o.tx = rnd(-rx * 0.4, rx); } var k = 1 - Math.exp(-dt * 5); o.y += (o.ty - o.y) * k; o.x += (o.tx - o.x) * k; }
    var rabs = [{ big: true, s: 0.98, p: [0, 1, 0], yaw: -0.35, look: mkLook(), next: 2.5, to: null, hop: 0, jump: 99, ear: 0 }, { big: false, s: 0.92, p: [0, 1, 0], yaw: 0.5, look: mkLook(), next: 2.5, to: null, hop: 0, jump: 99, ear: 0 }];
    L.hen = { p: [0, 1, 0], yaw: 0.5, look: mkLook(), peck: 99, next: 2, to: null, walk: 0, jump: 99 };
    L.dog = { p: [0, 1, 0], yaw: 0.55, look: mkLook(), sit: 0, want: 0, tilt: 0, wag: 1 };
    function beeSpots() {
      spots = C.plants.filter(function (f) { if (/grass|wheat/.test(f.t) || f.z < -16 || L.clear(f.x, f.z)) return false; var s = toScreen([f.x, f.y + 0.7, f.z]); return s && s.x > 20 && s.x < W - 20 && s.y < H * 0.93 && free(s.x, s.y, 12); }).map(function (f) { return [f.x, f.y + (/allium|daisy|tulip/.test(f.t) ? 0.95 : 0.8), f.z, 1]; });
      if (spots.length < 9) spots = spots.concat(lay.air && lay.air.length ? lay.air : [[0, 4, -2]]);
    }
    function nextSpot(b) { var best = null, bc = 1e9; for (var i = 0; i < 7; i++) { var s = spots[Math.floor(Math.random() * spots.length)], c = Math.abs(Math.hypot(s[0] - b.p[0], s[2] - b.p[2]) - 3.5) + Math.random() * 2; if (s === b.at) c += 50; if (bees.some(function (o) { return o !== b && o.at === s; })) c += 20; if (c < bc) { bc = c; best = s; } } return best; }
    function addBees() { for (var i = 0; i < (C.PHONE ? 3 : 6); i++) { var s = spots[Math.floor((i + 0.5) / (C.PHONE ? 3 : 6) * spots.length)]; bees.push({ p: s.slice(0, 3), at: s, wait: rnd(0.3, 3), yaw: rnd(0, 6), ph: rnd(0, 9), spin: 99, t: 1 }); } }

    L.update = function (dt, isStill) {
      still = isStill; time += dt; if (!lay.hen) return; if (!spots) beeSpots(); if (!bees.length) addBees();
      // Tag und Nacht: Sonne sinkt, Mond steigt an derselben Stelle auf (und umgekehrt)
      if (L.night !== want) L.night = still ? want : want > L.night ? Math.min(want, L.night + dt / 3.2) : Math.max(want, L.night - dt / 3.2);
      var h = L.home || C.SUN, a = ease(L.night * 2), b = ease(L.night * 2 - 1); function low(k) { var v = [h[0], h[1] - k * (h[1] + 0.28), h[2]], q = Math.hypot(v[0], v[1], v[2]); return [v[0] / q, v[1] / q, v[2] / q]; }
      L.sun = low(a); L.moon = low(1 - b); L.shake[2] *= Math.exp(-dt * 2.2);
      if (hero.gone > 0) hero.gone -= dt; var hf = hero.gone > 0 ? 0 : 1; hero.f = still ? hf : clamp(hero.f + (hf ? dt / 1.6 : -dt / 0.5), 0, 1);
      if (still) { L.dog.sit = L.dog.want; return; }
      bees.forEach(function (b) {
        b.spin += dt; var o = b.p.slice();
        if (b.t < 1) { b.t = Math.min(1, b.t + dt / b.dur); var k = ease(b.t); for (var i = 0; i < 3; i++) b.p[i] = lerp(b.from[i], b.at[i], k); b.p[1] += Math.sin(k * PI) * b.arc; b.p[0] += Math.sin(k * PI * 2 + b.ph) * 0.25 * Math.sin(k * PI); }
        else if ((b.wait -= dt) < 0) { b.from = b.p.slice(); b.at = nextSpot(b); var q = Math.hypot(b.at[0] - b.p[0], b.at[1] - b.p[1], b.at[2] - b.p[2]); b.dur = Math.max(1.2, q / 1.5); b.arc = 0.4 + q * 0.08; b.t = 0; b.wait = rnd(1.4, 3.6); }
        b.q = b.p.slice(); b.q[1] += Math.sin(time * 2.6 + b.ph) * 0.07;
        if (b.spin < 1.5) { var s = b.spin / 1.5, w = s * PI * 4, rr = Math.sin(s * PI) * 1.15; b.q[0] += Math.sin(w) * rr; b.q[2] += (Math.cos(w) - 1) * 0.4 * rr; b.q[1] += Math.sin(s * PI) * 0.8 + Math.sin(w * 1.5) * 0.15; }
        var l = b.l || b.q, dx = b.q[0] - l[0], dz = b.q[2] - l[2]; b.l = b.q; if (Math.hypot(dx, dz) > dt * 0.25) { var ty = Math.atan2(dx, dz), dy = Math.atan2(Math.sin(ty - b.yaw), Math.cos(ty - b.yaw)); b.yaw += dy * (1 - Math.exp(-dt * (b.spin < 1.5 ? 16 : 5))); }
      });
      // Huhn: umsehen, picken, ein paar Schritte
      var c = L.hen; look(c.look, dt, 0.9, 0.3); c.peck += dt; c.jump += dt;
      if (c.to) { var hx = c.to[0] - c.p[0], hz = c.to[2] - c.p[2], hd = Math.hypot(hx, hz), ya = Math.atan2(hx, hz); c.yaw += Math.atan2(Math.sin(ya - c.yaw), Math.cos(ya - c.yaw)) * (1 - Math.exp(-dt * 6)); if (hd < 0.06) { c.to = null; c.next = rnd(1, 2.5); } else { c.p[0] += hx / hd * dt * 0.55; c.p[2] += hz / hd * dt * 0.55; c.walk += dt * 9; } }
      else if (c.jump > 1.4 && (c.next -= dt) < 0) { if (Math.random() < 0.62) { c.peck = 0; c.next = rnd(2, 4); } else c.to = [lay.hen[0] + rnd(-1, 1) * lay.roam, 1, lay.hen[2] + rnd(-0.25, 0.25)]; }
      // Hasen: kurze Huepfer, das Baby folgt dem grossen
      rabs.forEach(function (r, i) {
        look(r.look, dt, 0.7, 0.25); r.jump += dt; r.ear = Math.max(0, r.ear - dt * 2.5); if (Math.random() < dt * 0.35) r.ear = 1;
        if (r.to) { var x = r.to[0] - r.p[0], z = r.to[2] - r.p[2], q = Math.hypot(x, z), w = Math.atan2(x, z), sp2 = i ? 1.15 : 0.95; r.yaw += Math.atan2(Math.sin(w - r.yaw), Math.cos(w - r.yaw)) * (1 - Math.exp(-dt * 9)); r.hop += dt * (i ? 3.4 : 2.7); if (q < 0.05) { if (Math.sin((r.hop % 1) * PI) < 0.25) { r.to = null; r.hop = 0; r.next = rnd(1.5, 4); } } else { var st = Math.min(q, dt * sp2 * lay.size); r.p[0] += x / q * st; r.p[2] += z / q * st; } }
        else if (r.jump > 1 && (r.next -= dt) < 0) { var q1 = i ? Math.hypot(r.p[0] - rabs[0].p[0], r.p[2] - rabs[0].p[2]) / lay.size : 1, far = q1 > 1.25 || q1 < 0.75, o = i ? rabs[0].p : lay.rab, side = Math.random() < 0.5 ? -1 : 1; if (!i || far || Math.random() < 0.5) r.to = i ? [o[0] + side * rnd(0.85, 1.1) * lay.size, 1, o[2] + rnd(0.05, 0.35) * lay.size] : [o[0] + rnd(-0.55, 0.55) * lay.roam, 1, o[2] + rnd(-0.3, 0.15) * lay.size]; r.next = rnd(1.5, 4); }
      });
      // Hund: umsehen, Kopf schief legen, wedeln
      var g0 = L.dog; look(g0.look, dt, 0.75, 0.25); g0.sit += (g0.want - g0.sit) * (1 - Math.exp(-dt * 9)); g0.tilt += ((Math.sin(time * 0.45) > 0.72 ? 0.42 : 0) - g0.tilt) * (1 - Math.exp(-dt * 6)); g0.wag += (1 - g0.wag) * (1 - Math.exp(-dt * 0.8));
      look(alex.look, dt, 0.7, 0.2); look(vil.look, dt, 0.6, 0.2); alex.a += dt; alex.r += dt; vil.a += dt; bell += dt;
      if (alex.r - dt < 0.22 && alex.r >= 0.22) ring();
      leaves = leaves.filter(function (f) { f.t += dt; f.p[1] -= dt * f.v; f.p[0] += (0.35 + Math.sin(f.t * 2.4 + f.r) * 0.7) * dt; f.p[2] += Math.cos(f.t * 1.9 + f.r) * 0.35 * dt; return f.t < 9 && f.p[1] > f.g; });
    };
    function ring() { bell = 0; snd('bell'); vil.a = 0; if (still) return; alex.look.ty = vil.look.ty = 0; alex.look.n = vil.look.n = 1.4; }

    // ── Zeichnen ──
    function part(ge, m, t, o) {
      gl.bindBuffer(gl.ARRAY_BUFFER, ge.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 32, 20);
      gl.uniformMatrix4fv(loc.m, false, m); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1f(loc.glow, o || 0); gl.drawArrays(gl.TRIANGLES, 0, ge.n);
    }
    function root(p, yaw, s, y, tilt) { return mul(mul(mul(T(p[0], p[1], p[2]), R(0, PI + yaw, 0)), tilt ? R(tilt, 0, 0) : S(1, 1, 1)), mul(S(-s / 16, -s / 16, s / 16), T(0, -(y == null ? 24 : y), 0))); }
    function at(m, x, y, z, rx, ry, rz) { return mul(mul(m, T(x, y, z)), R(rx || 0, ry || 0, rz || 0)); }
    function shadow(p, s) { part(QUAD, mul(T(p[0], floorAt(p[0], p[2]) + 0.015, p[2]), S(s, 1, s)), tex.shadow); }
    L.draw = function () {
      if (!L.on) return; loc = C.loc; var c = L.hen, g0 = L.dog, G = lay.group, k, m, tint = loc.tint;
      gl.uniform3f(tint, 1, 1, 1); gl.uniform1f(loc.cut, 0.01); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(loc.alpha, 1);
      if (c.to !== undefined) shadow(c.p, 0.75 * lay.size); shadow([g0.p[0], 1, g0.p[2]], 1.15 * lay.size); rabs.forEach(function (r) { shadow(r.p, (r.big ? 0.95 : 0.6) * lay.size); }); bees.forEach(function (b) { var q = b.q || b.p; shadow(q, 0.45); });
      if (G) { shadow(G, 2.3); shadow([G[0] - 1.3, 1, G[2]], 1.05); shadow([G[0] + 1.3, 1, G[2]], 1.05); }
      gl.depthMask(true); gl.disable(gl.BLEND); gl.uniform1f(loc.alpha, 0); gl.uniform1f(loc.cut, 0.3);
      // Bienen
      bees.forEach(function (b) { var q = b.q || b.p, f = Math.cos(time * 52 + b.ph) * 0.47 + 0.1; m = mul(root(q, b.yaw, 0.85, 0), R(0.1 + Math.sin(time * 2 + b.ph) * 0.06, 0, 0)); part(BEE.body, m, tex.bee); part(BEE.wr, at(m, -1.5, -4, -3, 0, -0.26, f), tex.bee); part(BEE.wl, at(m, 1.5, -4, -3, 0, 0.26, -f), tex.bee); });
      // Huhn
      var j = clamp(c.jump / 1.1, 0, 1), up = j < 1 ? Math.sin(j * PI) * 0.85 : 0, pk = c.peck < 1.5 ? Math.sin(clamp(c.peck / 1.5, 0, 1) * PI) * (0.8 + 0.2 * Math.sin(c.peck * 26)) : 0, fl = j < 1 ? (Math.sin(time * 42) * 0.5 + 0.5) * 1.5 : 0, st = c.to ? Math.sin(c.walk) * 0.7 : 0;
      m = root([c.p[0], floorAt(c.p[0], c.p[2]) + up, c.p[2]], c.yaw, lay.size, 24); var bm = at(m, 0, 19, 0, pk * 0.35); bm = mul(bm, T(0, -19, 0));
      part(HEN.leg, at(m, -2, 19, 1, j < 1 ? 0.6 : st), tex.hen); part(HEN.leg, at(m, 1, 19, 1, j < 1 ? 0.6 : -st), tex.hen);
      part(HEN.body, at(bm, 0, 16, 0, PI / 2), tex.hen); part(HEN.wr, at(bm, -4, 13, 0, 0, 0, fl), tex.hen); part(HEN.wl, at(bm, 4, 13, 0, 0, 0, -fl), tex.hen);
      part(HEN.head, at(bm, 0, 15, -4, pk * 0.95 + c.look.x * (1 - pk), c.look.y * (1 - pk)), tex.hen);
      // Hasen (Aufbau wie im Spiel, grosses und kleines Modell)
      rabs.forEach(function (r) {
        var h = r.to ? Math.sin((r.hop % 1) * PI) : 0, q = clamp(r.jump / 0.9, 0, 1), jp = q < 1 ? Math.abs(Math.sin(q * PI * (r.big ? 1 : 2))) : 0, a = Math.max(h, jp), y = h * 0.2 * r.s + jp * (r.big ? 0.6 : 0.45), e = r.ear * Math.sin(r.ear * 20) * 0.25, t = r.big ? tex.rab : tex.kit;
        var o = root([r.p[0], floorAt(r.p[0], r.p[2]) + y * lay.size, r.p[2]], r.yaw, r.s * lay.size, 24), b, hd, fl;
        if (r.big) {
          b = at(o, 0, 23, 4, -0.3927 + a * 0.3); part(RAB.body, b, t); part(RAB.tail, at(b, 0, -4.99, 0.01), t); hd = at(b, 0, -5.29, -8.12, 0.3927 - a * 0.25 + r.look.x, r.look.y); part(RAB.head, hd, t); part(RAB.el, at(hd, 1.5, -3.7, -0.88, -a * 0.6, 0, e), t); part(RAB.er, at(hd, -1.5, -3.7, -0.88, -a * 0.6, 0, -e * 0.5), t);
          fl = at(b, 0, -1.53, -6.31); part(RAB.fr, at(fl, -2, 1.92, 0.38, 0.3927 - a * 0.9), t); part(RAB.fl, at(fl, 2, 1.92, 0.48, 0.3927 - a * 0.9), t);
          part(RAB.hr, mul(at(o, -3, 23, 4, a * 0.9), R(0, 0.3927, 0)), t); part(RAB.hl, mul(at(o, 3, 23, 4, a * 0.9), R(0, -0.3927, 0)), t);
        } else {
          b = at(o, 0, 23, 1.6, a * 0.3); part(KIT.body, at(b, 0, -2, -1.6, -0.5236), t); part(KIT.tail, at(b, -0.1, -2.2, 2, -0.5236), t); hd = at(b, 0, -5, -2.6, r.look.x - a * 0.2, r.look.y); part(KIT.head, hd, t); part(KIT.er, at(hd, -1.5, -3.5, -0.5, -a * 0.6, 0, -e), t); part(KIT.el, at(hd, 1.5, -3.5, -0.5, -a * 0.6, 0, e), t);
          fl = at(b, 0, -2.5, -2.6); part(KIT.fl, at(fl, 1, 2, -0.5, -a * 0.9), t); part(KIT.fr, at(fl, -1, 2, -0.5, -a * 0.9), t);
          part(KIT.hl, at(at(at(o, 0, 23, 2, a * 0.5), 1.5, 0.5, 0.5, 0, PI), 1, 0, 0.5, 0, -0.7854), t); part(KIT.hr, at(at(at(o, 0, 23, 2, a * 0.5), -1.5, 0.5, 0.5, 0, PI), 0.5, 0, -0.9, 0, 0.7854), t);
        }
      });
      // Hund
      k = g0.sit; m = root([g0.p[0], floorAt(g0.p[0], g0.p[2]), g0.p[2]], g0.yaw, lay.size, 24); var wag = Math.sin(time * (7 + g0.wag)) * 0.28 * g0.wag;
      part(DOG.head, at(m, -1, 13.5, -7, g0.look.x, g0.look.y, g0.tilt), tex.dog); part(DOG.body, at(m, 0, lerp(14, 18, k), lerp(2, 0, k), lerp(PI / 2, PI / 4, k)), tex.dog); part(DOG.mane, at(m, -1, lerp(14, 16, k), -3, lerp(PI / 2, PI * 0.4, k)), tex.dog);
      [-2.5, 0.5].forEach(function (x) { part(DOG.leg, at(m, x, lerp(16, 22.7, k), lerp(7, 2, k), -k * PI / 2), tex.dog); part(DOG.leg, at(m, x + 0.01, lerp(16, 17, k), -4, -k * 0.47), tex.dog); });
      part(DOG.tail, at(m, -1, lerp(12, 21, k), lerp(8, 6, k), lerp(1.1, 1.5, k), wag), tex.dog);
      // Zwei Figuren am Tisch mit Glocke und Laterne
      if (G) {
        part(TABLE, T(G[0], G[1], G[2]), tex.wood); var y = G[1] + 0.845, sw = bell < 3 ? Math.sin(bell * 15) * 0.42 * Math.exp(-bell * 1.7) : 0;
        part(BELL, mul(mul(T(G[0] - 0.05, y + 0.62, G[2] + 0.05), R(0, 0, sw)), S(-1 / 16 * 1.05, -1 / 16 * 1.05, 1 / 16 * 1.05)), tex.bell, 0);
        part(LAMP, mul(T(G[0] + 0.55, y + 0.4375 * 0.9, G[2] - 0.15), S(-0.9 / 16, -0.9 / 16, 0.9 / 16)), tex.lamp, 0.25 + 0.75 * L.night);
        var ra = alex.r < 0.75 ? Math.sin(clamp(alex.r / 0.75, 0, 1) * PI) : 0, wv = alex.a < 1.9 ? ease(Math.min(alex.a * 5, (1.9 - alex.a) * 5)) : 0, hop = alex.a < 0.5 ? Math.sin(alex.a / 0.5 * PI) * 0.28 : 0, br = Math.sin(time * 1.4) * 0.04;
        m = root([G[0] - 1.3, G[1] + hop, G[2]], lerp(0.68, 0.35, wv), 0.9375, 24);
        part(MAN.head, at(m, 0, 0, 0, alex.look.x + ra * 0.2, alex.look.y * (1 - wv)), tex.alex); part(MAN.body, m, tex.alex); part(MAN.ar, at(m, -5, 2.5, 0, -ra * 1.35 + br, 0, 0.05 + br), tex.alex); part(MAN.al, at(m, 5, 2.5, 0, -br - wv * 2.75, 0, -0.05 - br + wv * (0.32 + Math.sin(time * 11) * 0.28)), tex.alex); part(MAN.lr, at(m, -1.9, 12, 0), tex.alex); part(MAN.ll, at(m, 1.9, 12, 0), tex.alex);
        var nod = vil.a < 1.3 ? Math.sin(vil.a * 14) * 0.28 * (1 - vil.a / 1.3) : 0, vm = at(m = root([G[0] + 1.3, G[1], G[2]], -0.62, 0.9375, 24), 0, 0, 0, vil.look.x + nod, vil.look.y);
        part(VIL.head, vm, tex.vil); part(VIL.rim, at(vm, 0, 0, 0, -PI / 2), tex.vil); part(VIL.body, m, tex.vil); part(VIL.arms, at(m, 0, 3, -1, -0.75 + br), tex.vil); part(VIL.lr, at(m, -2, 12, 0), tex.vil); part(VIL.ll, at(m, 2, 12, 0), tex.vil);
      }
      // Herobrine: schaut immer her; nachts leuchten die Augen
      if (hero.f > 0) {
        var hy = floorAt(HERO[0], HERO[2]), ya = Math.atan2(EYE[0] - HERO[0], EYE[2] - HERO[2]); gl.enable(gl.BLEND); gl.uniform1f(loc.fade, hero.f); gl.uniform1f(loc.cut, 0.3);
        m = root([HERO[0], hy, HERO[2]], ya, 0.9375 * HERO[1], 24); part(MAN.head, m, tex.hero); part(MAN.body, m, tex.hero); part(WIDE.ar, at(m, -5, 2, 0), tex.hero); part(WIDE.al, at(m, 5, 2, 0), tex.hero); part(MAN.lr, at(m, -1.9, 12, 0), tex.hero); part(MAN.ll, at(m, 1.9, 12, 0), tex.hero);
        part(EYES, m, tex.white, 1); gl.uniform1f(loc.fade, 1);
        if (L.night > 0.05) {
          gl.depthMask(false); gl.uniform1f(loc.cut, 0); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.uniform1f(loc.alpha, hero.f * L.night * (0.85 + 0.15 * Math.sin(time * 1.7)));
          [-2, 2].forEach(function (x) { part(QUAD, mul(mul(m, T(x, -3.5, -5)), mul(R(PI / 2, 0, 0), S(6, 1, 4.6))), tex.halo); });
          gl.uniform1f(loc.alpha, 0); gl.depthMask(true);
        }
        gl.disable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(loc.cut, 0.3);
      }
      // Fallende Blaetter
      leaves.forEach(function (f) { var q = f.birch ? [0.86, 1.22, 0.34] : [0.66, 1.08, 0.24]; gl.uniform3f(tint, q[0], q[1], q[2]); part(LEAF, mul(mul(T(f.p[0], f.p[1], f.p[2]), R(Math.sin(f.t * 2.2 + f.r) * 0.9, 0, f.t * f.s + f.r)), S(f.z, f.z, f.z)), f.birch ? tex.birch : tex.oak); });
    };

    // ── Anklicken ──
    function near(p, hw, hh, x, y, min) { var s = toScreen(p); return s && Math.abs(x - s.x) < Math.max(min, hw * s.k) && Math.abs(y - s.y) < Math.max(min, hh * s.k); }
    function pick(x, y, touch) {
      var n = touch ? 24 : 12, i, G = lay.group, c = L.hen, g0 = L.dog; if (!L.on) return null;
      if (G && near([G[0] - 0.05, G[1] + 1.15, G[2]], 0.34, 0.36, x, y, n)) return { k: 'bell' };
      if (hero.f > 0.5 && near([HERO[0], floorAt(HERO[0], HERO[2]) + 0.95 * HERO[1], HERO[2]], 0.35, 0.95, x, y, touch ? 12 : 6)) return { k: 'hero' };
      var best = null, bd = 1e9; for (i = 0; i < bees.length; i++) { var q = bees[i].q || bees[i].p; if (near(q, 0.42, 0.38, x, y, n)) { var s = toScreen(q), e = Math.hypot(s.x - x, s.y - y); if (e < bd) { bd = e; best = bees[i]; } } } if (best) return { k: 'bee', o: best };
      for (i = 1; i >= 0; i--) { var rb = rabs[i], rs = lay.size * (rb.big ? 1 : 0.6); if (near([rb.p[0], 1 + 0.4 * rs, rb.p[2]], 0.42 * rs, 0.5 * rs, x, y, Math.min(n, lay.size < 1 ? 16 : n))) return { k: 'rabbit', o: rb }; }
      if (near([c.p[0], 1 + 0.5 * lay.size, c.p[2]], 0.42 * lay.size, 0.55 * lay.size, x, y, n)) return { k: 'hen' };
      if (near([g0.p[0], 1 + 0.5 * lay.size, g0.p[2]], 0.62 * lay.size, 0.55 * lay.size, x, y, n)) return { k: 'dog' };
      if (G && near([G[0] - 1.3, 1.95, G[2]], 0.45, 1, x, y, n)) return { k: 'alex' };
      if (G && near([G[0] + 1.3, 1.95, G[2]], 0.45, 1, x, y, n)) return { k: 'villager' };
      if (sunPx && Math.abs(x - sunPx[0]) < Math.max(sunPx[2] * 1.15, n) && Math.abs(y - sunPx[1]) < Math.max(sunPx[2] * 1.15, n)) return { k: 'sun' };
      if (hero.f > 0.5 && near([HERO[0], floorAt(HERO[0], HERO[2]) + 0.95 * HERO[1], HERO[2]], 0.5, 1, x, y, n)) return { k: 'hero' };
      var t = hitWorld(x, y, true); return t ? { k: 'tree', o: t } : null;
    }
    function act(h) {
      tipDone(); if (global.MGBadges && h.k !== 'sun' && h.k !== 'bell') MGBadges.record('meadow', { hero: h.k === 'hero' });
      if (h.k === 'bell') { if (still) ring(); else if (alex.r > 0.75) { alex.r = 0; } }
      else if (h.k === 'bee') { h.o.spin = 0; snd('bee', rnd(0.94, 1.1)); }
      else if (h.k === 'hen') { if (L.hen.jump > 1.1) { L.hen.jump = 0; L.hen.to = null; L.hen.peck = 99; L.hen.next = 2; } snd('chicken', rnd(0.95, 1.1)); }
      else if (h.k === 'rabbit') { if (h.o.jump > 0.9) { h.o.jump = 0; h.o.ear = 1; h.o.next = 1.5; } snd('rabbit', h.o.big ? rnd(0.92, 1.02) : rnd(1.3, 1.45)); }
      else if (h.k === 'dog') { L.dog.want = L.dog.want ? 0 : 1; L.dog.wag = 2.2; snd('dog', rnd(0.95, 1.05)); }
      else if (h.k === 'alex') { if (alex.a > 1.9) alex.a = 0; }
      else if (h.k === 'villager') { vil.a = 0; snd(Math.random() < 0.5 ? 'villager' : 'villagerYes', rnd(0.97, 1.05)); }
      else if (h.k === 'hero') { hero.gone = 5; snd('thunder', rnd(0.92, 1.05)); if (still) setTimeout(function () { hero.gone = 0; C.wake(); }, 5000); }
      else if (h.k === 'sun') { want = want ? 0 : 1; ls('mg_night', String(want)); }
      else if (h.k === 'tree') {
        snd('leaves', rnd(0.9, 1.1)); if (still) return; var p = h.o.p, far = Math.max(1, Math.hypot(p[0] - EYE[0], p[2] - EYE[2]) / 14); L.shake = [p[0], p[2], 1];
        for (var i = 0; i < 12 && leaves.length < 60; i++) { var x = p[0] + rnd(-1.6, 1.6), z = p[2] + rnd(-0.2, 1.1); leaves.push({ p: [x, p[1] + rnd(-0.5, 1), z + 0.3], g: floorAt(x, z) + 0.05, v: rnd(0.8, 1.5), r: rnd(0, 6), s: rnd(-2, 2), z: rnd(0.15, 0.24) * Math.min(2, far), t: 0, birch: /birch/.test(h.o.t) }); }
      }
      C.wake();
    }
    // ── Einmaliger Hinweis: ein Tier bewegt sich, daneben steht kurz "try clicking me". Hoechstens bei 3 Besuchen, nach dem ersten Treffer nie wieder. ──
    var tip = null, tipAt = null, TIP = 'mg_scene_tip', seen = 0;
    function tipHide() { if (tip) tip.remove(); tip = tipAt = null; }
    function tipDone() { tipHide(); seen = -1; if (ls(TIP) !== 'done') ls(TIP, 'done'); }
    function tipWho() { var z = lay.size, a = [{ k: 'dog', p: L.dog.p, h: 1.05 * z }, { k: 'hen', p: L.hen.p, h: 1.05 * z }]; if (rabs[0].p) a.unshift({ k: 'rabbit', o: rabs[0], p: rabs[0].p, h: 0.8 * z }); return a; }
    function noBtn(x, y) { var r = ui.getBoundingClientRect(), t = d.elementFromPoint(x + r.left, y + r.top); return !!t && ui.contains(t) && !t.closest('button,a,.skin,.mc-logo'); }   // Rechtstext darf kurz verdeckt sein, Knoepfe nie
    function tipPlace(c, q) {   // q: [unter dem Tier?, Anteil der Breite links vom Tier]
      var g = floorAt(c.p[0], c.p[2]), s = toScreen([c.p[0], g + (q[0] ? 0 : c.h), c.p[2]]), m = toScreen([c.p[0], g + c.h * 0.5, c.p[2]]); if (!s || !m) return null;
      var w = tip.offsetWidth, h = tip.offsetHeight, x = clamp(s.x - w * q[1], 8, Math.max(8, W - w - 8)), y = q[0] ? s.y + 10 : s.y - h - 12;
      tip.classList.toggle('below', !!q[0]); tip.style.left = Math.round(x) + 'px'; tip.style.top = Math.round(y) + 'px'; tip.style.setProperty('--ax', Math.round(clamp(s.x - x, 12, w - 12)) + 'px');
      return { x: x, y: y, w: w, h: h, mx: m.x, my: m.y };
    }
    function tipFits(c, q) {
      var r = tipPlace(c, q); if (!r || r.mx < 8 || r.mx > W - 8 || r.y < 4 || r.y + r.h > H - 4 || !noBtn(r.mx, r.my)) return false;
      for (var i = 0; i <= 6; i++) for (var j = 0; j <= 2; j++) if (!noBtn(r.x + r.w * i / 6, r.y + r.h * j / 2)) return false;
      return true;
    }
    function tipShow() {
      tip = d.createElement('div'); tip.className = 'mc-poke'; tip.setAttribute('aria-hidden', 'true'); tip.textContent = C.PHONE || (global.matchMedia && matchMedia('(pointer: coarse)').matches) ? 'Psst\u2026 try tapping me!' : 'Psst\u2026 try clicking me!'; ui.appendChild(tip);
      var c = null, at = null; tipWho().some(function (w) { return [[0, 0.5], [1, 0.5], [0, 0.9], [0, 0.1], [1, 0.1], [1, 0.9]].some(function (q) { if (!tipFits(w, q)) return false; c = w; at = q; return true; }); }); if (!c) { tipHide(); return false; }
      tipAt = c; ls(TIP, String((parseInt(ls(TIP), 10) || 0) + 1));
      if (!still) { if (c.k === 'dog') { L.dog.want = L.dog.want ? 0 : 1; L.dog.wag = 2.2; } else if (c.k === 'rabbit') { c.o.jump = 0; c.o.ear = 1; c.o.to = null; c.o.next = 9; } else { L.hen.jump = 0; L.hen.to = null; L.hen.next = 9; } }
      var end = Date.now() + 10000;
      (function follow() { if (!tip) return; if (!C.alive() || Date.now() > end || !global.MCUI || MCUI.cur() !== 'title' || ui.querySelector('.mc-modal')) { tipHide(); return; } tipPlace(c, at); requestAnimationFrame(follow); })();
      return true;
    }
    L.ready.then(function () {
      ls('mg_meadow_ok', '1'); var v = ls(TIP); if (v === 'done' || parseInt(v, 10) >= 3) return;
      var iv = setInterval(function () { if (seen < 0 || !C.alive()) { clearInterval(iv); return; } if (d.hidden || !global.MCUI || MCUI.cur() !== 'title' || ui.querySelector('.mc-modal')) { seen = 0; return; } seen += 500; if (seen >= 3000 && tipShow()) clearInterval(iv); }, 500);
    }).catch(function () {});
    function onTip(x, y) { return tip && x >= tip.offsetLeft && x <= tip.offsetLeft + tip.offsetWidth && y >= tip.offsetTop && y <= tip.offsetTop + tip.offsetHeight ? tipAt : null; }
    function ok(e) { if (!global.MCUI || MCUI.cur() !== 'title' || ui.querySelector('.mc-modal')) return false; var t = e.target; return !(t && t.closest && t.closest('button,a,input,select,textarea,label,.skin,.mc-logo img,.mc-splash,.mc-copy p,.mc-ver')) && ui.contains(t); }
    function pos(e) { var r = ui.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    L.pick = pick; L.debug = function () { return { rab: rabs.map(function (r) { return Object.assign({ jump: r.jump }, toScreen([r.p[0], 1 + 0.35 * lay.size * (r.big ? 1 : 0.6), r.p[2]])); }), hero: toScreen([HERO[0], floorAt(HERO[0], HERO[2]) + 0.95 * HERO[1], HERO[2]]), heroF: hero.f, lay: lay, sun: sunPx, bees: bees.map(function (b) { return toScreen(b.q || b.p); }), hen: toScreen([L.hen.p[0], 1.4, L.hen.p[2]]), dog: toScreen([L.dog.p[0], 1.4, L.dog.p[2]]), sit: L.dog.want, jump: L.hen.jump, bell: bell, alexA: alex.a, vilA: vil.a, leaves: leaves.length, night: L.night, want: want, gp: lay.group && { bell: toScreen([lay.group[0], 2.15, lay.group[2]]), alex: toScreen([lay.group[0] - 1.3, 2, lay.group[2]]), vil: toScreen([lay.group[0] + 1.3, 2, lay.group[2]]) }, spin: Math.min.apply(null, bees.map(function (b) { return b.spin; })) }; };
    function onClick(e) { if (!C.alive()) return; var p = pos(e), h = onTip(p[0], p[1]); if (!h && !ok(e)) return; h = h || pick(p[0], p[1], e.pointerType === 'touch' || C.PHONE); if (h) act(h); }
    var mv = null; function onMove(e) { if (e.pointerType === 'touch') return; if (!mv) requestAnimationFrame(function () { var v = mv; mv = null; if (!C.alive()) { ui.style.cursor = ''; return; } var p = pos(v); ui.style.cursor = onTip(p[0], p[1]) || ok(v) && pick(p[0], p[1], false) ? 'pointer' : ''; }); mv = e; }
    // Handy: Browser lenken ungenaue Tipper auf den naechsten Knopf um. Darum zaehlt hier die echte Fingerposition; trifft sie etwas in der Szene, entfaellt der umgelenkte Klick.
    var ts = null;
    d.addEventListener('touchstart', function (e) { ts = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY, Date.now()] : null; }, { passive: true });
    d.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0], a = ts; ts = null; if (!a || !t || !C.alive() || Date.now() - a[2] > 600 || Math.hypot(t.clientX - a[0], t.clientY - a[1]) > 12) return;
      var p = pos(t), h = onTip(p[0], p[1]); if (!h && !ok({ target: d.elementFromPoint(t.clientX, t.clientY) })) return; h = h || pick(p[0], p[1], true); if (h) { if (e.cancelable) e.preventDefault(); act(h); }
    }, { passive: false });
    d.addEventListener('click', onClick); d.addEventListener('pointermove', onMove, { passive: true });
    return L;
  };
})(window);
