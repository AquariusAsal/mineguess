/* MineGuess: Spielseiten (/play = game.html, /room = multiplayer.html) im Minecraft-Stil.
   Laeuft ganz frueh im <head>: leitet ohne Spielauftrag auf die Titelseite um, blendet altes Menue/Formular/Kopf/Fuss aus,
   baut die Kopfzeile, das Pausenmenue (Esc) und die Einzelansichten (?view=profile|advancements|stats|leaderboard|login).
   localStorage mg_dev_menu=1: nur fuer automatische Tests, laesst altes Menue und Sprache unangetastet. */
(function (global) {
  'use strict';
  var d = document, root = d.documentElement, MP = /multiplayer|\/room$/.test(location.pathname);
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} return null; }
  function json(s) { try { return JSON.parse(s || 'null'); } catch (e) { return null; } }
  var DEV = ls('mg_dev_menu') === '1', q = new URLSearchParams(location.search), view = q.get('view'), mode = q.get('mode');
  function home(hash, msg, code) { if (msg) ss('mg_mcui_msg', JSON.stringify({ msg: msg, code: code || '', t: Date.now() })); location.replace('./' + (hash || '')); }
  global.MCGame = { home: home, exit: function () { home(MP ? '#mp' : '#sp'); } };
  if (!DEV) {
    if (ls('mg_lang') !== 'en') { var old = ls('mg_lang'); if (old) ls('mg_lang_prev', old); ls('mg_lang', 'en'); }   // neue Oberflaeche vorerst nur Englisch
    if (MP) {
      var inv = (q.get('room') || '').trim().toLowerCase(), sess = json(ss('mg_mp_session'));
      if (inv) return void home('#join=' + encodeURIComponent(inv));
      if (!ss('mg_mcui_intent') && !sess) { if (ss('mg_class_t')) ss('mg_mcui_intent', JSON.stringify({ action: 'class', t: Date.now() })); else return void home('#mp'); }
    } else if (!mode && !view && !q.get('c')) {
      if (/^#(duelle|profil)/.test(location.hash)) view = location.hash === '#duelle' ? 'duels' : 'profile'; else if (location.hash === '#rankliste') view = 'leaderboard';
      else return void home(location.hash === '#tutorial' ? '#how' : '#sp');
    }
    root.classList.add('mcg', MP ? 'mcg-mp' : 'mcg-sp'); if (!view && ls('mg_bg') !== 'panorama' && ls('mg_scene_off') !== '1') root.classList.add('mcg-world'); if (ls('mg_night') === '1') root.classList.add('mcg-night'); if (view) root.classList.add('mcg-view');
  }
  function scale() {
    var w = innerWidth, h = innerHeight, s = Math.max(2, Math.min(4, Math.floor(Math.min(w / 560, h / 350)))); root.style.setProperty('--gg', s); root.style.setProperty('--u', s + 'px');
  }
  root.classList.add('mcskin'); scale(); addEventListener('resize', scale);

  var NAMES = { endless: 'Endless', blitz: 'Blitz', crafting: 'Crafting', hl: 'Higher or Lower', tf: 'True or Myth', hardcore: 'Hardcore', daily: 'Daily Challenge', riddle: 'Daily Crafting Riddle', competition: 'Ranked', challenge: 'Challenge Link', practice: 'Practice Round' };
  function el(t, c, h) { var e = d.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  var host = null, pauseBtn = null;
  function visible(n) { return !!n && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden'; }
  var DIALOGS = '#mg-report.open, #mg-social.open, .sc-dlg.open, #badge-modal.show, #stats-modal.show, #lb-modal:not(.hidden), #report-modal.show, #auth-modal:not(.hidden), .rd-ov, .hc-end, #mg-rounds.open, .mgs-open, #mg-settings.open, .mg-emote-open, #comp-end:not(.hidden), #blitz-end.show, #daily-end.show, #gameover-overlay.show, #ceremony.show';
  function anyDialog() { return [].some.call(d.querySelectorAll(DIALOGS), visible); }

  /* ── Pausenmenue: nutzt dieselben Bildschirme wie die Titelseite (Settings, How to Play, Report) ── */
  function buildPause() {
    if (!global.MCUI || host) return;
    host = el('div', 'mcui mcui-pause', '<main></main>'); host.id = 'mcui'; host.hidden = true; d.body.appendChild(host);
    MCUI.inGame = true; MCUI.init(host);
    var p = el('section', 'mcp', '<div class="mcp-in"><h1>Game Menu</h1><div class="mc-menu2" data-col>' +
      '<button class="mc-btn w204" data-a="back"><span>Back to Game</span></button>' +
      (MP ? '' : '<div class="r"><button class="mc-btn w98" data-a="adv"><span>Advancements</span></button><button class="mc-btn w98" data-a="stats"><span>Statistics</span></button></div>') +
      '<div class="r"><button class="mc-btn w98" data-a="how"><span>How to Play</span></button><button class="mc-btn w98" data-a="rep"><span>Report\u2026</span></button></div>' +
      (MP ? '' : '<button class="mc-btn w204" data-a="rounds"><span>Round Overview</span></button>') +
      '<button class="mc-btn w204" data-a="set"><span>Settings\u2026</span></button>' +
      '<button class="mc-btn w204" data-a="quit"><span>' + (MP ? 'Leave Room' : 'Quit to Title') + '</span></button></div>' + (MP ? '<p class="nt">The game keeps running while this menu is open.</p>' : '') + '</div>');
    MCUI.reg('title', { el: p, parent: null, onShow: function () { var b = p.querySelector('[data-a=back]'); if (b) b.focus({ preventScroll: true }); } });
    global.MCTitle = { ready: true, pause: true };
    MCUI.wire(host);
    ['mg-mcscreens.js', 'mg-mcsettings.js'].forEach(function (f) { var s = d.createElement('script'); s.src = f; s.async = false; d.body.appendChild(s); });
    p.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a;
      if (a === 'back') return closePause();
      if (a === 'quit') { if (MP) { try { leaveRoom(); } catch (x) {} setTimeout(function () { home('#mp'); }, 120); } else home('#sp'); return; }
      if (a === 'adv') { closePause(); if (global.showBadges) showBadges(); return; }
      if (a === 'stats') { closePause(); if (global.showCatStats) showCatStats(); return; }
      if (a === 'rounds') { closePause(); if (global.MGRounds) MGRounds.open(); return; }
      if (a === 'rep') { closePause(); if (global.MGReport) MGReport.open(); return; }
      if (a === 'how') MCUI.howTab = MP ? 'mp' : 'basics';
      MCUI.show(a, true);
    });
  }
  function openPause() { if (!host) return; host.hidden = false; var ro = host.querySelector('[data-a=rounds]'), rb = d.getElementById('rounds-btn'); if (ro) ro.disabled = !rb || rb.hidden; MCUI.apply(); MCUI.show('title', true); }
  function closePause() { if (host) host.hidden = true; if (pauseBtn) pauseBtn.focus({ preventScroll: true }); }
  global.MCGame.pause = openPause;
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !host) return;
    if (!host.hidden) { e.preventDefault(); e.stopPropagation(); MCUI.click(); if (MCUI.cur() === 'title') closePause(); else MCUI.back(); return; }
    if (d.fullscreenElement || d.pointerLockElement || anyDialog() || e.defaultPrevented) return;
    setTimeout(function () { if (!anyDialog() && host.hidden) openPause(); }, 0); e.preventDefault();
  }, true);

  /* ── Kopfzeile ── */
  function buildBar() {
    var b = el('div', 'mcg-bar', '<span class="t"></span><span class="st"></span><button type="button" class="mc-btn" id="mcg-pause" aria-label="Game menu (Esc)"><span>Menu</span></button>');
    d.body.insertBefore(b, d.body.firstChild); pauseBtn = b.querySelector('button'); pauseBtn.onclick = function () { MCUI.click(); openPause(); };
    var t = b.querySelector('.t'); t.textContent = MP ? 'Multiplayer' : NAMES[mode] || (q.get('c') ? NAMES.challenge : 'MineGuess');
    if (!MP) setInterval(function () { var m = ''; try { m = gameMode; } catch (e) {} if (d.body.classList.contains('hl-open')) m = 'hl'; if (m && NAMES[m] && mode !== 'riddle' && t.textContent !== NAMES[m] && !d.querySelector('#mode-screen:not(.hidden)')) t.textContent = NAMES[m]; }, 500);
    if (MP) { var rs = d.getElementById('room-status'); if (rs) b.querySelector('.st').appendChild(rs); var pg = d.getElementById('mg-roombar'); if (pg) b.insertBefore(pg, pauseBtn); else setTimeout(function () { var x = d.getElementById('mg-roombar'); if (x) b.insertBefore(x, pauseBtn); }, 0); }
  }

  /* ── Einzelansichten: Dialog oeffnen, nach dem Schliessen zurueck zu My Account ── */
  function openView() {
    var F = { profile: function () { MGSocial.open(); }, duels: function () { MGSocial.open('duelle'); }, advancements: function () { showBadges(); }, stats: function () { showCatStats(); }, leaderboard: function () { showLeaderboard(); }, login: function () { var a = d.getElementById('auth-modal'); a.classList.remove('hidden'); try { _authDone = false; } catch (e) {} } };
    if (!F[view]) return home('#me');
    var tries = 0, seen = false, iv = setInterval(function () {
      tries++; var ready = d.querySelector('#mode-screen:not(.hidden)');
      if (!seen) { if (ready) { try { F[view](); } catch (e) {} seen = true; setTimeout(function () { iv = setInterval(function () { if (!anyDialog()) { clearInterval(iv); home('#me'); } }, 150); }, 900); clearInterval(iv); } else if (tries > 160) { clearInterval(iv); home('#me'); } }
    }, 50);
  }

  /* ── Multiplayer: Verbindungsbildschirm statt altem Formular, Fehler zurueck in die Raumliste ── */
  function mpFlow() {
    var wait = el('div', 'mcg-wait', '<p>Connecting to the room\u2026</p><button type="button" class="mc-btn"><span>Cancel</span></button>'); d.body.appendChild(wait);
    wait.querySelector('button').onclick = function () { home('#mp'); };
    var js = d.getElementById('join-screen'), inRoom = false, first = true, last = '', T = function (s) { return global.MGI18n && MGI18n.t ? MGI18n.t(s) : s; }, it = global.__mcIntent || {};
    function upd() { var out = js.style.display !== 'none'; if (!out) { inRoom = true; wait.hidden = true; } else if (inRoom) { inRoom = false; setTimeout(function () { home('#mp', T(last || 'Du bist nicht mehr im Raum.')); }, 50); } else if (!first && !it.action && !ss('mg_mp_session')) home('#mp', 'This room no longer exists.'); first = false; }
    new MutationObserver(upd).observe(js, { attributes: true, attributeFilter: ['style'] }); upd();
    try {
      socket.on('join_error', function (e) { if (!inRoom) { var m = T(e && e.message || 'Error'); home(it.action === 'join' ? '#join=' + encodeURIComponent(it.roomId || '') : '#mp', m, it.roomId); } });
      socket.on('kicked', function (e) { last = e && e.reason === 'vote' ? 'Du wurdest per Abstimmung entfernt.' : 'Du wurdest vom Host entfernt.'; }); socket.on('room_closed', function (e) { last = e && e.reason === 'empty' ? 'Der Raum ist leer und wurde geschlossen.' : 'Der Raum wurde vom Betreiber geschlossen.'; });
    } catch (e) {}
    if (it.action === 'class') {   // Klassenraum: nur der Dialog, nach dem Schliessen zurueck in die Raumliste
      wait.hidden = true; var ob = d.getElementById('mp2-class-open'); if (ob) ob.click();
      setInterval(function () { var c = d.getElementById('mp2-class'); if (!inRoom && (!c || !c.classList.contains('open'))) home('#mp'); }, 400); return;
    }
    setTimeout(function () { if (!inRoom) wait.querySelector('p').textContent = 'Still connecting. The server may need a moment to wake up.'; }, 7000);
    setTimeout(function () { if (!inRoom) home('#mp', 'Could not join the room. Please try again.'); }, 45000);
  }
  if (MP) global.__mcIntent = json(ss('mg_mcui_intent'));

  d.addEventListener('DOMContentLoaded', function () {
    if (DEV) return;
    buildBar(); buildPause();
    var dock = d.getElementById('mg-fab-dock'); if (dock) ['scene-toggle', 'report-btn'].forEach(function (i) { var n = d.getElementById(i); if (n) dock.appendChild(n); });   // eine Knopfreihe statt drei
    if (!MP && view) openView();
    if (MP && d.getElementById('join-screen')) mpFlow();
    if (!MP && (mode === 'riddle')) { var seen = false, iv = setInterval(function () { var o = d.querySelector('.rd-ov'); if (o) seen = true; else if (seen) { clearInterval(iv); home('#sp'); } }, 200); }
    if (!MP && !view) { var ms = d.getElementById('mode-screen'), was = false; new MutationObserver(function () { var h = ms.classList.contains('hidden'); if (h) was = true; else if (was) home('#sp'); }).observe(ms, { attributes: true, attributeFilter: ['class'] }); }   // Spiel will zurueck ins alte Menue: Titelseite
  });
})(window);
