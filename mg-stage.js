/* MineGuess Buehne: macht die Szene (Tisch, Figuren, Landschaft) zum Hintergrund der Spielseiten /play und /room.
   Sucht die freie Flaeche neben oder unter den Fragen und gibt sie der Kamera (mg-scene.js), damit Tisch und Figuren nie von der Oberflaeche verdeckt werden.
   Ohne ausreichende Grafik (MGWorld.usable) bleibt alles wie frueher: kleines Szenenfenster und unscharfes Panorama.
   API: MGStage.mount(host) -> true, wenn die Landschaft laeuft; MGStage.attach(scene); MGStage.detach() */
(function (global) {
  'use strict';
  var d = document, root = d.documentElement, host = null, sc = null, iv = 0, kind = '', on = false;
  var UI = '#game-wrapper main > *, #game-wrapper header, #mg-hl > *, #lobby-screen > *, #game-screen > *, #mg-fab-dock';
  function mount(h) {
    if (on) return true; var ok = !!(h && global.MGWorld && global.MGScene && root.classList.contains('mcg') && !root.classList.contains('mcg-view') && MGWorld.usable());
    root.classList.toggle('mcg-world', ok); if (!ok) return false;
    on = true; host = h; h.classList.add('world-scene'); d.body.insertBefore(h, d.body.firstChild); return true;
  }
  function boxes() { return [].map.call(d.querySelectorAll(UI), function (e) { return e === host || e.classList.contains('fpv-toast') ? null : e.getBoundingClientRect(); }).filter(function (r) { return r && r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight; }); }
  function free() {
    if (!sc || d.hidden || d.body.classList.contains('fpv-on')) return;
    var W = innerWidth, H = innerHeight, B = boxes(), l = W, r = 0, b = 0, asp = root.classList.contains('mcg-mp') ? 1.8 : 1.45; B.forEach(function (q) { l = Math.min(l, q.left); r = Math.max(r, q.right); b = Math.max(b, q.bottom); }); if (!B.length) { l = r = W / 2; b = H * 0.3; }
    var c = { right: { l: r + 14, r: W - 14, t: H * 0.34, b: H - 18 }, left: { l: 14, r: l - 14, t: H * 0.34, b: H - 18 }, bottom: { l: Math.max(10, W * 0.14), r: Math.min(W - 10, W * 0.86), t: b + 10, b: H - 12 } }, best = '', bs = 0;
    Object.keys(c).forEach(function (k) { var q = c[k], s = Math.min((q.r - q.l) / asp, q.b - q.t) * (k === kind ? 1.35 : 1) * (k === 'left' ? 0.9 : 1); if (s > bs) { bs = s; best = k; } });
    if (bs < 64) { best = ''; c[''] = { l: W * 0.1, r: W * 0.9, t: H * 0.68, b: H - 12 }; }   // kein Platz: hinter der Oberflaeche unten
    root.classList.toggle('mcg-noroom', !best);
    kind = best; var q = c[best], h = (q.r - q.l) / asp; if (q.b - q.t > h) q = { l: q.l, r: q.r, t: q.b - h, b: q.b };   // unten im Feld stehen, nicht schweben
    sc.setFree(q);
  }
  function sync() { if (!sc) return; var off = d.body.classList.contains('scene-off') && !d.body.classList.contains('fpv-on'); root.classList.toggle('mcg-world', !off); sc.setPaused(off); }
  function attach(s) { sc = s; clearInterval(iv); if (!on || !s) return; free(); sync(); iv = setInterval(function () { free(); sync(); }, 350); }
  addEventListener('resize', function () { setTimeout(free, 60); });
  // Tipp auf Sonne oder Mond (freie Stelle der Seite): Tag und Nacht
  d.addEventListener('click', function (e) { if (!on || !sc || e.target.closest && e.target.closest('button,a,input,select,textarea,label,[role=dialog],.fpv-map')) return; sc.tap(e.clientX, e.clientY); });
  global.MGStage = { mount: mount, attach: attach, detach: function () { clearInterval(iv); sc = null; }, get on() { return on; }, refresh: free };
})(window);
