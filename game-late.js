
// ── Solo-Reporter-Szene (dekorativ, aria-hidden): Spieler links, Reporter gegenüber, keine Glocke ──
(function () {
  var scene = null, repChar = null, WORLD = !!(window.MGStage && MGStage.mount(document.getElementById('solo-scene')));   // Landschaft als Hintergrund, in allen Modi
  window.__getSoloScene = function () { return scene; };
  if (window.MGFpv) MGFpv.init({ getScene: function () { return scene; }, id: 'player' });   // Ich-Ansicht (Taste V)
  function pickReporter() {
    var pc = (window.MGSkin && MGSkin.getCharacter()) || 'steve', hasSkin = !!(window.MGSkin && MGSkin.get());
    var c = Math.random() < 0.5 ? 'steve' : 'alex';
    if (!hasSkin && c === pc) c = c === 'steve' ? 'alex' : 'steve';
    return c;
  }
  function players() {
    return [
      { id: 'player', name: 'Du', skin: window.MGSkin ? MGSkin.get() : null, character: (window.MGSkin && MGSkin.getCharacter()) || 'steve' },
      { id: 'reporter', name: 'Reporter', character: repChar }
    ];
  }
  function ensure() {
    if (scene) return scene;
    var host = document.getElementById('solo-scene');
    if (!host || !window.MGScene) return null;
    repChar = pickReporter();
    try { scene = MGScene.create(host, { solo: true, world: WORLD }); if (window.MGStage) MGStage.attach(scene); scene.setPlayers(players()); } catch (e) { scene = null; }
    if (scene && window.MGEmote) MGEmote.init({ getScene: () => scene, selfId: () => 'player', solo: true });   // Emote-Rad (Taste B): nur die eigene Figur
    window.addEventListener('mg-skin-change', function () { if (scene) scene.setPlayers(players()); });
    return scene;
  }
  var _load = window.loadNextQuestion;
  window.loadNextQuestion = loadNextQuestion = function () {
    var r = _load.apply(this, arguments);
    var host0 = document.getElementById('solo-scene');
    if (!WORLD && typeof question !== 'undefined' && question && question.type === 'crafting') {
      // Crafting: keine Szene (kein Reporter, keine Figur, kein WebGL-Canvas); Platz gehoert dem Raster
      if (scene) { try { scene.destroy(); } catch (e) {} scene = null; if (host0) host0.innerHTML = ''; }
      if (host0) host0.style.display = 'none';
      return r;
    }
    if (host0) host0.style.display = '';
    try {
      var s = ensure();
      if (s && typeof question !== 'undefined' && question) { s.resetRound(); if (!WORLD) s.say('reporter', MGQ.q(question), 'ask'); }
    } catch (e) {}
    return r;
  };
  if (WORLD) { ensure(); window.MGSoloReact = function (ok) { try { if (ok === null) scene.resetRound(); else { scene.react('player', ok ? 'correct' : 'wrong'); scene.react('reporter', ok ? 'correct' : 'wrong'); } } catch (e) {} }; }   // auch fuer Hoeher/Tiefer
  var _add = window.addGuessRow;
  window.addGuessRow = addGuessRow = function (value, unit, fb) {
    var r = _add.apply(this, arguments);
    try {
      if (scene && fb) {
        var ok = !!fb.correct, txt = String(unit ? value + ' ' + unit : value);
        const tmo = /Zeit abgelaufen/.test(String(fb.text || ''));   // gleiche Reaktionen wie im Multiplayer: Sprechblase sofort, Pose nach 350 ms, Timeout-Pose
        if (!WORLD) scene.say('player', tmo ? '…' : txt, ok ? 'correct' : 'wrong');
        setTimeout(() => { try { scene.react('player', tmo ? 'timeout' : (ok ? 'correct' : 'wrong')); scene.react('reporter', ok ? 'correct' : 'wrong'); } catch (e) {} }, 350);
      }
    } catch (e) {}
    return r;
  };
})();
// Menü: Rang/Streak-Leiste und Texturbänder der Modus-Karten
(function () {
  (function () {
    var el = document.getElementById('menu-pano');
    function pano() { if (window.MGPanorama) MGPanorama.mount(el); }
    if (window.MGVideo) MGVideo.mount(el, { fallback: pano }); else pano();
  })();
  var ms = document.getElementById('mode-screen');
  function sync() { document.body.classList.toggle('menu-hidden', ms.classList.contains('hidden')); if (!ms.classList.contains('hidden') && window.MGHand) MGHand.hide(); }
  new MutationObserver(sync).observe(ms, { attributes: true, attributeFilter: ['class'] }); sync();
  var bands = ['block/grass_block_top', 'block/gold_block', 'block/oak_planks', 'block/redstone_block', 'block/stone_bricks', 'block/crafting_table_top'];
  document.querySelectorAll('#mode-screen .mode-card').forEach(function (c, i) {
    c.style.setProperty('--band', 'url(assets/mc/' + bands[i % bands.length] + '.png)');
  });
  window.renderMenuStatus = function () {
    var el = document.getElementById('menu-status');
    if (!el || typeof MGRanked === 'undefined' || typeof rankedEnsure !== 'function' || typeof rankIngots !== 'function') return;
    try {
      var info = MGRanked.rankInfo(rankedEnsure().mmr), st = getStats(), pct = info.next ? Math.round(info.progress * 100) : 100;
      el.innerHTML = '<span class="ms-rank">' + rankIngots(info, 22) + escHtml(info.label) + '</span>' +
        '<span class="ms-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></span>' +
        '<span class="ms-streak">' + info.mmr + ' MMR · Serie ' + (st.streak || 0) + '</span>';
    } catch (e) {}
  };
  setTimeout(window.renderMenuStatus, 600);
  document.addEventListener('mg:ranked', function () { setTimeout(window.renderMenuStatus, 50); });
})();
MGSkin.mountChip(document.getElementById('hdr-chip'), { className: 'compact', onClick: function () { MGSocial.open(); } });
if (window.MGSpotify) MGSpotify.mount(document.getElementById('spotify-slot'));
if (window.MGSettings) MGSettings.mount(document.getElementById('settings-slot'));
if (window.MGRanklist) MGRanklist.mount(document.getElementById('mini-rank'));
MGSkin.mountChip(document.getElementById('mode-profile'), { onClick: function () { MGSocial.open(); } });
/* Musik: nur noch ueber die Einstellungen (Kopfzeile: Flagge, Profil, Einstellungen) */
if (window.MGSettings) MGSettings.mount(document.getElementById('mode-profile'));
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var m = document.getElementById('lb-modal'); if (m && !m.classList.contains('hidden')) m.classList.add('hidden'); } });

(function(){
  var b = document.getElementById('scene-toggle'); if (!b) return;
  function t(s){ return (window.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function apply(off){ document.body.classList.toggle('scene-off', off); b.setAttribute('aria-pressed', off ? 'true' : 'false'); b.textContent = t(off ? 'Szene einblenden' : 'Szene ausblenden'); }
  var off = false; try { var _so = localStorage.getItem('mg_scene_off'); off = _so === null ? window.innerWidth <= 700 && !(window.MGStage && MGStage.on) : _so === '1'; } catch (e) {}   // am Handy standardmaessig ohne Szene (Frage nur einmal)
  apply(off);
  b.addEventListener('click', function(){ off = !off; try { localStorage.setItem('mg_scene_off', off ? '1' : '0'); } catch (e) {} apply(off); });
  window.addEventListener('mg-lang-change', function(){ apply(off); });
})();


// Heute: Serie und Countdown bis zur naechsten Tagesaufgabe an einem Ort
(function () {
  function T(s) { return (window.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function upd() {
    var e = document.getElementById('heute-info'); if (!e) return;
    var n = 0; try { n = getDailyStreak(); } catch (x) {}
    var now = new Date(), nx = new Date(now); nx.setHours(24, 0, 0, 0);
    var m = Math.max(1, Math.round((nx - now) / 60000)), hh = Math.floor(m / 60), mm = m % 60;
    e.textContent = T('Serie: {n} Tage').replace('{n}', n) + ' · ' + T('Neue Aufgaben in {t}').replace('{t}', hh + ' h ' + (mm < 10 ? '0' : '') + mm + ' min');
  }
  upd(); setInterval(upd, 60000);
  window.addEventListener('mg-lang-change', upd);
})();
