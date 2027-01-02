/* MineGuess Landschaften der Ich-Ansicht: echte Blockwelten rundum (kein Foto), Original-Blocktexturen, gleiche Technik wie die Blumenwiese der Startseite.
   Die Datei laeuft doppelt: als Web Worker baut sie die Welt (nichts ruckelt), auf der Seite zeichnet sie in den WebGL-Kontext von mg-scene.js.
   Einheit: 1 = 1 Block, Boden am Tisch y = 0, Blick nach -z. Biome: plains, forest, cherry, desert, snow.
   API: MGWorld.create(gl, {biome, q, reduced, onReady}) -> { draw(o), tint(), burst(art), tapSky(nx, ny), setNight(0|1), dispose() } */
(function (G) {
  'use strict';
  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function sm(a, b, v) { var k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); }
  var LIGHT = norm([-0.62, 0.66, -0.50]), SUN = norm([-0.50, 0.40, -0.80]);   // Schatten etwas steiler als die sichtbare Sonne

  // ───────────── Biome ─────────────
  var B = {
    plains: { top: 'grass', amp: 7, freq: 0.035, stone: 17, snow: 29, far: 'oak', peaks: [[-62, -104, 50, 62], [-20, -140, 44, 60], [92, -96, 38, 58], [70, 110, 40, 64], [-112, 30, 42, 60]],
      sky: [0.28, 0.56, 0.95], fog: [0.74, 0.88, 0.98], glow: [1, 0.95, 0.80], grass: [0.70, 1.04, 0.32], leaf: [0.60, 1.0, 0.24] },
    forest: { top: 'grass', amp: 6, freq: 0.045, stone: 20, snow: 40, far: 'oak', peaks: [[-30, -120, 38, 60], [70, -110, 30, 56], [90, 70, 34, 60], [-100, 60, 32, 60]],
      sky: [0.30, 0.58, 0.92], fog: [0.74, 0.88, 0.84], glow: [1, 0.94, 0.72], grass: [0.52, 0.86, 0.30], leaf: [0.44, 0.84, 0.22] },
    cherry: { top: 'grass', amp: 8, freq: 0.04, stone: 20, snow: 27, far: 'cherry', peaks: [[-10, -128, 58, 74], [-84, -84, 30, 50], [84, -70, 34, 52], [60, 110, 36, 60], [-90, 80, 36, 60]],
      sky: [0.36, 0.62, 0.96], fog: [0.90, 0.88, 0.97], glow: [1, 0.90, 0.84], grass: [0.84, 1.08, 0.48], leaf: [0.66, 1.0, 0.30] },
    desert: { top: 'sand', amp: 6, freq: 0.05, stone: 99, snow: 99, far: 'mesa', peaks: [[-66, -96, 34, 44], [-26, -140, 40, 40], [88, -104, 38, 46], [96, 40, 32, 44], [-90, 70, 36, 50]],
      sky: [0.26, 0.55, 0.94], fog: [0.97, 0.90, 0.74], glow: [1, 0.93, 0.74], grass: [0.82, 1.0, 0.34], leaf: [1, 1, 1] },
    snow: { top: 'snowy', amp: 7, freq: 0.04, stone: 15, snow: 22, far: 'spruce', peaks: [[-40, -112, 56, 66], [30, -140, 50, 60], [96, -80, 42, 56], [60, 110, 44, 64], [-100, 60, 44, 60]],
      sky: [0.34, 0.58, 0.90], fog: [0.84, 0.91, 0.98], glow: [1, 0.95, 0.88], grass: [0.72, 0.94, 0.62], leaf: [0.52, 0.80, 0.56] }
  };

  // ───────────── Bau ─────────────
  function build(name, q) {
    var C = B[name], R = [60, 48, 36][q], N = R * 2, Y0 = -5, YH = 54, grid = new Uint8Array(N * N * YH), seed = 77 + name.length * 131 + name.charCodeAt(0), r = rng(seed);
    var names = [null, 'water', 'ghost'], ids = { water: 1, ghost: 2 }, solid = [0, 0, 0], leafy = [0, 0, 0];
    function id(t) { var i = ids[t]; if (i === undefined) { i = ids[t] = names.length; names.push(t); leafy[i] = /_leaves$/.test(t) ? 1 : 0; solid[i] = leafy[i] ? 0 : 1; } return i; }
    function ix(x, y, z) { return x < -R || x >= R || z < -R || z >= R || y < Y0 || y >= Y0 + YH ? -1 : (x + R) + (z + R) * N + (y - Y0) * N * N; }
    function set(x, y, z, t) { var i = ix(x, y, z); if (i >= 0) grid[i] = t ? id(t) : 0; }
    function get(x, y, z) { var i = ix(x, y, z); return i < 0 ? 0 : grid[i]; }
    function hash(x, z) { var n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + seed | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
    function vn(x, z) { var i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g; }
    function fbm(x, z) { return vn(x, z) * 0.55 + vn(x * 2.1 + 9, z * 2.1 + 3) * 0.29 + vn(x * 4.3 + 5, z * 4.3 + 7) * 0.16; }

    // flache Stellen fuer Wasser, Haeuser, Felder: [x, z, Radius]
    var FLAT = { plains: [[-13, -15, 9], [14, -21, 10], [16, -8, 8]], forest: [[-12, -12, 8], [13, -17, 8]], cherry: [[11, -14, 11], [-13, -20, 9]], desert: [[-15, -14, 9], [17, -33, 17]], snow: [[-15, -17, 11], [14, -18, 8]] }[name];
    function hf(x, z) {
      var d = Math.hypot(x, z), h = (fbm(x * C.freq, z * C.freq) - 0.36) * C.amp * 2.2, i, p, k;
      if (name === 'desert') h = (1 - Math.abs(Math.sin(x * 0.075 + Math.sin(z * 0.05) * 1.6))) * C.amp * 1.1 + fbm(x * 0.08, z * 0.08) * 2 - 1.5;
      h = Math.max(0, h) * sm(7, 20, d);
      h *= sm(0, 9, Math.hypot(Math.max(0, Math.abs(x) - 13), z < -2 ? -2 - z : z > 20 ? z - 20 : 0));   // Standplatz der Kamera: eben und frei
      for (i = 0; i < FLAT.length; i++) h *= sm(FLAT[i][2], FLAT[i][2] + 8, Math.hypot(x - FLAT[i][0], z - FLAT[i][1]));
      for (i = 0; i < C.peaks.length; i++) {
        p = C.peaks[i]; k = 1 - Math.hypot(x - p[0], z - p[1]) / p[3]; if (k <= 0) continue;
        if (name === 'desert') { if (d < 24) continue; k = k * 1.5 + (fbm(x * 0.06, z * 0.06) - 0.5) * 0.9; h = Math.max(h, k > 0.42 ? p[2] * (k > 0.8 ? 1 : k > 0.6 ? 0.72 : 0.42) : 0); }
        else h += p[2] * Math.pow(k, 1.45) * (0.62 + 0.76 * fbm(x * 0.055 + 3, z * 0.055));
      }
      return h;
    }
    var BAND = ['red_terracotta', 'orange_terracotta', 'terracotta', 'yellow_terracotta', 'orange_terracotta', 'brown_terracotta', 'terracotta', 'white_terracotta', 'orange_terracotta', 'terracotta', 'light_gray_terracotta'];
    function rock(y) { return name === 'desert' ? BAND[((y % 11) + 11) % 11] : 'stone'; }
    function surf(x, z, y) { var j = y + (hash(x, z) - 0.5) * 4; if (name === 'desert') return y > 11 ? rock(y - 1) : 'sand'; return j > C.snow ? 'snow' : j > C.stone ? 'stone' : C.top; }

    var H = new Int16Array(N * N), x, y, z, i, j, k;
    function h0(x, z) { return x < -R || x >= R || z < -R || z >= R ? null : H[(x + R) + (z + R) * N]; }
    for (z = -R; z < R; z++) for (x = -R; x < R; x++) H[(x + R) + (z + R) * N] = Math.min(40, Math.round(hf(x + 0.5, z + 0.5)));
    for (z = -R; z < R; z++) for (x = -R; x < R; x++) {
      var h = h0(x, z), lo = h; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var v = h0(x + d[0], z + d[1]); if (v !== null && v < lo) lo = v; });
      var top = surf(x, z, h); for (y = h - 1; y >= Math.min(lo, h - 1) - 1; y--) set(x, y, z, y === h - 1 ? top : (top === 'grass' || top === 'snowy') && y > h - 4 ? 'dirt' : top === 'sand' ? (y > h - 3 ? 'sand' : 'sandstone') : rock(y));
    }
    function free(x, z) { var h = h0(x, z); return h !== null && !get(x, h, z) && !!solid[get(x, h - 1, z)]; }
    function ground(x, z) { var h = h0(x, z); return h === null ? '' : names[get(x, h - 1, z)]; }

    // ── Pflanzen, Balken, Modelle ──
    var plants = [], bars = [], decals = [], mobs = [], lamps = [], taken = {};
    function bar(t, x, y, z, w, h, d, e) { bars.push([t, x, y, z, w, h, d, e || 0]); }
    function put(t, px, pz, o) {
      var k = px + ',' + pz, h = h0(px, pz); if (taken[k] || !free(px, pz) || Math.hypot((px + 0.5) * 0.8, pz + 0.5) < 2.9 || pz > 1 && pz < 15 && Math.abs(px) < 7 && (pz > 4 || !/^(short_grass|dandelion|azure_bluet|short_dry_grass)$/.test(t) && o !== 'flat')) return;
      if (!/^(grass|snowy|sand)$/.test(ground(px, pz))) return;
      taken[k] = 1; plants.push({ t: t, x: px + 0.5 + (r() - 0.5) * 0.4, y: h, z: pz + 0.5 + (r() - 0.5) * 0.4, o: o || '' });
    }
    function patch(t, n, rad, spread, o) { for (var i = 0; i < n; i++) { var a = r() * 6.283, d = 4 + Math.pow(r(), 0.8) * rad, gx = Math.round(Math.sin(a) * d), gz = Math.round(-Math.cos(a) * d), m = 2 + Math.floor(r() * 7), tt = Array.isArray(t) ? t[Math.floor(r() * t.length)] : t; for (var j = 0; j < m; j++) put(tt, gx + Math.round((r() - 0.5) * spread), gz + Math.round((r() - 0.5) * spread), o); } }
    function single(t, n, rad, o) { for (var i = 0; i < n; i++) { var a = r() * 6.283, d = 3.4 + Math.pow(r(), 0.7) * rad; put(t, Math.round(Math.sin(a) * d), Math.round(-Math.cos(a) * d), o); } }
    var dens = [1, 0.6, 0.3][q];
    function pond(cx, cz, rx, rz, t, rim) {
      for (var x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) for (var z = Math.floor(cz - rz - 2); z <= cz + rz + 2; z++) {
        if (h0(x, z) !== 0) continue; var d = Math.hypot((x - cx) / rx, (z - cz) / rz) + (vn(x * 0.35, z * 0.35) - 0.5) * 0.5;
        if (d < 1) { set(x, -1, z, t); set(x, -2, z, 'sand'); } else if (rim && d < 1.28) set(x, -1, z, rim);
      }
    }
    function lantern(x, z, post) {   // Zaunpfosten mit Laterne: leuchtet nachts
      var y = h0(x, z); if (y === null) return; post = post || 'oak_planks'; bar(post, x + 0.375, y, z + 0.375, 0.25, 1.5, 0.25); bar('lantern', x + 0.32, y + 1.5, z + 0.32, 0.36, 0.42, 0.36, 1); bar('iron_block', x + 0.4, y + 1.92, z + 0.4, 0.2, 0.1, 0.2); lamps.push([x + 0.5, y + 1.7, z + 0.5]); taken[x + ',' + z] = 1;
    }
    function fence(x, z, a, b, t) { var y = h0(x, z); if (y === null) return; bar(t, x + 0.375, y, z + 0.375, 0.25, 1, 0.25); [0.375, 0.75].forEach(function (o) { if (a) bar(t, x + 0.5, y + o, z + 0.4375, 1, 0.1875, 0.125); if (b) bar(t, x + 0.4375, y + o, z + 0.5, 0.125, 0.1875, 1); }); taken[x + ',' + z] = 1; }

    // ── Baeume ──
    function blob(cx, cy, cz, rx, ry, leaf, p) { for (var a = -Math.ceil(rx); a <= rx; a++) for (var b = -Math.ceil(ry); b <= ry; b++) for (var c = -Math.ceil(rx); c <= rx; c++) { var d = (a * a + c * c) / (rx * rx) + b * b / (ry * ry); if (d > 1 || d > 0.72 && r() < p) continue; if (!get(cx + a, cy + b, cz + c)) set(cx + a, cy + b, cz + c, leaf); } }
    var trees = [];
    function tree(t, x, z, minD) {
      var y = h0(x, z), h, i, a, b; if (y === null || !free(x, z) || !/^(grass|snowy|sand)$/.test(ground(x, z)) || Math.hypot(x, z) < 8 || z > -2 && z < 20 && Math.abs(x) < 15) return false;
      for (i = 0; i < trees.length; i++) if (Math.hypot(trees[i][0] - x, trees[i][1] - z) < (minD || 5)) return false;
      trees.push([x, z]); var log = { darkoak: 'dark_oak' }[t] || t, L = log + '_leaves', T = log + '_log';
      if (t !== 'acacia') set(x, y - 1, z, 'dirt');
      if (t === 'spruce') {
        h = 8 + Math.floor(r() * 6); var rad = 1;
        for (i = h; i >= 2; i--) { var k = h - i, w = k === 0 ? 0 : k === 1 ? 1 : 1 + ((k % 3) === 1 ? 2 : (k % 3) === 2 ? 1 : 0) + (k > 6 && k % 3 === 1 ? 1 : 0); for (a = -w; a <= w; a++) for (b = -w; b <= w; b++) if (!(w && Math.abs(a) === w && Math.abs(b) === w) && !get(x + a, y + i, z + b)) set(x + a, y + i, z + b, L); }
        set(x, y + h + 1, z, L); for (i = 0; i < h; i++) set(x, y + i, z, T); return true;
      }
      if (t === 'darkoak') { h = 6 + Math.floor(r() * 2); blob(x, y + h, z, 4.4, 1.6, L, 0.35); blob(x, y + h + 1, z, 3, 1.5, L, 0.3); for (i = 0; i <= h; i++) [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c) { set(x + c[0], y + i, z + c[1], T); }); return true; }
      if (t === 'cherry') {
        h = 5 + Math.floor(r() * 2); var dir = r() < 0.5 ? 1 : -1; blob(x, y + h + 2, z, 4.3, 2.3, L, 0.3); blob(x + dir * 3, y + h, z + Math.round((r() - 0.5) * 2), 2.8, 1.7, L, 0.35); blob(x - dir * 2, y + h + 1, z + Math.round((r() - 0.5) * 4), 2.6, 1.6, L, 0.35);
        for (a = -4; a <= 4; a++) for (b = -4; b <= 4; b++) if (r() < 0.16) for (i = y + h + 1; i > y + 3; i--) if (!get(x + a, i, z + b) && get(x + a, i + 1, z + b) === ids[L]) { set(x + a, i, z + b, L); if (r() < 0.5) break; }
        for (i = 0; i <= h + 1; i++) set(x, y + i, z, T); set(x + dir, y + h - 2, z, T); set(x + dir * 2, y + h - 1, z, T); set(x + dir * 2, y + h, z, T); return true;
      }
      if (t === 'acacia') { h = 4 + Math.floor(r() * 2); var dx = r() < 0.5 ? 1 : -1; for (i = 0; i < h; i++) set(x + (i > 2 ? dx * (i - 2) : 0), y + i, z, T); blob(x + dx * (h - 2), y + h, z, 3.4, 0.9, 'acacia_leaves', 0.3); blob(x + dx * (h - 2), y + h + 1, z, 2, 0.9, 'acacia_leaves', 0.3); return true; }
      if (t === 'big') { h = 7 + Math.floor(r() * 3); T = 'oak_log'; L = 'oak_leaves'; blob(x, y + h, z, 3.6, 2.6, L, 0.3); for (i = 0; i < 3; i++) { a = r() * 6.283; blob(x + Math.round(Math.sin(a) * 2.6), y + h - 2 + i, z + Math.round(Math.cos(a) * 2.6), 2.4, 1.6, L, 0.35); } for (i = 0; i <= h; i++) set(x, y + i, z, T); return true; }
      h = (t === 'birch' ? 5 : 4) + Math.floor(r() * 3);
      for (i = h - 2; i <= h + 1; i++) { var W = i < h ? 2 : 1; for (a = -W; a <= W; a++) for (b = -W; b <= W; b++) { if (Math.abs(a) === W && Math.abs(b) === W && (i === h + 1 || r() < 0.5)) continue; if (!get(x + a, y + i, z + b)) set(x + a, y + i, z + b, L); } }
      for (i = 0; i < h; i++) set(x, y + i, z, T); return true;
    }
    function wood(types, n, minD, rmin, view) {   // zufaelliger Wald; vorn bleibt eine Sichtschneise
      for (var i = 0, c = 0; i < n * 5 && c < n; i++) { var a = r() * 6.283, d = rmin + Math.sqrt(r()) * (R - rmin - 3), x = Math.round(Math.sin(a) * d), z = Math.round(-Math.cos(a) * d); if (z < 0 && Math.abs(x + z * -0.02) < 3 + -z * (view || 0.26)) continue; if (FLAT.some(function (f) { return Math.hypot(x - f[0], z - f[1]) < f[2]; })) continue; if (tree(types[Math.floor(r() * types.length)], x, z, minD)) c++; }
    }

    // ── Gebaeude: Front zeigt zum Tisch (+z) ──
    function house(x0, z0, w, d, o) {
      var h = o.h || 3, x1 = x0 + w - 1, z1 = z0 + d - 1, x, y, z, i, mid = x0 + (w >> 1);
      for (x = x0; x <= x1; x++) for (z = z0; z <= z1; z++) { set(x, -1, z, o.base); for (y = 0; y < h; y++) { var ex = x === x0 || x === x1, ez = z === z0 || z === z1; if (!ex && !ez) continue; var t = ex && ez ? o.log : y === 0 ? o.base : o.wall; if (y === 1 && !(ex && ez) && ((ez && (x === x0 + 2 || x === x1 - 2)) || (ex && (z === z0 + 2 || z === z1 - 2)))) t = 'window'; set(x, y, z, t); } }
      decals.push(['oak_door_bottom', mid, 0, z1 + 1.03], ['oak_door_top', mid, 1, z1 + 1.03]); set(mid, 0, z1, o.wall); set(mid, 1, z1, o.wall); set(mid, 1, z0, o.wall);
      for (i = 0; i * 2 <= d + 1; i++) {   // Satteldach aus Stufen, First entlang x
        var za = z0 - 1 + i, zb = z1 + 1 - i, yy = h + i - 1; if (za > zb) break;
        bar(o.roof, x0 - 0.5, yy, za, w + 1, 0.5, 1); bar(o.roof, x0 - 0.5, yy + 0.5, za + 0.5, w + 1, 0.5, za === zb ? 0.01 : 0.5); if (zb > za) { bar(o.roof, x0 - 0.5, yy, zb, w + 1, 0.5, 1); bar(o.roof, x0 - 0.5, yy + 0.5, zb, w + 1, 0.5, 0.5); }
        for (x = x0; x <= x1; x++) { set(x, yy, za, 'ghost'); set(x, yy, zb, 'ghost'); }
        for (z = za + 1; z < zb; z++) { if (yy >= h) { set(x0, yy, z, o.wall); set(x1, yy, z, o.wall); } }
      }
      if (o.chimney) for (y = h; y < h + 4; y++) set(x1 - 1, y, z0 + 1, o.chimney);
      bar('lantern', mid + 1.32, 1.55, z1 + 1.1, 0.34, 0.4, 0.34, 1); lamps.push([mid + 1.5, 1.7, z1 + 1.4]);
      for (x = x0 - 1; x <= x1 + 1; x++) for (z = z0 - 1; z <= z1 + 2; z++) taken[x + ',' + z] = 1;
    }
    function path(pts) { for (var i = 0; i + 1 < pts.length; i++) { var a = pts[i], b = pts[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (var j = 0; j <= n; j++) { var x = Math.round(a[0] + (b[0] - a[0]) * j / n), z = Math.round(a[1] + (b[1] - a[1]) * j / n); [[0, 0], [1, 0]].forEach(function (c) { if (h0(x + c[0], z) === 0 && ground(x + c[0], z) === C.top && r() < 0.93) { set(x + c[0], -1, z, 'path'); taken[(x + c[0]) + ',' + z] = 1; } }); } } }

    // ── Landschaften ──
    var M = {
      plains: function () {
        pond(-13, -15, 6, 4.6, 'water', 'sand');
        for (x = 11; x <= 18; x++) for (z = -12; z <= -5; z++) { if (x === 14) { set(x, -1, z, 'water'); continue; } set(x, -1, z, 'farm'); taken[x + ',' + z] = 1; plants.push({ t: 'wheat_stage7', x: x + 0.5, y: -0.0625, z: z + 0.5, o: 'crop' }); }
        for (x = 10; x <= 19; x++) { fence(x, -13, x < 19, 0, 'oak_planks'); } for (z = -13; z <= -4; z++) fence(19, z, 0, z < -4, 'oak_planks');
        house(9, -27, 9, 7, { base: 'cobblestone', log: 'oak_log', wall: 'oak_planks', roof: 'dark_oak_planks', chimney: 'bricks' });
        [[7, 0, -20], [7, 1, -20], [6, 0, -20], [7, 0, -21]].forEach(function (p) { set(p[0], p[1], p[2], 'hay'); });
        path([[0, -5], [3, -11], [8, -16], [13, -19]]); path([[3, -11], [-4, -15], [-6, -22]]);
        lantern(-4, -4); lantern(4, -5); lantern(7, -14); lantern(-6, -12);
        [['big', -21, -22], ['oak', -9, -25], ['birch', -7, -30], ['oak', 24, -17], ['birch', 22, -25], ['big', -19, -5], ['birch', -13, -4], ['big', 15, 7], ['oak', -11, 9], ['birch', 20, 2], ['oak', 1, 14]].forEach(function (t) { tree(t[0], t[1], t[2]); });
        wood(['oak', 'birch', 'big', 'oak'], [110, 60, 26][q], 6, 24, 0.3);
        patch(['dandelion', 'poppy', 'allium', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'pink_tulip', 'oxeye_daisy'], Math.round(120 * dens), 30, 5); patch('wildflowers', Math.round(10 * dens), 16, 4, 'flat'); single('short_grass', Math.round(1100 * dens), 36); single('tall', Math.round(60 * dens), 34); single('bush', Math.round(26 * dens), 30);
        for (i = 0; i < 16; i++) put2('sugar_cane', -19 + Math.floor(r() * 13), -20 + Math.floor(r() * 10));
        for (i = 0; i < 7; i++) pad(-16 + Math.floor(r() * 7), -17 + Math.floor(r() * 5));
        mobs = [['sheep', -5, -9, 3], ['sheep', -7, -6, 3], ['cow', 6, -9, 2.5], ['pig', 7, 6, 3], ['sheep', -8, 5, 4], ['cow', -2, 11, 4], ['bee', -3.5, -5, 3], ['bee', 4, -6.5, 3], ['bee', 5, 4, 4]];
      },
      forest: function () {
        pond(-12, -12, 5, 3.8, 'water', 'dirt');
        // bemooste Ruine
        [[9, -18, 4], [9, -12, 2], [15, -18, 3], [15, -12, 1], [12, -18, 2]].forEach(function (p) { for (y = 0; y < p[2]; y++) set(p[0], y, p[1], r() < 0.5 ? 'mossy_stone_bricks' : 'stone_bricks'); });
        for (x = 9; x <= 15; x++) { if (x !== 12 && x !== 13) set(x, 0, -18, r() < 0.6 ? 'mossy_cobblestone' : 'mossy_stone_bricks'); if (x < 13) set(x, 3, -18, 'mossy_stone_bricks'); if (r() < 0.5) set(x, 0, -12, 'mossy_cobblestone'); }
        for (z = -17; z <= -13; z++) { if (r() < 0.75) set(9, 0, z, 'mossy_cobblestone'); if (z < -14) set(9, 1, z, 'mossy_stone_bricks'); for (x = 10; x < 15; x++) set(x, -1, z, r() < 0.5 ? 'mossy_stone_bricks' : r() < 0.6 ? 'stone_bricks' : 'moss_block'); } set(12, 0, -16, 'chiseled_stone_bricks');
        bar('lantern', 12.3, 1, -15.7, 0.4, 0.46, 0.4, 1); lamps.push([12.5, 1.3, -15.5]);
        for (i = 0; i < 5; i++) bar('oak_log', -8 + i, 0.0, -6, 1, 0.9, 0.9);   // umgestuerzter Stamm
        for (i = -8; i < -3; i++) { taken[i + ',-6'] = 1; set(i, 0, -6, 'ghost'); }
        path([[1, -5], [4, -9], [10, -11]]); lantern(-4, -4, 'spruce_planks'); lantern(4, -5, 'spruce_planks'); lantern(-6, -16, 'spruce_planks');
        [['big', -9, -19], ['darkoak', 7, -25], ['birch', -7, -9], ['big', 18, -9], ['birch', 10, -7], ['oak', -15, -5], ['birch', -18, -17], ['darkoak', -4, -28], ['big', 9, 8], ['birch', -8, 8], ['oak', 2, 12], ['darkoak', -15, 5], ['birch', 14, 1]].forEach(function (t) { tree(t[0], t[1], t[2]); });
        wood(['oak', 'birch', 'darkoak', 'big', 'birch'], [230, 130, 55][q], 4.5, 11, 0.16);
        single('fern_dyed', Math.round(260 * dens), 32); single('short_grass', Math.round(620 * dens), 32); patch(['lily_of_the_valley', 'poppy', 'oxeye_daisy', 'azure_bluet'], Math.round(34 * dens), 24, 4); patch(['red_mushroom', 'brown_mushroom'], Math.round(24 * dens), 24, 3); patch('leaf_litter', Math.round(46 * dens), 24, 5, 'flat'); single('bush', Math.round(40 * dens), 26); single('firefly_bush', Math.round(16 * dens), 18); single('tall', Math.round(50 * dens), 28);
        for (i = 0; i < 5; i++) pad(-14 + Math.floor(r() * 5), -13 + Math.floor(r() * 4));
        mobs = [['rabbit', -3, -7, 2.5], ['rabbit', -4.5, -8, 2.5], ['fox', 5, -8, 3], ['pig', 5, 7, 3], ['rabbit', -5, 5, 3], ['bee', 4, -6, 3]];
      },
      cherry: function () {
        pond(11, -14, 8, 5, 'water', 'sand');
        // Torii am Ufer, Blick zum Berg
        [-3, 3].forEach(function (s) { var px = -2 + s; bar('red_concrete', px + 0.2, 0, -14.8, 0.6, 5.2, 0.6); bar('polished_andesite', px + 0.08, 0, -14.92, 0.84, 0.5, 0.84); }); bar('red_concrete', -6.2, 4.1, -14.7, 9.4, 0.45, 0.4); bar('red_concrete', -6.8, 5.1, -14.85, 10.6, 0.5, 0.7); bar('dark_oak_planks', -7.2, 5.6, -15, 11.4, 0.35, 1); bar('red_concrete', -1.75, 4.5, -14.7, 0.5, 0.7, 0.4);
        // Bogenbruecke ueber den Teich
        for (i = 0; i < 9; i++) { y = Math.round(Math.sin((i + 0.5) / 9 * Math.PI) * 3) / 2; bar('cherry_planks', 8, y - 0.1, -19 + i, 3, 0.35, 1); [8, 10.8].forEach(function (bx) { bar('cherry_planks', bx, y + 0.25, -19 + i + 0.4, 0.2, 0.9, 0.2); bar('cherry_planks', bx + 0.03, y + 1, -19 + i, 0.14, 0.16, 1); }); }
        house(-18, -27, 9, 7, { base: 'stone_bricks', log: 'cherry_log', wall: 'white_terracotta', roof: 'dark_oak_planks' });
        path([[0, -5], [-2, -10], [-2, -16], [-8, -18], [-14, -19]]);
        lantern(-4, -4, 'cherry_planks'); lantern(4, -5, 'cherry_planks'); lantern(-6, -11, 'cherry_planks'); lantern(3, -11, 'cherry_planks');
        [['cherry', -10, -9], ['cherry', 8, -7], ['cherry', 19, -20], ['cherry', -20, -14], ['cherry', 7, -25], ['cherry', -8, -32], ['cherry', 17, -3], ['cherry', -14, 2], ['cherry', 8, 9], ['cherry', -6, 11], ['cherry', 20, 8]].forEach(function (t) { tree(t[0], t[1], t[2], 6); });
        wood(['cherry', 'cherry', 'cherry', 'birch'], [75, 42, 20][q], 8, 20, 0.26);
        patch('pink_petals', Math.round(130 * dens), 26, 6, 'flat'); single('short_grass', Math.round(700 * dens), 34); patch(['pink_tulip', 'lily_of_the_valley', 'allium', 'white_tulip'], Math.round(40 * dens), 24, 4); single('tall', Math.round(24 * dens), 30);
        for (i = 0; i < 9; i++) pad(5 + Math.floor(r() * 12), -17 + Math.floor(r() * 6));
        mobs = [['pig', -6, -7, 3], ['sheep', 5, -7, 2], ['rabbit', -3, -8, 2], ['pig', 6, 5, 3], ['sheep', -7, 6, 4], ['bee', -4, -6, 3], ['bee', 4, -5, 3], ['bee', -5, 4, 3]];
      },
      desert: function () {
        pond(-15, -14, 5.5, 4, 'water', 'grass');
        for (x = -24; x < -6; x++) for (z = -22; z < -6; z++) if (ground(x, z) === 'sand' && h0(x, z) === 0 && Math.hypot((x + 15) / 8.5, (z + 14) / 6.5) + (vn(x * 0.4, z * 0.4) - 0.5) * 0.6 < 1) set(x, -1, z, 'grass');
        // Stufentempel
        for (i = 0; i < 10; i++) for (x = 7 + i; x <= 27 - i; x++) for (z = -43 + i; z <= -23 - i; z++) { var e = x === 7 + i || x === 27 - i || z === -43 + i || z === -23 - i; if (e) set(x, i, z, i % 3 === 2 && (x + z) % 2 === 0 ? 'orange_terracotta' : 'sandstone'); }
        for (y = 0; y < 3; y++) for (x = 16; x <= 18; x++) for (z = -23; z > -26; z--) set(x, y, z, 0); for (y = 0; y < 3; y++) for (x = 16; x <= 18; x++) set(x, y, -26, 'black_terracotta'); [15, 19].forEach(function (a) { for (y = 0; y < 5; y++) set(a, y, -22, y === 4 ? 'chiseled_sandstone' : y === 3 ? 'orange_terracotta' : 'cut_sandstone'); lantern(a, -20, 'cut_sandstone'); });
        for (x = 16; x <= 18; x++) set(x, 4, -22, 'cut_sandstone');
        [['acacia', -19, -18], ['acacia', -10, -18], ['acacia', -20, -11], ['acacia', -9, -10]].forEach(function (t) { tree(t[0], t[1], t[2], 4); });
        lantern(-4, -4, 'acacia_planks'); lantern(4, -5, 'acacia_planks'); lantern(-9, -7, 'acacia_planks');
        for (i = 0; i < 60; i++) { x = Math.round((r() * 2 - 1) * (R - 4)); z = Math.round((r() * 2 - 1) * (R - 4)); if (Math.hypot(x, z) < 7 || !free(x, z) || ground(x, z) !== 'sand' || (Math.abs(x) < 3 && z < 0 && z > -18)) continue; k = 2 + Math.floor(r() * 3); y = h0(x, z); for (j = 0; j < k; j++) bar('cactus', x + 0.0625, y + j, z + 0.0625, 0.875, 1, 0.875); taken[x + ',' + z] = 1; }
        [[6, -7, 3], [-6, -5, 2], [8, 4, 3], [-8, 6, 4]].forEach(function (c) { if (free(c[0], c[1])) { for (j = 0; j < c[2]; j++) bar('cactus', c[0] + 0.0625, h0(c[0], c[1]) + j, c[1] + 0.0625, 0.875, 1, 0.875); taken[c[0] + ',' + c[1]] = 1; } });
        single('dead_bush', Math.round(150 * dens), 34); single('short_dry_grass', Math.round(220 * dens), 34); single('tall_dry_grass', Math.round(80 * dens), 32);
        for (i = 0; i < 70; i++) { x = -24 + Math.floor(r() * 18); z = -22 + Math.floor(r() * 16); if (ground(x, z) === 'grass') put(r() < 0.3 ? 'fern_dyed' : 'short_grass', x, z); }
        for (i = 0; i < 20; i++) put2('sugar_cane', -22 + Math.floor(r() * 14), -19 + Math.floor(r() * 10)); for (i = 0; i < 5; i++) pad(-18 + Math.floor(r() * 7), -16 + Math.floor(r() * 4));
        mobs = [['goldrabbit', 3.5, -7, 2.5], ['goldrabbit', -4, -7, 2.5], ['goldrabbit', 6, 5, 3], ['goldrabbit', -5, 6, 3], ['bee', -9, -9, 3]];
      },
      snow: function () {
        pond(-15, -17, 9, 6.5, 'ice', null);
        house(9, -25, 9, 7, { base: 'cobblestone', log: 'spruce_log', wall: 'spruce_planks', roof: 'snowroof', chimney: 'stone_bricks' });
        // Eiszapfen am See
        [[-24, -24, 11], [-20, -27, 7], [-9, -26, 8], [-26, -15, 6]].forEach(function (s) { for (i = 0; i < s[2]; i++) { k = (1 - i / s[2]) * 1.9; for (x = -2; x <= 2; x++) for (z = -2; z <= 2; z++) if (Math.hypot(x, z) <= k) set(s[0] + x, (h0(s[0], s[1]) || 0) + i, s[1] + z, 'packed_ice'); } });
        // Iglu
        for (x = -4; x <= 4; x++) for (y = 0; y <= 4; y++) for (z = -4; z <= 4; z++) { var g = Math.hypot(x, y * 1.05, z); if (g < 4.2 && g > 3) set(-11 + x, y, -2 + z, 'snow'); } for (y = 0; y < 2; y++) { set(-8, y, -2, 0); set(-7, y, -2, 0); set(-9, y, -2, 'window'); }
        path([[1, -5], [5, -10], [12, -16]]); lantern(-4, -4, 'spruce_planks'); lantern(4, -5, 'spruce_planks'); lantern(8, -14, 'spruce_planks');
        [['spruce', -7, -11], ['spruce', 7, -28], ['spruce', 20, -19], ['spruce', 19, -11], ['spruce', 14, -8], ['spruce', -5, -27], ['spruce', 9, 7], ['spruce', 3, 12], ['spruce', -8, 10], ['spruce', 15, 2]].forEach(function (t) { tree(t[0], t[1], t[2], 4); });
        wood(['spruce'], [170, 95, 42][q], 5, 18, 0.28);
        single('fern_dyed', Math.round(50 * dens), 30); single('short_grass', Math.round(90 * dens), 30);
        mobs = [['snowfox', -4, -8, 3], ['whiterabbit', 3, -7, 2], ['whiterabbit', 5, 5, 3], ['snowfox', -5, 7, 4], ['sheep', 7, -9, 2]];
      }
    };
    function put2(t, x, z) { var h = h0(x, z); if (h !== 0 || taken[x + ',' + z] || !free(x, z)) return; if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) { return get(x + d[0], -1, z + d[1]) === 1; })) return; taken[x + ',' + z] = 1; var n = 2 + Math.floor(r() * 2); for (var i = 0; i < n; i++) plants.push({ t: t, x: x + 0.5, y: i, z: z + 0.5, o: 'stiff' }); }
    function pad(x, z) { if (get(x, -1, z) === 1 && !taken['p' + x + ',' + z]) { taken['p' + x + ',' + z] = 1; plants.push({ t: 'lily_pad', x: x + 0.5, y: -0.1, z: z + 0.5, o: 'flat' }); } }
    M[name]();

    // ── Netz. Ecke = Ort(3) Textur(2) Licht(1) Wind(1); Licht > 1.5 leuchtet nachts ──
    var out = {}; function mesh(t) { return out[t] || (out[t] = []); }
    function shade(x, y, z) { var l = 1, i, t; x += LIGHT[0] * 0.3; y += LIGHT[1] * 0.3 + 0.02; z += LIGHT[2] * 0.3; for (i = 0; i < 36; i++) { x += LIGHT[0] * 0.5; y += LIGHT[1] * 0.5; z += LIGHT[2] * 0.5; t = get(Math.floor(x), Math.floor(y), Math.floor(z)); if (t > 1) { l -= leafy[t] ? 0.34 : 1; if (l <= 0) return 0; } } return l; }
    var memo = new Map();
    function soft(x, y, z) { var k = Math.round((x + 80) * 20) + Math.round((z + 80) * 20) * 4096 + Math.round((y + 8) * 20) * 16777216, v = memo.get(k); if (v === undefined) { v = (shade(x - 0.28, y, z - 0.28) + shade(x + 0.28, y, z - 0.28) + shade(x - 0.28, y, z + 0.28) + shade(x + 0.28, y, z + 0.28)) / 4; memo.set(k, v); } return v; }
    var F = [   // Richtung, Ecken, Grundlicht, Sonnenanteil
      { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], l: 0.60, s: 0.40 }, { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], l: 0.46, s: 0 },
      { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], l: 0.68, s: 0.06 }, { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], l: 0.56, s: 0.30 },
      { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], l: 0.60, s: 0.04 }, { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], l: 0.58, s: 0.38 }];
    var UV = [[0, 1], [1, 1], [1, 0], [0, 0]], E = 9;   // Auge bleibt in |x| < 9, -4,5 < z < 18, y < 9 (Ich-Ansicht und Ansicht von vorn): abgewandte Flaechen entfallen
    function seen(f, x, y, z) { return f === 0 ? y < 9 : f === 1 ? y > 1.6 : f === 2 ? z < 18 : f === 3 ? z > -4.5 : f === 4 ? x < E : x > -E; }
    function quad(m, P, uv, L, W) { for (var j = 0; j < 6; j++) { var i = j < 3 ? j : j === 3 ? 0 : j - 2; m.push(P[i][0], P[i][1], P[i][2], uv[i][0], uv[i][1], L[i], W ? W[i] : 0); } }
    function occ(x, y, z) { return get(x, y, z) > 2 ? 1 : 0; }
    function ao(x, y, z, f, c) { var n = F[f].n, d = [c[0] * 2 - 1, c[1] * 2 - 1, c[2] * 2 - 1], u = n[0] ? 1 : 0, v = n[2] ? 1 : 2, a = [0, 0, 0], b = [0, 0, 0]; a[u] = d[u]; b[v] = d[v]; x += n[0]; y += n[1]; z += n[2]; var s = occ(x + a[0], y + a[1], z + a[2]), t = occ(x + b[0], y + b[1], z + b[2]); return 1 - 0.14 * (s && t ? 3 : s + t + occ(x + a[0] + b[0], y + a[1] + b[1], z + a[2] + b[2])); }
    var TOP = { grass: 'grass_block_top', snowy: 'snow', path: 'dirt_path_top', farm: 'farmland_moist', hay: 'hay_block_top', sandstone: 'sandstone_top', cactus: 'cactus_top', snowroof: 'snow' }, SIDE = { grass: 'grass_block_side', snowy: 'grass_block_snow', path: 'dirt', farm: 'dirt', hay: 'hay_block_side', cactus: 'cactus_side', snowroof: 'dark_oak_planks' };
    function texOf(t, f) { if (f === 0) return TOP[t] || (/_log$/.test(t) ? t + '_top' : name === 'snow' && /_leaves$/.test(t) ? 'snow' : t); if (f === 1) return t === 'grass' || t === 'snowy' ? 'dirt' : t === 'snowroof' ? 'dark_oak_planks' : t; return SIDE[t] || t; }
    var LOW = {}; ['path', 'farm'].forEach(function (k) { if (ids[k]) LOW[ids[k]] = 1; });   // etwas niedrigere Bloecke: Nachbarseite bleibt sichtbar
    for (i = 0; i < grid.length; i++) {
      var t = grid[i]; if (!t || t === 2) continue; x = i % N - R; z = (i / N | 0) % N - R; y = (i / (N * N) | 0) + Y0;
      if (t === 1) { if (get(x, y + 1, z) > 2) continue; var wm = mesh('_water'); quad(wm, [[x, y + 0.88, z + 1], [x + 1, y + 0.88, z + 1], [x + 1, y + 0.88, z], [x, y + 0.88, z]], UV, [0, 0, 0, 0].map(function (_, k) { return 0.55 + 0.45 * soft(x + (k === 1 || k === 2 ? 1 : 0), y + 1, z + (k < 2 ? 1 : 0)); })); continue; }
      var lf = leafy[t], nm = names[t], drop = nm === 'path' || nm === 'farm' ? 0.0625 : 0;
      for (var f = 0; f < 6; f++) {
        var n = F[f].n; if (!seen(f, x + (f === 4 ? 1 : 0), y + (f === 0 ? 1 : 0), z + (f === 2 ? 1 : 0))) continue;
        var nb = get(x + n[0], y + n[1], z + n[2]); if (nb > 2 && (solid[nb] || lf) && (lf || drop || f < 2 || !LOW[nb])) continue; if (ix(x + n[0], y, z + n[2]) < 0) continue;
        var P = [], L = [];
        for (k = 0; k < 4; k++) { var c = F[f].c[k], px = x + c[0], py = y + c[1] - (c[1] ? drop : 0), pz = z + c[2]; P.push([px, py, pz]); L.push(nm === 'window' ? 2 : (F[f].l + F[f].s * soft(px + n[0] * 0.05, py + n[1] * 0.05, pz + n[2] * 0.05)) * (lf ? 1.04 : 1) * ao(x, y, z, f, c)); }
        var tx = texOf(nm, f); quad(mesh(tx === 'snow' && lf ? 'snow_leaf' : tx), P, UV, L, lf ? [1, 1, 1, 1] : null);
      }
    }
    bars.forEach(function (b) {
      var s = b[7] ? 2 : 0; for (var f = 0; f < 6; f++) {
        var n = F[f].n, a = n[0] ? b[6] : b[4], h = n[1] ? b[6] : b[5]; if (!seen(f, b[1] + (f === 4 ? b[4] : 0), b[2] + (f === 0 ? b[5] : 0), b[3] + (f === 2 ? b[6] : 0))) continue;
        var L = F[f].c.map(function (c) { return s || F[f].l + F[f].s * soft(b[1] + c[0] * b[4] + n[0] * 0.1, b[2] + c[1] * b[5] + 0.1, b[3] + c[2] * b[6] + n[2] * 0.1); }), uv = [[0, h], [a, h], [a, 0], [0, 0]];
        if (b[0] === 'lantern') { var v0 = f < 2 ? 9 : 2, hh = f < 2 ? 6 : 7; uv = UV.map(function (u) { return [u[0] * 6 / 16, (v0 + u[1] * hh) / 48]; }); }
        quad(mesh(texOf(b[0], f)), F[f].c.map(function (c) { return [b[1] + c[0] * b[4], b[2] + c[1] * b[5], b[3] + c[2] * b[6]]; }), uv, L);
      }
    });
    decals.forEach(function (d) { quad(mesh(d[0]), [[d[1], d[2], d[3]], [d[1] + 1, d[2], d[3]], [d[1] + 1, d[2] + 1, d[3]], [d[1], d[2] + 1, d[3]]], UV, [0.72, 0.72, 0.72, 0.72]); });
    plants.forEach(function (p) {
      var l = 0.66 + 0.34 * soft(p.x, p.y + 0.2, p.z);
      if (p.o === 'flat') { var a = Math.floor(r() * 4), m = mesh(p.t), u = UV.slice(a).concat(UV.slice(0, a)), y = p.y + 0.03 + r() * 0.01, x = Math.floor(p.x), z = Math.floor(p.z); quad(m, [[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z]], u, [l, l, l, l]); return; }
      function cross(tex, y, w0, w1) { var m = mesh(tex), k = 0.45; (p.o === 'crop' ? [[-0.5, -0.25, 0.5, -0.25], [-0.5, 0.25, 0.5, 0.25], [-0.25, -0.5, -0.25, 0.5], [0.25, -0.5, 0.25, 0.5]] : [[-k, -k, k, k], [-k, k, k, -k]]).forEach(function (q) { quad(m, [[p.x + q[0], y, p.z + q[1]], [p.x + q[2], y, p.z + q[3]], [p.x + q[2], y + 1, p.z + q[3]], [p.x + q[0], y + 1, p.z + q[1]]], UV, [l * 0.8, l * 0.8, l, l], [w0, w0, w1, w1]); }); }
      if (p.t === 'tall') { cross('tall_grass_bottom', p.y, 0, 1); cross('tall_grass_top', p.y + 1, 1, 2); } else cross(p.t, p.y, p.o === 'stiff' ? p.y * 0.25 : 0, p.o === 'stiff' ? (p.y + 1) * 0.25 : p.t === 'dead_bush' ? 0.3 : 1);
    });

    // ── Ferne: 4er-Bloecke bis zum Horizont, echte Berge ──
    var RF = [160, 148, 116][q], S = 4, fh = {}; function farH(x, z) { var k = x + ',' + z; if (fh[k] === undefined) { var v = hf(x + 2, z + 2); fh[k] = name === 'desert' && v > 11 ? Math.round(v / 4) * 4 : Math.round(v / 2) * 2; } return fh[k]; }
    for (x = -RF; x < RF; x += S) for (z = -RF; z < RF; z += S) {
      if (x >= -R && x < R && z >= -R && z < R || Math.hypot(x, z) > RF) continue; var fy = farH(x, z), st = surf(x, z, fy), rk = name === 'desert' && fy > 11;
      if (fy < 9) quad(mesh(texOf(st, 0)), [[x, fy, z + S], [x + S, fy, z + S], [x + S, fy, z], [x, fy, z]], [[0, S], [S, S], [S, 0], [0, 0]], [1, 1, 1, 1]);
      for (f = 2; f < 6; f++) {
        n = F[f].n; var bx = x + (f === 4 ? S : 0), bz = z + (f === 2 ? S : 0); if (!seen(f, bx, 0, bz)) continue; var nx = x + n[0] * S, nz = z + n[2] * S, low = nx >= -R && nx < R && nz >= -R && nz < R ? Math.min(h0(nx, nz), h0(nx + 3, nz + 3)) - 2 : farH(nx, nz); if (low >= fy) continue;
        for (y = fy; y > low; y -= k) { k = y === fy || rk ? 1 : Math.min(y - low, 99); var tt = rk ? rock(y - 1) : y === fy ? texOf(st, 2) : st === 'sand' ? 'sandstone' : st === 'snow' && y > C.snow - 5 ? 'snow' : y > C.stone - 4 || fy - y > 3 ? 'stone' : 'dirt', lt = F[f].l + F[f].s;
          quad(mesh(tt), F[f].c.map(function (c) { return [x + c[0] * S, y - k + c[1] * k, z + c[2] * S]; }), [[0, k], [S, k], [S, 0], [0, 0]], [lt, lt, lt, lt]); }
      }
      if (C.far !== 'mesa' && /^(grass|snowy)$/.test(st) && hash(x * 3 + 1, z * 5) < (name === 'forest' ? 0.75 : name === 'snow' ? 0.5 : 0.34)) farTree(x + 2, fy, z + 2, C.far === 'oak' && hash(z, x) < 0.3 ? 'birch' : C.far);
    }
    function farBox(t, x, y, z, w, h) { for (var f = 0; f < 6; f++) if (seen(f, x + (f === 4 ? w / 2 : -w / 2), y + (f === 0 ? h : 0), z + (f === 2 ? w / 2 : -w / 2))) { var v = F[f].n[1] ? w : h, l = F[f].l + F[f].s; quad(mesh(f === 0 && name === 'snow' ? 'snow' : t), F[f].c.map(function (c) { return [x + (c[0] - 0.5) * w, y + c[1] * h, z + (c[2] - 0.5) * w]; }), [[0, v], [w, v], [w, 0], [0, 0]], [l, l, l, l]); } }
    function farTree(x, y, z, t) { var k = hash(x, z * 7); if (t === 'spruce') { farBox('spruce_log', x, y, z, 1, 3); farBox('spruce_leaves', x, y + 2, z, 5, 2); farBox('spruce_leaves', x, y + 4, z, 3, 3); farBox('spruce_leaves', x, y + 7, z, 1, 2 + Math.round(k * 2)); } else { var w = t === 'cherry' ? 7 : 5; farBox(t + '_log', x, y, z, 1, 4); farBox(t + '_leaves', x, y + 3 + Math.round(k), z, w, 3); farBox(t + '_leaves', x, y + 6 + Math.round(k), z, w - 2, 1); } }

    // ── Wolken: Kaesten 12 x 4 x 12 wie im Spiel, wiederholen sich nach CP Bloecken ──
    var CN = 30, CW = 12, cl = mesh('_cloud'), ca = []; for (i = 0; i < CN; i++) { ca.push([]); for (j = 0; j < CN; j++) { var w1 = function (a, b) { return vn(a * 0.34 + 50, b * 0.34 + 50); }, u1 = i / CN, a1 = w1(i, j) * (1 - u1) + w1(i - CN, j) * u1; ca[i].push(a1 > (name === 'desert' ? 0.66 : name === 'snow' ? 0.5 : 0.57)); } }
    for (i = 0; i < CN; i++) for (j = 0; j < CN; j++) if (ca[i][j]) for (f = 1; f < 6; f++) { n = F[f].n; if (n[1] === 0 && (ca[(i + n[0] + CN) % CN] || [])[j + n[2]]) continue; l0(f); }
    function l0(f) { var lt = f === 1 ? 0.90 : [0, 0, 0.97, 0.99, 0.95, 1][f]; quad(cl, F[f].c.map(function (c) { return [(i + c[0] - CN / 2) * CW, 52 + c[1] * 4, (j + c[2] - CN / 2) * CW]; }), UV, [lt, lt, lt, lt]); }

    var res = {}, tris = 0; Object.keys(out).forEach(function (k) { if (out[k].length) { res[k] = new Float32Array(out[k]); tris += out[k].length / 21; } });
    var tops = new Int8Array(N * N); for (i = 0; i < N * N; i++) { x = i % N - R; z = (i / N | 0) - R; tops[i] = free(x, z) && names[get(x, H[i] - 1, z)] !== 'water' && !(taken[x + ',' + z] && ground(x, z) !== 'path' && !/^(grass|snowy|sand)$/.test(ground(x, z))) ? H[i] : -99; }
    bars.forEach(function (b) { for (var x = Math.floor(b[1]); x < b[1] + b[4]; x++) for (var z = Math.floor(b[3]); z < b[3] + b[6]; z++) if (x >= -R && x < R && z >= -R && z < R && b[2] < 2) tops[(x + R) + (z + R) * N] = -99; });
    lamps.sort(function (a, b) { return Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2]); });
    return { mesh: res, tops: tops, R: R, mobs: mobs, lamps: lamps.slice(0, 5), tris: Math.round(tris), period: CN * CW };
  }
  var FILE0 = { grass_block_side: 'grass_block_side_dyed', lily_pad: 'lily_pad_dyed', acacia_leaves: 'acacia_leaves_dyed', snow_leaf: 'snow', cactus: 'cactus_top' };   // Blockname -> Datei
  if (typeof module !== 'undefined' && module.exports) { module.exports = { build: build, biomes: Object.keys(B), FILE: FILE0 }; return; }   // Tests
  if (typeof document === 'undefined') {
    self.onmessage = function (e) { var t0 = Date.now(), d = build(e.data.biome, e.data.q), tr = [d.tops.buffer]; Object.keys(d.mesh).forEach(function (k) { tr.push(d.mesh[k].buffer); }); d.ms = Date.now() - t0; d.id = e.data.id; self.postMessage(d, tr); };
    return;
  }

  // ───────────── Zeichnen ─────────────
  var d = document, BASE = 'assets/mc/block/', LIFE = 'assets/mc/entity/life/', PI = Math.PI;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function mul(a, b) { var o = new Float32Array(16), i, j; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3]; return o; }
  function T(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); }
  function S(x, y, z) { return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]); }
  function rot(x, y, z) { var m = S(1, 1, 1), c, s; if (z) { c = Math.cos(z); s = Math.sin(z); m = new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); } if (y) { c = Math.cos(y); s = Math.sin(y); m = mul(m, new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1])); } if (x) { c = Math.cos(x); s = Math.sin(x); m = mul(m, new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1])); } return m; }

  var HEAD = 'precision highp float;uniform vec3 fogD;uniform vec3 fogS;uniform vec3 sun;uniform float night;uniform float dusk;' +
    'vec3 hor(vec3 v){float g=max(dot(normalize(vec3(v.x,0.0,v.z)+1e-4),normalize(vec3(sun.x,0.0,sun.z))),0.0);vec3 c=mix(fogD,fogS,pow(g,6.0)*0.75);c=mix(c,vec3(1.0,0.56,0.30),dusk*(0.35+0.5*g));return mix(c,vec3(0.055,0.085,0.185),night);}';
  var LAMP = 'vw=0.0;for(int i=0;i<5;i++){float a=max(0.0,1.0-distance(q,lamps[i].xyz)/7.0);vw+=lamps[i].w*a*a;}vw=min(vw,1.1);';
  var VS = HEAD + 'attribute vec3 p;attribute vec2 t;attribute float l;attribute float w;uniform mat4 vp;uniform vec3 eye;uniform float time;uniform float amp;uniform float rev;uniform vec4 lamps[5];varying vec2 vt;varying float vl;varying float vd;varying float vw;varying vec3 vh;' +
    'void main(){vt=t;vl=l;vec3 q=p;if(w*amp>0.0){float b=sin(time*1.15-p.x*0.34-p.z*0.21)*0.5+0.5;b*=0.55+0.45*sin(time*0.37-p.x*0.07+p.z*0.05);float a=sin(time*2.3+p.x*1.7+p.z*2.3+p.y*1.1),c=sin(time*1.9+p.x*2.1-p.z*1.3+p.y*0.7);' +
    'q.x+=w*amp*(b*0.95+a*0.34-0.25);q.z+=w*amp*c*0.38;q.y+=w*amp*(amp>0.08?-b*b*0.30:-0.25-a*0.25);vl+=w*amp*(b-0.4)*0.55;}' + LAMP +
    'vd=distance(q,eye);float r=clamp((vd-rev+16.0)/16.0,0.0,1.0);q.y-=r*r*5.0;vh=hor(q-eye);gl_Position=vp*vec4(q,1.0);}';
  var FS = 'precision highp float;varying vec2 vt;varying float vl;varying float vd;varying float vw;varying vec3 vh;uniform sampler2D tx;uniform vec3 tint;uniform float cut;uniform float night;uniform float dusk;uniform float alpha;uniform float glow;uniform vec2 fogR;uniform float rev;' +
    'void main(){vec4 c=texture2D(tx,vt);if(c.a<cut)discard;if(alpha>0.01){gl_FragColor=vec4(c.rgb,c.a*alpha);return;}float L=min(vl,1.1);vec3 sh=mix(vec3(0.66,0.76,0.98),vec3(1.10,1.04,0.90),clamp(L*2.0-1.05,0.0,1.0)),b=c.rgb*tint,k=b*L*sh*1.14;' +
    'k*=mix(vec3(1.0),vec3(1.10,0.80,0.62),dusk);k=mix(k,k*vec3(0.24,0.33,0.60)+b*vw*vec3(1.10,0.70,0.34),night);if(vl>1.5||glow>0.5)k=mix(b*1.05,b*vec3(1.35,1.05,0.62)+vec3(0.16,0.09,0.0),night);' +
    'float f=clamp((vd-fogR.x)/(fogR.y-fogR.x),0.0,1.0);f=f*(0.35+0.65*f)*0.96;f=max(f,clamp((vd-rev+9.0)/9.0,0.0,1.0));gl_FragColor=vec4(mix(k,vh,f),1.0);}';
  var EVS = HEAD + 'attribute vec3 p;attribute vec2 t;attribute vec3 n;uniform mat4 vp;uniform mat4 m;uniform vec3 eye;uniform vec4 lamps[5];varying vec2 vt;varying float vl;varying float vd;varying float vw;varying vec3 vh;' +
    'void main(){vt=t;vec3 q=(m*vec4(p,1.0)).xyz;vec3 k=normalize((m*vec4(n,0.0)).xyz);vl=k.x*k.x*(k.x>0.0?0.74:0.96)+k.z*k.z*(k.z>0.0?0.84:0.90)+k.y*k.y*(k.y>0.0?1.0:0.56);' + LAMP + 'vd=distance(q,eye);vh=hor(q-eye);gl_Position=vp*vec4(q,1.0);}';
  var SVS = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.99999,1.0);}';
  var SKYF = 'uniform vec3 top;vec3 skyc(vec3 v){vec3 c=mix(hor(v),mix(top*1.18+0.05,vec3(0.030,0.045,0.125),night),smoothstep(-0.03,0.34,v.y));return mix(c,mix(top,vec3(0.014,0.022,0.07),night),smoothstep(0.28,0.95,v.y));}';
  var SFS = HEAD + SKYF + 'varying vec2 v;uniform vec3 X;uniform vec3 Y;uniform vec3 Z;uniform float time;uniform vec3 moon;' +
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}vec2 face(vec3 a,vec3 b){vec3 r=normalize(vec3(-b.z,0.0,b.x));return vec2(dot(a,r),dot(a,cross(r,b)))/max(dot(a,b),0.001);}' +
    'void main(){vec3 a=normalize(Z+v.x*X+v.y*Y),c=skyc(a);vec3 q=abs(a);vec2 g=q.y>q.x&&q.y>q.z?a.xz/a.y:q.x>q.z?a.yz/a.x+7.0:a.xy/a.z+13.0;vec2 z=g*46.0,i=floor(z);float st=step(0.972,h(i))*step(max(abs(fract(z.x)-0.5),abs(fract(z.y)-0.5)),0.06+0.12*h(i+7.0));' +
    'c+=night*vec3(0.85,0.90,1.0)*st*(0.55+0.45*sin(time*(0.8+2.0*h(i+3.0))+h(i)*40.0))*smoothstep(0.02,0.2,a.y);float s=max(dot(a,sun),0.0),m=max(dot(a,moon),0.0);' +
    'c+=(1.0-night)*vec3(1.0,0.90,0.58)*(pow(s,9.0)*0.16+pow(s,90.0)*0.30);c+=night*vec3(0.45,0.55,0.85)*(pow(m,14.0)*0.10+pow(m,160.0)*0.22);vec2 k=abs(face(a,sun));float e=max(k.x,k.y);if(s>0.5&&e<0.055)c=e<0.042?vec3(1.0,1.0,0.94):vec3(1.0,0.95,0.58);' +
    'k=face(a,moon);if(m>0.5&&max(abs(k.x),abs(k.y))<0.045){vec2 j=floor((k/0.045*0.5+0.5)*8.0);float b=j.x>5.5||j.y<1.5?0.40:(h(j+2.0)<0.3?0.60:h(j+2.0)<0.55?0.72:0.90);c=vec3(b,b,b*1.05);}gl_FragColor=vec4(min(c,1.0),1.0);}';
  // Wasser: eckige Wellen, spiegelt Himmel und Sonne
  var WFS = HEAD + SKYF + 'varying vec3 vp3;varying float vl;varying float vw;uniform vec3 eye;uniform float time;uniform float rev;void main(){vec2 q=floor(vp3.xz*8.0)/8.0;vec3 n=normalize(vec3(sin(q.x*2.1+time*1.1+sin(q.y*1.3+time*0.6))*0.050+sin(q.x*5.3-time*1.7+q.y*3.1)*0.022,1.0,cos(q.y*2.4+time*0.9+sin(q.x*1.7))*0.050+sin(q.y*6.1+time*1.9)*0.020));' +
    'vec3 v=normalize(vp3-eye),r=reflect(v,n);r.y=abs(r.y);float f=0.16+0.70*pow(1.0-max(dot(-v,n),0.0),2.6);vec3 deep=mix(vec3(0.10,0.34,0.62),vec3(0.02,0.05,0.14),night)*(0.55+0.6*vl);vec3 c=mix(deep,skyc(r),f);c+=(1.0-night)*vec3(1.0,0.93,0.72)*pow(max(dot(r,sun),0.0),110.0)*1.3;c+=night*vw*vec3(0.55,0.33,0.13);' +
    'float d=distance(vp3,eye);c=mix(c,hor(v),max(clamp((d-60.0)/90.0,0.0,1.0)*0.8,clamp((d-rev+9.0)/9.0,0.0,1.0)));gl_FragColor=vec4(c,1.0);}';
  var WVS = 'precision highp float;attribute vec3 p;attribute vec2 t;attribute float l;uniform mat4 vp;uniform vec4 lamps[5];varying vec3 vp3;varying float vl;varying float vw;void main(){vl=l;vp3=p;vec3 q=p;' + LAMP + 'gl_Position=vp*vec4(p,1.0);}';
  var CVS = HEAD + 'attribute vec3 p;attribute vec2 t;attribute float l;uniform mat4 vp;uniform vec3 eye;uniform vec3 off;varying vec4 c;void main(){vec3 q=p+off;float e=distance(q.xz,eye.xz);vec3 k=mix(vec3(l),vec3(0.13,0.17,0.30)*l,night);k=mix(k,k*vec3(1.0,0.72,0.60),dusk);float f=clamp((e-50.0)/120.0,0.0,1.0);c=vec4(mix(k,hor(q-eye),f*0.8),0.86*(1.0-smoothstep(120.0,175.0,e)));gl_Position=vp*vec4(q,1.0);}';
  var CFS = 'precision mediump float;varying vec4 c;void main(){gl_FragColor=c;}';
  // Teilchen: mode 0 = schweben im Kasten um das Auge, mode 1 = einmaliger Ausbruch (Jubel)
  var PVS = 'precision highp float;attribute vec4 s;attribute vec2 k;uniform mat4 vp;uniform vec3 eye;uniform vec3 cx;uniform vec3 cy;uniform vec3 vel;uniform vec3 box;uniform float time;uniform float size;uniform float mode;uniform vec3 a;uniform vec3 b;uniform vec3 org;uniform float fly;varying vec4 c;' +
    'void main(){vec3 q;float al=1.0,z=size*(0.6+0.8*fract(s.w*7.3));float an=s.w*40.0+time*(s.w-0.5)*5.0*(1.0-fly);if(mode<0.5){q=s.xyz*box+vel*time*(0.7+0.6*s.w)+vec3(sin(time*0.9+s.w*40.0),sin(time*0.7+s.x*40.0)*0.3,cos(time*0.8+s.y*40.0))*(0.7+fly*0.8);q=mod(q-eye+box*0.5,box)-box*0.5+eye;q.y=mod(s.y*box.y+vel.y*time*(0.7+0.6*s.w)+sin(time*0.7+s.x*40.0)*0.4*fly,box.y)+0.1;' +
    'float e=distance(q.xz,eye.xz);al=smoothstep(0.9,2.0,e)*(1.0-smoothstep(box.x*0.38,box.x*0.5,e));if(fly>0.5)al*=pow(max(0.0,sin(time*(0.7+s.w)+s.z*60.0)),3.0);}else{float t=time;vec3 v=vec3(s.x-0.5,s.y*0.9+0.35,s.z-0.5)*vec3(5.5,7.5,5.5);q=org+v*t*(1.0-t*0.22)-vec3(0.0,4.2*t*t,0.0);al=1.0-smoothstep(0.9,1.5,t);}' +
    'vec2 r=vec2(k.x*cos(an)-k.y*sin(an),k.x*sin(an)+k.y*cos(an))*z;c=vec4(mix(a,b,step(0.5,fract(s.w*13.7))),al);gl_Position=vp*vec4(q+cx*r.x+cy*r.y,1.0);}';

  function program(gl, vs, fs, at) { var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (a) { var s = gl.createShader(a[0]); gl.shaderSource(s, a[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }); at.forEach(function (n, i) { gl.bindAttribLocation(p, i, n); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), i, q; for (i = 0; i < n; i++) { q = gl.getActiveUniform(p, i).name; u[q.replace('[0]', '')] = gl.getUniformLocation(p, q); } return { p: p, u: u }; }

  // Modelle [u, v, x, y, z, b, h, t, aufblasen, gespiegelt], Masse wie im Spiel
  function boxTo(out, b, tw, th) {
    var u = b[0], v = b[1], w = b[5], h = b[6], q = b[7], g = b[8] || 0, x0 = b[2] - g, y0 = b[3] - g, z0 = b[4] - g, x1 = b[2] + w + g, y1 = b[3] + h + g, z1 = b[4] + q + g, t; if (b[9]) { t = x0; x0 = x1; x1 = t; }
    var V = [[x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z0]], e = b[9] ? -1 : 1;
    function f(i, a, c, a2, c2, n) { var uv = [[a2, c], [a, c], [a, c2], [a2, c2]]; [0, 1, 2, 0, 2, 3].forEach(function (k) { var p = V[i[k]]; out.push(p[0], p[1], p[2], uv[k][0] / tw, uv[k][1] / th, n[0], n[1], n[2]); }); }
    if (w && q) { f([4, 3, 7, 0], u + q, v, u + q + w, v + q, [0, -1, 0]); f([1, 2, 6, 5], u + q + w, v + q, u + q + 2 * w, v, [0, 1, 0]); } if (h && q) { f([7, 3, 6, 2], u, v + q, u + q, v + q + h, [-e, 0, 0]); f([4, 0, 1, 5], u + q + w, v + q, u + 2 * q + w, v + q + h, [e, 0, 0]); } if (w && h) { f([0, 7, 2, 1], u + q, v + q, u + q + w, v + q + h, [0, 0, -1]); f([3, 4, 5, 6], u + 2 * q + w, v + q, u + 2 * q + 2 * w, v + q + h, [0, 0, 1]); }
  }
  // Teile: Name -> [Drehpunkt, Grunddrehung x, Quader]; Bein: l1 hinten rechts, l2 hinten links, l3 vorn rechts, l4 vorn links
  function legs(u, v, x, y, zb, zf, h, g) { var o = {}; [[-x, zb], [x, zb], [-x, zf], [x, zf]].forEach(function (p, i) { o['l' + (i + 1)] = [[p[0], y, p[1]], 0, [[u, v, -2, 0, -2, 4, h, 4, g || 0]]]; }); return o; }
  function mix() { var o = {}; [].forEach.call(arguments, function (a) { for (var k in a) o[k] = a[k]; }); return o; }
  var RABBIT = { w: 64, h: 64, hop: 1, sp: 1.3, s: 1, p: { body: [[0, 23, 4], -0.3927, [[0, 0, -4, -6, -9, 8, 6, 10]]], tail: ['body', [0, -4.99, 0.01], 0, [[20, 16, -2, -3.01, -1.01, 4, 4, 4]]], head: ['body', [0, -5.29, -8.12], 0.3927, [[0, 16, -2.5, -3, -4, 5, 5, 5], [32, 0, 0.5, -7.99, -1, 2, 5, 1], [26, 0, -2.5, -7.99, -1, 2, 5, 1]]], f1: ['body', [-2, 0.39, -5.93], 0.3927, [[36, 18, -0.9, -1, -0.9, 2, 4, 2]]], f2: ['body', [2, 0.39, -5.83], 0.3927, [[44, 18, -1, -1, -1, 2, 4, 2]]], h1: [[-3, 23, 4], 0, [[20, 24, -1, 0, -5, 2, 1, 6]]], h2: [[3, 23, 4], 0, [[36, 24, -1, 0, -5, 2, 1, 6]]] } };
  var FOX = { w: 48, h: 32, sp: 1.6, s: 1, p: { head: [[-1, 16.5, -3], 0, [[1, 5, -3, -2, -5, 8, 6, 6], [8, 1, -3, -4, -4, 2, 2, 1], [15, 1, 3, -4, -4, 2, 2, 1], [6, 18, -1, 2.01, -8, 4, 2, 3]]], body: [[0, 16, -6], PI / 2, [[24, 15, -3, 3.999, -3.5, 6, 11, 6]]], tail: ['body', [-4, 15, -1], -0.0524, [[30, 0, 2, 0, -1, 4, 9, 5]]], l1: [[-5, 17.5, 7], 0, [[13, 24, 2, 0.5, -1, 2, 6, 2]]], l2: [[-1, 17.5, 7], 0, [[4, 24, 2, 0.5, -1, 2, 6, 2]]], l3: [[-5, 17.5, 0], 0, [[13, 24, 2, 0.5, -1, 2, 6, 2]]], l4: [[-1, 17.5, 0], 0, [[4, 24, 2, 0.5, -1, 2, 6, 2]]] } };
  var MOB = {
    sheep: { tex: 'sheep', over: 'sheep_wool', w: 64, h: 32, sp: 0.8, graze: 1, s: 1, p: mix({ head: [[0, 6, -8], 0, [[0, 0, -3, -4, -6, 6, 6, 8]]], body: [[0, 5, 2], PI / 2, [[28, 8, -4, -10, -7, 8, 16, 6]]] }, legs(0, 16, 3, 12, 7, -5, 12)), o: mix({ head: [[0, 6, -8], 0, [[0, 0, -3, -4, -4, 6, 6, 6, 0.6]]], body: [[0, 5, 2], PI / 2, [[28, 8, -4, -10, -7, 8, 16, 6, 1.75]]] }, legs(0, 16, 3, 12, 7, -5, 6, 0.5)) },
    cow: { tex: 'cow_temperate', w: 64, h: 64, sp: 0.8, graze: 1, s: 1, p: mix({ head: [[0, 4, -8], 0, [[0, 0, -4, -4, -6, 8, 8, 6], [1, 33, -3, 1, -7, 6, 3, 1], [22, 0, -5, -5, -5, 1, 3, 1], [22, 0, 4, -5, -5, 1, 3, 1]]], body: [[0, 5, 2], PI / 2, [[18, 4, -6, -10, -7, 12, 18, 10], [52, 0, -2, 2, -8, 4, 6, 1]]] }, legs(0, 16, 4, 12, 7, -5, 12)) },
    pig: { tex: 'pig_temperate', w: 64, h: 64, sp: 0.9, graze: 0.5, s: 1, p: mix({ head: [[0, 12, -6], 0, [[0, 0, -4, -4, -8, 8, 8, 8], [16, 16, -2, 0, -9, 4, 3, 1]]], body: [[0, 11, 2], PI / 2, [[28, 8, -5, -10, -7, 10, 16, 8]]] }, legs(0, 16, 3, 18, 7, -5, 6)) },
    rabbit: mix(RABBIT, { tex: 'rabbit' }), goldrabbit: mix(RABBIT, { tex: 'rabbit_gold' }), whiterabbit: mix(RABBIT, { tex: 'rabbit_white' }), fox: mix(FOX, { tex: 'fox' }), snowfox: mix(FOX, { tex: 'fox_snow' }),
    bee: { tex: 'bee', w: 64, h: 64, fly: 1, sp: 1.5, s: 0.85, p: { body: [[0, 0, 0], 0.1, [[0, 0, -3.5, -4, -5, 7, 7, 10], [26, 7, 0, -1, 5, 0, 1, 2], [2, 0, 1.5, -4, -8, 1, 2, 3], [2, 3, -2.5, -4, -8, 1, 2, 3], [26, 1, -3.5, 3, -2, 7, 2, 0], [26, 3, -3.5, 3, 0, 7, 2, 0], [26, 5, -3.5, 3, 2, 7, 2, 0]]], w1: ['body', [-1.5, -4, -3], 0, [[0, 18, -9, 0, 0, 9, 0, 6]]], w2: ['body', [1.5, -4, -3], 0, [[0, 18, 0, 0, 0, 9, 0, 6, 0, 1]]] } }
  };
  var PART = {   // Luft je Biom: [Anzahl, Kasten, Geschwindigkeit, Groesse, Farbe a, Farbe b]
    plains: [90, [26, 9, 26], [0.35, 0.05, 0.1], 0.022, [1, 1, 0.86], [1, 0.94, 0.6]], forest: [70, [26, 12, 26], [0.45, -0.55, 0.15], 0.065, [0.44, 0.66, 0.18], [0.72, 0.62, 0.20]], cherry: [230, [30, 12, 30], [0.75, -0.72, 0.25], 0.062, [1, 0.72, 0.83], [0.98, 0.84, 0.90]],
    desert: [110, [30, 6, 30], [1.7, 0.02, 0.35], 0.022, [0.98, 0.90, 0.68], [0.90, 0.78, 0.52]], snow: [620, [30, 14, 30], [0.35, -1.5, 0.15], 0.040, [1, 1, 1], [0.92, 0.96, 1]] };
  var FILE = FILE0;
  var RIM = /^(grass_block|dirt|stone|.*_log|.*planks|farm|sand|snow$|.*terracotta|.*bricks|bricks|cobble|mossy|window|hay|packed_ice|ice|iron|red_conc|polished|chiseled|cut_|black|moss|cactus|snow_leaf)/;

  // ── Welt holen: einmal je Biom und Stufe, aus dem Worker ──
  var built = {}, worker = null, wait = {}, SRC = (d.currentScript && d.currentScript.src) || 'mg-world.js';
  function fetchWorld(biome, q) {
    var k = biome + q; if (built[k]) return built[k];
    return built[k] = new Promise(function (ok) {
      function local() { setTimeout(function () { ok(build(biome, q)); }, 0); }
      try { if (!worker) { worker = new Worker(SRC); worker.onmessage = function (e) { var f = wait[e.data.id]; delete wait[e.data.id]; if (f) f.ok(e.data); }; worker.onerror = function () { worker = null; var w = wait; wait = {}; Object.keys(w).forEach(function (i) { w[i].no(); }); }; } wait[k] = { ok: ok, no: local }; worker.postMessage({ id: k, biome: biome, q: q }); } catch (e) { local(); }
    });
  }

  function create(gl, o) {
    var C = B[o.biome] || B.plains, name = B[o.biome] ? o.biome : 'plains', q = o.q || 0, K = gl.__mgw || (gl.__mgw = { tex: {} }), D = null, parts = [], water = null, cloud = null, mobs = [], dead = false, time = 30, rev = o.reduced ? 999 : 10, age = 0, bursts = [], light = 1;
    if (!K.main) {
      K.main = program(gl, VS, FS, ['p', 't', 'l', 'w']); K.ent = program(gl, EVS, FS, ['p', 't', 'n']); K.sky = program(gl, SVS, SFS, ['p']); K.water = program(gl, WVS, WFS, ['p', 't', 'l']); K.cloud = program(gl, CVS, CFS, ['p', 't', 'l']); K.part = program(gl, PVS, CFS, ['s', 'k']);
      K.tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, K.tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var r = rng(5), a = [], i, s; for (i = 0; i < 700; i++) { s = [r(), r(), r(), r()]; [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (c) { a.push(s[0], s[1], s[2], s[3], c[0], c[1]); }); } K.pts = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, K.pts); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
      var qd = []; [[-.5, .5], [.5, .5], [.5, -.5], [-.5, .5], [.5, -.5], [-.5, -.5]].forEach(function (c) { qd.push(c[0], 0, c[1], c[0] + .5, c[1] + .5, 0, 1, 0); }); K.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, K.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(qd), gl.STATIC_DRAW);
      var sc = d.createElement('canvas'); sc.width = sc.height = 32; var sx = sc.getContext('2d'), sg = sx.createRadialGradient(16, 16, 2, 16, 16, 16); sg.addColorStop(0, 'rgba(0,0,0,.45)'); sg.addColorStop(0.6, 'rgba(0,0,0,.25)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 32, 32); K.shadow = upload(sc, 2);
    }
    function upload(im, kind) {   // 0 Kachel, 1 Pflanze, 2 weich, 3 Figur
      var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      var w = kind === 0 ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, kind === 2 ? gl.LINEAR : gl.NEAREST);
      if (kind < 2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR); var an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an && kind === 0) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, kind === 2 ? gl.LINEAR : gl.NEAREST);
      return t;
    }
    function image(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error(src)); }; i.src = src; }); }
    function blockTex(n) {
      if (K.tex[n]) return Promise.resolve(K.tex[n]); var leaf = /_leaves$/.test(n), strip = n === 'lantern';
      return image(BASE + (n === 'window' ? 'glass' : FILE[n] || n) + '.png').then(function (im) {
        if (strip) return K.tex[n] = upload(im, 3); var c = d.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), i, e, p; c.width = c.height = 16; x.imageSmoothingEnabled = false;
        if (n === 'window') { x.fillStyle = '#c9a45c'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#8b6a35'; x.fillRect(0, 9, 16, 7); } x.drawImage(im, 0, 0, im.width, im.width, 0, 0, 16, 16); e = x.getImageData(0, 0, 16, 16); p = e.data;
        var R = 0, G2 = 0, B2 = 0, m = 0; for (i = 0; i < p.length; i += 4) if (p[i + 3] > 127) { R += p[i]; G2 += p[i + 1]; B2 += p[i + 2]; m++; }
        if (m && m < 256) for (i = 0; i < p.length; i += 4) if (p[i + 3] < 128) { var z = leaf ? 0.62 : 1; p[i] = R / m * z; p[i + 1] = G2 / m * z; p[i + 2] = B2 / m * z; p[i + 3] = leaf ? 255 : 0; }   // Laub dicht, Pflanzen ohne dunkle Raender
        return K.tex[n] = upload(e, RIM.test(n) || leaf ? 0 : 1);
      });
    }
    function mobGeo(t) { var k = 'm_' + t; if (K[k]) return K[k]; var D = MOB[t], out = {}; ['p', 'o'].forEach(function (l) { if (D[l]) { out[l] = {}; Object.keys(D[l]).forEach(function (n) { var q = D[l][n], a = [], b; q[q.length - 1].forEach(function (x) { boxTo(a, x, D.w, D.h); }); b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); out[l][n] = { b: b, n: a.length / 8 }; }); } }); return K[k] = out; }
    var TINT = { grass_block_top: C.grass, short_grass: C.grass, tall_grass_bottom: C.grass, tall_grass_top: C.grass, bush: C.grass, fern_dyed: name === 'snow' ? [1.1, 1.2, 1.1] : [1.5, 1.7, 1.1], firefly_bush: [0.95, 1.05, 0.8], leaf_litter: [0.86, 0.62, 0.32], grass_block_side: [1.12, 1.12, 0.92], oak_leaves: C.leaf, birch_leaves: [C.leaf[0] + 0.18, C.leaf[1] + 0.10, C.leaf[2] + 0.08], dark_oak_leaves: [C.leaf[0] * 0.75, C.leaf[1] * 0.82, C.leaf[2] * 0.8], spruce_leaves: [0.50, 0.80, 0.52], acacia_leaves: [1.3, 1.5, 1.1], cherry_leaves: [1.02, 1.0, 1.02], lily_pad: [1.5, 1.5, 1.3], sand: [1.04, 1.01, 0.94], snow: [0.84, 0.88, 0.95], snow_leaf: [0.84, 0.88, 0.95], grass_block_snow: [0.88, 0.91, 0.96], lantern: [1, 1, 1], ice: [1, 1.05, 1.1] };
    var ready = fetchWorld(name, q).then(function (w) {
      var names = Object.keys(w.mesh).filter(function (n) { return n[0] !== '_'; }), kinds = {}; w.mobs.forEach(function (m) { kinds[m[0]] = 1; });
      return Promise.all(names.map(blockTex).concat(Object.keys(kinds).map(function (t) { var D = MOB[t]; return Promise.all([D.tex, D.over].filter(Boolean).map(function (n) { return K.tex['e_' + n] || image(LIFE + n + '.png').then(function (im) { return K.tex['e_' + n] = upload(im, 3); }); })); }))).then(function (tx) {
        if (dead || gl.isContextLost()) return; D = w;
        function buf(a) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return { b: b, n: a.length / 7 }; }
        names.forEach(function (n, i) { var g = buf(w.mesh[n]); g.tex = tx[i]; g.tint = TINT[n] || [1, 1, 1]; g.cut = RIM.test(n) || /_leaves$/.test(n) ? 0 : 0.35; g.amp = /_leaves$|snow_leaf/.test(n) ? 0.06 : /wheat|tall_grass|^short_grass/.test(n) ? 0.15 : 0.12; parts.push(g); });
        parts.sort(function (a, b) { return a.cut - b.cut; }); if (w.mesh._water) water = buf(w.mesh._water); if (w.mesh._cloud) cloud = buf(w.mesh._cloud);
        w.mobs.forEach(function (m, i) { if (q > 1 && i > 3) return; mobs.push({ t: m[0], h: [m[1], m[2]], r: m[3], x: m[1], z: m[2], y: top(m[1], m[2]) === null ? 0 : top(m[1], m[2]), yaw: Math.random() * 6.28, next: Math.random() * 3, to: null, walk: 0, amp: 0, graze: 0, want: 0, look: 0, lt: 0, ph: Math.random() * 9, hop: 0 }); });
        if (o.onReady) o.onReady();
      });
    });
    ready.catch(function (e) { try { console.warn('mg-world:', e && e.message); } catch (x) {} if (o.onFail) o.onFail(); });
    function top(x, z) { x = Math.floor(x); z = Math.floor(z); if (!D || x < -D.R || x >= D.R || z < -D.R || z >= D.R) return null; var v = D.tops[(x + D.R) + (z + D.R) * D.R * 2]; return v === -99 ? null : v; }
    var want = ls('mg_night') === '1' ? 1 : 0, night = want, sunD = SUN, moonD = [0, -1, 0];

    function step(dt) {   // Tiere: umsehen, grasen, ein paar Schritte
      mobs.forEach(function (m) {
        var M = MOB[m.t], k, dx, dz, l; m.next -= dt; m.lt -= dt; if (m.lt < 0) { m.lt = 1.5 + Math.random() * 3; m.lookTo = Math.random() < 0.3 ? 0 : (Math.random() - 0.5) * 1.5; } m.look += ((m.lookTo || 0) - m.look) * (1 - Math.exp(-dt * 4));
        if (m.to) {
          dx = m.to[0] - m.x; dz = m.to[1] - m.z; l = Math.hypot(dx, dz); var a = Math.atan2(dx, dz), da = Math.atan2(Math.sin(a - m.yaw), Math.cos(a - m.yaw)); m.yaw += da * (1 - Math.exp(-dt * 5)); var v = M.sp * dt * (M.hop ? (m.hop % 1 < 0.7 ? 1.3 : 0) : 1) * (Math.abs(da) > 1 ? 0.25 : 1);
          var h = top(m.x + dx / l * Math.min(0.5, l), m.z + dz / l * Math.min(0.5, l)); if (l < 0.08 || !M.fly && (h === null || Math.abs(h - m.y) > 1.3) || Math.hypot(m.x + dx / l * v, m.z + dz / l * v) < 2.9) { m.to = null; m.next = 2 + Math.random() * 4; } else { m.x += dx / l * v; m.z += dz / l * v; m.walk += v * 1.0; m.hop += dt * 2.4; }
        } else if (m.next < 0) { if (M.graze && Math.random() < 0.55) { m.want = 1; m.next = 2.5 + Math.random() * 3; } else { m.want = 0; k = Math.random() * 6.283; l = Math.sqrt(Math.random()) * m.r; var tx = m.h[0] + Math.sin(k) * l, tz = m.h[1] + Math.cos(k) * l; if (Math.hypot(tx, tz) > 3.2 && (M.fly || top(tx, tz) !== null)) m.to = [tx, tz]; m.next = 2; } }
        if (m.to) m.want = 0; m.graze += (m.want - m.graze) * (1 - Math.exp(-dt * 4)); m.amp += ((m.to ? 1 : 0) - m.amp) * (1 - Math.exp(-dt * 8)); if (M.hop && !m.to && m.hop % 1 > 0.05) { m.hop += dt * 2.4; if (m.hop % 1 < 0.1) m.hop = 0; }
        h = top(m.x, m.z); if (h !== null) m.y += (h - m.y) * (1 - Math.exp(-dt * 10));
      });
    }
    function drawMobs(P, vp) {
      var U = P.u; function put(g, m, t) { gl.bindBuffer(gl.ARRAY_BUFFER, g.b || g); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 32, 20); gl.uniformMatrix4fv(U.m, false, m); gl.bindTexture(gl.TEXTURE_2D, t); gl.drawArrays(gl.TRIANGLES, 0, g.n || 6); }
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); gl.depthMask(false); gl.uniform1f(U.alpha, 1 - night * 0.5); gl.uniform1f(U.cut, 0.01); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2);
      mobs.forEach(function (m) { var s = { bee: 0.5, rabbit: 0.7, goldrabbit: 0.7, whiterabbit: 0.7, pig: 1.3, cow: 1.7, sheep: 1.5, fox: 1.1, snowfox: 1.1 }[m.t]; put(K.quad, mul(T(m.x, m.y + 0.02, m.z), S(s, 1, s)), K.shadow); }); (P.extra || []).forEach(function (s) { put(K.quad, mul(T(s[0], 0.02, s[1]), S(s[2], 1, s[3] || s[2])), K.shadow); });
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND); gl.uniform1f(U.alpha, 0); gl.uniform1f(U.cut, 0.3);
      mobs.forEach(function (m) {
        var M = MOB[m.t], g = mobGeo(m.t), hp = M.hop ? Math.sin(clamp((m.hop % 1) / 0.7, 0, 1) * PI) : 0, y = m.y + hp * 0.32 + (M.fly ? 1.15 + Math.sin(time * 1.3 + m.ph) * 0.35 : 0), base = mul(mul(mul(T(m.x, y, m.z), rot(0, PI + m.yaw, 0)), rot(hp * 0.2, 0, 0)), mul(S(-M.s / 16, -M.s / 16, M.s / 16), T(0, M.fly ? 0 : -24, 0)));
        ['p', 'o'].forEach(function (l) {
          if (!M[l]) return; var body = null; Object.keys(M[l]).forEach(function (n) {
            var q = M[l][n], sub = q[0] === 'body', pv = sub ? q[1] : q[0], rx = sub ? q[2] : q[1], ry = 0, rz = 0, dy = 0, ph = m.walk * 5.2, sw = Math.cos(ph) * 0.9 * m.amp;
            if (n === 'head') { rx += m.graze * (M.graze === 1 ? 0.75 + Math.sin(time * 6) * 0.06 : 0.5); ry = m.look * (1 - m.graze); dy = m.graze * (M.graze === 1 ? 8 : 2); } else if (n === 'l1' || n === 'l4') rx += sw; else if (n === 'l2' || n === 'l3') rx -= sw; else if (n === 'w1' || n === 'w2') { rz = (Math.cos(time * 52 + m.ph) * 0.47 + 0.1) * (n === 'w1' ? 1 : -1); } else if (n[0] === 'h' && M.hop) rx += hp * 0.9; else if (n[0] === 'f' && M.hop) rx -= hp * 0.9; else if (n === 'tail' && M.w === 48) { rx += 0; rz = Math.sin(time * 1.7 + m.ph) * 0.1; }
            var mt = mul(mul(sub ? body : base, T(pv[0], pv[1] + dy, pv[2])), rot(rx, ry, rz)); if (n === 'body') body = mt; put(g[l][n], mt, K.tex['e_' + (l === 'o' ? M.over : M.tex)]);
          });
        });
      });
    }

    var W = {
      biome: name, ready: ready, get on() { return !!D; }, get night() { return night; }, info: function () { return D && { tris: D.tris, ms: D.ms, parts: parts.length }; },
      setNight: function (v) { want = v ? 1 : 0; ls('mg_night', want ? '1' : '0'); if (o.reduced) night = want; },
      burst: function (ok) { if (!o.reduced) bursts.push({ t: 0, ok: ok }); },
      moving: function () { return night !== want || bursts.length > 0 || rev < 400; },
      // Blickrichtung (Welt) auf Sonne oder Mond?
      hitSky: function (v) { var l = Math.hypot(v[0], v[1], v[2]), s = night > 0.5 ? moonD : sunD; return (v[0] * s[0] + v[1] * s[1] + v[2] * s[2]) / l > 0.9965; },
      // Licht fuer Figuren und Tisch
      tint: function () { var n = night; return [1.04 * (1 - n) + 0.64 * n, 1.0 * (1 - n) + 0.56 * n, 0.95 * (1 - n) + 0.60 * n]; },
      // u: vp (Welt -> Bild), eye (Bloecke), X/Y/Z Blickstrahlen fuer den Himmel, cx/cy Kameraachsen, dt, shadows [[x, z, s]]
      draw: function (u) {
        var dt = u.dt, i; if (D) { age += dt; rev = o.reduced ? 999 : Math.min(999, 10 + age * 34 + age * age * 60); } if (!o.reduced) { time += dt; step(dt); }
        if (night !== want) night = want > night ? Math.min(1, night + dt / 2.6) : Math.max(0, night - dt / 2.6);
        var a = ease(night * 2), b = ease(night * 2 - 1), dusk = 4 * night * (1 - night); function low(k) { return norm([SUN[0], SUN[1] - k * (SUN[1] + 0.28), SUN[2]]); } sunD = low(a); moonD = low(1 - b);
        var lam = new Float32Array(20); if (D) D.lamps.forEach(function (l, i) { lam[i * 4] = l[0]; lam[i * 4 + 1] = l[1]; lam[i * 4 + 2] = l[2]; lam[i * 4 + 3] = 1; }); if (u.lamp) { lam[16] = u.lamp[0]; lam[17] = u.lamp[1]; lam[18] = u.lamp[2]; lam[19] = 1; }
        function use(P) { var L = P.u; gl.useProgram(P.p); if (L.vp) gl.uniformMatrix4fv(L.vp, false, u.vp); if (L.eye) gl.uniform3fv(L.eye, u.eye); if (L.fogD) gl.uniform3fv(L.fogD, C.fog); if (L.fogS) gl.uniform3fv(L.fogS, C.glow); if (L.sun) gl.uniform3fv(L.sun, sunD); if (L.night) gl.uniform1f(L.night, night); if (L.dusk) gl.uniform1f(L.dusk, dusk); if (L.time) gl.uniform1f(L.time, time); if (L.lamps) gl.uniform4fv(L.lamps, lam); if (L.rev) gl.uniform1f(L.rev, rev); if (L.top) gl.uniform3fv(L.top, C.sky); if (L.fogR) gl.uniform2fv(L.fogR, q > 1 ? [24, 118] : name === 'forest' || name === 'snow' ? [22, 150] : [34, 168]); if (L.alpha) gl.uniform1f(L.alpha, 0); if (L.glow) gl.uniform1f(L.glow, 0); return L; }
        function geo(g, n) { gl.bindBuffer(gl.ARRAY_BUFFER, g.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 20); if (n > 3) gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 28, 24); }
        for (i = 0; i < 4; i++) gl.enableVertexAttribArray(i); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthFunc(gl.LEQUAL); gl.activeTexture(gl.TEXTURE0); var L = use(K.main);
        parts.forEach(function (g) { geo(g, 4); gl.bindTexture(gl.TEXTURE_2D, g.tex); gl.uniform3fv(L.tint, g.tint); gl.uniform1f(L.cut, g.cut); gl.uniform1f(L.amp, u.wind === false || o.reduced ? 0 : g.amp); gl.drawArrays(gl.TRIANGLES, 0, g.n); });
        gl.disableVertexAttribArray(3); if (water) { use(K.water); geo(water, 3); gl.drawArrays(gl.TRIANGLES, 0, water.n); }
        L = use(K.ent); gl.uniform3f(L.tint, 1, 1, 1); K.ent.extra = u.shadows; drawMobs(K.ent, u.vp);
        gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(1); L = use(K.sky); gl.bindBuffer(gl.ARRAY_BUFFER, K.tri); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform3fv(L.X, u.X); gl.uniform3fv(L.Y, u.Y); gl.uniform3fv(L.Z, u.Z); gl.uniform3fv(L.moon, moonD); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); gl.depthMask(false);
        if (cloud && u.clouds !== false) { gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); L = use(K.cloud); geo(cloud, 3); var x = (time * 0.9) % D.period; [x - D.period, x].forEach(function (v) { gl.uniform3f(L.off, v, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, cloud.n); }); gl.disableVertexAttribArray(2); }
        gl.enableVertexAttribArray(1);
        if (!o.reduced && D) {
          L = use(K.part); gl.bindBuffer(gl.ARRAY_BUFFER, K.pts); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.uniform3fv(L.cx, u.cx); gl.uniform3fv(L.cy, u.cy);
          var pt = PART[name], n = Math.round(pt[0] * [1, 0.6, 0.35][q]), dim = 1 - night * 0.62; gl.uniform1f(L.mode, 0); gl.uniform1f(L.fly, 0); gl.uniform3fv(L.box, pt[1]); gl.uniform3fv(L.vel, pt[2]); gl.uniform1f(L.size, pt[3]); gl.uniform3f(L.a, pt[4][0] * dim, pt[4][1] * dim, pt[4][2] * dim); gl.uniform3f(L.b, pt[5][0] * dim, pt[5][1] * dim, pt[5][2] * dim); gl.drawArrays(gl.TRIANGLES, 0, n * 6);
          if (night > 0.6 && name !== 'snow' && name !== 'desert') { gl.uniform1f(L.fly, 1); gl.uniform3f(L.box, 26, 3.2, 26); gl.uniform3f(L.vel, 0.1, 0, 0.06); gl.uniform1f(L.size, 0.035); gl.uniform3f(L.a, 1, 0.92, 0.35); gl.uniform3f(L.b, 0.80, 1, 0.40); gl.drawArrays(gl.TRIANGLES, 0, 90 * 6); gl.uniform1f(L.fly, 0); }
          bursts = bursts.filter(function (s) { s.t += dt; if (s.t > 1.5) return false; gl.uniform1f(L.mode, 1); gl.uniform1f(L.time, s.t); gl.uniform1f(L.size, 0.05); gl.uniform3fv(L.org, u.burst || [0, 1.2, 0]); gl.uniform3fv(L.a, s.ok ? [0.45, 1, 0.35] : [0.35, 0.35, 0.38]); gl.uniform3fv(L.b, s.ok ? [1, 0.88, 0.30] : [0.55, 0.20, 0.20]); gl.drawArrays(gl.TRIANGLES, 0, (s.ok ? 110 : 36) * 6); return true; });
        }
        gl.disable(gl.BLEND); gl.depthMask(true);
      },
      dispose: function () { dead = true; parts.concat([water, cloud]).forEach(function (g) { if (g) gl.deleteBuffer(g.b); }); parts = []; water = cloud = D = null; mobs = []; }
    };
    return W;
  }
  // Reicht das Geraet? (keine Software-Grafik, nicht zu schwach) Ergebnis gilt fuer die Seite
  var fit = null;
  function usable() {
    if (fit !== null) return fit; var p = ls('mg_bg'); if (p === '3d' || p === 'bare') return fit = true; if (p === 'panorama') return fit = false;
    if ((navigator.deviceMemory && navigator.deviceMemory < 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 3)) return fit = false;
    try { var gl = d.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true }); if (!gl) return fit = false; var x = gl.getExtension('WEBGL_debug_renderer_info'), w = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; var l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return fit = !/swiftshader|llvmpipe|software|basic render/i.test(w); } catch (e) { return fit = false; }
  }
  G.MGWorld = { create: create, prepare: fetchWorld, usable: usable, biomes: Object.keys(B), build: build };
})(typeof self !== 'undefined' ? self : this);
