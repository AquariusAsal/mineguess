// Erzeugt assets/mcui/logo-mineguess.png: "MINEGUESS" im Stil des Original-Logos (assets/mcui/.../title/minecraft.png).
// M, I, N, E und das zweite E sind Ausschnitte des Original-Logos; G, U, S, S sind im selben Raster (Buchstaben-Einheit ~24 px, Front 9..129, Boden 130..165,
// schwarzer Rand) gezeichnet. GUESS wird anschliessend creepergruen eingefaerbt. Braucht Chrome/Chromium (Playwright, devDependency).
// Nutzung: node tools/gen-mc-logo.js
const fs = require('fs'), path = require('path');
const { chromium } = require('@playwright/test');
const SRC = path.join(__dirname, '..', 'assets', 'mcui', 'minecraft', 'textures', 'gui', 'title', 'minecraft.png');
const OUT = path.join(__dirname, '..', 'assets', 'mcui', 'logo-mineguess.png');
(async () => {
  let b; try { b = await chromium.launch({ channel: 'chrome' }); } catch (e) { b = await chromium.launch(); }
  const p = await b.newPage(); await p.setContent('<body></body>');
  const png = await p.evaluate(async (src) => {
    const im = new Image(); im.src = src; await im.decode();
    const H = 176, TOT = 1072, c = document.createElement('canvas'); c.width = TOT; c.height = H; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    // Trennlinien zwischen den Buchstaben (Mitte der schwarzen Baender), y=10 -> y=125: N|E (364 -> 352), E|C (472 -> 468)
    const lineNE = (y) => 352 + 0.104 * (125 - y), lineEC = (y) => 468 + 0.035 * (125 - y);
    function clipPoly(ctx, f0, f1) { ctx.beginPath(); ctx.moveTo(f0(0), 0); ctx.lineTo(f1(0), 0); ctx.lineTo(f1(176), 176); ctx.lineTo(f0(176), 176); ctx.closePath(); ctx.clip(); }
    // 1) MINE: alles links der E|C-Linie
    x.save(); clipPoly(x, () => -5, lineEC); x.drawImage(im, 0, 0); x.restore();
    // 2) GUESS auf eigener Flaeche
    const g = document.createElement('canvas'); g.width = TOT; g.height = H; const gx = g.getContext('2d');
    const K = 0.035; let pos = 470;   // Mitte des Bandes nach E
    const UNIT = 24;
    function face(gx, x0, rects) {
      const grad = gx.createLinearGradient(0, 9, 0, 129); grad.addColorStop(0, '#d2c9c4'); grad.addColorStop(1, '#a89f9b');
      const slab = gx.createLinearGradient(0, 130, 0, 165); slab.addColorStop(0, '#3e3a39'); slab.addColorStop(1, '#282625');
      const sk = (px, y) => x0 + px + K * (129 - y);
      const poly = (r, y0, y1) => { gx.beginPath(); gx.moveTo(sk(r[0], y0), y0); gx.lineTo(sk(r[2], y0), y0); gx.lineTo(sk(r[2], y1), y1); gx.lineTo(sk(r[0], y1), y1); gx.closePath(); };
      rects.forEach((r) => { poly(r, r[1], r[3]); gx.fillStyle = grad; gx.fill(); });
      rects.forEach((r) => { if (r[3] >= 129) { poly(r, 130, 165); gx.fillStyle = slab; gx.fill(); } });
      // Kanten: helle Oberkante, dunkle Unterkante je Balken
      rects.forEach((r) => { gx.fillStyle = '#ece6e3'; gx.fillRect(sk(r[0], r[1]) + 1, r[1], r[2] - r[0] - 2, 2); gx.fillStyle = 'rgba(70,62,58,.55)'; gx.fillRect(sk(r[0], r[3]) + 1, r[3] - 2, r[2] - r[0] - 2, 2); });
      rects.forEach((r) => { if (r[3] >= 129) { gx.fillStyle = '#d8d1cd'; gx.fillRect(sk(r[0], 129) + 1, 129, r[2] - r[0] - 2, 1); } });
    }
    function letter(gx, x0, W, rects) {
      gx.fillStyle = '#000'; gx.beginPath();
      const L = (y) => x0 - 6 + K * (129 - y), R = (y) => x0 + W + 6 + K * (129 - y);
      gx.moveTo(L(0), 0); gx.lineTo(R(0), 0); gx.lineTo(R(175), 175); gx.lineTo(L(175), 175); gx.closePath(); gx.fill();
      face(gx, x0, rects);
    }
    const W = 104, T = 24, R0 = [9, 31], R1 = [32, 54], R2 = [55, 78], R3 = [80, 103], R4 = [104, 129];
    const bar = (r, a, b2) => [a, r[0], b2, r[1] + 1], full = (r) => bar(r, 0, W), stemL = (r0, r1) => [0, r0[0], T, r1[1] + 1], stemR = (r0, r1) => [W - T, r0[0], W, r1[1] + 1];
    const S = [full(R0), stemL(R0, R2), full(R2), stemR(R2, R4), full(R4)];
    const U = [stemL(R0, R4), stemR(R0, R4), full(R4)];
    const G = [full(R0), stemL(R0, R4), full(R4), stemR(R2, R4), bar(R2, W / 2, W)];
    const order = ['G', 'U', 'E', 'S', 'S'], shapes = { G, U, S };
    order.forEach((ch) => {
      const x0 = pos + 6;
      if (ch === 'E') {
        gx.save(); clipPoly(gx, (y) => lineNE(y) + (x0 - 6 - 352) - 0.0, (y) => lineEC(y) + (x0 - 6 - 352)); gx.translate(x0 - 6 - 352, 0); gx.drawImage(im, 0, 0); gx.restore();
        pos += (468 - 352);
      } else { letter(gx, x0, W, shapes[ch]); pos += W + 12; }
    });
    // Creeper-Gruen: Helligkeit beibehalten, Farbe ersetzen
    const id = gx.getImageData(0, 0, TOT, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) continue; const lum = (d[i] + d[i + 1] + d[i + 2]) / 765; d[i] = Math.min(255, lum * 255 * 0.56); d[i + 1] = Math.min(255, lum * 255 * 1.06); d[i + 2] = Math.min(255, lum * 255 * 0.34); }
    gx.putImageData(id, 0, 0);
    x.drawImage(g, 0, 0);
    // auf den belegten Bereich zuschneiden
    const fd = x.getImageData(0, 0, TOT, H).data; let maxX = 0; for (let yy = 0; yy < H; yy++) for (let xx = TOT - 1; xx > maxX; xx--) if (fd[(yy * TOT + xx) * 4 + 3] > 0) { maxX = xx; break; }
    const o = document.createElement('canvas'); o.width = maxX + 1; o.height = H; o.getContext('2d').drawImage(c, 0, 0); return o.toDataURL('image/png');
  }, 'data:image/png;base64,' + fs.readFileSync(SRC).toString('base64'));
  fs.writeFileSync(OUT, Buffer.from(png.split(',')[1], 'base64')); console.log('geschrieben', OUT);
  await b.close();
})();
