// Erzeugt fonts/mc-font.ttf aus der Minecraft-Schrift-Bitmap (assets/mcui/minecraft/textures/font/ascii.png, Zellen 8x8, ASCII 0x20-0x7E).
// Jedes gesetzte Pixel wird ein Rechteck; 1 Pixel = 125 Einheiten, em = 1000 (= 8 px). Breite je Zeichen = rechteste Spalte + 1, plus 1 Pixel Abstand (wie im Spiel).
// Nutzung: node tools/gen-mc-font.js
const fs = require('fs'), zlib = require('zlib'), path = require('path');
function png(buf) {
  let p = 8, w, h, bd, ct, plte, trns; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), t = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len); p += 12 + len;
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; } else if (t === 'PLTE') plte = d; else if (t === 'tRNS') trns = d; else if (t === 'IDAT') idat.push(d); }
  const raw = zlib.inflateSync(Buffer.concat(idat)); const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ct], bpp = Math.max(1, ch * bd / 8), stride = Math.ceil(w * ch * bd / 8);
  const out = Buffer.alloc(stride * h); let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = out.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) { const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      cur[i] = v & 255; } prev = cur; }
  const on = (x, y) => { const row = out.subarray(y * stride, (y + 1) * stride);
    if (ct === 3) { const idx = bd === 8 ? row[x] : (row[(x * bd) >> 3] >> (8 - bd - ((x * bd) & 7))) & ((1 << bd) - 1); const a = trns && idx < trns.length ? trns[idx] : 255; const lum = plte[idx * 3] + plte[idx * 3 + 1] + plte[idx * 3 + 2]; return a > 127 && lum > 0; }
    if (ct === 6) return row[x * 4 + 3] > 127; if (ct === 4) return row[x * 2 + 1] > 127; return row[x] > 127; };
  return { w, h, on };
}
const FD = path.join(__dirname, '..', 'assets', 'mcui', 'minecraft');
const PX = 125, glyphs = [{ name: '.notdef', adv: 5 * PX, rects: [] }], codes = [];
// Alle drei Bitmap-Quellen der Minecraft-Schrift (ascii, accented, nonlatin_european) laut font/include/default.json; spaetere Quellen ergaenzen nur fehlende Zeichen
const provs = JSON.parse(fs.readFileSync(path.join(FD, 'font', 'include', 'default.json'), 'utf8')).providers.filter((p) => p.type === 'bitmap').sort((a, b) => /ascii/.test(b.file) - /ascii/.test(a.file));
const map = new Map();
for (const pr of provs) {
  const f = path.join(FD, 'textures', pr.file.replace('minecraft:', '')); if (!fs.existsSync(f)) { console.log('fehlt', pr.file); continue; }
  const img = png(fs.readFileSync(f)), cw = img.w / [...pr.chars[0]].length, chh = img.h / pr.chars.length;
  pr.chars.forEach((line, ry) => [...line].forEach((chr, rx) => {
    const code = chr.codePointAt(0); if (code < 0x20 || map.has(code) || !(code < 0x180 || (code >= 0x2010 && code < 0x2070) || code === 0x20AC || code === 0x2122 || (code >= 0x2190 && code < 0x2194) || code === 0x2212 || code === 0x2260 || code === 0x221E || code === 0x2605 || code === 0x2665 || code === 0x2714 || code === 0x274C)) return;   // Latein (EN/DE/TR), Satzzeichen, Pfeile, Symbole
    const cx = rx * cw, cy = ry * chh; let maxc = -1; const rects = [];
    for (let r = 0; r < chh; r++) { let c = 0; while (c < cw) { if (img.on(cx + c, cy + r)) { let e = c; while (e + 1 < cw && img.on(cx + e + 1, cy + r)) e++; rects.push([c, r, e + 1, r + 1]); maxc = Math.max(maxc, e); c = e + 1; } else c++; } }
    if (maxc < 0 && code !== 0x20) return;
    const merged = []; rects.forEach((q) => { const m = merged.find((o) => o[0] === q[0] && o[2] === q[2] && o[3] === q[1]); if (m) m[3] = q[3]; else merged.push(q.slice()); });
    const dy = pr.ascent - 7; merged.forEach((q) => { q[1] -= dy; q[3] -= dy; });
    map.set(code, { name: 'u' + code.toString(16), adv: code === 0x20 ? 4 * PX : (maxc + 2) * PX, rects: merged });
  }));
}
if (!map.has(0xA0)) map.set(0xA0, { name: 'ua0', adv: 4 * PX, rects: [] });
if (!map.has(0x20)) map.set(0x20, { name: 'u20', adv: 4 * PX, rects: [] });
[...map.keys()].sort((a, b) => a - b).forEach((c) => { codes.push(c); glyphs.push(map.get(c)); });
// .notdef: kleines Rechteck
glyphs[0].rects = [[0, 1, 4, 7]];
function glyf(g) {
  if (!g.rects.length) return Buffer.alloc(0);
  const pts = [], ends = []; let xmin = 1e9, ymin = 1e9, xmax = -1e9, ymax = -1e9;
  g.rects.forEach((q) => { const x0 = q[0] * PX, x1 = q[2] * PX, yT = (7 - q[1]) * PX, yB = (7 - q[3]) * PX; const P = [[x0, yB], [x0, yT], [x1, yT], [x1, yB]]; P.forEach((p) => { pts.push(p); xmin = Math.min(xmin, p[0]); xmax = Math.max(xmax, p[0]); ymin = Math.min(ymin, p[1]); ymax = Math.max(ymax, p[1]); }); ends.push(pts.length - 1); });
  const b = []; const w16 = (v) => { const t = Buffer.alloc(2); t.writeInt16BE(v); b.push(t); }, u16 = (v) => { const t = Buffer.alloc(2); t.writeUInt16BE(v); b.push(t); };
  w16(ends.length); w16(xmin); w16(ymin); w16(xmax); w16(ymax); ends.forEach(u16); u16(0);
  b.push(Buffer.alloc(pts.length, 1));   // Flags: alle on-curve, volle Koordinaten (int16)
  let px = 0; pts.forEach((p) => { w16(p[0] - px); px = p[0]; }); let py = 0; pts.forEach((p) => { w16(p[1] - py); py = p[1]; });
  let r = Buffer.concat(b); if (r.length % 4) r = Buffer.concat([r, Buffer.alloc(4 - r.length % 4)]); return r;
}
const gb = glyphs.map(glyf); const loca = Buffer.alloc((glyphs.length + 1) * 4); let off = 0; gb.forEach((g, i) => { loca.writeUInt32BE(off, i * 4); off += g.length; }); loca.writeUInt32BE(off, glyphs.length * 4);
const glyfT = Buffer.concat(gb);
const hmtx = Buffer.alloc(glyphs.length * 4); glyphs.forEach((g, i) => { hmtx.writeUInt16BE(g.adv, i * 4); hmtx.writeInt16BE(0, i * 4 + 2); });
// cmap format 4 (jedes Zeichen ein eigenes Segment)
const segs = codes.map((c, i) => ({ s: c, e: c, d: (i + 1) - c })); segs.push({ s: 0xFFFF, e: 0xFFFF, d: 1 });
const sc = segs.length, cm = Buffer.alloc(16 + sc * 8); cm.writeUInt16BE(4, 0); cm.writeUInt16BE(cm.length, 2); cm.writeUInt16BE(0, 4); cm.writeUInt16BE(sc * 2, 6);
{ const sr = 2 ** Math.floor(Math.log2(sc)); cm.writeUInt16BE(sr * 2, 8); cm.writeUInt16BE(Math.log2(sr), 10); cm.writeUInt16BE(sc * 2 - sr * 2, 12); }
let o = 14; segs.forEach((s) => { cm.writeUInt16BE(s.e, o); o += 2; }); cm.writeUInt16BE(0, o); o += 2; segs.forEach((s) => { cm.writeUInt16BE(s.s, o); o += 2; }); segs.forEach((s) => { cm.writeInt16BE(((s.d % 65536) + 65536) % 65536 > 32767 ? ((s.d % 65536) + 65536) % 65536 - 65536 : ((s.d % 65536) + 65536) % 65536, o); o += 2; }); segs.forEach(() => { cm.writeUInt16BE(0, o); o += 2; });
const cmapT = Buffer.concat([Buffer.from([0, 0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 12]), cm]);
const head = Buffer.alloc(54); head.writeUInt32BE(0x00010000, 0); head.writeUInt32BE(0x00010000, 4); head.writeUInt32BE(0x5F0F3CF5, 12); head.writeUInt16BE(0x0003, 16); head.writeUInt16BE(1000, 18);
head.writeInt16BE(0, 36); head.writeInt16BE(-PX, 38); head.writeInt16BE(8 * PX, 40); head.writeInt16BE(7 * PX, 42); head.writeUInt16BE(8, 44); head.writeUInt16BE(2, 46); head.writeInt16BE(0, 48); head.writeInt16BE(1, 50);
const hhea = Buffer.alloc(36); hhea.writeUInt32BE(0x00010000, 0); hhea.writeInt16BE(7 * PX, 4); hhea.writeInt16BE(-PX, 6); hhea.writeInt16BE(0, 8); hhea.writeUInt16BE(8 * PX, 10); hhea.writeUInt16BE(glyphs.length, 34);
const maxp = Buffer.alloc(32); maxp.writeUInt32BE(0x00010000, 0); maxp.writeUInt16BE(glyphs.length, 4); maxp.writeUInt16BE(400, 6); maxp.writeUInt16BE(100, 8); maxp.writeUInt16BE(0, 10);
const os2 = Buffer.alloc(78); os2.writeUInt16BE(1, 0); os2.writeInt16BE(500, 2); os2.writeUInt16BE(400, 4); os2.writeUInt16BE(5, 6); os2.writeInt16BE(7 * PX, 68); os2.writeInt16BE(-PX, 70); os2.writeUInt16BE(0x20, 64); os2.writeUInt16BE(0xFFFD, 66); os2.writeUInt16BE(7 * PX, 74); os2.writeUInt16BE(PX, 76); os2.writeUInt16BE(0x40, 62);
const nm = (id, s) => { const u = Buffer.from(s, 'utf16le').swap16(); return { id, u }; };
const names = [nm(1, 'MineGuess MC'), nm(2, 'Regular'), nm(3, 'MineGuess MC'), nm(4, 'MineGuess MC'), nm(6, 'MineGuessMC')];
let strOff = 0; const recs = Buffer.alloc(names.length * 12); names.forEach((n, i) => { recs.writeUInt16BE(3, i * 12); recs.writeUInt16BE(1, i * 12 + 2); recs.writeUInt16BE(0x409, i * 12 + 4); recs.writeUInt16BE(n.id, i * 12 + 6); recs.writeUInt16BE(n.u.length, i * 12 + 8); recs.writeUInt16BE(strOff, i * 12 + 10); strOff += n.u.length; });
const nh = Buffer.alloc(6); nh.writeUInt16BE(0, 0); nh.writeUInt16BE(names.length, 2); nh.writeUInt16BE(6 + recs.length, 4);
const nameT = Buffer.concat([nh, recs, ...names.map((n) => n.u)]);
const post = Buffer.alloc(32); post.writeUInt32BE(0x00030000, 0);
const T = { 'OS/2': os2, cmap: cmapT, glyf: glyfT, head, hhea, hmtx, loca, maxp, name: nameT, post };
const tags = Object.keys(T).sort(); const n = tags.length; const dir = Buffer.alloc(12 + n * 16);
dir.writeUInt32BE(0x00010000, 0); dir.writeUInt16BE(n, 4); { const sr = 2 ** Math.floor(Math.log2(n)); dir.writeUInt16BE(sr * 16, 6); dir.writeUInt16BE(Math.log2(sr), 8); dir.writeUInt16BE(n * 16 - sr * 16, 10); }
const cs = (b) => { let s = 0; const p = Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]); for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
let pos = dir.length; const body = []; tags.forEach((t, i) => { const b = T[t]; const pad = Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]); dir.write(t.padEnd(4, ' '), 12 + i * 16, 'ascii'); dir.writeUInt32BE(cs(b), 16 + i * 16); dir.writeUInt32BE(pos, 20 + i * 16); dir.writeUInt32BE(b.length, 24 + i * 16); pos += pad.length; body.push(pad); });
let font = Buffer.concat([dir, ...body]);
const hi = tags.indexOf('head'); const hoff = dir.readUInt32BE(20 + hi * 16); font.writeUInt32BE(0, hoff + 8); font.writeUInt32BE((0xB1B0AFBA - cs(font)) >>> 0, hoff + 8);
fs.writeFileSync(path.join(__dirname, '..', 'fonts', 'mc-font.ttf'), font); console.log('fonts/mc-font.ttf', font.length, 'Bytes,', glyphs.length, 'Glyphen');
