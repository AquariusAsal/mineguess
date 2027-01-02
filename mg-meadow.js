/* MineGuess Blumenwiese: 3D-Hintergrund der Startseite (WebGL ohne Bibliothek, Original-Blocktexturen, gleiche Technik wie mg-scene.js).
   Die Welt wird einmal aus Bloecken gebaut und liegt dann fertig im Grafikspeicher. Einheit: 1 = 1 Block, Kamera fest.
   Ersatz: Das alte Panorama in #mc-bg bleibt bestehen und ist sichtbar, bis das erste Bild fertig ist, bzw. wenn 3D fehlt oder das Geraet zu schwach ist.
   localStorage mg_bg: 'panorama' = immer alt, '3d' = Geraetepruefung ueberspringen (Tests). */
(function (global) {
  'use strict';
  var host = document.getElementById('mc-bg'); if (!host) return;
  var BASE = 'assets/mc/block/';
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  var pref = ls('mg_bg'), force = pref === '3d';
  if (pref === 'panorama') { host.classList.remove('wait'); return; }
  if (!force && ((navigator.deviceMemory && navigator.deviceMemory < 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 3))) { host.classList.remove('wait'); return; }   // schwaches Geraet: altes Panorama
  var PHONE = Math.min(global.innerWidth, global.innerHeight) < 600;

  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function sm(a, b, v) { var k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); }

  // ── Welt ──
  var X0 = -46, X1 = 46, Z0 = -66, Z1 = 7;
  var SUN = norm([0.578, 0.240, -0.785]), LIGHT = norm([0.56, 0.58, -0.70]);   // sichtbare Sonne tief am rechten Rand, Schatten etwas steiler
  var EYE = [0, 4.3, 7.5], PITCH = -0.075;
  var FIELD = { x0: 9, x1: 17, z0: -18, z1: -10 };
  function ground(x, z) {
    var h = 0;
    var d = Math.hypot((x + 17) * 0.95, (z + 16) * 1.05); h = Math.max(h, 7 * (1 - sm(1.5, 12.5, d)));                // kleiner Huegel links
    d = Math.hypot(x - 27, (z + 30) * 0.9); h = Math.max(h, 7.5 * (1 - sm(2, 13, d)));                                // zweiter Huegel rechts hinten
    h = Math.max(h, sm(-38, -62, z) * (6 + 2.4 * Math.sin(x * 0.17) + 1.6 * Math.sin(x * 0.41 + 1)));                 // ferne Huegelkette
    h += sm(24, 44, Math.abs(x)) * 4 * sm(0, -20, z);
    if (x > FIELD.x0 - 3 && x < FIELD.x1 + 3 && z > FIELD.z0 - 3 && z < FIELD.z1 + 3) h = 0;
    return Math.round(h);
  }
  var vox = new Map();
  function key(x, y, z) { return (x + 128) + (z + 128) * 256 + (y + 16) * 65536; }
  function set(x, y, z, t) { vox.set(key(x, y, z), t); }
  function get(x, y, z) { return vox.get(key(x, y, z)); }
  var H = {};
  function top(x, z) { return H[x + ',' + z]; }
  var plants = [], posts = [];

  function build() {
    var r = rng(20270102), x, y, z, i;
    for (x = X0; x <= X1; x++) for (z = Z0; z <= Z1; z++) {
      var h = ground(x, z); H[x + ',' + z] = h;
      for (y = h; y >= Math.max(-2, h - 4); y--) set(x, y, z, y === h ? 'grass' : (y < h - 2 ? 'stone' : 'dirt'));
    }
    // Weizenfeld mit Wasserrinne
    for (x = FIELD.x0; x <= FIELD.x1; x++) for (z = FIELD.z0; z <= FIELD.z1; z++) {
      if (x === 13) { set(x, 0, z, 'water'); continue; }
      set(x, 0, z, 'farm'); plants.push({ t: 'wheat', x: x + 0.5, y: 1, z: z + 0.5, s: 1, crop: true });
    }
    // Zaun hinter und rechts neben dem Feld
    for (x = FIELD.x0 - 1; x <= FIELD.x1 + 1; x++) posts.push([x, FIELD.z0 - 2, x < FIELD.x1 + 1 ? 1 : 0, 0]);
    for (z = FIELD.z0 - 2; z <= FIELD.z1 + 1; z++) posts.push([FIELD.x1 + 2, z, 0, z < FIELD.z1 + 1 ? 1 : 0]);
    posts.push([FIELD.x1 + 1, FIELD.z0 - 2, 1, 0]);
    // Baeume: von Hand gesetzt, die Mitte bleibt frei
    [['birch', -9, -9], ['oak', -14, -5], ['birch', -20, -12], ['oak', -11, -24], ['birch', -6, -30], ['oak', -25, -22], ['birch', -16, -33], ['oak', -30, -8],
     ['oak', 20, -6], ['birch', 22, -14], ['birch', 12, -27], ['oak', 19, -31], ['oak', 30, -24], ['birch', 26, -36], ['oak', 33, -12], ['birch', 7, -37]].forEach(function (t) { tree(t[0], t[1], t[2], r); });
    for (i = 0; i < 58; i++) { x = Math.round((r() * 2 - 1) * 43); z = -42 - Math.round(r() * 21); tree(r() < 0.3 ? 'birch' : 'oak', x, z, r); }
    // Gras und Blumen in Gruppen
    var taken = {}, KIND = ['dandelion', 'poppy', 'allium', 'oxeye_daisy', 'cornflower', 'azure_bluet', 'pink_tulip', 'dandelion', 'allium', 'oxeye_daisy'];
    function put(t, px, pz) {
      var k = px + ',' + pz, h2 = top(px, pz); if (taken[k] || h2 == null || get(px, h2, pz) !== 'grass' || get(px, h2 + 1, pz)) return;
      taken[k] = 1; var ox = px + 0.5 + (r() - 0.5) * 0.45, oz = pz + 0.5 + (r() - 0.5) * 0.45;
      if (pz < (/grass/.test(t) ? 3 : 2)) plants.push({ t: t, x: ox, y: h2 + 1, z: oz, s: 1 });   // vorderste Reihe frei: dort steht der Rechtetext
    }
    var groups = PHONE ? 42 : 84;
    for (i = 0; i < groups; i++) {
      var gx = Math.round((r() * 2 - 1) * 26), gz = 3 - Math.round(Math.pow(r(), 1.3) * 34), kind = KIND[Math.floor(r() * KIND.length)], n = 3 + Math.floor(r() * 6);
      if (Math.abs(gx) < 4.5 && gz > -22) n = 1;                                                                     // ruhige Mitte
      for (var j = 0; j < n; j++) put(kind, gx + Math.round((r() - 0.5) * 5), gz + Math.round((r() - 0.5) * 5));
    }
    // Vordergrund an den Seiten
    [[-4, 3, 'allium'], [-5, 2, 'oxeye_daisy'], [-6, 1, 'allium'], [-3, 2, 'dandelion'], [-7, 2, 'poppy'], [-5, 0, 'dandelion'], [-8, 0, 'cornflower'], [5, 2, 'allium'], [3, 2, 'dandelion'], [6, 1, 'dandelion'], [7, 2, 'allium'], [5, 0, 'poppy'], [8, 0, 'allium'], [9, -1, 'pink_tulip']].forEach(function (f) { put(f[2], f[0], f[1]); });
    var grass = PHONE ? 170 : 460;
    for (i = 0; i < grass; i++) { x = Math.round((r() * 2 - 1) * 32); z = 4 - Math.round(Math.pow(r(), 1.2) * 42); if (Math.abs(x) < 6 && r() < 0.7) continue; put(r() < 0.05 ? 'tall_grass' : 'short_grass', x, z); }
  }
  function tree(type, x, z, r) {
    var y = top(x, z), i, a, b; if (y == null || get(x, y, z) !== 'grass') return;
    for (a = -1; a <= 1; a++) for (b = -1; b <= 1; b++) for (i = 2; i < 6; i++) if (get(x + a, y + i, z + b) === 'birch_log' || get(x + a, y + i, z + b) === 'oak_log') return;
    var h = (type === 'birch' ? 5 : 4) + Math.floor(r() * 3), leaf = type + '_leaves';
    set(x, y, z, 'dirt'); 
    function L(px, py, pz) { if (!get(px, py, pz)) set(px, py, pz, leaf); }
    for (i = h - 2; i <= h + 1; i++) {
      var R = i < h ? 2 : 1;
      for (a = -R; a <= R; a++) for (b = -R; b <= R; b++) {
        if (Math.abs(a) === R && Math.abs(b) === R && (i === h + 1 || r() < (R === 2 ? 0.55 : 0.4))) continue;
        L(x + a, y + 1 + i, z + b);
      }
    }
    for (i = 1; i <= h; i++) set(x, y + i, z, type + '_log');
  }

  // ── Netz: je Textur ein Puffer. Ecke = Ort(3) Textur(2) Licht(1) Wind(1) ──
  var meshes = {};
  function M(t) { return meshes[t] || (meshes[t] = []); }
  var SOLID = { grass: 1, dirt: 1, stone: 1, farm: 1, oak_log: 1, birch_log: 1 };
  function opaque(x, y, z) { return SOLID[get(x, y, z)] === 1; }
  function shade(x, y, z) {   // Schatten: Strahl zur Sonne durch die Bloecke (Laub daempft nur)
    var l = 1, i, t; x += LIGHT[0] * 0.3; y += LIGHT[1] * 0.3 + 0.02; z += LIGHT[2] * 0.3;
    for (i = 0; i < 34; i++) { x += LIGHT[0] * 0.5; y += LIGHT[1] * 0.5; z += LIGHT[2] * 0.5; t = get(Math.floor(x), Math.floor(y), Math.floor(z)); if (t && t !== 'water') { l -= SOLID[t] ? 1 : 0.34; if (l <= 0) return 0; } }
    return l;
  }
  var memo = new Map();
  function soft(x, y, z) { var s = 0.28, k = Math.round(x * 20) + ',' + Math.round(y * 20) + ',' + Math.round(z * 20), v = memo.get(k); if (v === undefined) memo.set(k, v = soft4(x, y, z, s)); return v; }
  function soft4(x, y, z, s) { return (shade(x - s, y, z - s) + shade(x + s, y, z - s) + shade(x - s, y, z + s) + shade(x + s, y, z + s)) / 4; }
  // Seiten: Richtung, vier Ecken (gegen den Uhrzeiger von aussen), Grundhelligkeit
  var F = [
    { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], l: 1 }, { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], l: 0.52 },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], l: 0.84 }, { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], l: 0.9 },
    { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], l: 0.88 }, { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], l: 0.74 }];
  var UV = [[0, 1], [1, 1], [1, 0], [0, 0]];
  function occl(x, y, z) { var t = get(x, y, z); return t && t !== 'water' ? 1 : 0; }
  function ao(x, y, z, f, c) {   // Ecken dunkler, wo Bloecke anliegen
    var n = F[f].n, d = [c[0] * 2 - 1, c[1] * 2 - 1, c[2] * 2 - 1], ax = n[0] ? [1, 2] : n[1] ? [0, 2] : [0, 1], a = [0, 0, 0], b = [0, 0, 0];
    a[ax[0]] = d[ax[0]]; b[ax[1]] = d[ax[1]]; x += n[0]; y += n[1]; z += n[2];
    var s1 = occl(x + a[0], y + a[1], z + a[2]), s2 = occl(x + b[0], y + b[1], z + b[2]), co = occl(x + a[0] + b[0], y + a[1] + b[1], z + a[2] + b[2]);
    return 1 - 0.13 * (s1 && s2 ? 3 : s1 + s2 + co);
  }
  function quad(mesh, P, uv, L, W) { [0, 1, 2, 0, 2, 3].forEach(function (i) { mesh.push(P[i][0], P[i][1], P[i][2], uv[i][0], uv[i][1], L[i], W ? W[i] : 0); }); }
  function texFor(t, f) {
    if (t === 'grass') return f === 0 ? 'grass_block_top' : f === 1 ? 'dirt' : 'grass_block_side';
    if (t === 'farm') return f === 0 ? 'farmland_moist' : 'dirt';
    if (t === 'water') return 'water_still';
    if (t === 'oak_log') return f < 2 ? 'oak_log_top' : 'oak_log';
    return t;
  }
  function meshWorld() {
    vox.forEach(function (t, k) {
      var x = (k & 255) - 128, z = ((k >> 8) & 255) - 128, y = (k >> 16) - 16, leaf = /_leaves$/.test(t);
      for (var f = 0; f < 6; f++) {
        var n = F[f].n; if (n[2] === -1 && z < EYE[2] - 1) continue;                       // Rueckseiten sieht die feste Kamera nie
        if (f === 1 && !leaf) continue;
        if (n[0] === 1 && x >= 0 || n[0] === -1 && x < 0) continue;
        var nb = get(x + n[0], y + n[1], z + n[2]); if (SOLID[nb] || /_leaves$/.test(nb || '') || (t === 'water' && f !== 0)) continue;
        if (!leaf && f > 1 && y < 0) continue;
        var drop = t === 'farm' ? 0.0625 : t === 'water' ? 0.12 : 0, P = [], L = [];
        F[f].c.forEach(function (c) {
          var px = x + c[0], py = y + c[1] - (c[1] ? drop : 0), pz = z + c[2]; P.push([px, py, pz]);
          var s = soft(px + n[0] * 0.05, py + n[1] * 0.05, pz + n[2] * 0.05), b = F[f].l;
          L.push((leaf ? b * (0.72 + 0.28 * s) : b * (0.60 + 0.40 * s)) * ao(x, y, z, f, c));
        });
        quad(M(texFor(t, f)), P, UV, L, leaf ? [1, 1, 1, 1] : null);
      }
    });
    plants.forEach(function (p) {
      var lit = 0.74 + 0.26 * shade(p.x, p.y + 0.2, p.z);
      function cross(tex, y, w0, w1) {
        var m = M(tex), k = 0.45 * p.s;
        (p.crop ? [[-0.5, -0.25, 0.5, -0.25], [-0.5, 0.25, 0.5, 0.25], [-0.25, -0.5, -0.25, 0.5], [0.25, -0.5, 0.25, 0.5]] : [[-k, -k, k, k], [-k, k, k, -k]]).forEach(function (q) {
          quad(m, [[p.x + q[0], y, p.z + q[1]], [p.x + q[2], y, p.z + q[3]], [p.x + q[2], y + p.s, p.z + q[3]], [p.x + q[0], y + p.s, p.z + q[1]]], UV, [lit * 0.82, lit * 0.82, lit, lit], [w0, w0, w1, w1]);
        });
      }
      if (p.t === 'tall_grass') { cross('tall_grass_bottom', p.y, 0, 1); cross('tall_grass_top', p.y + 1, 1, 2); }
      else cross(p.t === 'wheat' ? 'wheat_stage7' : p.t, p.y - (p.crop ? 0.0625 : 0), 0, 1);
    });
    posts.forEach(function (q) {
      var y = top(q[0], q[1]) + 1; bar(q[0] + 0.375, y, q[1] + 0.375, 0.25, 1, 0.25);
      [0.375, 0.75].forEach(function (o) { if (q[2]) bar(q[0] + 0.5, y + o, q[1] + 0.4375, 1, 0.1875, 0.125); if (q[3]) bar(q[0] + 0.4375, y + o, q[1] + 0.5, 0.125, 0.1875, 1); });
    });
  }
  function bar(x, y, z, w, h, d) {
    var m = M('oak_planks'); for (var f = 0; f < 6; f++) {
      var n = F[f].n, a = n[0] ? d : w, b = n[1] ? d : h, s = 0.62 + 0.38 * shade(x + w / 2, y + h / 2, z + d / 2);
      quad(m, F[f].c.map(function (c) { return [x + c[0] * w, y + c[1] * h, z + c[2] * d]; }), [[0, b], [a, b], [a, 0], [0, 0]], [0, 0, 0, 0].map(function () { return F[f].l * s; }));
    }
  }

  // ── Zeichnen ──
  var LAMP = 'vw=lamp.w*pow(max(0.0,1.0-distance(p,lamp.xyz)/6.8),1.6);';
  var VS = 'attribute vec3 p;attribute vec2 t;attribute float l;attribute float w;uniform mat4 vp;uniform vec3 eye;uniform float time;uniform float amp;uniform vec4 lamp;uniform vec3 shake;varying vec2 vt;varying float vl;varying float vd;varying float vw;' +
    // Wind: eine Boee zieht von links nach rechts ueber die Wiese, dazu kleines Zittern je Ort (versetzt); w = 0 am Boden
    'void main(){vt=t;vl=l;vec3 q=p;if(w*amp>0.0){float b=sin(time*1.15-p.x*0.34-p.z*0.21)*0.5+0.5;b*=0.55+0.45*sin(time*0.37-p.x*0.07+p.z*0.05);' +
    'float a=sin(time*2.3+p.x*1.7+p.z*2.3+p.y*1.1),c=sin(time*1.9+p.x*2.1-p.z*1.3+p.y*0.7);' +
    'q.x+=w*amp*(b*0.95+a*0.34-0.25);q.z+=w*amp*c*0.38;q.y+=w*amp*(amp>0.08?-b*b*0.30:-0.25-a*0.25);vl+=w*amp*(b-0.4)*0.55;if(amp<0.08&&shake.z>0.02){float e=shake.z*exp(-dot(p.xz-shake.xy,p.xz-shake.xy)*0.12);q.x+=sin(time*23.0+p.y*2.0+p.z)*0.09*e;q.z+=cos(time*19.0+p.y+p.x*2.0)*0.06*e;}}' +
    LAMP + 'vd=distance(p.xz,eye.xz);gl_Position=vp*vec4(q,1.0);}';
  var FS = 'precision mediump float;varying vec2 vt;varying float vl;varying float vd;uniform sampler2D tx;varying float vw;uniform vec3 tint;uniform vec3 fog;uniform float cut;uniform float night;uniform float dusk;uniform float glow;uniform float alpha;uniform float fade;' +
    'void main(){vec4 c=texture2D(tx,vt);if(c.a<cut)discard;if(alpha>0.01){gl_FragColor=vec4(c.rgb,c.a*alpha);return;}vec3 sh=mix(vec3(0.62,0.72,0.95),vec3(1.06,1.02,0.90),clamp(vl*1.35-0.35,0.0,1.0));' +
    'vec3 b=c.rgb*tint,k=b*vl*sh*1.12;k*=mix(vec3(1.0),vec3(1.10,0.80,0.62),dusk);k=mix(k,k*vec3(0.22,0.31,0.58)+b*vw*vec3(1.15,0.74,0.36),night);k=mix(k,b*1.1,glow);float f=clamp((vd-26.0)/62.0,0.0,1.0);gl_FragColor=vec4(mix(k,fog,(f*f*0.25+f*0.55)*(1.0-step(0.99,glow))),fade);}';
  // Figuren und Tiere: eigene Matrix je Koerperteil, Licht nach Flaechenrichtung wie bei den Bloecken
  var EVS = 'attribute vec3 p;attribute vec2 t;attribute vec3 n;uniform mat4 vp;uniform mat4 m;uniform vec3 eye;uniform vec4 lamp;varying vec2 vt;varying float vl;varying float vd;varying float vw;' +
    'void main(){vt=t;vec3 q=(m*vec4(p,1.0)).xyz;vec3 k=normalize((m*vec4(n,0.0)).xyz);vl=k.x*k.x*(k.x>0.0?0.90:0.74)+k.z*k.z*0.88+k.y*k.y*(k.y>0.0?1.0:0.58);' + LAMP.replace('distance(p,', 'distance(q,') + 'vd=distance(q.xz,eye.xz);gl_Position=vp*vec4(q,1.0);}';
  var SVS = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.9999,1.0);}';
  // Himmel: Verlauf, eckige Sonne mit Schein, flache Blockwolken
  var SFS = 'precision highp float;varying vec2 v;uniform vec2 tn;uniform float pitch;uniform vec3 sun;uniform vec3 sr;uniform vec3 su;uniform vec3 fog;uniform vec3 eye;uniform float night;uniform float dusk;uniform float time;uniform vec3 moon;uniform vec3 mr;uniform vec3 mu;' +
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}' +
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}' +
    'void main(){vec3 d=normalize(vec3(v.x*tn.x,v.y*tn.y*cos(pitch)+sin(pitch),-cos(pitch)+v.y*tn.y*sin(pitch)));' +
    'vec3 c=mix(fog,vec3(0.36,0.66,0.96),smoothstep(-0.02,0.30,d.y));c=mix(c,vec3(0.25,0.53,0.90),smoothstep(0.25,0.8,d.y));' +
    'c=mix(c,vec3(1.0,0.55,0.26),dusk*0.75*(1.0-smoothstep(0.0,0.42,d.y)));' +
    'vec3 nc=mix(fog,vec3(0.018,0.028,0.085),smoothstep(-0.02,0.42,d.y));vec2 z=v*tn*64.0,zi=floor(z);float st=step(0.972,h(zi))*step(max(abs(fract(z.x)-0.5),abs(fract(z.y)-0.5)),0.06+0.13*h(zi+7.0));nc+=vec3(0.85,0.90,1.0)*st*(0.55+0.45*sin(time*(0.8+2.0*h(zi+3.0))+h(zi)*40.0))*smoothstep(0.02,0.2,d.y);' +
    'float mg=max(dot(d,moon),0.0);nc+=vec3(0.45,0.55,0.85)*(pow(mg,14.0)*0.10+pow(mg,160.0)*0.22);' +
    'float g=max(dot(d,sun),0.0);c+=vec3(1.0,0.93,0.55)*(pow(g,7.0)*0.20+pow(g,60.0)*0.28);c=mix(c,nc,night);' +
    'if(d.y>0.05){vec2 q=floor((eye.xz+d.xz/d.y*44.0)/7.0);float k=step(0.70,n(q*0.23+9.2));c=mix(c,mix(vec3(1.0),vec3(0.13,0.17,0.30),night),k*0.7*smoothstep(0.05,0.22,d.y));}' +
    'vec2 s=vec2(dot(d,sr),dot(d,su))/max(g,0.001);float m=max(abs(s.x),abs(s.y));if(g>0.0&&m<0.043)c=m<0.033?vec3(1.0,1.0,0.94):vec3(1.0,0.95,0.55);' +
    's=vec2(dot(d,mr),dot(d,mu))/max(mg,0.001);if(mg>0.0&&max(abs(s.x),abs(s.y))<0.036){vec2 i=floor((s/0.036*0.5+0.5)*8.0);float e=h(i+2.0);float b=i.x>5.5||i.y<1.5?0.36+0.10*e:(e<0.3?0.60:e<0.55?0.72:0.90);c=vec3(b,b,b*1.05);}' +
    'gl_FragColor=vec4(min(c,1.0),1.0);}';
  var TINT = { grass_block_top: [0.72, 1.06, 0.30], short_grass: [0.74, 1.10, 0.34], tall_grass_bottom: [0.74, 1.10, 0.34], tall_grass_top: [0.74, 1.10, 0.34], grass_block_side: [1.15, 1.15, 0.95], oak_leaves: [0.66, 1.08, 0.24], birch_leaves: [0.86, 1.22, 0.34], water_still: [0.30, 0.55, 1.0] };
  var FILE = { grass_block_side: 'grass_block_side_dyed' }, FOG = [0.80, 0.91, 0.86], NFOG = [0.060, 0.095, 0.200];
  var life = null, eprog, eloc, T = 20, qual = 1, gl, prog, sky, loc, sloc, tri, parts = [], cv;
  function shader(vs, fs) {
    var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (a) { var s = gl.createShader(a[0]); gl.shaderSource(s, a[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link'); return p;
  }
  function U(p, names) { var o = {}; names.forEach(function (n) { o[n] = gl.getUniformLocation(p, n); }); return o; }
  function load(name) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error(name)); }; i.src = BASE + (FILE[name] || name) + '.png'; }); }
  function texture(im, leaf) {
    var c = document.createElement('canvas'), x = c.getContext('2d'), i, d, q; c.width = c.height = 16; x.imageSmoothingEnabled = false; x.drawImage(im, 0, 0, im.width, im.width, 0, 0, 16, 16);   // animierte Streifen: nur das erste Bild
    d = x.getImageData(0, 0, 16, 16); q = d.data;
    if (leaf) { for (i = 0; i < q.length; i += 4) { if (q[i + 3] < 128) { q[i] = q[i + 1] = q[i + 2] = 92; q[i + 3] = 255; } } x.putImageData(d, 0, 0); }   // Laub ohne Loecher: ruhiger und schneller
    else { var R = 0, G = 0, B = 0, n = 0; for (i = 0; i < q.length; i += 4) if (q[i + 3] > 127) { R += q[i]; G += q[i + 1]; B += q[i + 2]; n++; } if (n < 256) { for (i = 0; i < q.length; i += 4) if (q[i + 3] < 128) { q[i] = R / n; q[i + 1] = G / n; q[i + 2] = B / n; q[i + 3] = 0; } c = d; } }   // durchsichtige Pixel in Pflanzenfarbe, keine dunklen Raender
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);   // kein Ueberlaufen an den Raendern
    return t;
  }
  function camera(w, h) {
    var asp = w / h, ty = asp > 1.3 ? 0.47 : Math.min(0.74, 0.60 / asp), tx = ty * asp, c = Math.cos(PITCH), s = Math.sin(PITCH), n = 0.1, f = 160;
    var A = -(f + n) / (f - n), B = -2 * f * n / (f - n), e = EYE, ey = -(c * e[1] + s * e[2]), ez = -(-s * e[1] + c * e[2]);
    // Blick nach -z, um die x-Achse geneigt
    return { tn: [tx, ty], vp: new Float32Array([1 / tx, 0, 0, 0, 0, c / ty, -s * A, s, 0, s / ty, c * A, -c, -e[0] / tx, ey / ty, ez * A + B, -ez]) };
  }
  function draw() {
    if (!gl || gl.isContextLost()) return;
    var dpr = Math.min(global.devicePixelRatio || 1, PHONE ? 1.5 : 2) * qual, w = Math.max(2, Math.round(host.clientWidth * dpr)), h = Math.max(2, Math.round(host.clientHeight * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    var C = camera(w, h); if (life) life.layout(host.clientWidth, host.clientHeight, C.tn); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var N = life ? life.night : 0, K = 4 * N * (1 - N), fog = [0, 1, 2].map(function (i) { return (FOG[i] * (1 - N) + NFOG[i] * N) * (1 - K * 0.25 * i); }), lamp = life ? life.lamp : [0, -50, 0, 0];
    function common(p, l) { gl.useProgram(p); gl.uniformMatrix4fv(l.vp, false, C.vp); gl.uniform3fv(l.eye, EYE); gl.uniform3fv(l.fog, fog); gl.uniform1f(l.night, N); gl.uniform1f(l.dusk, K); gl.uniform4fv(l.lamp, lamp); gl.uniform1f(l.glow, 0); gl.uniform1f(l.alpha, 0); gl.uniform1f(l.fade, 1); }
    common(prog, loc); gl.uniform1f(loc.time, T); gl.uniform3fv(loc.shake, life ? life.shake : [0, 0, 0]);
    [0, 1, 2, 3].forEach(function (i) { gl.enableVertexAttribArray(i); });
    parts.forEach(function (m) {
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 20); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 28, 24);
      gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.uniform3fv(loc.tint, m.tint); gl.uniform1f(loc.cut, m.cut); gl.uniform1f(loc.amp, m.amp); gl.drawArrays(gl.TRIANGLES, 0, m.n);
    });
    if (life && life.on) { gl.disableVertexAttribArray(3); common(eprog, eloc); life.draw(); }
    gl.useProgram(sky); [1, 2, 3].forEach(function (i) { gl.disableVertexAttribArray(i); });
    gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    function face(d, a, b, c) { gl.uniform3fv(a, d); gl.uniform3fv(b, norm([-d[2], 0, d[0]])); gl.uniform3fv(c, norm([-d[0] * d[1], d[0] * d[0] + d[2] * d[2], -d[1] * d[2]])); }
    face(life ? life.sun : SUN, sloc.sun, sloc.sr, sloc.su); face(life ? life.moon : [0, -1, 0.01], sloc.moon, sloc.mr, sloc.mu); gl.uniform1f(sloc.night, N); gl.uniform1f(sloc.dusk, K); gl.uniform1f(sloc.time, T);
    gl.uniform2fv(sloc.tn, C.tn); gl.uniform1f(sloc.pitch, PITCH); gl.uniform3fv(sloc.fog, fog); gl.uniform3fv(sloc.eye, EYE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // ── Bewegung: laeuft nur bei sichtbarem Tab und ohne "weniger Bewegung"; hoechstens etwa 60 bis 90 Bilder pro Sekunde ──
  var raf = 0, last = 0, frames = 0, gaps = [], mq = global.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function still() { return mq.matches || document.documentElement.getAttribute('data-motion') === 'reduce'; }
  function tick(now) {
    raf = 0; if (!gl || document.hidden || still()) { last = 0; return; }
    raf = requestAnimationFrame(tick);
    var dt = last ? now - last : 16; if (last && dt < 10.5) return;
    last = now; T += Math.min(dt, 100) / 1000; frames++; if (life && life.on) life.update(Math.min(dt, 50) / 1000, false); draw();
    if (force || dt > 250) return;
    gaps.push(dt); if (gaps.length < 90) return;
    gaps.sort(function (a, b) { return a - b; }); var mid = gaps[45]; gaps = [];
    if (mid > 24) { if (qual > 0.6) qual -= 0.2; else if (mid > 40) fallback(); }   // erst weniger Bildpunkte, dann altes Panorama
  }
  function kick() { if (!gl) return; if (life && life.on && still()) life.update(0, true); if (!document.hidden && !still()) { if (!raf) { last = 0; gaps = []; raf = requestAnimationFrame(tick); } } else draw(); }
  function fallback() { try { localStorage.removeItem('mg_meadow_ok'); } catch (e) {} if (global.MCTitle && MCTitle.plainSplash) MCTitle.plainSplash(); host.classList.remove('wait'); if (raf) cancelAnimationFrame(raf); raf = 0; host.classList.remove('meadow'); if (cv) cv.remove(); gl = null; }

  function start() {
    cv = document.createElement('canvas'); cv.className = 'meadow-cv';
    var o = { alpha: false, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !force };
    gl = cv.getContext('webgl', o); if (!gl) { fallback(); return; }
    var dbg = gl.getExtension('WEBGL_debug_renderer_info'), who = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    if (!force && /swiftshader|llvmpipe|software|basic render/i.test(who)) { fallback(); return; }   // keine Grafikkarte: altes Panorama
    var t0 = performance.now(); build();
    if (global.MGMeadowLife && pref !== 'bare') { var C0 = camera(host.clientWidth || 2, host.clientHeight || 2); life = MGMeadowLife({ gl: gl, get prog() { return eprog; }, get loc() { return eloc; }, EYE: EYE, PITCH: PITCH, SUN: SUN, PHONE: PHONE, get: get, top: top, plants: plants, alive: function () { return !!gl; }, wake: function () { if (still()) { life.update(0, true); draw(); } } }); life.layout(host.clientWidth, host.clientHeight, C0.tn); plants = plants.filter(function (f) { return f.crop || !life.clear(f.x, f.z); }); }
    meshWorld();
    var names = Object.keys(meshes);
    Promise.all(names.map(load)).then(function (ims) {
      prog = shader(VS, FS); gl.bindAttribLocation(prog, 0, 'p'); gl.bindAttribLocation(prog, 1, 't'); gl.bindAttribLocation(prog, 2, 'l'); gl.bindAttribLocation(prog, 3, 'w'); gl.linkProgram(prog);
      sky = shader(SVS, SFS); gl.bindAttribLocation(sky, 0, 'p'); gl.linkProgram(sky);
      loc = U(prog, ['vp', 'eye', 'fog', 'tint', 'cut', 'time', 'amp', 'lamp', 'shake', 'night', 'dusk', 'glow', 'alpha', 'fade']); sloc = U(sky, ['tn', 'pitch', 'sun', 'sr', 'su', 'fog', 'eye', 'night', 'dusk', 'time', 'moon', 'mr', 'mu']);
      eprog = shader(EVS, FS); gl.bindAttribLocation(eprog, 0, 'p'); gl.bindAttribLocation(eprog, 1, 't'); gl.bindAttribLocation(eprog, 2, 'n'); gl.linkProgram(eprog); eloc = U(eprog, ['vp', 'm', 'eye', 'fog', 'tint', 'cut', 'lamp', 'night', 'dusk', 'glow', 'alpha', 'fade']);
      tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var tris = 0;
      names.forEach(function (n, i) {
        var b = gl.createBuffer(), a = new Float32Array(meshes[n]); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); tris += a.length / 21;
        parts.push({ buf: b, n: a.length / 7, tex: texture(ims[i], /_leaves$/.test(n)), tint: TINT[n] || [1, 1, 1], amp: /_leaves$/.test(n) ? 0.065 : /wheat/.test(n) ? 0.17 : /grass$|tall_grass/.test(n) ? 0.15 : 0.12, cut: /grass_block|dirt|stone|log|planks|farm|water|leaves/.test(n) ? 0 : 0.35 });
      });
      meshes = null; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      host.appendChild(cv); draw();
      if (!force) { var px = new Uint8Array(4), ms = 99; for (var q = 0; q < 10 && ms > 30; q++) { var t1 = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms = Math.min(ms, performance.now() - t1); } if (ms > 60) { fallback(); return; } }   // zu langsam: altes Panorama
      memo = null; (life ? life.ready.catch(function () { life.on = false; }) : Promise.resolve()).then(function () { if (!gl) return; kick(); requestAnimationFrame(function () { host.classList.add('meadow'); setTimeout(function () { host.classList.remove('wait'); host.classList.add('done'); }, 900); }); });
      global.MGMeadow = { draw: draw, life: life, state: function () { return { t: T, frames: frames, run: !!raf, qual: qual }; }, info: { tris: Math.round(tris), parts: parts.length, buildMs: Math.round(performance.now() - t0) } };
      global.addEventListener('resize', function () { requestAnimationFrame(draw); });
      document.addEventListener('visibilitychange', kick); if (mq.addEventListener) mq.addEventListener('change', kick);
      new MutationObserver(kick).observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] }); kick();
      cv.addEventListener('webglcontextlost', function () { fallback(); });
    }).catch(function (e) { try { console.warn('mg-meadow:', e.message); } catch (x) {} fallback(); });
  }
  // erst nach dem Seitenaufbau, damit Logo und Buttons sofort da sind
  if (document.readyState === 'complete') setTimeout(start, 30); else global.addEventListener('load', function () { setTimeout(start, 30); });
})(window);
