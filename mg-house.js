/* MineGuess Spielerhaus: kleines Diorama (5x5, 3 Ebenen) aus freigeschalteten Bloecken. Editor im Profil, Ansicht bei Freunden.
   Speichern ueber /api/profile/house (Server prueft Whitelist, Freischaltung, Groesse). Sichtbarkeit: Bereich "Haus" unter "Wer sieht was?". Kein Freitext. */
(function (global) {
  'use strict';
  var SIZE = 5, LAYERS = 3, BASE = 'assets/mc/';
  // Texturen je Block: [oben, seite] (Pfad ab assets/mc/, ohne .png); sprite = flach aufrecht statt Wuerfel
  var TEX = {
    oak_planks: ['block/oak_planks'], cobblestone: ['block/cobblestone'], stone: ['block/stone'], glass: ['block/glass'], dirt: ['block/dirt'],
    grass_block: ['block/grass_block_top', 'block/grass_block_side'], spruce_planks: ['block/spruce_planks'], birch_planks: ['block/birch_planks'],
    oak_log: ['block/oak_log_top', 'block/oak_log'], bricks: ['block/bricks'], white_wool: ['block/white_wool'], red_wool: ['block/red_wool'],
    blue_wool: ['block/blue_wool'], yellow_wool: ['block/yellow_wool'], crafting_table: ['block/crafting_table_top', 'block/crafting_table_side'],
    chest: ['block/oak_planks', 'block/barrel_side'], bookshelf: ['block/oak_planks', 'block/bookshelf'], glowstone: ['block/glowstone'],
    sand: ['block/sand'], snow_block: ['block/snow'],
    oak_door: ['item/oak_door', null, 1], torch: ['block/torch', null, 1], lantern: ['item/lantern', null, 1], flower_pot: ['item/flower_pot', null, 1]
  };
  var imgs = {}, redraw = [];
  function img(p) {
    if (!p) return null;
    if (imgs[p]) return imgs[p].ok ? imgs[p].i : null;
    var i = new Image(), o = imgs[p] = { i: i, ok: false };
    i.onload = function () { o.ok = true; redraw.slice().forEach(function (f) { try { f(); } catch (e) {} }); };
    i.src = BASE + p + '.png'; return null;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function empty() { var L = []; for (var y = 0; y < LAYERS; y++) { var g = []; for (var z = 0; z < SIZE; z++) g.push([null, null, null, null, null]); L.push(g); } return L; }
  function norm(h) { if (!h || !Array.isArray(h.layers)) return empty(); try { return JSON.parse(JSON.stringify(h.layers)); } catch (e) { return empty(); } }
  function rot(x, z, r) { return r === 0 ? [x, z] : r === 1 ? [SIZE - 1 - z, x] : r === 2 ? [SIZE - 1 - x, SIZE - 1 - z] : [z, SIZE - 1 - x]; }

  // Isometrische Darstellung (Canvas 2D, Pixel-Texturen); r = 0..3 Drehung
  function draw(canvas, layers, r) {
    var ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
    var s = W / 135, ox = W / 2, oy = H * 0.3, hy = 15 * s;
    var cells = [];
    for (var y = 0; y < LAYERS; y++) for (var z = 0; z < SIZE; z++) for (var x = 0; x < SIZE; x++) { var id = layers[y][z][x]; if (id) { var q = rot(x, z, r); cells.push({ id: id, y: y, x: q[0], z: q[1] }); } }
    cells.sort(function (a, b) { return a.y - b.y || (a.x + a.z) - (b.x + b.z) || a.x - b.x; });
    // Bodenplatte
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    var c0 = [ox, oy + (0 + 0) * 8 * s + 8 * s], pts = [[0, 0], [SIZE, 0], [SIZE, SIZE], [0, SIZE]].map(function (p) { return [ox + (p[0] - p[1]) * 16 * s * 0.5 * 1, oy + (p[0] + p[1]) * 8 * s * 0.5 + 16 * s]; });
    ctx.beginPath(); pts.forEach(function (p, i) { i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.fill();
    var ex = 8 * s, ey = 4 * s; // halbe Kantenvektoren (Zelle: 16s x 8s Raute)
    cells.forEach(function (c) {
      var t = TEX[c.id] || ['block/stone'], top = img(t[0]), side = img(t[1] || t[0]);
      var px = ox + (c.x - c.z) * ex, py = oy + (c.x + c.z) * ey + 16 * s - c.y * hy; // oberer Eckpunkt der Deckflaeche
      if (t[2]) { // Sprite
        if (top) { var sz = 14 * s; ctx.drawImage(top, px - sz / 2, py + ey - sz + 3 * s, sz, sz); }
        return;
      }
      var tr = c.id === 'glass' ? 0.8 : 1;
      ctx.globalAlpha = tr;
      if (top) { // Deckflaeche: u laengs +x, v laengs +z
        ctx.setTransform(ex / 8, ey / 8, -ex / 8, ey / 8, px, py - hy + 0); ctx.drawImage(top, 0, 0, 16, 16, 0, 0, 8, 8); ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (c.id === 'grass_block') { ctx.fillStyle = 'rgba(96,176,54,.62)'; ctx.beginPath(); ctx.moveTo(px, py - hy); ctx.lineTo(px + ex, py - hy + ey); ctx.lineTo(px, py - hy + 2 * ey); ctx.lineTo(px - ex, py - hy + ey); ctx.fill(); }
      }
      if (side) {
        // +z-Flaeche (links sichtbar): Kante entlang +x
        ctx.setTransform(ex / 8, ey / 8, 0, hy / 8, px - ex, py - hy + ey); ctx.drawImage(side, 0, 0, 16, 16, 0, 0, 8, 8);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.moveTo(px - ex, py - hy + ey); ctx.lineTo(px, py - hy + 2 * ey); ctx.lineTo(px, py + 2 * ey); ctx.lineTo(px - ex, py + ey); ctx.fill();
        // +x-Flaeche (rechts sichtbar): Kante entlang +z
        ctx.setTransform(-ex / 8, ey / 8, 0, hy / 8, px + ex, py - hy + ey); ctx.drawImage(side, 0, 0, 16, 16, 0, 0, 8, 8);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.moveTo(px + ex, py - hy + ey); ctx.lineTo(px, py - hy + 2 * ey); ctx.lineTo(px, py + 2 * ey); ctx.lineTo(px + ex, py + ey); ctx.fill();
      }
      if (!top && !side) { ctx.fillStyle = '#888'; ctx.fillRect(px - ex, py - hy + ey, 2 * ex, hy); }
      ctx.globalAlpha = 1;
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Drehbare Vorschau (Mausziehen / Wischen / Knoepfe)
  function preview(box, getLayers) {
    var cv = document.createElement('canvas'); cv.width = 400; cv.height = 300; cv.className = 'hs-cv'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Spielerhaus, drehbar');
    cv.style.cssText = 'width:100%;max-width:400px;aspect-ratio:4/3;touch-action:pan-y;cursor:grab;image-rendering:pixelated;background:rgba(127,127,127,.12);border-radius:10px';
    var r = 0, sx = null;
    function paint() { draw(cv, getLayers(), r); }
    function turn(d) { r = (r + d + 4) % 4; paint(); }
    cv.addEventListener('pointerdown', function (e) { sx = e.clientX; });
    cv.addEventListener('pointerup', function (e) { if (sx != null && Math.abs(e.clientX - sx) > 24) turn(e.clientX < sx ? 1 : -1); sx = null; });
    cv.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') turn(-1); if (e.key === 'ArrowRight') turn(1); });
    cv.tabIndex = 0;
    redraw.push(function () { if (cv.isConnected) paint(); });
    box.appendChild(cv); paint();
    return { paint: paint, turn: turn };
  }

  function view(host, house) {
    var layers = norm(house); host.innerHTML = '<h3 class="sc-h">Haus</h3>';
    var wrap = document.createElement('div'); host.appendChild(wrap);
    var pv = preview(wrap, function () { return layers; });
    var b = document.createElement('div'); b.className = 'sc-btns'; b.innerHTML = '<button type="button" class="btn btn-ghost" data-d="-1" aria-label="Nach links drehen">&#8630;</button><button type="button" class="btn btn-ghost" data-d="1" aria-label="Nach rechts drehen">&#8631;</button>';
    b.addEventListener('click', function (e) { var d = e.target.closest('[data-d]'); if (d) pv.turn(+d.getAttribute('data-d')); });
    host.appendChild(b);
  }

  function editor(host, c) {
    c.api('profile/house').then(function (r) {
      if (!r.ok) return;
      var layers = norm(r.j.house), cat = r.j.blocks || [], sel = null, ly = 0, hist = [], dirty = false, down = false;
      host.innerHTML = '<h3 class="sc-h">Mein Haus</h3><p class="sc-note">Baue ein kleines Haus (5 x 5, 3 Ebenen) aus deinen freigeschalteten Blöcken. Wer es sieht, stellst du unter „Wer sieht was?“ ein (Standard: nur du).</p>' +
        '<div class="hs-pv"></div><div class="sc-btns"><button type="button" class="btn btn-ghost" data-d="-1" aria-label="Nach links drehen">&#8630;</button><button type="button" class="btn btn-ghost" data-d="1" aria-label="Nach rechts drehen">&#8631;</button></div>' +
        '<div class="hs-pal" role="group" aria-label="Blöcke" style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0"></div>' +
        '<div class="hs-tabs sc-btns" role="tablist" aria-label="Ebene"></div><div class="hs-grid" style="display:grid;grid-template-columns:repeat(5,44px);gap:3px;margin:8px 0;touch-action:none;user-select:none"></div>' +
        '<div class="sc-btns"><button type="button" class="btn btn-ghost" id="hs-undo">Rückgängig</button><button type="button" class="btn btn-ghost" id="hs-clear">Leeren</button><button type="button" class="btn btn-primary" id="hs-save">Speichern</button><button type="button" class="btn btn-ghost" id="hs-del">Haus löschen</button></div><div class="sc-note" id="hs-msg" role="status"></div>';
      var pv = preview(host.querySelector('.hs-pv'), function () { return layers; });
      host.querySelector('.sc-btns').addEventListener('click', function (e) { var d = e.target.closest('[data-d]'); if (d) pv.turn(+d.getAttribute('data-d')); });
      var pal = host.querySelector('.hs-pal'), grid = host.querySelector('.hs-grid'), tabs = host.querySelector('.hs-tabs'), msg = host.querySelector('#hs-msg');
      function say(t, bad) { msg.textContent = t || ''; msg.style.color = bad ? '#c0392b' : ''; }
      function thumb(id) { var t = TEX[id] || ['block/stone']; return BASE + (t[2] ? t[0] : (t[1] && t[1].indexOf('side') > 0 && id !== 'grass_block' ? t[1] : t[0])) + '.png'; }
      function cellHtml(id) { return id ? '<img alt="" src="' + esc(thumb(id)) + '" style="width:30px;height:30px;image-rendering:pixelated">' : ''; }
      function name(b) { var n = b.de || b.id; return global.MGI18n && MGI18n.t ? MGI18n.t(n) : n; }
      function renderPal() {
        pal.innerHTML = '<button type="button" class="btn btn-ghost" data-id="" aria-pressed="' + (sel === null) + '" title="Radierer" style="min-width:44px;min-height:44px' + (sel === null ? ';outline:2px solid #6c3' : '') + '">&#10005;</button>' + cat.map(function (b) {
          return '<button type="button" class="btn btn-ghost" data-id="' + esc(b.id) + '"' + (b.unlocked ? '' : ' disabled') + ' aria-pressed="' + (sel === b.id) + '" title="' + esc(name(b) + (b.unlocked ? '' : ' (gesperrt)')) + '" style="min-width:44px;min-height:44px;padding:4px' + (sel === b.id ? ';outline:2px solid #6c3' : '') + (b.unlocked ? '' : ';opacity:.4') + '">' + cellHtml(b.id) + '</button>';
        }).join('');
      }
      function renderTabs() { tabs.innerHTML = [0, 1, 2].map(function (i) { return '<button type="button" role="tab" class="btn ' + (i === ly ? 'btn-primary' : 'btn-ghost') + '" data-l="' + i + '" aria-selected="' + (i === ly) + '">Ebene ' + (i + 1) + '</button>'; }).join(''); }
      function renderGrid() {
        var h = ''; for (var z = 0; z < SIZE; z++) for (var x = 0; x < SIZE; x++) h += '<button type="button" class="btn btn-ghost" data-x="' + x + '" data-z="' + z + '" aria-label="Zelle ' + (x + 1) + '/' + (z + 1) + '" style="width:44px;height:44px;padding:0;display:flex;align-items:center;justify-content:center">' + cellHtml(layers[ly][z][x]) + '</button>';
        grid.innerHTML = h;
      }
      function snap() { hist.push(JSON.stringify(layers)); if (hist.length > 40) hist.shift(); }
      function paintCell(btn, first) {
        if (!btn || btn.getAttribute('data-x') == null) return;
        var x = +btn.getAttribute('data-x'), z = +btn.getAttribute('data-z');
        if (layers[ly][z][x] === sel) return;
        if (first) snap(); layers[ly][z][x] = sel; btn.innerHTML = cellHtml(sel); dirty = true; pv.paint();
      }
      pal.addEventListener('click', function (e) { var b = e.target.closest('[data-id]'); if (!b || b.disabled) return; sel = b.getAttribute('data-id') || null; renderPal(); });
      tabs.addEventListener('click', function (e) { var b = e.target.closest('[data-l]'); if (!b) return; ly = +b.getAttribute('data-l'); renderTabs(); renderGrid(); });
      grid.addEventListener('pointerdown', function (e) { var b = e.target.closest('button'); if (!b) return; e.preventDefault(); down = true; paintCell(b, true); });
      grid.addEventListener('pointermove', function (e) { if (!down) return; var el = document.elementFromPoint(e.clientX, e.clientY); if (el) paintCell(el.closest('button'), false); });
      global.addEventListener('pointerup', function () { down = false; });
      grid.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { var b = e.target.closest('button'); if (b) { e.preventDefault(); paintCell(b, true); } } });
      host.querySelector('#hs-undo').addEventListener('click', function () { if (!hist.length) return; layers = JSON.parse(hist.pop()); renderGrid(); pv.paint(); dirty = true; });
      host.querySelector('#hs-clear').addEventListener('click', function () { snap(); layers = empty(); renderGrid(); pv.paint(); dirty = true; });
      host.querySelector('#hs-save').addEventListener('click', function () {
        c.api('profile/house', { house: { v: 1, layers: layers } }).then(function (r) { if (r.ok) { dirty = false; say('Haus gespeichert.'); } else say('Speichern nicht möglich.', true); });
      });
      host.querySelector('#hs-del').addEventListener('click', function () {
        if (!confirm(((window.MGI18n && MGI18n.t) ? MGI18n.t('Dein Haus endgültig löschen?') : 'Dein Haus endgültig löschen?'))) return;
        c.api('profile/house', { house: null }).then(function (r) { if (r.ok) { layers = empty(); hist = []; renderGrid(); pv.paint(); say('Haus gelöscht.'); } else say('Löschen nicht möglich.', true); });
      });
      renderPal(); renderTabs(); renderGrid();
    });
  }

  if (global.MGSocial) {
    MGSocial.onProfile(function (p, c) {
      if (p.querySelector('.hs-host')) return;
      var host = document.createElement('div'); host.className = 'sc-ext hs-host';
      p.insertBefore(host, p.querySelector('.sc-code') || null); editor(host, c);
    });
    MGSocial.onFriendView(function (body, pid, prof, c) {
      c.api('profile/house?pid=' + encodeURIComponent(pid)).then(function (r) {
        if (!r.ok || !r.j.house) return;
        var host = document.createElement('div'); host.className = 'sc-ext hs-host'; body.appendChild(host); view(host, r.j.house);
      });
    });
  }
  // Fuer die Szene: Canvas mit der isometrischen Ansicht (wird bei nachladenden Texturen neu gezeichnet, dann onUpdate)
  function canvasFor(house, onUpdate) {
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; var L = norm(house);
    function paint() { draw(cv, L, 0); }
    paint(); redraw.push(function () { paint(); if (onUpdate) onUpdate(cv); });
    return cv;
  }
  function loadOwn(cb) {   // eigenes Haus ueber GET /api/profile/house (ohne Anmeldung/ohne Haus: still nichts)
    try {
      var pt = localStorage.getItem('mg_pt'); if (!pt) return;
      fetch('api/profile/house', { headers: { Authorization: 'Bearer ' + pt } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.ok && j.house) cb(j.house); }).catch(function () {});
    } catch (e) {}
  }
  global.MGHouse = { draw: draw, view: view, TEX: TEX, canvasFor: canvasFor, loadOwn: loadOwn };
})(window);
