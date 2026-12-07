/* Kleiner QR-Code-Erzeuger (ISO/IEC 18004): Byte-Modus, Fehlerkorrektur M, Versionen 1-10 (bis 213 Bytes).
   Ohne Bibliothek und ohne externen Dienst. MGQR.matrix(text) -> quadratisches Feld aus 0/1 (ohne Ruhezone). */
(function (global) {
  'use strict';
  // je Version: [Korrekturbytes je Block, Bloecke, Datenbytes je Block, grosse Bloecke, Datenbytes je grossem Block]
  var VER = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0],
    [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  var EXP = [], LOG = [];
  for (var i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 285; }
  function mul(a, b) { return a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0; }
  function ecc(data, n) {   // Reed-Solomon-Rest
    var gen = [1], i, j;
    for (i = 0; i < n; i++) {
      gen.push(0);
      for (j = gen.length - 1; j > 0; j--) gen[j] ^= mul(gen[j - 1], EXP[i]);
    }
    var rest = [];
    for (i = 0; i < n; i++) rest.push(0);
    data.forEach(function (d) {
      var f = d ^ rest.shift(); rest.push(0);
      for (var k = 0; k < n; k++) rest[k] ^= mul(gen[k + 1], f);
    });
    return rest;
  }
  function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }

  function codewords(bytes, v) {
    var t = VER[v], total = t[1] * t[2] + t[3] * t[4], bits = [];
    function put(val, len) { for (var b = len - 1; b >= 0; b--) bits.push((val >>> b) & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, total * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    var data = [], i, j;
    for (i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (i = 0; data.length < total; i++) data.push(i % 2 ? 17 : 236);
    var blocks = [], pos = 0;
    for (i = 0; i < t[1] + t[3]; i++) {
      var len = i < t[1] ? t[2] : t[4], part = data.slice(pos, pos + len); pos += len;
      blocks.push({ d: part, e: ecc(part, t[0]) });
    }
    var out = [];
    for (j = 0; j < Math.max(t[2], t[4]); j++) blocks.forEach(function (b) { if (j < b.d.length) out.push(b.d[j]); });
    for (j = 0; j < t[0]; j++) blocks.forEach(function (b) { out.push(b.e[j]); });
    return out;
  }

  function bch(value, poly, bits) {   // Rest fuer Format- und Versionsangabe
    var r = value << bits, top = 31 - Math.clz32(poly);
    while (r && 31 - Math.clz32(r) >= top) r ^= poly << (31 - Math.clz32(r) - top);
    return (value << bits) | r;
  }
  var MASKS = [
    function (r, c) { return (r + c) % 2 === 0; }, function (r) { return r % 2 === 0; }, function (r, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; }, function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return (r * c) % 2 + (r * c) % 3 === 0; }, function (r, c) { return ((r * c) % 2 + (r * c) % 3) % 2 === 0; },
    function (r, c) { return ((r + c) % 2 + (r * c) % 3) % 2 === 0; }];

  function penalty(m) {
    var n = m.length, p = 0, dark = 0, r, c, k;
    function line(get) {
      var run = 1, s = '';
      for (var i = 0; i < n; i++) {
        s += get(i);
        if (i && get(i) === get(i - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      for (k = 0; k + 11 <= n; k++) { var w = s.substr(k, 11); if (w === '10111010000' || w === '00001011101') p += 40; }
    }
    for (r = 0; r < n; r++) { line(function (i) { return m[r][i]; }); line(function (i) { return m[i][r]; }); }
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
      dark += m[r][c];
      if (r < n - 1 && c < n - 1 && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) p += 3;
    }
    return p + Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
  }

  function matrix(text) {
    var bytes = utf8(String(text)), v = 1;
    while (v <= 10 && bytes.length > VER[v][1] * VER[v][2] + VER[v][3] * VER[v][4] - (v < 10 ? 2 : 3)) v++;
    if (v > 10) throw new Error('Text zu lang fuer QR-Code');
    var n = 17 + 4 * v, base = [], fixed = [], r, c, i;
    for (r = 0; r < n; r++) { base.push(new Array(n).fill(0)); fixed.push(new Array(n).fill(false)); }
    function set(row, col, val) { if (row >= 0 && col >= 0 && row < n && col < n) { base[row][col] = val ? 1 : 0; fixed[row][col] = true; } }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (f) {
      for (var y = -1; y <= 7; y++) for (var x = -1; x <= 7; x++) {
        var d = Math.max(Math.abs(y - 3), Math.abs(x - 3));
        set(f[0] + y, f[1] + x, d !== 2 && d !== 4);
      }
    });
    for (i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    ALIGN[v].forEach(function (ay) {
      ALIGN[v].forEach(function (ax) {
        if ((ay === 6 && (ax === 6 || ax === n - 7)) || (ay === n - 7 && ax === 6)) return;
        for (var y = -2; y <= 2; y++) for (var x = -2; x <= 2; x++) set(ay + y, ax + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
      });
    });
    function format(m, bits) {
      for (var k = 0; k < 15; k++) {
        var bit = (bits >>> k) & 1;
        // senkrechte Kopie (Spalte 8) und waagrechte Kopie (Zeile 8)
        if (k < 6) m[k][8] = bit; else if (k < 8) m[k + 1][8] = bit; else m[n - 15 + k][8] = bit;
        if (k < 8) m[8][n - 1 - k] = bit; else if (k < 9) m[8][15 - k] = bit; else m[8][14 - k] = bit;
      }
      m[n - 8][8] = 1;
    }
    for (i = 0; i < 9; i++) { fixed[8][i] = true; fixed[i][8] = true; }
    for (i = 0; i < 8; i++) { fixed[8][n - 1 - i] = true; fixed[n - 1 - i][8] = true; }
    if (v >= 7) {
      var vi = bch(v, 0x1f25, 12);
      for (i = 0; i < 18; i++) { var a = Math.floor(i / 3), b = n - 11 + i % 3; set(a, b, (vi >>> i) & 1); set(b, a, (vi >>> i) & 1); }
    }
    var cw = codewords(bytes, v), bit = 0, up = true;
    for (c = n - 1; c > 0; c -= 2) {
      if (c === 6) c--;
      for (i = 0; i < n; i++) {
        r = up ? n - 1 - i : i;
        for (var j = 0; j < 2; j++) {
          if (fixed[r][c - j]) continue;
          if (bit < cw.length * 8) base[r][c - j] = (cw[bit >> 3] >>> (7 - (bit & 7))) & 1;
          bit++;
        }
      }
      up = !up;
    }
    var best = null, score = Infinity;
    MASKS.forEach(function (mask, k) {
      var m = base.map(function (row, y) { return row.map(function (val, x) { return !fixed[y][x] && mask(y, x) ? val ^ 1 : val; }); });
      format(m, bch((0 << 3) | k, 0x537, 10) ^ 0x5412);   // Fehlerkorrektur M = 00
      var s = penalty(m);
      if (s < score) { score = s; best = m; }
    });
    return best;
  }

  function draw(canvas, text) {   // schwarz auf weiss mit 4 Modulen Ruhezone, unabhaengig vom Design
    var m = matrix(text), n = m.length + 8, scale = Math.max(3, Math.floor(280 / n)), g = canvas.getContext('2d');
    canvas.width = canvas.height = n * scale;
    g.fillStyle = '#fff'; g.fillRect(0, 0, n * scale, n * scale);
    g.fillStyle = '#000';
    m.forEach(function (row, y) { row.forEach(function (v, x) { if (v) g.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale); }); });
  }

  var api = { matrix: matrix, draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.MGQR = api;
})(this);
