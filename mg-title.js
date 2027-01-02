/* MineGuess Titelbildschirm + Singleplayer (Etappe 1 der Minecraft-Oberflaeche). Nur Englisch; Texte laufen ueber T() fuer die spaetere Uebersetzung. */
(function () {
  'use strict';
  var T = function (s) { return s; };
  var TX = 'assets/mcui/minecraft/textures/gui/';
  var $ = function (id) { return document.getElementById(id); };
  try { document.documentElement.setAttribute('lang', 'en'); } catch (e) {}
  var ui = $('mcui'), cur = 'title';
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ── Panorama (Original-Bilder panorama_0..5, langsame Drehung) ──
  (function pano() {
    var bg = $('mc-bg'), box = el('div', 'pv'), cube = el('div', 'cube');
    var F = 1024, T3 = ['translateZ(' + (-F / 2) + 'px)', 'rotateY(-90deg) translateZ(' + (-F / 2) + 'px)', 'rotateY(180deg) translateZ(' + (-F / 2) + 'px)', 'rotateY(90deg) translateZ(' + (-F / 2) + 'px)', 'rotateX(-90deg) translateZ(' + (-F / 2) + 'px)', 'rotateX(90deg) translateZ(' + (-F / 2) + 'px)'];   // 4 = Himmel (oben), 5 = Boden (unten)
    for (var i = 0; i < 6; i++) { var f = el('div', 'face'); f.style.backgroundImage = 'url(assets/mcui/minecraft/textures/gui/title/background/panorama_' + i + '.png)'; f.style.transform = T3[i]; cube.appendChild(f); }
    box.appendChild(cube); bg.appendChild(box);
    function fit() { var s = Math.max(innerWidth, innerHeight * 1.4); box.style.setProperty('--P', Math.round(innerHeight * 0.55) + 'px'); cube.style.setProperty('--F', F + 'px'); }
    fit(); addEventListener('resize', fit);
  })();

  // ── Titelbildschirm ──
  var legal = [
    'Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.',
    'Minecraft textures and names \u00a9 Mojang Studios / Microsoft.',
    'Questions and facts are based on content from the Minecraft Wiki (de.minecraft.wiki), licence CC BY-NC-SA 3.0, paraphrased.',
    '\u00a9 2026\u20132027 Cuma Asal (Aquarius Asal). All rights reserved.'
  ];
  // Gelber Spruch: beim ersten Besuch (und ohne 3D-Wiese) immer der feste Satz, danach wechselnd mit Hinweisen auf die anklickbare Wiese
  var SPLASH = 'A fan made Minecraft Quiz';
  function splash() {
    try { if (localStorage.getItem('mg_meadow_ok') !== '1') return SPLASH; } catch (e) { return SPLASH; }
    var tap = window.matchMedia && matchMedia('(pointer: coarse)').matches, a = [SPLASH, 'Pet the dog!', tap ? 'Tap the sun!' : 'Click the sun!', 'Shake the trees!', 'Who is watching you?'];
    return a[Math.floor(Math.random() * a.length)];
  }
  var ed = 'How well do you know Minecraft?'.split(' ').map(function (w, i) { return '<span class="g' + (i % 2 ? 2 : 1) + '">' + esc(w) + '</span>'; }).join(' ');
  var title = $('scr-title');
  title.innerHTML =
    '<div class="mc-logo"><img src="assets/mcui/logo-mineguess.png" alt="MineGuess" width="1055" height="176"><div class="mc-edition" aria-hidden="true">' + ed + '</div><div class="mc-splash" aria-hidden="true">' + splash() + '</div></div>' +
    '<div class="mc-menu" data-col role="group" aria-label="Main menu">' +
      '<button class="mc-btn" id="b-sp"><span>Singleplayer</span></button>' +
      '<button class="mc-btn" id="b-mp"><span>Multiplayer</span></button>' +
      '<button class="mc-btn" id="b-cl"><span>Changelogs</span></button>' +
      '<div class="ir" role="group" aria-label="Information">' +
        '<button class="mc-btn icon" id="b-imp" data-tip="Imprint" aria-label="Imprint"><img src="assets/mc/item/book.png" alt=""></button>' +
        '<button class="mc-btn icon" id="b-pri" data-tip="Privacy" aria-label="Privacy"><img src="assets/mc/item/name_tag.png" alt=""></button>' +
        '<button class="mc-btn icon" id="b-acc" data-tip="Accessibility" aria-label="Accessibility"><img class="i15" src="' + TX + 'sprites/icon/accessibility.png" alt=""></button>' +
        '<button class="mc-btn icon" id="b-lng" data-tip="Language" aria-label="Language"><img class="i15" src="' + TX + 'sprites/icon/language.png" alt=""></button>' +
      '</div>' +
      '<div class="br"><button class="mc-btn" id="b-set"><span>Settings\u2026</span></button><button class="mc-btn" id="b-how"><span>How to Play</span></button></div>' +
    '</div>' +
    '<div class="mc-acc"><div class="skin mg-preview" id="mc-skin" aria-label="Your Minecraft skin"></div><button class="mc-btn" id="b-me"><span>My Account</span></button></div>' +
    '<div class="mc-legal" id="mc-legal"><div class="mc-ver">MineGuess 27.1 (fan project)</div><div class="mc-copy">' + legal.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join(' ') + '</div></div>';

  // Skin-Vorschau (3D), transparent
  function skin() {
    var h = $('mc-skin'); if (!h || !window.MGScene || !window.MGSkin) return;
    try { var ch = MGSkin.getCharacter && MGSkin.getCharacter(); window.__mcSkin = MGScene.createPreview(h, { skin: MGSkin.get(), character: ch || 'steve' }); } catch (e) {}
  }
  function layout() {
    var cs = getComputedStyle(ui), s = parseFloat(cs.getPropertyValue('--gs')) || 2, H = parseFloat(cs.getPropertyValue('--H')) || 270;
    var lg = $('mc-legal'); if (lg) lg.classList.remove('tight'); var lh = lg ? Math.ceil(lg.getBoundingClientRect().height / s) : 40;
    var nar = ui.classList.contains('compact'), bh = parseFloat(cs.getPropertyValue('--bh')) || 20, menuH = 5 * (bh + 4) + (nar ? bh + 4 : 0), mtop = Math.max(nar ? 92 : 86, Math.min(H / 4 + 48, H - lh - menuH - 6));
    if (lg && nar && mtop + menuH > H - lh) { lg.classList.add('tight'); lh = Math.ceil(lg.getBoundingClientRect().height / s); mtop = Math.max(92, Math.min(H / 4 + 48, H - lh - menuH - 6)); }   // kleines Handy: Rechtstext kleiner, damit er keinen Knopf verdeckt
    title.style.setProperty('--mtop', mtop); title.style.setProperty('--legal', lh);
  }
  MCUI.onScale(function () { requestAnimationFrame(layout); });

  var go = function (n) { return function () { show(n); }; };
  $('b-sp').onclick = go('sp'); $('b-mp').onclick = go('mp'); $('b-cl').onclick = go('cl');
  $('b-imp').onclick = go('imp'); $('b-pri').onclick = go('pri'); $('b-acc').onclick = go('acc'); $('b-lng').onclick = go('lng');
  $('b-set').onclick = go('set'); $('b-how').onclick = go('how'); $('b-me').onclick = go('me');

  // ── Singleplayer (wie "Select World") ──
  var MODES = MCUI.MODES = [
    { sec: 'Practice' },
    { id: 'endless', n: 'Endless', ic: 'assets/mc/block/grass_block_side.png', d: 'Questions without end. Pick your topics and keep learning.' },
    { id: 'blitz', n: 'Blitz', ic: 'assets/mc/item/firework_rocket.png', d: '60 seconds, as many questions as you can. Speed earns bonus points.' },
    { id: 'crafting', n: 'Crafting', ic: 'assets/mc/block/crafting_table_front.png', d: 'Guess what the grid makes, or build the recipe yourself.' },
    { id: 'hl', n: 'Higher or Lower', ic: 'assets/mc/gui/heart_full.png', d: 'Is the second value higher or lower? You have three hearts.' },
    { id: 'tf', n: 'True or Myth', ic: 'assets/mc/item/emerald.png', d: 'Fact or myth? Every answer comes with a short explanation.' },
    { id: 'hardcore', n: 'Hardcore', ic: 'assets/mc/gui/heart_hardcore_full.png', d: 'One life and rising difficulty. The first mistake ends the run.' },
    { sec: 'Today' },
    { id: 'daily', n: 'Daily Challenge', ic: 'assets/mc/item/clock_00.png', d: 'Five questions a day, the same for everyone. Build up your streak.' },
    { id: 'riddle', n: 'Daily Crafting Riddle', ic: 'assets/mc/item/book.png', d: 'One recipe per day: four answers, three attempts.' },
    { sec: 'Versus' },
    { id: 'competition', n: 'Ranked', ic: 'assets/mc/item/golden_sword.png', d: '10 questions to climb the ladder from Copper to Netherite.' },
    { id: 'challenge', n: 'Challenge Link', ic: 'assets/mc/item/spyglass.png', d: '10 questions, the same for everyone with your link.' }
  ];
  var sp = $('scr-sp'), selIdx = -1, shown = [];
  sp.innerHTML =
    '<div class="mc-head"><h1 id="sp-title">Select Game Mode</h1><input class="mc-field" id="sp-q" type="text" placeholder="Search\u2026" aria-label="Search game modes" autocomplete="off" spellcheck="false"></div>' +
    '<div class="mc-sep-top"></div>' +
    '<div class="mc-list wide" id="sp-list" role="listbox" aria-labelledby="sp-title" tabindex="0"><div class="mc-inner" id="sp-inner"></div></div><div class="mc-scroll" id="sp-scroll"><i></i></div>' +
    '<div class="mc-sep-bot"></div>' +
    '<div class="mc-foot" data-col><div class="r"><button class="mc-btn w150" id="sp-play" disabled><span>Play Selected Mode</span></button><button class="mc-btn w150" id="sp-rules"><span>Rules</span></button></div><div class="r"><button class="mc-btn w308" id="sp-back"><span>Back</span></button></div></div>';
  var inner = $('sp-inner'), list = $('sp-list');
  function render() {
    var q = $('sp-q').value.trim().toLowerCase(); inner.innerHTML = ''; shown = []; var pend = null, any = false;
    MODES.forEach(function (m) {
      if (m.sec) { pend = m; return; }
      if (q && (m.n + ' ' + m.d).toLowerCase().indexOf(q) < 0) return;
      if (pend) { inner.appendChild(el('div', 'mc-sec', esc(pend.sec))); pend = null; }
      var r = el('div', 'mc-row', '<div class="ic"><img src="' + m.ic + '" alt=""></div><div class="tx"><div class="nm">' + esc(m.n) + '</div><div class="d">' + esc(m.d) + '</div></div>');
      r.setAttribute('role', 'option'); r.id = 'sp-o-' + m.id; r.dataset.id = m.id; shown.push({ m: m, el: r }); inner.appendChild(r); any = true;
    });
    if (!any) inner.appendChild(el('div', 'mc-sec', 'No game mode found'));
    select(-1); scrollbar();
  }
  function select(i, scrollTo) {
    selIdx = i; shown.forEach(function (s, k) { s.el.classList.toggle('sel', k === i); s.el.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    $('sp-play').disabled = i < 0; if (i >= 0) { list.setAttribute('aria-activedescendant', shown[i].el.id); if (scrollTo !== false) { var e = shown[i].el; var t = e.offsetTop, b = t + e.offsetHeight; if (t < list.scrollTop + 4) list.scrollTop = Math.max(0, t - 40); else if (b > list.scrollTop + list.clientHeight) list.scrollTop = b - list.clientHeight + 4; } } else list.removeAttribute('aria-activedescendant');
  }
  function scrollbar() { var sc = $('sp-scroll'), th = sc.firstChild, vis = list.clientHeight, tot = list.scrollHeight; if (tot <= vis + 1) { sc.classList.remove('on'); return; } sc.classList.add('on'); var h = Math.max(32, vis * vis / tot), top = (list.scrollTop / (tot - vis)) * (vis - h); th.style.height = h + 'px'; th.style.top = top + 'px'; }
  list.addEventListener('scroll', scrollbar); addEventListener('resize', function () { requestAnimationFrame(scrollbar); });
  var lastClick = 0, lastId = '';
  inner.addEventListener('click', function (e) {
    var r = e.target.closest('.mc-row'); if (!r) return; var k = shown.findIndex(function (s) { return s.el === r; }); var now = Date.now();
    if (k === selIdx && now - lastClick < 400 && lastId === r.dataset.id) { MCUI.click(); play(); return; }
    select(k, false); lastClick = now; lastId = r.dataset.id; list.focus({ preventScroll: true });
  });
  $('sp-q').addEventListener('input', render);
  function play() {
    if (selIdx < 0) return; var id = shown[selIdx].m.id;
    if (id === 'endless') return show('topics');
    if (id === 'crafting') return show('craft');
    MCUI.startGame(id);
  }
  $('sp-play').onclick = play;
  $('sp-back').onclick = function () { MCUI.back(); };
  $('sp-rules').onclick = function () { MCUI.howTab = 'modes'; show('how'); };
  sp.addEventListener('keydown', function (e) {
    var inField = document.activeElement === $('sp-q');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (document.activeElement.classList.contains('mc-btn')) return; e.preventDefault(); if (!shown.length) return; var n = selIdx < 0 ? (e.key === 'ArrowDown' ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, selIdx + (e.key === 'ArrowDown' ? 1 : -1))); select(n); if (inField) list.focus({ preventScroll: true }); }
    else if (e.key === 'Enter' && selIdx >= 0 && !document.activeElement.classList.contains('mc-btn')) { e.preventDefault(); MCUI.click(); play(); }
  });

  // ── Bildschirmwechsel (Hash: #sp), Esc = Zurueck ──
  var show = MCUI.show;
  MCUI.reg('title', { el: title, parent: null, onShow: function (prev, noHash) { cur = 'title'; if (!noHash) { var b = $('b-sp'); if (b) b.focus({ preventScroll: true }); } requestAnimationFrame(layout); } });
  MCUI.reg('sp', { el: sp, parent: 'title', onShow: function () { cur = 'sp'; render(); requestAnimationFrame(function () { scrollbar(); $('sp-q').focus({ preventScroll: true }); }); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && MCUI.cur() !== 'title' && !document.querySelector('[role=dialog].open, .rd-ov, #mg-profile.open, .mgs.open, .mc-modal')) { e.preventDefault(); MCUI.click(); MCUI.back(); } });

  MCUI.onScale(function () { if (MCUI.cur() === 'sp') { var k = selIdx; render(); if (k >= 0) select(k); } });
  MCUI.wire(ui);
  skin(); layout();
  window.MCTitle = { ready: true, plainSplash: function () { var s = title.querySelector('.mc-splash'); if (s) s.textContent = SPLASH; } };
  MCUI.show('title', true);
  setTimeout(layout, 300); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); });
})();
