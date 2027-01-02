/* MineGuess Buzzer-Szene: Tisch, roter Buzzer, Minecraft-Spielerfiguren (WebGL, ein Canvas).
   - Originale Spielermodell-Maße (Kopf 8x8x8, Körper 8x12x4, Arme 4|3x12x4, Beine 4x12x4), UV wie im Spiel,
     Overlay-Schicht (Hut, Jacke, Ärmel, Hosen), NEAREST-Filter (pixelscharf).
   - Skins: 64x64 und altes 64x32 (linke Gliedmaßen werden gespiegelt), wide/slim-Erkennung.
   - Fallback ohne WebGL: Kopf-Reihe (DOM) mit denselben Sprechblasen.
   API:  const s = MGScene.create(container, { myId });
         s.setPlayers([{id,name,skin,character,connected}]); s.buzz(id); s.think(id,true|false);
         s.say(id,text,'neutral'|'correct'|'wrong'); s.react(id,'correct'|'wrong'); s.setLocked([ids]);
         s.resetRound(); s.destroy();
         MGScene.createPreview(container, {skin, character})  -> { update({skin,character}), destroy() } */
(function (global) {
  'use strict';

  var REDUCED = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) || (function () { try { return localStorage.getItem('mg_reduce_motion') === '1'; } catch (e) { return false; } })();
  var BASE = 'assets/mc/';
  var STEVE = BASE + 'entity/player/wide/steve.png';
  var ALEX = BASE + 'entity/player/slim/alex.png';

  // ───────────────────────── Mathe (spaltenweise 4x4) ─────────────────────────
  var M = {
    id: function () { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
    mul: function (a, b) {
      var o = new Float32Array(16);
      for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
      return o;
    },
    t: function (x, y, z) { var m = M.id(); m[12] = x; m[13] = y; m[14] = z; return m; },
    s: function (x, y, z) { var m = M.id(); m[0] = x; m[5] = y; m[10] = z; return m; },
    rx: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.id(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    ry: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.id(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    rz: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.id(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
    persp: function (fovy, asp, n, f) {
      var t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
      m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m;
    },
    look: function (e, c, u) {
      var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      var xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
      var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      var m = M.id();
      m[0] = xx; m[4] = xy; m[8] = xz; m[1] = yx; m[5] = yy; m[9] = yz; m[2] = zx; m[6] = zy; m[10] = zz;
      m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
      return m;
    },
    pt: function (m, x, y, z) {
      var w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w];
    }
  };

  // ───────────────────────── Skin laden / normalisieren ─────────────────────────
  var skinCache = {};
  function loadImage(src) {
    return new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () { res(i); };
      i.onerror = function () { rej(new Error('skin load')); };
      i.src = src;
    });
  }
  function mirrorBlock(ctx, sx, sy, dx, dy, w, h) {
    ctx.save(); ctx.translate(dx + w, dy); ctx.scale(-1, 1);
    ctx.drawImage(ctx.canvas, sx, sy, w, h, 0, 0, w, h);
    ctx.restore();
  }
  // altes 64x32 -> 64x64: linke Gliedmaßen aus rechten, jede Fläche einzeln gespiegelt, rechts/links getauscht
  function legacyToModern(ctx, srcX, srcY, dstX, dstY, d, w, h) {
    // Layout: right(d) front(w) left(d) back(w); oben top(w x d), unten bottom(w x d)
    function m(sx, sy, dx, dy, ww, hh) { mirrorBlock(ctx, srcX + sx, srcY + sy, dstX + dx, dstY + dy, ww, hh); }
    m(d, 0, d, 0, w, d);                    // top
    m(d + w, 0, d + w, 0, w, d);            // bottom
    m(0, d, d + w, d, d, h);                // right -> left
    m(d, d, d, d, w, h);                    // front
    m(d + w, d, 0, d, d, h);                // left -> right
    m(d + d + w, d, d + d + w, d, w, h);    // back
  }
  // Alles ohne Canvas-Readback (Anti-Fingerprinting-Browser verrauschen getImageData/toDataURL):
  // Pixel kommen nur per drawImage -> Textur; Slim/Leer-Erkennung aus den PNG-Bytes (MGPng.alpha).
  function bytesFor(src) {
    if (src.indexOf('data:') === 0) return Promise.resolve(global.MGPng ? global.MGPng.dataUrlBytes(src) : null);
    return fetch(src).then(function (r) { if (!r.ok) throw new Error('http'); return r.arrayBuffer(); }).then(function (ab) { return new Uint8Array(ab); });
  }
  function buildSkin(img, src, bytes) {
    var w = img.naturalWidth, h = img.naturalHeight;
    if (w !== 64 || (h !== 64 && h !== 32)) throw new Error('size');
    var c = document.createElement('canvas'); c.width = 64; c.height = 64;
    var x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    x.drawImage(img, 0, 0);
    if (h === 32) {
      legacyToModern(x, 0, 16, 16, 48, 4, 4, 12);
      legacyToModern(x, 40, 16, 32, 48, 4, 4, 12);
    }
    var pngP = (bytes && global.MGPng) ? global.MGPng.alpha(bytes) : Promise.resolve(null);
    return pngP.then(function (res) {
      var slim = false;
      if (res) {
        var opaque = 0, i;
        for (i = 0; i < res.alpha.length; i++) if (res.alpha[i] > 0) opaque++;
        if (opaque < res.w * res.h * 0.05) throw new Error('empty');
        if (global.MGPng && !global.MGPng.plausible(res)) throw new Error('noise');
        if (h !== 32) {
          var clear = true, yy, xx;
          for (yy = 20; yy < 32 && clear; yy++) for (xx = 54; xx < 56; xx++) if (res.alpha[yy * res.w + xx] !== 0) { clear = false; break; }
          slim = clear;
        }
      } else if (src.indexOf('data:') === 0) { throw new Error('unverified'); }   // eigener Skin, den wir nicht pruefen koennen: Standardfigur
      else if (src.indexOf('/slim/') >= 0) { slim = true; }
      return { canvas: h === 64 ? img : c, slim: slim };
    });
  }
  function loadSkin(src) {
    if (skinCache[src]) return skinCache[src];
    var p = bytesFor(src).then(function (bytes) {
      var url = src;
      if (bytes && global.MGPng) {
        var hd = global.MGPng.header(bytes);
        if (!hd || hd.w !== 64 || (hd.h !== 64 && hd.h !== 32)) throw new Error('size');
        url = src.indexOf('data:') === 0 ? src : URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
      }
      return loadImage(url).then(function (img) { return buildSkin(img, src, bytes); });
    });
    skinCache[src] = p;
    return p;
  }
  function characterSrc(ch) { return ch === 'alex' ? ALEX : STEVE; }

  // ───────────────────────── Geometrie ─────────────────────────
  // Würfel mit Flächen-UVs nach Minecraft-Layout. size in Skin-Pixeln, origin (u,v) der Part-Region.
  function boxVerts(w, h, d, u, v, inflate, texW, texH) {
    var g = inflate || 0, hw = w / 2 + g, hh = h / 2 + g, hd = d / 2 + g;
    function uv(px, py) { return [px / texW, py / texH]; }
    var out = [];
    // Fläche: 4 Ecken (BL, BR, TR, TL aus Sicht des Betrachters der Außenseite), Normale, UV-Rechteck (x,y,w,h)
    function face(c, n, r, flipU, flipV) {
      var u0 = r[0], v0 = r[1], u1 = r[0] + r[2], v1 = r[1] + r[3];
      if (flipU) { var t = u0; u0 = u1; u1 = t; }
      if (flipV) { var s = v0; v0 = v1; v1 = s; }
      var q = [uv(u0, v1), uv(u1, v1), uv(u1, v0), uv(u0, v0)]; // BL, BR, TR, TL
      [0, 1, 2, 0, 2, 3].forEach(function (i) { out.push(c[i][0], c[i][1], c[i][2], q[i][0], q[i][1], n[0], n[1], n[2]); });
    }
    // front (+z): x aufsteigend nach rechts
    face([[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]], [0, 0, 1], [u + d, v + d, w, h]);
    // back (-z): Betrachter bei -z, rechts = -x
    face([[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]], [0, 0, -1], [u + d + w + d, v + d, w, h]);
    // right-Fläche des Charakters (-x): Betrachter bei -x, rechts = +z
    face([[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]], [-1, 0, 0], [u, v + d, d, h]);
    // left (+x): rechts = -z
    face([[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]], [1, 0, 0], [u + d + w, v + d, d, h]);
    // top (+y): v wächst nach +z (Vorderseite unten im Bild)
    face([[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]], [0, 1, 0], [u + d, v, w, d]);
    // bottom (-y)
    face([[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]], [0, -1, 0], [u + d + w, v, w, d]);
    return new Float32Array(out);
  }
  function plainBox(w, h, d, uvr) { // eine UV-Region auf allen Seiten (für Tisch)
    var hw = w / 2, hh = h / 2, hd = d / 2, out = [];
    function face(c, n, r) {
      var q = [[r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]];
      [0, 1, 2, 0, 2, 3].forEach(function (i) { out.push(c[i][0], c[i][1], c[i][2], q[i][0], q[i][1], n[0], n[1], n[2]); });
    }
    var top = uvr.top || uvr.all, side = uvr.side || uvr.all;
    face([[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]], [0, 0, 1], side);
    face([[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]], [0, 0, -1], side);
    face([[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]], [-1, 0, 0], side);
    face([[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]], [1, 0, 0], side);
    face([[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]], [0, 1, 0], top);
    face([[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]], [0, -1, 0], side);
    return new Float32Array(out);
  }
  function cylinder(r, h, seg) {
    var out = [], i, a0, a1, x0, z0, x1, z1;
    function tri(p, q, s, n) { [p, q, s].forEach(function (v, k) { out.push(v[0], v[1], v[2], 0.5, 0.5, n[k][0], n[k][1], n[k][2]); }); }
    for (i = 0; i < seg; i++) {
      a0 = i / seg * Math.PI * 2; a1 = (i + 1) / seg * Math.PI * 2;
      x0 = Math.cos(a0) * r; z0 = Math.sin(a0) * r; x1 = Math.cos(a1) * r; z1 = Math.sin(a1) * r;
      var n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)];
      tri([x0, 0, z0], [x1, 0, z1], [x1, h, z1], [n0, n1, n1]);
      tri([x0, 0, z0], [x1, h, z1], [x0, h, z0], [n0, n1, n0]);
      tri([0, h, 0], [x0, h, z0], [x1, h, z1], [[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    }
    return new Float32Array(out);
  }

  // ───────────────────────── WebGL ─────────────────────────
  var VS = 'attribute vec3 aPos;attribute vec2 aUV;attribute vec3 aNor;uniform mat4 uVP;uniform mat4 uM;uniform float uWind;uniform float uTime;uniform float uVary;' +
    'varying vec2 vUV;varying float vL;varying vec3 vN;varying vec3 vW;varying float vV;' +
    'void main(){vec4 w=uM*vec4(aPos,1.0);if(uWind>0.0){float k=1.0-aUV.y;w.x+=sin(uTime*1.8+w.z*0.17+w.x*0.11)*uWind*k;w.z+=cos(uTime*1.4+w.x*0.13)*uWind*0.6*k;}gl_Position=uVP*w;vUV=aUV;vW=w.xyz;' +
    'vec3 n=normalize(mat3(uM[0].xyz,uM[1].xyz,uM[2].xyz)*aNor);vN=n;' +
    'vL=0.58+0.42*clamp(dot(n,normalize(vec3(0.25,0.9,0.5))),0.0,1.0);' +
    'vV=1.0+uVary*(0.09*sin(w.x*0.061+sin(w.z*0.043)*2.0)*sin(w.z*0.052)+0.07*sin((w.x-w.z)*0.017));}';
  var FS = 'precision mediump float;varying vec2 vUV;varying float vL;varying vec3 vN;varying vec3 vW;varying float vV;uniform float uCut;uniform float uAO;' +
    'uniform sampler2D uTex;uniform vec3 uTint;uniform vec3 uEye;uniform float uGloss;uniform float uFogOn;uniform vec3 uFogC;uniform vec2 uFogR;' +
    'void main(){vec4 c=texture2D(uTex,vUV);if(c.a<uCut)discard;' +
    'vec3 col=c.rgb*uTint*vL*vV;' +
    'if(uAO>0.0)col*=0.8+0.2*clamp(vW.y/22.0,0.0,1.0);' +
    'if(uGloss>0.0){vec3 V=normalize(uEye-vW);vec3 Lh=normalize(vec3(0.25,0.9,0.5));vec3 H=normalize(Lh+V);' +
    'float sp=pow(max(dot(normalize(vN),H),0.0),28.0)*uGloss;col+=vec3(sp);}' +
    'if(uFogOn>0.0){float fd=length(uEye-vW);col=mix(col,uFogC,uFogOn*clamp((fd-uFogR.x)/(uFogR.y-uFogR.x),0.0,1.0));}' +
    'gl_FragColor=vec4(col,uCut<0.1?c.a:1.0);}';

  function compile(gl, type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function Renderer(canvas) {
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false }) ||
             canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('no webgl');
    this.gl = gl; this.lit = [1, 1, 1];
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(p);
    this.prog = p;
    this.loc = {
      pos: gl.getAttribLocation(p, 'aPos'), uv: gl.getAttribLocation(p, 'aUV'), nor: gl.getAttribLocation(p, 'aNor'),
      vp: gl.getUniformLocation(p, 'uVP'), m: gl.getUniformLocation(p, 'uM'),
      tex: gl.getUniformLocation(p, 'uTex'), tint: gl.getUniformLocation(p, 'uTint'),
      eye: gl.getUniformLocation(p, 'uEye'), gloss: gl.getUniformLocation(p, 'uGloss'), fogOn: gl.getUniformLocation(p, 'uFogOn'), wind: gl.getUniformLocation(p, 'uWind'), time: gl.getUniformLocation(p, 'uTime'), fogC: gl.getUniformLocation(p, 'uFogC'), fogR: gl.getUniformLocation(p, 'uFogR'),
      cut: gl.getUniformLocation(p, 'uCut'), ao: gl.getUniformLocation(p, 'uAO'), vary: gl.getUniformLocation(p, 'uVary')
    };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enableVertexAttribArray(this.loc.pos); gl.enableVertexAttribArray(this.loc.uv); gl.enableVertexAttribArray(this.loc.nor);
    gl.uniform1f(this.loc.cut, 0.5);
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.white = this.texFromCanvas(whiteCanvas());
  }
  function whiteCanvas() { var c = document.createElement('canvas'); c.width = 1; c.height = 1; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1, 1); return c; }
  Renderer.prototype.texFromCanvas = function (src) {
    var gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (gl.UNPACK_COLORSPACE_CONVERSION_WEBGL) gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    try { while (gl.getError() !== gl.NO_ERROR) { /* alte Fehler leeren */ } gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
    catch (e) { gl.deleteTexture(t); return null; }
    if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(t); return null; }   // Upload fehlgeschlagen: nie eine halbfertige/undefinierte Textur zeichnen
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  // Kachel-Textur (REPEAT, nearest) fuer Boden/Huegel/Baeume der Ich-Ansicht (16x16 Minecraft-Texturen)
  Renderer.prototype.texRepeat = function (src, aniso) {
    var gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    try { while (gl.getError() !== gl.NO_ERROR) { } gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { gl.deleteTexture(t); return null; }
    if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(t); return null; }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    try { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } catch (e) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); }
    if (aniso && this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  Renderer.prototype.texSky = function (src) {   // rundum nahtlos (Breite und Hoehe Zweierpotenz)
    var t = this.texLinear(src); if (t) this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.REPEAT);
    return t;
  };
  // Weiches Ueberblenden fuer Himmel-Schichten, Schatten, Schnee (ohne Tiefenschreiben)
  Renderer.prototype.blend = function (on) {
    var gl = this.gl;
    if (on) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(this.loc.cut, 0.004); }
    else { gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(this.loc.cut, 0.5); }
  };
  Renderer.prototype.shade = function (ao, vary) { this.gl.uniform1f(this.loc.ao, ao || 0); this.gl.uniform1f(this.loc.vary, vary || 0); };
  Renderer.prototype.texLinear = function (src) {
    var gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    try { while (gl.getError() !== gl.NO_ERROR) { } gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { gl.deleteTexture(t); return null; }
    if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(t); return null; }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  Renderer.prototype.wind = function (amp, t) { var gl = this.gl, L = this.loc; gl.uniform1f(L.wind, amp || 0); if (amp) gl.uniform1f(L.time, t || 0); };
  Renderer.prototype.fog = function (on, c, r) { var gl = this.gl, L = this.loc; gl.uniform1f(L.fogOn, on || 0); if (on) { gl.uniform3f(L.fogC, c[0], c[1], c[2]); gl.uniform2f(L.fogR, r[0], r[1]); } };
  Renderer.prototype.restore = function () { var gl = this.gl, L = this.loc, i; gl.useProgram(this.prog); for (i = 0; i < 4; i++) if (i !== L.pos && i !== L.uv && i !== L.nor) gl.disableVertexAttribArray(i); [L.pos, L.uv, L.nor].forEach(function (a) { gl.enableVertexAttribArray(a); }); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); };
  Renderer.prototype.buffer = function (data, noCull) {
    var gl = this.gl, b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf: b, n: data.length / 8, noCull: !!noCull };
  };
  Renderer.prototype.draw = function (geo, model, tex, tint, gloss) {
    var gl = this.gl, L = this.loc;
    gl.bindBuffer(gl.ARRAY_BUFFER, geo.buf);
    gl.vertexAttribPointer(L.pos, 3, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(L.uv, 2, gl.FLOAT, false, 32, 12);
    gl.vertexAttribPointer(L.nor, 3, gl.FLOAT, false, 32, 20);
    gl.uniformMatrix4fv(L.m, false, model);
    var li = this.lit; gl.uniform3f(L.tint, tint[0] * li[0], tint[1] * li[1], tint[2] * li[2]);
    gl.uniform1f(L.gloss, gloss || 0);
    if (geo.noCull) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(L.tex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, geo.n);
    this.calls = (this.calls || 0) + 1; this.tris = (this.tris || 0) + geo.n / 3;
  };

  // ───────────────────────── Figur-Modell ─────────────────────────
  // Teile: pivot-Position (relativ zum Körper-Ursprung = Boden), Größe, Basis-/Overlay-UV
  function partDefs(slim) {
    var aw = slim ? 3 : 4;
    return {
      head:  { w: 8, h: 8, d: 8, base: [0, 0], over: [32, 0], inf: 0.5, piv: [0, 24, 0], off: [0, 4, 0] },
      body:  { w: 8, h: 12, d: 4, base: [16, 16], over: [16, 32], inf: 0.25, piv: [0, 12, 0], off: [0, 6, 0] },
      armR:  { w: aw, h: 12, d: 4, base: [40, 16], over: [40, 32], inf: 0.25, piv: [-(4 + aw / 2), 22, 0], off: [0, -4, 0] },
      armL:  { w: aw, h: 12, d: 4, base: [32, 48], over: [48, 48], inf: 0.25, piv: [(4 + aw / 2), 22, 0], off: [0, -4, 0] },
      legR:  { w: 4, h: 12, d: 4, base: [0, 16], over: [0, 32], inf: 0.25, piv: [-2, 12, 0], off: [0, -6, 0] },
      legL:  { w: 4, h: 12, d: 4, base: [16, 48], over: [0, 48], inf: 0.25, piv: [2, 12, 0], off: [0, -6, 0] }
    };
  }
  var geoCache = {};
  function partGeos(R, slim) {
    var key = slim ? 's' : 'w';
    if (geoCache[key] && geoCache[key].R === R) return geoCache[key].g;
    var defs = partDefs(slim), g = {};
    Object.keys(defs).forEach(function (k) {
      var p = defs[k];
      g[k] = {
        def: p,
        base: R.buffer(boxVerts(p.w, p.h, p.d, p.base[0], p.base[1], 0, 64, 64)),
        over: R.buffer(boxVerts(p.w, p.h, p.d, p.over[0], p.over[1], p.inf, 64, 64))
      };
    });
    geoCache[key] = { R: R, g: g };
    return g;
  }

  // ───────────────────────── Pose / Animation ─────────────────────────
  function ease(t) { return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); }

  function newPose() { return { lift: 0, bend: 0, headX: 0, headY: 0, headZ: 0, armRx: 0, armRz: 0, armLx: 0, armLz: 0, lean: 0, hop: 0, tilt: 0, legRx: 0, legLx: 0, yaw: 0 }; }

  // Zielpose je Zustand (Zeit t in Sekunden seit Zustandsbeginn, ph = Phasenversatz der Figur)
  function reachAngle(f) { // Armwinkel zur Glockenmitte (Körper bei 11,5, Glocke Mitte y=28)
    return Math.atan2(9, (f.lift || 0));   // Glocke (Skala 0.85): Mitte y=22
  }
  function reporterPose(f, t, now) {
    var p = newPose(), w = REDUCED ? 0 : 1, ph = f.phase;
    p.armRx = -1.25 + Math.sin(now * 1.1 + ph) * 0.03 * w; p.armLx = p.armRx;
    p.armRz = -0.36; p.armLz = 0.42;
    p.headX = 0.1; p.headY = Math.sin(now * 0.5 + ph) * 0.1 * w;
    if (f.state === 'cheer') { p.headX = 0.1 + Math.sin(t * 10) * 0.28 * Math.max(0, 1 - t / 1.0) * w; }
    else if (f.state === 'wrong') { p.headY = Math.sin(t * 14) * 0.45 * Math.max(0, 1 - t / 0.9) * w; }
    p.hop = Math.sin(now * 1.3 + ph) * 0.1 * w;
    return p;
  }
  function targetPose(f, t, now) {
    if (f.reporter) return reporterPose(f, t, now);
    var p = newPose(), ph = f.phase, w = REDUCED ? 0 : 1;
    // Idle: Atmen + leichter Armschwung, Blick zur Tischmitte
    p.armRx = Math.sin(now * 1.3 + ph) * 0.05 * w;
    p.armLx = -Math.sin(now * 1.3 + ph) * 0.05 * w;
    p.armRz = 0.06 + Math.sin(now * 0.9 + ph) * 0.02 * w;
    p.armLz = -0.06 - Math.sin(now * 0.9 + ph) * 0.02 * w;
    p.headY = Math.sin(now * 0.6 + ph) * 0.06 * w;
    p.headX = 0.12;
    p.hop = Math.sin(now * 1.3 + ph) * 0.12 * w;
    switch (f.state) {
      case 'buzz': {
        // 0-0.18s: Schritt vor + Arm hebt; 0.18-0.480s: Schlag; danach Hand auf Buzzer
        var a = ease(t / 0.18);
        p.lean = f.reach * a;
        p.armRx = -(reachAngle(f) * a + (t > 0.18 && t < 0.3 ? 0.25 * Math.sin((t - 0.18) / 0.12 * Math.PI) : 0)); p.lift = f.lift * a;
        p.armRz = 0; p.headX = 0.2 + 0.1 * a; p.headY = 0; p.bend = 0.1 * a;
        break;
      }
      case 'hold': // nach dem Buzz, Hand bleibt kurz auf dem Buzzer, Blick zum Publikum
        p.lean = f.reach; p.lift = f.lift; p.armRx = -reachAngle(f); p.armRz = 0; p.headX = 0.15; p.bend = 0.1;
        break;
      case 'think': {
        var bob = Math.sin(t * 2.4) * 0.05 * w;
        p.lean = f.reach * 0.35;
        p.armRx = -1.62 + bob;         // Arm waagerecht nach vorn: Hand auf Kinnhöhe
        p.armRz = -0.25;               // zur Körpermitte
        p.headZ = 0.2; p.headX = 0.22 + bob * 0.5; p.headY = 0.15;
        break;
      }
      case 'speak':
        p.lean = f.reach * 0.2; p.armRx = -0.5 + Math.sin(t * 5) * 0.08 * w; p.armRz = 0.2; p.headX = 0.05; p.headY = 0;
        break;
      case 'cheer': {
        var osc = Math.sin(t * 9) * 0.18 * w;
        p.armRx = -2.9 + osc; p.armLx = -2.9 - osc; p.armRz = 0.25; p.armLz = -0.25;
        p.hop = Math.abs(Math.sin(t * 7)) * 1.6 * w * Math.max(0, 1 - t / 1.4);
        p.headX = -0.15; p.headY = 0;
        break;
      }
      case 'wrong': {
        var shake = Math.sin(t * 16) * 0.45 * Math.max(0, 1 - t / 0.9) * w;
        p.headY = shake; p.headX = 0.45 * ease(t / 0.25);
        p.armRx = 0.05; p.armLx = 0.05; p.armRz = 0.02; p.armLz = -0.02;
        p.hop = -0.48 * ease(t / 0.3); p.tilt = 0.06 * ease(t / 0.3);
        break;
      }
      case 'timeout':
        p.headX = 0.35; p.armRx = 0; p.armLx = 0; p.hop = -0.2; p.headY = 0;
        break;
    }
    return p;
  }

  // ───────────────────────── Szene ─────────────────────────
  function Scene(container, opts) {
    opts = opts || {};
    var self = this;
    this.box = container;
    this.myId = opts.myId || null;
    this.preview = !!opts.preview;
    this.solo = !!opts.solo;
    this.world = !!opts.world && !!global.MGWorld;   // Landschaft als Hintergrund der ganzen Seite
    this.vm = { x: 0, y: 0, vx: 0, vy: 0, dip: 1, dipT: 0, kr: 0, vr: 0, kp: 0, vp: 0 };   // Karte in der Hand und Kamerastoesse
    this.labelsBelow = opts.labelsBelow !== undefined ? !!opts.labelsBelow : !!opts.solo;   // Schilder unter die Fuesse: Blase kollidiert nie damit
    this.zoom = opts.zoom || 1;              // <1: Kamera naeher (Titelbild)
    this.bellScale = opts.bellScale || 0.85; // Glockengroesse
    this.players = [];
    this.figs = {};
    this.bubbles = {};
    this.locked = {};
    this.destroyed = false;
    this.activeId = null;
    this.t0 = performance.now();
    this.last = this.t0;
    this.needsRender = true;
    this.view = null;

    container.classList.add('mg-scene');
    if (opts.solo) container.classList.add('solo');
    container.innerHTML = '<canvas class="mg-scene-canvas" aria-hidden="true"></canvas><div class="mg-scene-layer"></div>';
    this.canvas = container.querySelector('canvas');
    this.layer = container.querySelector('.mg-scene-layer');

    try {
      this.R = new Renderer(this.canvas);
      this.initGL();
    } catch (e) {
      this.R = null;
      container.classList.add('no-gl');
    }

    this._onResize = function () { self.resize(); };
    global.addEventListener('resize', this._onResize);
    if (global.ResizeObserver) { this._ro = new ResizeObserver(this._onResize); this._ro.observe(container); }
    this._onVis = function () { if (!document.hidden) { self.last = performance.now(); self.loop(); } };
    document.addEventListener('visibilitychange', this._onVis);
    this.resize();
    this.loop();
  }

  Scene.prototype.initGL = function () {
    var R = this.R, self = this;
    this.geo = {
      leg: R.buffer(plainBox(2.5, 12, 2.5, { all: [0, 0, 0.16, 0.75] })),
      lampBody: R.buffer(plainBox(6, 7, 6, { top: [0, 9 / 48, 6 / 16, 15 / 48], side: [0, 2 / 48, 6 / 16, 9 / 48] })), lampTop: R.buffer(plainBox(4, 2, 4, { top: [1 / 16, 10 / 48, 5 / 16, 14 / 48], side: [1 / 16, 0, 5 / 16, 2 / 48] })),
      floor: R.buffer(cylinder(1, 0.01, 40), true),
      post: R.buffer(plainBox(2, 13, 4, { all: [0, 0, 1, 1] })),
      beam: R.buffer(plainBox(12, 2, 2, { all: [0, 0, 1, 1] })),
      bellBody: R.buffer(boxVerts(6, 7, 6, 0, 0, 0, 32, 32)),
      bellLip: R.buffer(boxVerts(8, 2, 8, 0, 13, 0, 32, 32)),
      lidL: R.buffer(boxVerts(6, 10, 0.2, 0, 0, 0, 64, 32)), lidR: R.buffer(boxVerts(6, 10, 0.2, 16, 0, 0, 64, 32)), pagL: R.buffer(boxVerts(5, 8, 1, 0, 10, 0, 64, 32)), pagR: R.buffer(boxVerts(5, 8, 1, 12, 10, 0, 64, 32))
    };
    this.tex = { top: null, side: null };
    function img(src, key) {
      loadImage(src).then(function (i) { self.tex[key] = R.texFromCanvas(i); self.needsRender = true; }, function () {});
    }
    loadImage(BASE + 'block/oak_planks.png').then(function (i) { self.tex.wood = R.texRepeat(i, true); self.needsRender = true; }, function () {});
    img(BASE + 'block/lantern.png', 'lamp');
    img(BASE + 'entity/book/enchanting_table_book.png', 'book');
    img(BASE + 'block/stone.png', 'stone');
    img(BASE + 'block/oak_log.png', 'log');
    img(BASE + 'entity/bell/bell_body.png', 'bell');
  };

  // ── Landschaft (mg-world.js): echte Blockwelt hinter Tisch und Figuren, fuer die normale Ansicht und die Ich-Ansicht ──
  function pref(k, dflt) { try { var v = localStorage.getItem(k); return v === null ? dflt : v; } catch (e) { return dflt; } }
  Scene.prototype.dropEnv = function () {
    var E = this.env; if (!E) return;
    if (!REDUCED && this.canvas.width > 2 && E.on) {   // Standbild der alten Landschaft blendet weich aus
      try { this.draw(); var old = this.box.querySelector('.mg-env-fade'); if (old) old.remove(); var img = new Image(); img.className = 'mg-env-fade'; img.alt = ''; img.src = this.canvas.toDataURL('image/jpeg', 0.85); this.box.insertBefore(img, this.canvas.nextSibling); E.fade = img; setTimeout(function () { img.style.opacity = '0'; setTimeout(function () { img.remove(); }, 900); }, 900); } catch (e) {}
    }
    E.dispose(); this.R.restore(); this.env = null; this.needsRender = true;
  };
  Scene.prototype.setBiome = function (name) { var b = this.pickBiome(name); if (this.env && this.env.biome !== b) this.dropEnv(); this.biomeName = b; this.needsRender = true; if (this.wake) this.wake(); };
  Scene.prototype.pickBiome = function (name) { var L = global.MGWorld ? MGWorld.biomes : []; return L.indexOf(name) >= 0 ? name : 'plains'; };
  Scene.prototype.setGfx = function (q) { var m = { high: 0, mid: 1, low: 2 }; this._gfxFix = m[q] != null ? m[q] : null; this._gfxAuto = null; this.dropEnv(); this.resize(); };
  Scene.prototype.gfxLevel = function () {
    if (this._gfxFix != null) return this._gfxFix;
    var m = { high: 0, mid: 1, low: 2 }, v = pref('mg_fpv_gfx', ''); if (m[v] != null) return m[v];
    return this._gfxAuto != null ? this._gfxAuto : (Math.min(global.innerWidth, global.innerHeight) < 600 ? 1 : 0);
  };
  Scene.prototype.ensureEnv = function () {
    if (this.env || !this.R || this.preview || !global.MGWorld || this._envBad) return;
    var self = this;
    try { this.env = MGWorld.create(this.R.gl, { biome: this.biomeName || this.pickBiome(pref('mg_fpv_biome', '')), q: this.gfxLevel(), reduced: REDUCED, onReady: function () { self.R.restore(); self.needsRender = true; self.wake(); if (self.onWorld) self.onWorld(true); }, onFail: function () { self._envBad = true; self.env = null; if (self.onWorld) self.onWorld(false); } }); }
    catch (e) { this._envBad = true; try { console.warn('mg-world:', e.message); } catch (x) {} if (this.onWorld) this.onWorld(false); }
    this.R.restore();
  };
  Scene.prototype.resize = function () {
    var r = this.box.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    var dpr = Math.min(global.devicePixelRatio || 1, (this.world ? [1.5, 1.5, 1] : [2, 1.5, 1])[this.gfxLevel()] || 2);
    this.canvas.width = Math.round(this.w * dpr); this.canvas.height = Math.round(this.h * dpr);
    this.needsRender = true;
    if (this.players.length) this.layout();
  };

  // Aufstellung: 1 Spieler mit Reporter gegenueber; Multiplayer 2 bis 8 Figuren um einen Tisch, der mit der Anzahl waechst.
  // Alle stehen hinten und an den Enden (nie mit dem Ruecken zur Kamera) und schauen zur Glocke.
  Scene.prototype.layout = function () {
    var n = this.players.length, self = this, spots = [], a, b, i, k;
    if (this.preview) { this.ring = { R: 0, A: 0 }; return; }
    this.box.classList.toggle('many', !this.solo && n > 5);
    if (this.solo) { a = 13; b = 7.5; this.players.forEach(function (p) { spots.push(p.id === 'reporter' ? [20, 0] : [-20 - (self.back ? 13 : 0), 0]); }); }
    else {
      var end = n < 2 ? 0 : n < 7 ? 1 : 2, far = Math.max(0, n - end * 2); a = Math.max(13, far * 8 + 3); b = n > 6 ? 15 : n > 4 ? 12 : 10;
      for (i = 0; i < far; i++) spots.push([(i - (far - 1) / 2) * 16, -b - 6.5]);
      for (i = 0; i < end; i++) { k = end === 1 ? 0 : i ? 9 : -6; spots.unshift([-a - 7, k]); spots.push([a + 7, k]); }
    }
    this.half = [a, b]; this.ring = { R: Math.max(a, b) + 7, A: 0 }; this.groupW = a + 7 + (this.solo ? 14 : 12); this.groupZ = b + 6;
    for (i = 0; i < n; i++) {
      var f = this.figs[this.players[i].id], s = spots[i]; if (!f || !s) continue;
      var rr = Math.hypot(s[0], s[1]); f.tx = s[0]; f.tz = s[1]; f.tyaw = this.solo ? (s[0] > 0 ? -Math.PI / 2 : Math.PI / 2) : Math.atan2(-s[0], -s[1]);
      f.reporter = this.solo && this.players[i].id === 'reporter'; f.reach = this.solo ? 0 : Math.max(0, rr - 11.5); f.lift = !this.solo && rr - 11.5 > (Math.abs(s[1]) > b ? 9 : 8) ? 14 : 0;   // weiter Weg zur Glocke: die Figur steigt auf die Platte
      if (!this.world || REDUCED || !this.R) { f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw; f.placed = true; }
      else if (!f.placed) {   // kommt zu Fuss aus der Wiese an den Tisch
        f.placed = true; if (f.reporter) { f.x = f.tx; f.z = f.tz; f.yaw = f.tyaw; } else { var side = s[0] > 0.1 ? 1 : -1; f.x = s[0] + side * (this.solo ? 120 : 70 + i * 16); f.z = s[1] + (this.solo ? 14 : -20 - i * 6); f.yaw = Math.atan2(f.tx - f.x, f.tz - f.z); }
      }
    }
    // Kleine Szene ohne Landschaft (Ersatz): Kamera so waehlen, dass alles den Rahmen fuellt
    var el = this.elev = this.solo ? 0.62 : 0.6, ce = Math.cos(el), se = Math.sin(el), th = Math.tan(16 * Math.PI / 180), asp = this.w / this.h, uMax = 41 * ce + (b + 9) * se, uMin = -(b + 5) * se, Hh = (uMax - uMin) / 2 + 2;
    this.camDist = Math.max(Hh / th, (this.groupW + 2) / (th * asp)) * (this.zoom || 1); this.camTargetY = (uMax + uMin) / 2 / ce;
    this.needsRender = true;
  };
  // Schritt zurueck nach der Antwort, mit der naechsten Frage geht es wieder an den Tisch
  Scene.prototype.stepBack = function (on) { if (!this.solo || !this.world || this.back === on) return; this.back = on; this.layout(); };
  // Laufen: Ziel (tx, tz), Beine und Arme schwingen, am Ziel dreht sich die Figur zum Tisch
  Scene.prototype.walk = function (f, dt) {
    f.going = 0; if (f.tx === undefined || !this.world) return; var dx = f.tx - f.x, dz = f.tz - f.z, l = Math.hypot(dx, dz), want = f.tyaw, turn;
    if (l > 0.05) { var v = Math.min(l, (l > 40 ? 66 : 20 + l * 1.15) * (f.state === 'buzz' ? 3 : 1) * dt); f.x += dx / l * v; f.z += dz / l * v; f.step = (f.step || 0) + v * 0.17; f.going = Math.min(1, l / 6); var back = this.back && this.solo; if (!back && l > 5) want = Math.atan2(dx, dz); this.needsRender = true; }
    turn = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)); if (Math.abs(turn) > 0.001) { f.yaw += turn * (1 - Math.exp(-dt * 9)); this.needsRender = true; }
  };

    Scene.prototype.setPlayers = function (list) {
    var self = this, ids = {};
    this.players = list.slice(0, 8);
    this.players.forEach(function (p, idx) {
      ids[p.id] = 1;
      var f = self.figs[p.id];
      if (!f) {
        f = self.figs[p.id] = {
          id: p.id, x: 0, z: 0, yaw: 0, reach: 0, state: 'idle', stateT: performance.now() / 1000, phase: idx * 1.7,
          pose: newPose(), tex: null, slim: false, geos: null, srcKey: '', connected: true, name: p.name
        };
        var lab = document.createElement('div'); lab.className = 'mg-fig-label'; f.label = lab; self.layer.appendChild(lab);
      }
      f.name = p.name; f.connected = p.connected !== false; f.idx = idx;
      f.label.textContent = p.name + (p.id === self.myId ? ' (' + ((global.MGI18n && MGI18n.t) ? MGI18n.t('du') : 'du') + ')' : '');
      f.label.classList.toggle('me', p.id === self.myId);
      f.label.classList.toggle('gone', !f.connected);
      var src = (MG_isFull(p.skin)) ? p.skin : characterSrc(p.character);
      if (f.srcKey !== src) {
        f.srcKey = src;
        loadSkin(src).then(function (s) {
          if (f.srcKey !== src || self.destroyed) return;
          if (self.R) {
            var tex = self.R.texFromCanvas(s.canvas);
            if (!tex) throw new Error('texture');
            if (f.tex) self.R.gl.deleteTexture(f.tex);
            f.tex = tex; f.geos = partGeos(self.R, s.slim);
          }
          f.slim = s.slim;
          self.needsRender = true;
        }).catch(function (err) {
          if (f.srcKey !== src || self.destroyed) return;
          if (src !== characterSrc(p.character)) {
            var why = (err && err.message) || 'unbekannt';
            try { console.warn('[MineGuess] Eigener Skin verworfen (' + why + '), Standardfigur wird gerendert.'); } catch (e) {}
            if (global.MGSkin && global.MGSkin.discard && p.id === self.myId || (global.MGSkin && global.MGSkin.get && src === global.MGSkin.get())) { try { global.MGSkin.discard(why); } catch (e) {} }
            f.srcKey = ''; self.setPlayers(self.players.map(function (q) { return q.id === p.id ? { id: q.id, name: q.name, character: q.character, connected: q.connected } : q; }));
          }
        });
      }
    });
    Object.keys(this.figs).forEach(function (id) {
      if (!ids[id]) { var f = self.figs[id]; if (f.label) f.label.remove(); if (f.tex && self.R) self.R.gl.deleteTexture(f.tex); delete self.figs[id]; self.clearBubble(id); }
    });
    this.layout();
    if (!this.R) this.renderFallback();
  };

  function MG_isFull(s) { return typeof s === 'string' && s.indexOf('data:image/png;base64,') === 0 && s.length > 120; }

  Scene.prototype.setState = function (id, st) {
    var f = this.figs[id]; if (!f) return;
    f.state = st; f.stateT = performance.now() / 1000; this.needsRender = true;
    if (f.emote) { if (f.emote.keys && f.emote.keys.yaw) { f.pose.yaw = 0; if (f.vel) f.vel.yaw = 0; } f.emote = null; }   // Antwort/Glocke/neue Frage bricht ein Emote ab
  };
  // Ich-Ansicht: Kamera auf Augenhoehe der Figur id; Umsehen relativ zur Tischrichtung
  var PITCH0 = -0.15;
  Scene.prototype.setFpv = function (on, id) { this.fpvOn = !!on; if (id) this.fpvId = id; if (on) { this.fpvYaw = this.yawT = 0; this.fpvPitch = this.pitchT = PITCH0; this.vm.dip = 1.25; this.vm.dipT = 0; this.lookAt = 0; } this.needsRender = true; if (this.wake) this.wake(); };
  Scene.prototype.fpvLook = function (dyaw, dpitch) { this.yawT = Math.max(-1.745, Math.min(1.745, (this.yawT || 0) + dyaw)); this.pitchT = Math.max(-1.0, Math.min(0.6, (this.pitchT == null ? PITCH0 : this.pitchT) + dpitch)); if (dyaw || dpitch) this.lookAt = performance.now(); if (REDUCED) { this.fpvYaw = this.yawT; this.fpvPitch = this.pitchT; } this.needsRender = true; if (this.wake) this.wake(); };
  Scene.prototype.recenter = function () { this.yawT = 0; this.pitchT = PITCH0; this.lookAt = 0; this.needsRender = true; if (this.wake) this.wake(); };
  // Blick von selbst zu einer Figur drehen, wenn man gerade nicht selbst umschaut
  Scene.prototype.glance = function (id) {
    if (!this.fpvOn || REDUCED || performance.now() - (this.lookAt || 0) < 2500) return; var me = this.figs[this.fpvId], f = id && this.figs[id]; if (!me) return;
    if (!f || f === me) { this.yawT = 0; this.pitchT = PITCH0; return; } var a = Math.atan2(f.tx - me.tx, f.tz - me.tz) - me.tyaw; this.yawT = Math.max(-0.5, Math.min(0.5, Math.atan2(Math.sin(a), Math.cos(a)) * 0.6)); this.pitchT = PITCH0;
  };
  // Federn je Bild: Umsehen mit Nachlauf, Karte schwingt mit, Stoss bei richtig/falsch
  Scene.prototype.stepView = function (dt) {
    var v = this.vm, py = this.fpvYaw || 0, pp = this.fpvPitch == null ? PITCH0 : this.fpvPitch, k = 1 - Math.exp(-dt * 16), H = this.h;
    this.fpvYaw = py + ((this.yawT || 0) - py) * k; this.fpvPitch = pp + ((this.pitchT == null ? PITCH0 : this.pitchT) - pp) * k; if (!dt || REDUCED) { v.dip = 0; return; }
    var sx = Math.max(-26, Math.min(26, (this.fpvYaw - py) / dt * 11)), sy = Math.max(-14, Math.min(14, (this.fpvPitch - pp) / dt * 9));
    v.vx += (110 * (sx - v.x) - 17 * v.vx) * dt; v.x += v.vx * dt; v.vy += (110 * (sy - v.y) - 17 * v.vy) * dt; v.y += v.vy * dt;
    if (v.dipT > 0) { v.dipT -= dt; v.dip += (0.62 - v.dip) * (1 - Math.exp(-dt * 20)); } else v.dip *= Math.exp(-dt * (this.env && !this.env.on ? 5 : 8)); if (v.dip < 0.002) v.dip = 0;
    v.vr += (-150 * v.kr - 9 * v.vr) * dt; v.kr += v.vr * dt; v.vp += (-130 * v.kp - 8 * v.vp) * dt; v.kp += v.vp * dt;
    if (this.onView) this.onView(v.x, v.y + v.dip * H * 0.75, v.kr);
  };
  Scene.prototype.setCard = function (c) { this.card = c; this.needsRender = true; };
  Scene.prototype.setFree = function (r) { this.free = r; this.needsRender = true; if (this.wake) this.wake(); };
  // Tipp in die Landschaft: Sonne oder Mond schaltet Tag und Nacht um
  Scene.prototype.tap = function (px, py) { var c = this.cam, E = this.env; if (!c || !E || !E.on) return false; var x = px / this.w * 2 - 1, y = 1 - py / this.h * 2, v = [0, 1, 2].map(function (i) { return c.Z[i] + c.X[i] * x + c.Y[i] * y; }); if (!E.hitSky(v)) return false; E.setNight(E.night < 0.5); this.needsRender = true; this.wake(); return true; };
  // Fremde Blickrichtung (Multiplayer): yaw/pitch in Grad relativ zum Tisch -> Kopf der Figur (nur Optik)
  Scene.prototype.setLook = function (id, yawDeg, pitchDeg) { var f = this.figs[id]; if (!f) return; f.look = { y: Math.max(-100, Math.min(100, +yawDeg || 0)) * Math.PI / 180, p: Math.max(-66, Math.min(20, +pitchDeg || 0)) * Math.PI / 180, t: performance.now() / 1000 }; this.needsRender = true; if (this.wake) this.wake(); };
  // Emote abspielen (nur Transform); bei reduzierter Bewegung 2 s Symbol-Popup statt Animation
  Scene.prototype.playEmote = function (id, eid) {
    var f = this.figs[id]; if (!f || !global.MGEmote) return;
    var self = this;
    if (REDUCED) { this.say(id, '', 'neutral'); var b = this.bubbles[id]; if (b) b.innerHTML = MGEmote.svg(eid, 26); clearTimeout(f._emT); f._emT = setTimeout(function () { self.clearBubble(id); }, 2000); this.needsRender = true; return; }
    f.emote = { id: eid, t0: performance.now() / 1000, keys: {} }; this.needsRender = true; if (this.wake) this.wake();
  };
  Scene.prototype.buzz = function (id) {
    this.activeId = id;
    this.setState(id, 'buzz');
    this.bellT0 = performance.now(); this.glance(id);
    var self = this;
    clearTimeout(this._holdT);
    this._holdT = setTimeout(function () { var f = self.figs[id]; if (f && f.state === 'buzz') self.setState(id, 'hold'); }, 420);
  };
  Scene.prototype.think = function (id, on) {
    var f = this.figs[id]; if (!f) return;
    if (on) { if (f.state !== 'think') this.setState(id, 'think'); this.say(id, '…', 'think'); }
    else if (f.state === 'think') this.setState(id, 'hold');
  };
  Scene.prototype.say = function (id, text, kind) {
    var b = this.bubbles[id];
    if (!b) {
      b = this.bubbles[id] = document.createElement('div');
      b.className = 'mg-bubble'; b.setAttribute('aria-hidden', 'true');
      this.layer.appendChild(b);
    }
    b.className = 'mg-bubble ' + (kind || 'neutral');
    b.textContent = String(text).slice(0, kind === 'ask' ? 70 : 60); // nie als HTML
    if (kind === 'think') { b.textContent = ''; b.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>'; }
    if (kind !== 'think') { var f = this.figs[id]; if (f && f.state === 'think') this.setState(id, 'speak'); }
    this.needsRender = true;
  };
  Scene.prototype.clearBubble = function (id) {
    var b = this.bubbles[id]; if (b) { b.remove(); delete this.bubbles[id]; }
  };
  Scene.prototype.react = function (id, kind) {
    var v = this.vm, self = this, mine = id === (this.solo ? 'player' : this.myId);
    if (mine && kind === 'correct') { v.vp += 0.55; if (this.env) this.env.burst(true); if (this.solo) this.bellT0 = performance.now(); } else if (mine && (kind === 'wrong' || kind === 'timeout')) { v.vr += 1.5; v.vp -= 0.3; if (this.env && this.solo) this.env.burst(false); }
    if (this.solo && mine) { clearTimeout(this._backT); this._backT = setTimeout(function () { if (!self.destroyed) self.stepBack(true); }, 1500); }
    if (kind === 'correct') this.setState(id, 'cheer');
    else if (kind === 'wrong') this.setState(id, 'wrong');
    else if (kind === 'timeout') this.setState(id, 'timeout');
  };
  Scene.prototype.setLocked = function (ids) {
    var m = {}; (ids || []).forEach(function (i) { m[i] = 1; }); this.locked = m; this.needsRender = true;
  };
  Scene.prototype.totemGlow = function () { this.totemT0 = performance.now(); this.needsRender = true; if (this.wake) this.wake(); };
  Scene.prototype.resetRound = function () {
    var self = this;
    this.bookT0 = performance.now(); clearTimeout(this._backT); this.stepBack(false); this.glance(null); if (this.fpvOn) this.vm.dipT = 0.16;   // neue Frage: Karte kurz runter und wieder hoch
    Object.keys(this.figs).forEach(function (id) { self.setState(id, 'idle'); self.clearBubble(id); });
    this.activeId = null; this.locked = {};
    this.needsRender = true;
  };

  // Rückfall ohne WebGL: Kopf-Reihe
  Scene.prototype.renderFallback = function () {
    var self = this, wrap = this.layer.querySelector('.mg-fallback');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'mg-fallback'; this.layer.appendChild(wrap); }
    wrap.innerHTML = '';
    this.players.forEach(function (p) {
      var d = document.createElement('div'); d.className = 'mg-fb-fig'; d.dataset.id = p.id;
      d.innerHTML = (global.MGSkin ? global.MGSkin.imgHTML(p.skin, 'lg', p.character) : '');
      var nm = document.createElement('span'); nm.textContent = p.name; d.appendChild(nm);
      wrap.appendChild(d);
    });
  };

  Scene.prototype.loop = function () {
    var self = this;
    if (this.destroyed || this._raf) return;
    this._raf = requestAnimationFrame(function (now) {
      self._raf = 0;
      if (self.destroyed) return;
      if (document.hidden) return;
      if (self.world && now - self.last < 10.5) { self.loop(); return; }   // schnelle Bildschirme: etwa 72 Bilder/s genuegen
      if (self.world && self.paused) { self.last = now; return; }
      self.frame(now);
      var animating = !REDUCED || self.needsRender || self.anyTransient();
      if (animating) self.loop();
    });
  };
  Scene.prototype.anyTransient = function () {
    var now = performance.now() / 1000, self = this;
    return Object.keys(this.figs).some(function (id) { var f = self.figs[id]; return now - f.stateT < 2.5; });
  };

  Scene.prototype.frame = function (nowMs) {
    var now = nowMs / 1000, dt = Math.min(0.05, (nowMs - this.last) / 1000); this.last = nowMs;
    var self = this;
    // Ich-Ansicht: Mischwert 0..1 (Kamerafahrt 0,25 s, bei reduzierter Bewegung sofort)
    var fT = this.fpvOn ? 1 : 0, fK = this.fpvK || 0;
    if (fK !== fT) { fK = REDUCED ? fT : (fT > fK ? Math.min(fT, fK + dt / 0.65) : Math.max(fT, fK - dt / 0.5)); this.fpvK = fK; this.needsRender = true; }
    if (fK > 0 && fK < 1) this.needsRender = true;
    this._dt = dt; if (fK > 0) this.stepView(dt);
    if (!REDUCED && !this.preview && dt < 0.25) {   // automatische Qualitaetsstufe fuer ALLE Szenen: 2-s-Fenster, nur senken (Hysterese: nie wieder erhoehen)
      this._ft = (this._ft || 0) + dt; this._fn = (this._fn || 0) + 1;
      if (this._ft >= 2.0 && this._fn >= 20) { var avg = this._ft / this._fn; this._ft = 0; this._fn = 0; this._fpsAvg = Math.round(1 / avg); MGScene.lastFps = this._fpsAvg; var lvl = this.gfxLevel(), saved = null; try { saved = localStorage.getItem('mg_fpv_gfx'); } catch (e) {} if ((saved == null || saved === 'auto') && avg > (fK > 0.99 || this.world ? 0.024 : 0.034) && lvl < 2 && !(this.env && !this.env.on)) { this._gfxAuto = lvl + 1; this.dropEnv(); this.resize(); this.needsRender = true; } }
    }

    // Glockenrahmen dreht sich weich zum aktiven Spieler (offene Seite zeigt zur Figur)
    var af = this.activeId && this.figs[this.activeId];
    if (af && !this.solo) {
      var dyaw = af.yaw - (this.bellYawCur || 0);
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      this.bellYawCur = (this.bellYawCur || 0) + dyaw * Math.min(1, REDUCED ? 1 : (dt || 0.016) * 8);
    }
    Object.keys(this.figs).forEach(function (id) {
      var f = self.figs[id], t = performance.now() / 1000 - f.stateT; self.walk(f, dt);
      var tp = targetPose(f, t, now), om = f.state === 'buzz' ? 30 : (f.state === 'cheer' ? 16 : 11), key, d = dt || 0.016;
      if (f.look && id !== self.fpvId && performance.now() / 1000 - f.look.t < 4) { tp.headY = Math.max(-1, Math.min(1, f.look.y * 0.8)); tp.headX = Math.max(-0.2, Math.min(0.7, -f.look.p * 0.9)); }
      f.vel = f.vel || newPose();
      if (f.going) { var sw = Math.sin(f.step) * 0.95 * f.going; f.pose.legRx = sw; f.pose.legLx = -sw; f.pose.armRx = -sw * 0.8; f.pose.armLx = sw * 0.8; tp.legRx = sw; tp.legLx = -sw; tp.armRx = -sw * 0.8; tp.armLx = sw * 0.8; tp.hop = Math.abs(Math.sin(f.step)) * 0.5 * f.going; tp.headX = 0; }
      // Emote: Zielwerte ueberlagern die Grundpose (direkt gesetzt, 60 fps, Ein-/Ausblenden 0,25 s); Ende: zurueck zur Grundpose
      var direct = null, em = f.emote;
      if (em && !REDUCED && global.MGEmote) {
        var te = performance.now() / 1000 - em.t0, sm = MGEmote.sample(em.id, te);
        if (!sm || sm.done) { if (em.keys.yaw) { f.pose.yaw = 0; f.vel.yaw = 0; } f.emote = null; }
        else { direct = {}; for (var ek in sm.v) { var bv = tp[ek] || 0; f.pose[ek] = (sm.abs && sm.abs[ek]) ? sm.v[ek] : bv + (sm.v[ek] - bv) * sm.env; f.vel[ek] = 0; direct[ek] = 1; em.keys[ek] = 1; } }
      }
      for (key in tp) {
        if (direct && direct[key]) continue;
        if (REDUCED) { f.pose[key] = tp[key]; continue; }
        // kritisch gedämpfte Feder: sanftes Anfahren und Abbremsen (Ease in/out)
        f.vel[key] += (om * om * (tp[key] - f.pose[key]) - 2 * om * f.vel[key]) * d;
        f.pose[key] += f.vel[key] * d;
      }
    });
    this.needsRender = false;
    if (this.R) this.draw();
    this.positionOverlays();
  };

  Scene.prototype.draw = function () {
    var R = this.R, gl = R.gl, self = this;
    if (this.canvas.width < 2) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    var asp = this.w / this.h, near = 5, far = 400, fov = 32 * Math.PI / 180, el = this.preview ? 0.18 : (this.elev || 0.7), dt = this._dt || 0; this._dt = 0;
    var D = this.preview ? 78 : (this.camDist || 70), target = this.preview ? [0, 16, 0] : [0, this.camTargetY || 17, 0], vy = this.viewYaw || 0;   // sanfte Kamerafahrt/Parallax (Titelbild)
    var eye = [target[0] + D * Math.cos(el) * Math.sin(vy), target[1] + D * Math.sin(el), target[2] + D * Math.cos(el) * Math.cos(vy)];
    var fk = this.preview ? 0 : (this.fpvK || 0), fme = fk > 0 ? this.figs[this.fpvId] : null, roll = 0, sx = 0, sy = 0, lp = function (a, b, k) { return a + (b - a) * k; };
    if (this.world) {   // Ansicht von vorn: der Tisch sitzt in der freien Flaeche neben oder unter den Fragen
      near = 1; far = 3400; fov = 50 * Math.PI / 180; var ty = Math.tan(fov / 2), tx = ty * asp, f0 = this.free || { l: 0, t: this.h * 0.4, r: this.w, b: this.h }, lbl = this.solo ? 24 : 0, fr = { l: f0.l + lbl, r: f0.r - lbl, t: f0.t + (this.solo ? 0 : 26), b: f0.b - lbl }, P0 = -0.06, cP = Math.cos(P0), sP = Math.sin(P0);
      var ncx = (fr.l + fr.r) / this.w - 1, ncy = 1 - (fr.t + fr.b) / this.h, want = Math.max(50 / ((fr.b - fr.t) / this.h * 2 * ty), (this.groupW || 29) * 2 / ((fr.r - fr.l) / this.w * 2 * tx)) + (this.groupZ || 8) * 0.5; want = Math.max(74, Math.min(this.solo ? 320 : 420, want));
      var c3 = this.cam3, kk = c3 && !REDUCED ? 1 - Math.exp(-dt * 3.2) : 1; if (!c3) c3 = this.cam3 = [want, ncx, ncy]; [want, ncx, ncy].forEach(function (v, i) { if (Math.abs(v - c3[i]) > 0.0005) { c3[i] += (v - c3[i]) * kk; self.needsRender = true; } });
      D = c3[0]; var ox = c3[1] * tx, oy = c3[2] * ty, drift = REDUCED ? 0 : Math.sin(performance.now() / 5200) * 1.1;
      eye = [-ox * D + drift, 18 - (oy * cP + sP) * D, (cP - oy * sP) * D]; eye[1] = Math.max(22, Math.min(260, eye[1])); target = [eye[0] - drift * 0.6, eye[1] + sP * 20, eye[2] - cP * 20];
    }
    if (fme) {   // Ich-Ansicht: Augen der eigenen Figur, Umsehen +-100 Grad; die Blickmitte liegt ueber (bzw. neben) der Karte
      var e = fk * fk * (3 - 2 * fk), vm = this.vm, br = REDUCED ? 0 : Math.sin(performance.now() / 1500) * 0.35, bob = Math.sin(fme.step || 0) * (fme.going || 0), ay = fme.tyaw === undefined ? fme.yaw : fme.tyaw, pp = (this.fpvPitch == null ? PITCH0 : this.fpvPitch) + vm.kp * 0.35, cp = Math.cos(pp), off = this.solo ? 8 : this.players.length > 3 ? 1 : 8;
      var fe = [fme.x - Math.sin(ay) * off, 35 + br + Math.abs(bob) * 0.9, fme.z - Math.cos(ay) * off]; ay += (this.fpvYaw || 0); var ft = [fe[0] + Math.sin(ay) * cp * 20, fe[1] + Math.sin(pp) * 20, fe[2] + Math.cos(ay) * cp * 20], v = Math.max(60, Math.min(100, parseFloat(pref('mg_fpv_fov', '70')) || 70));
      if (asp < 1) v += 4; eye = [lp(eye[0], fe[0], e), lp(eye[1], fe[1], e) + Math.sin(e * Math.PI) * 6, lp(eye[2], fe[2], e)]; target = [lp(target[0], ft[0], e), lp(target[1], ft[1], e), lp(target[2], ft[2], e)]; fov = lp(fov, v * Math.PI / 180, e); near = lp(near, 0.6, e); far = 3400; roll = (vm.kr * 0.5 + bob * 0.006) * e;
      if (this.card) { sx = (this.card.cx || 0) * e; sy = (this.card.cy || 0) * e; }
      this._camYaw = ay; if (!REDUCED) this.needsRender = true;
    }
    var P = M.persp(fov, asp, near, far), V = M.look(eye, target, [0, 1, 0]); if (roll) V = M.mul(M.rz(roll), V); P[8] = -sx; P[9] = -sy;
    R.calls = 0; R.tris = 0;
    this.VP = M.mul(P, V); this.P = P;
    R.fog(0); R.wind(0); R.shade(0, 0);
    this.eye = eye;

    var white = R.white, i, f, useW = this.world || fk > 0.5;
    if (!this.preview) {
      if (useW) this.ensureEnv();
      var env = useW ? this.env : null, H2 = this.half || [13, 7.5], tl = Math.tan(fov / 2); R.lit = [1, 1, 1];
      if (env) {
        var ax = [V[0], V[4], V[8]], yy = [V[1], V[5], V[9]], zz = [-V[2], -V[6], -V[10]], cam = this.cam = { X: ax.map(function (v) { return v * tl * asp; }), Y: yy.map(function (v) { return v * tl; }) }; cam.Z = zz.map(function (v, i) { return v - cam.X[i] * sx - cam.Y[i] * sy; });
        var sh = [[0, 0, H2[0] / 16 * 2.7, H2[1] / 16 * 3]]; Object.keys(this.figs).forEach(function (id) { var g = self.figs[id]; if (g.tex && !(id === self.fpvId && fk > 0.5)) sh.push([g.x / 16, g.z / 16, 1.05]); });
        env.draw({ vp: M.mul(this.VP, M.s(16, 16, 16)), eye: [eye[0] / 16, eye[1] / 16, eye[2] / 16], X: cam.X, Y: cam.Y, Z: cam.Z, cx: ax, cy: yy, dt: dt, shadows: sh, lamp: [(this.solo ? 2 : H2[0] - 5) / 16, 1.1, -0.1], burst: fk > 0.5 ? [0, 1.5, 0] : this.figs[this.solo ? 'player' : this.myId] ? [this.figs[this.solo ? 'player' : this.myId].x / 16, 1.6, this.figs[this.solo ? 'player' : this.myId].z / 16] : null, wind: pref('mg_fpv_wind', '1') !== '0', clouds: pref('mg_fpv_clouds', '1') !== '0' });
        R.restore(); R.lit = env.tint(); if (env.moving()) this.needsRender = true;
      }
      gl.uniformMatrix4fv(R.loc.vp, false, this.VP); gl.uniform3f(R.loc.eye, eye[0], eye[1], eye[2]);
      if (!env) { var fr2 = this.ring.R + 9; R.draw(this.geo.floor, M.mul(M.t(0, -0.02, 0), M.s(fr2, 1, fr2)), white, [0.26, 0.29, 0.3]); }
      // Tisch aus Eichenholz wie auf der Startseite, waechst mit der Spielerzahl
      var tk = H2.join(), wood = this.tex.wood || white, wt = this.tex.wood ? [1, 1, 1] : [0.66, 0.52, 0.31]; if (this._tk !== tk) { if (this.geo.table) gl.deleteBuffer(this.geo.table.buf); this._tk = tk; this.geo.table = R.buffer(plainBox(H2[0] * 2, 2, H2[1] * 2, { top: [0, 0, H2[0] / 8, H2[1] / 8], side: [0, 0, H2[0] / 8, 0.125] })); }
      R.draw(this.geo.table, M.t(0, 13, 0), wood, wt); var nl = H2[0] > 24 ? 3 : 2;
      for (i = 0; i < nl * 2; i++) R.draw(this.geo.leg, M.t((H2[0] - 1.8) * ((i % nl) * 2 / (nl - 1) - 1), 6, (H2[1] - 1.8) * (i < nl ? -1 : 1)), wood, [wt[0] * 0.86, wt[1] * 0.86, wt[2] * 0.86]);
      var bt = (performance.now() - (this.bellT0 || -1e9)) / 1000, sw = REDUCED ? (bt < 1.2 ? 0.25 : 0) : 0.55 * Math.exp(-bt / 1.15) * Math.sin(bt * 11.5), bellT = this.tex.bell || white, bTint = this.tex.bell ? [1, 1, 1] : [0.95, 0.78, 0.2]; if (bt < 4) this.needsRender = true;
      if (this.solo) {   // kleine Glocke auf der Platte
        var B1 = M.mul(M.t(-3, 14, -4), M.mul(M.rz(sw * 0.35), M.s(0.95, 0.95, 0.95))); R.draw(this.geo.bellLip, M.mul(B1, M.t(0, 1, 0)), bellT, bTint, 0.35); R.draw(this.geo.bellBody, M.mul(B1, M.t(0, 5.5, 0)), bellT, bTint, 0.35);
      } else {
        // Glocke: Steinpfosten, Balken, goldene Glocke (Pendel um die Balkenachse), Rahmen dreht sich zum Läutenden
        var G = M.mul(M.t(0, 14, 0), M.mul(M.ry(this.bellYawCur || 0), M.s(this.bellScale, this.bellScale, this.bellScale)));
        var stoneT = this.tex.stone || white, logT = this.tex.log || white, stTint = this.tex.stone ? [1, 1, 1] : [0.55, 0.55, 0.58], lgTint = this.tex.log ? [0.5, 0.38, 0.27] : [0.35, 0.25, 0.15];
        R.draw(this.geo.post, M.mul(G, M.t(-7, 6.5, 0)), stoneT, stTint); R.draw(this.geo.post, M.mul(G, M.t(7, 6.5, 0)), stoneT, stTint); R.draw(this.geo.beam, M.mul(G, M.t(0, 14, 0)), logT, lgTint);
        var BM = M.mul(G, M.mul(M.t(0, 14, 0), M.mul(M.rx(sw), M.t(0, -14, 0)))); R.draw(this.geo.bellBody, M.mul(BM, M.t(0, 9.5, 0)), bellT, bTint, 0.35); R.draw(this.geo.bellLip, M.mul(BM, M.t(0, 5, 0)), bellT, bTint, 0.35);
      }
      if (this.tex.lamp) { var gw = env && env.night > 0.4 ? [2.1, 1.9, 1.7] : [1.15, 1.1, 1.05], lx = this.solo ? 2 : H2[0] - 5, lz = this.solo ? 4.3 : -H2[1] + 5; R.draw(this.geo.lampBody, M.t(lx, 17.5, lz), this.tex.lamp, gw); R.draw(this.geo.lampTop, M.t(lx, 22, lz), this.tex.lamp, gw); }
    } else { gl.uniformMatrix4fv(R.loc.vp, false, this.VP); gl.uniform3f(R.loc.eye, eye[0], eye[1], eye[2]); R.lit = [1, 1, 1]; }

    var ids = Object.keys(this.figs);
    ids.forEach(function (id) {
      var fg = self.figs[id];
      if (!fg.tex || !fg.geos) return;
      var base = M.mul(M.t(fg.x, 0, fg.z), M.ry(fg.yaw + (self.preview ? self.previewYaw || 0 : fg.pose.yaw || 0)));
      var many = self.players.length > 5;
      var sc = fg.id === self.activeId ? 1.12 : (many && !self.world ? 0.82 : 1);
      if (self.preview) sc = 1;
      base = M.mul(base, M.s(sc, sc, sc));
      var p = fg.pose, ownFp = (self.fpvK || 0) > 0.5 && fg.id === self.fpvId && !self.preview;
      // Schritt zum Tisch (lean) entlang lokaler +z, Hüpfen, Neigung
      base = M.mul(base, M.t(0, p.hop + (p.lift || 0), p.lean));
      base = M.mul(base, M.rz(p.tilt));
      var tintv = (!fg.connected) ? [0.45, 0.45, 0.45] : self.locked[fg.id] ? [0.7, 0.7, 0.7] : [1, 1, 1];
      var g = fg.geos;
      var up = M.mul(base, M.mul(M.t(0, 12, 0), M.mul(M.rx(p.bend || 0), M.t(0, -12, 0))));
      function part(name, rx, ry, rz) {
        var d = g[name].def;
        var m = M.mul(name.indexOf('leg') === 0 ? base : up, M.t(d.piv[0], d.piv[1], d.piv[2]));
        if (rz) m = M.mul(m, M.rz(rz));
        if (ry) m = M.mul(m, M.ry(ry));
        if (rx) m = M.mul(m, M.rx(rx));
        m = M.mul(m, M.t(d.off[0], d.off[1], d.off[2]));
        R.draw(g[name].base, m, fg.tex, tintv);
        R.draw(g[name].over, m, fg.tex, tintv);
      }
      if (ownFp) return;   // eigene Figur nicht von innen zeichnen, ihre Arme folgen in drawArms
      part('legR', p.legRx || 0, 0, 0); part('legL', p.legLx || 0, 0, 0);
      if (fg.reporter && (self.fpvK || 0) < 0.5) {
        // Aufgeschlagenes 3D-Buch (Modell und Textur wie im Spiel) in beiden Haenden; liegt ueber der Tischkante, Seiten zum Reporter
        var bookM = M.mul(up, M.mul(M.t(0, 20, 10), M.mul(M.rx(0.85), M.s(1.15, 1.15, 1.15)))), bkT = self.tex.book || R.white, bkC = self.tex.book ? tintv : [0.8, 0.6, 0.3];
        [-1, 1].forEach(function (s) {
          var hm = M.mul(bookM, M.ry(s * 0.32)); R.draw(s < 0 ? self.geo.lidL : self.geo.lidR, M.mul(hm, M.t(s * 3, 0, 0.5)), bkT, bkC); R.draw(s < 0 ? self.geo.pagL : self.geo.pagR, M.mul(hm, M.t(s * 2.5, 0, -0.1)), bkT, bkC);
        });
      }
      part('body', 0, 0, 0);
      part('armR', p.armRx, 0, p.armRz); part('armL', p.armLx, 0, p.armLz);
      if (self.preview && self.previewHead) part('head', self.previewHead.x, self.previewHead.y, 0); else part('head', p.headX, p.headY, p.headZ);
    });
    if (fk > 0.5 && this.card && this.figs[this.fpvId]) this.drawArms(this.figs[this.fpvId]);
  };
  // Ich-Ansicht: zwei Arme mit dem eigenen Skin halten die Karte an den unteren Ecken (Karte selbst ist HTML und liegt davor)
  Scene.prototype.drawArms = function (me) {
    if (!me.tex || !me.geos) return; var R = this.R, gl = R.gl, c = this.card, W = this.w, H = this.h, v = this.vm, fov = 50 * Math.PI / 180, t = Math.tan(fov / 2), asp = W / H, self = this;
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(R.loc.vp, false, M.persp(fov, asp, 0.5, 400)); gl.uniform3f(R.loc.eye, 0, 0, 0);
    var apx = Math.max(46, Math.min(118, (c.r - c.l) * 0.17)), d = 4 * (H / 2) / t / apx, dy = v.y + v.dip * H * 0.75, dx = v.x, tapT = (performance.now() - (this.tapT0 || -1e9)) / 1000, tap = tapT < 0.3 ? Math.sin(tapT / 0.3 * Math.PI) : 0;
    [['armL', -1, c.l], ['armR', 1, c.r]].forEach(function (a) {
      var s = a[1], g = me.geos[a[0]], w = g.def.w, k = s > 0 ? tap : 0, px = a[2] + s * apx * 0.06 + dx - k * apx * 0.9, py = c.b - apx * (0.55 + k * 1.1) + dy, hx = (px / W * 2 - 1) * t * asp * d, hy = (1 - py / H * 2) * t * d;
      var y = [s * 0.46, -0.80, 0.38], l = Math.hypot(y[0], y[1], y[2]); y = y.map(function (q) { return q / l; }); var x = [-y[1], y[0], 0]; l = Math.hypot(x[0], x[1]); x = [x[0] / l, x[1] / l, 0]; var z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      var m = new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, hx, hy, -d, 1]); m = M.mul(M.mul(m, M.ry(s * -0.35)), M.t(0, 4.6, 0)); R.draw(g.base, m, me.tex, [1.12, 1.12, 1.12]); R.draw(g.over, m, me.tex, [1.12, 1.12, 1.12]);
    });
    if (tap) this.needsRender = true;
  };

  Scene.prototype.screenPoint = function (x, y, z) {
    var c = M.pt(this.VP, x, y, z);
    return [(c[0] * 0.5 + 0.5) * this.w, (1 - (c[1] * 0.5 + 0.5)) * this.h];
  };

  Scene.prototype.positionOverlays = function () {
    var self = this;
    if (!this.R || !this.VP) { // Fallback: an Elementen ausrichten
      var host = this.box.getBoundingClientRect();
      Object.keys(this.bubbles).forEach(function (id) {
        var el = self.layer.querySelector('.mg-fb-fig[data-id="' + id + '"]'), b = self.bubbles[id];
        if (!el) return;
        var r = el.getBoundingClientRect();
        b.style.transform = 'translate(' + (r.left - host.left + r.width / 2) + 'px,' + (r.top - host.top - 4) + 'px) translate(-50%,-100%)';
      });
      return;
    }
    var tags = [], b0 = function (id) { return !!self.bubbles[id] || self.figs[id].label.style.display === 'none'; };
    Object.keys(this.figs).forEach(function (id) {
      var f = self.figs[id], p = f.pose;
      var lean = p.lean, fx = f.x - Math.sin(f.yaw) * -lean, fz = f.z + Math.cos(f.yaw) * lean * 0; // Label bleibt am Standort
      var feet = self.screenPoint(f.x, 0, f.z), headP = self.screenPoint(f.x, 36 * (id === self.activeId ? 1.12 : 1), f.z);
      var lab = f.label, many = self.players.length > 5, full = !many || id === self.activeId || id === self.myId;
      var want = String(f.name || '') + (id === self.myId ? ' (' + ((global.MGI18n && MGI18n.t) ? MGI18n.t('du') : 'du') + ')' : '');
      if (f.labelText !== want) { f.labelText = want; lab.textContent = want; lab.title = f.name; lab.setAttribute('aria-label', f.name); }
      lab.classList.toggle('short', !full); lab.style.display = ((self.fpvK || 0) > 0.5 && (self.solo || id === self.fpvId)) ? 'none' : '';
      // Minecraft-Nametag: schwebt ueber dem Kopf, folgt der Figur, skaliert mit ihr (Billboard im DOM)
      var sz = Math.max(30, feet[1] - headP[1]), sc = Math.max(0.7, Math.min(1.25, sz / 95));
      f.labelTop = !self.labelsBelow; f.labelH = self.labelsBelow ? 0 : 24 * sc;
      lab.style.transformOrigin = self.labelsBelow ? '50% 0' : '50% 100%';
      if (!self.labelsBelow && self.world && !b0(id)) tags.push({ e: lab, x: headP[0], y: headP[1] - 4, s: sc, w: (lab.offsetWidth || 60) * sc + 3, h: (lab.offsetHeight || 20) * sc + 1 });
      lab.style.transform = self.labelsBelow
        ? 'translate(' + feet[0].toFixed(1) + 'px,' + (feet[1] + 3).toFixed(1) + 'px) translate(-50%,0) scale(' + sc.toFixed(2) + ')'
        : 'translate(' + headP[0].toFixed(1) + 'px,' + (headP[1] - 4).toFixed(1) + 'px) translate(-50%,-100%) scale(' + sc.toFixed(2) + ')';
      var b = self.bubbles[id]; lab.style.visibility = b ? 'hidden' : '';   // Blase ersetzt das Namensschild, statt es zu ueberdecken
      if (b) {
        var bw = b.offsetWidth || 120, half = bw / 2 + 6;
        var bx = Math.max(half, Math.min(self.w - half, headP[0]));
        var tail = Math.max(-(bw / 2 - 16), Math.min(bw / 2 - 16, headP[0] - bx));
        var by = Math.max((b.offsetHeight || 40) + 14, headP[1] - 2 - (f.labelH || 0) - (self.labelsBelow ? 12 : 18));   // Platz fuer Blasenspitze, Schild bleibt frei
        b.style.setProperty('--tx', tail.toFixed(1) + 'px');
        b.style.transform = 'translate(' + bx.toFixed(1) + 'px,' + by.toFixed(1) + 'px) translate(-50%,-100%)';
      }
    });
    // Namensschilder weichen sich aus: vordere bleiben, hintere ruecken nach oben
    var put = []; tags.sort(function (a, b) { return b.y - a.y || a.x - b.x; }).forEach(function (t) {
      for (var n = 0, hit = true; hit && n < 8; n++) { hit = false; put.forEach(function (q) { if (Math.abs(q.x - t.x) < (q.w + t.w) / 2 && t.y > q.y - q.h && q.y > t.y - t.h) { t.y = q.y - q.h; hit = true; } }); }
      put.push(t); t.e.style.transform = 'translate(' + t.x.toFixed(1) + 'px,' + t.y.toFixed(1) + 'px) translate(-50%,-100%) scale(' + t.s.toFixed(2) + ')';
    });
  };

  Scene.prototype.destroy = function () {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    global.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVis);
    if (this._ro) this._ro.disconnect();
    this.box.innerHTML = '';
    this.box.classList.remove('mg-scene');
  };

  // needsRender sorgt dafür, dass im Reduced-Motion-Modus nach Änderungen genau gezeichnet wird
  Scene.prototype.wake = function () { if (!this._raf && !this.destroyed) this.loop(); };
  ['setState', 'say', 'setLocked', 'resetRound', 'setPlayers', 'resize', 'playEmote'].forEach(function (n) {
    var o = Scene.prototype[n];
    Scene.prototype[n] = function () { var r = o.apply(this, arguments); this.needsRender = true; this.wake(); return r; };
  });

  // ───────────────────────── Öffentliche API ─────────────────────────
  function create(container, opts) {
    var s = new Scene(container, opts);
    return {
      setPlayers: function (l) { s.setPlayers(l); },
      buzz: function (id) { s.buzz(id); }, think: function (id, on) { s.think(id, on); },
      say: function (id, t, k) { s.say(id, t, k); }, clearBubble: function (id) { s.clearBubble(id); },
      react: function (id, k) { s.react(id, k); }, setLocked: function (ids) { s.setLocked(ids); },
      resetRound: function () { s.resetRound(); }, totemGlow: function () { s.totemGlow(); }, setMyId: function (id) { s.myId = id; },
      playEmote: function (id, e) { s.playEmote(id, e); }, setFpv: function (on, id) { s.setFpv(on, id); }, recenter: function () { s.recenter(); }, setCard: function (c) { s.setCard(c); }, setFree: function (r) { s.setFree(r); }, tap: function (x, y) { return s.tap(x, y); }, tapHand: function () { s.tapT0 = performance.now(); s.needsRender = true; s.wake(); }, setPaused: function (p) { s.paused = !!p; if (!p) s.wake(); }, set onView(f) { s.onView = f; }, set onWorld(f) { s.onWorld = f; }, get world() { return s.world; }, get worldReady() { return !!(s.env && s.env.on); }, get night() { return s.env ? s.env.night : 0; }, setNight: function (v) { if (s.env) { s.env.setNight(v); s.needsRender = true; s.wake(); } }, get info() { return s.env && s.env.info(); }, setLook: function (id, y, p) { s.setLook(id, y, p); }, setBiome: function (n) { s.setBiome(n); }, get stats() { return s.R ? { calls: s.R.calls || 0, tris: Math.round(s.R.tris || 0), gfx: s.gfxLevel() } : null; }, setGfx: function (q) { s.setGfx(q); }, get fps() { return s._fpsAvg || 0; }, get gfx() { return s.gfxLevel(); }, get fpvYaw() { return s.fpvYaw || 0; }, get fpvPitch() { return s.fpvPitch == null ? -0.36 : s.fpvPitch; }, fpvLook: function (a, b) { s.fpvLook(a, b); }, get fpvOn() { return !!s.fpvOn; }, get fpvAmount() { return s.fpvK || 0; }, get figs() { return s.figs; },
      isGL: function () { return !!s.R; }, setViewYaw: function (v) { s.viewYaw = v; s.needsRender = true; s.wake(); }, destroy: function () { s.destroy(); }
    };
  }

  // Vorschau einer einzelnen Figur (Titelseite, Skin, Profil)
  function createPreview(container, opts) {
    opts = opts || {};
    var s = new Scene(container, { preview: true, myId: 'preview' });
    // Wie im Inventar von Minecraft: Koerper (bis 30 Grad) und Kopf (bis 60 Grad) schauen zum Mauszeiger; gedrueckt halten und ziehen dreht die Figur
    var base = 0, dragX = null, aim = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, RAD = Math.PI / 180;
    s.previewYaw = 0; s.previewHead = { y: 0, x: 0 };
    function wake() { s.needsRender = true; if (s.wake) s.wake(); }
    function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
    function look(e) {
      var r = container.getBoundingClientRect(); if (!r.width) return;
      var k = r.height * 0.45;
      aim.x = Math.atan((e.clientX - (r.left + r.width / 2)) / k); aim.y = Math.atan((e.clientY - (r.top + r.height * 0.24)) / k); wake();
    }
    function rest() { aim.x = 0; aim.y = 0; wake(); }
    function move(e) {
      if (dragX !== null) { base = wrap(base + (e.clientX - dragX) * 0.012); dragX = e.clientX; wake(); }
      else look(e);
    }
    function end() { if (dragX === null) return; dragX = null; container.style.cursor = 'grab'; }
    container.style.cursor = 'grab'; container.style.touchAction = 'pan-y'; container.style.userSelect = 'none';
    container.addEventListener('pointerdown', function (e) { if (e.button) return; dragX = e.clientX; try { container.setPointerCapture(e.pointerId); } catch (x) {} container.style.cursor = 'grabbing'; e.preventDefault(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { container.addEventListener(n, end); });
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', look, { passive: true });
    document.documentElement.addEventListener('pointerleave', rest);
    window.addEventListener('blur', rest);
    var frame = s.frame, last = 0;
    s.frame = function (n) {
      var dt = Math.min(0.1, Math.max(0, (n - last) / 1000)) || 0, k = REDUCED ? 1 : 1 - Math.exp(-dt * 12); last = n;
      cur.x += (aim.x - cur.x) * k; cur.y += (aim.y - cur.y) * k;
      if (Math.abs(aim.x - cur.x) + Math.abs(aim.y - cur.y) > 0.001) this.needsRender = true;
      this.previewYaw = base + cur.x * 20 * RAD;
      var d = wrap(cur.x * 40 * RAD - this.previewYaw), lim = 50 * RAD, turned = Math.max(0, Math.min(1, (150 * RAD - Math.abs(d)) / (50 * RAD)));   // von hinten schaut der Kopf geradeaus
      this.previewHead.y = Math.max(-lim, Math.min(lim, d)) * turned; this.previewHead.x = cur.y * 20 * RAD * turned;
      frame.call(this, n);
    };
    function set(o) {
      s.setPlayers([{ id: 'p', name: '', skin: o.skin, character: o.character, connected: true }]);
      var f = s.figs.p; if (f) { f.x = 0; f.z = 0; f.yaw = 0; f.label.style.display = 'none'; }
    }
    set(opts);
    return { update: set, destroy: function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', look); document.documentElement.removeEventListener('pointerleave', rest); window.removeEventListener('blur', rest); s.destroy(); } };
  }

  global.MGScene = { create: create, createPreview: createPreview, loadSkin: loadSkin, characterSrc: characterSrc, reducedMotion: REDUCED };
})(window);
