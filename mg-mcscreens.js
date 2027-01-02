/* MineGuess Minecraft-Oberflaeche, Etappe 2: Multiplayer-Liste, Direct Connection, Create Room, Changelogs, Textbildschirme
   (Imprint, Privacy, Accessibility, Credits, How to Play), My Account, Language. Nur Englisch. Bausteine fuer Optionen: siehe mg-mcsettings.js */
(function () {
  'use strict';
  if (!window.MCUI || !window.MCTitle) return;
  var ui = MCUI.host(), TXG = 'assets/mcui/minecraft/textures/gui/sprites/';
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function btn(id, label, cls) { return '<button class="mc-btn ' + (cls || 'w150') + '" id="' + id + '"><span>' + esc(label) + '</span></button>'; }
  function rows(list) { return list.map(function (r) { return '<div class="r">' + r.join('') + '</div>'; }).join(''); }
  function ext(fn) { return function (e) { e.preventDefault(); fn(e); }; }

  // ── Listenbildschirm-Baukasten ──
  function mk(name, o) {
    var sec = el('section', 'h33 ' + (o.cls || '')), tabs = o.tabs;
    sec.innerHTML = (tabs ? '<div class="mc-tabhead"><div class="mc-tabs" role="tablist"></div></div>' : '<div class="mc-head"><h1>' + esc(o.title || '') + '</h1></div>') + '<div class="mc-sep-top"></div>' +
      '<div class="mc-list ' + (o.wide ? 'wide' : '') + '" tabindex="0"' + (o.role ? ' role="' + o.role + '"' : '') + '><div class="mc-inner"></div></div><div class="mc-scroll"><i></i></div><div class="mc-sep-bot"></div>' +
      '<div class="mc-foot" data-col>' + (o.foot || '') + '</div>';
    if (tabs) sec.classList.add('mc-tabs-screen');
    var c = { sec: sec, list: sec.querySelector('.mc-list'), inner: sec.querySelector('.mc-inner'), sc: sec.querySelector('.mc-scroll'), h1: sec.querySelector('h1'), q: function (s) { return sec.querySelector(s); } };
    c.sb = MCUI.bindScroll(c.list, c.sc);
    MCUI.reg(name, { el: sec, parent: o.parent || 'title', route: o.route, onShow: function (prev, noHash) { if (o.show) o.show(c, prev, noHash); requestAnimationFrame(c.sb); }, onHide: function (next) { if (o.hide) o.hide(c, next); } });
    if (tabs) {
      var tb = sec.querySelector('.mc-tabs');
      tabs.forEach(function (t, i) { var b = el('button', 'mc-tab', '<span>' + esc(t[1]) + '</span>'); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.tab = t[0]; b.onclick = function () { MCUI.click(); c.setTab(t[0]); }; tb.appendChild(b); });
      c.setTab = function (id) { c.tab = id; [].forEach.call(tb.children, function (b) { b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false'); }); if (o.onTab) o.onTab(c, id); requestAnimationFrame(c.sb); };
    }
    return c;
  }
  MCUI.mk = mk;

  // ── Texte/Daten ──
  var catEn = null;
  function loadCatEn() { if (catEn) return Promise.resolve(catEn); return fetch('i18n-en.json').then(function (r) { return r.json(); }).then(function (d) { catEn = d; return d; }).catch(function () { catEn = {}; return catEn; }); }
  function cat(n) { return (catEn && catEn[n]) || n; }

  /* ════════ Multiplayer: Raumliste ════════ */
  var sock = null, rooms = [], rtt = null, selId = '', roomsErr = '', lastClick = 0;
  function serverUrl() { try { return (typeof MULTIPLAYER_SERVER !== 'undefined' && MULTIPLAYER_SERVER) ? MULTIPLAYER_SERVER : undefined; } catch (e) { return undefined; } }
  function connect() {
    if (sock || !window.io) { if (!window.io) { roomsErr = 'Cannot reach the server.'; } return; }
    try { sock = window.io(serverUrl(), { transports: ['websocket', 'polling'], reconnectionAttempts: 5 }); } catch (e) { roomsErr = 'Cannot reach the server.'; return; }
    sock.on('connect', function () { roomsErr = ''; sock.emit('get_public_rooms'); });
    sock.on('connect_error', function () { roomsErr = 'Cannot connect to the server.'; if (MCUI.cur() === 'mp') drawRooms(); });
    sock.on('public_rooms_update', function (l) { rooms = Array.isArray(l) ? l : []; if (MCUI.cur() === 'mp') drawRooms(); });
    sock.on('ping_info', function (d) { rtt = d && d.rtt; if (MCUI.cur() === 'mp') drawRooms(true); });
  }
  function disconnect() { if (sock) { try { sock.close(); } catch (e) {} sock = null; } }
  function pingIcon() { var r = rtt; if (r == null) return 'server_list/pinging_3'; return 'server_list/ping_' + (r < 150 ? 5 : r < 300 ? 4 : r < 600 ? 3 : r < 1000 ? 2 : 1); }
  var DIFF = { mixed: 'Mixed', easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  function roomName(r) { if (r.permanent && r.roomNo) return 'Room ' + r.roomNo; if (r.nameIsDefault) return r.roomOwner ? r.roomOwner + '\u2019s Room' : 'Room'; return r.displayName || 'Room'; }
  function roomJoinable(r) { if (r.playerCount >= r.maxPlayers) return r.spectators ? 'spectate' : false; if (r.status === 'lobby') return true; if (r.status === 'running') return r.lateJoin ? true : (r.spectators ? 'spectate' : false); return true; }
  var mp = mk('mp', { title: 'Play Multiplayer', cls: 'f5', wide: true, role: 'listbox', parent: 'title',
    foot: rows([[btn('mp-join', 'Join Room', 'w98'), btn('mp-direct', 'Direct Connection', 'w98'), btn('mp-create', 'Create Room', 'w98')], [btn('mp-class', 'Classroom', 'w98'), btn('mp-refresh', 'Refresh', 'w98'), btn('mp-back', 'Back', 'w98')]]),
    show: function (c) { connect(); loadCatEn(); drawRooms(); if (sock && sock.connected) sock.emit('get_public_rooms'); setTimeout(function () { try { c.list.focus({ preventScroll: true }); } catch (e) {} }, 0); },
    hide: function (c, next) { if (next !== 'dc' && next !== 'cr' && next !== 'crcat') disconnect(); } });
  var mpSel = null;
  function drawRooms(keep) {
    var c = mp, inner = c.inner, top = c.list.scrollTop; inner.innerHTML = '';
    var sorted = rooms.slice().sort(function (a, b) { return (b.permanent ? 1 : 0) - (a.permanent ? 1 : 0) || (a.permanent && b.permanent ? (a.roomNo || 0) - (b.roomNo || 0) : b.playerCount - a.playerCount); });
    if (!sorted.length) inner.appendChild(el('div', 'mc-msg' + (roomsErr ? ' er' : ''), roomsErr ? '<span style="color:#ff5555">' + esc(roomsErr) + '</span>' : 'Scanning for rooms\u2026'));
    sorted.forEach(function (r) {
      var j = roomJoinable(r), st = r.status === 'lobby' ? '<span class="ok">Waiting in the lobby</span>' : r.status === 'running' ? '<span class="wn">Round ' + (r.roundNum || 1) + ' of ' + (r.rounds || '?') + ' in progress</span>' : '<span>Game over</span>';
      var info = [(r.rounds || '?') + ' rounds', DIFF[r.difficulty] || 'Mixed']; if (r.teams) info.push('Teams'); if (r.build && r.build !== 'off') info.push('Crafting build'); if (r.isClass) info.push('Classroom');
      var tail = []; if (r.hasPassword) tail.push('<span class="lk">Password</span>'); if (r.lateJoin && r.status === 'running') tail.push('Join anytime'); if (r.spectators) tail.push('Spectators');
      var ic = r.isClass ? 'assets/mc/block/bookshelf.png' : r.permanent ? 'assets/mc/block/crafting_table_front.png' : 'assets/mc/block/grass_block_side.png';
      var row = el('div', 'mc-row' + (r.id === selId ? ' sel' : ''), '<div class="ic"><img src="' + ic + '" alt=""></div><div class="tx"><div class="nm">' + esc(roomName(r)) + '</div><div class="d">' + st + (r.hostName ? ' \u2013 Host: ' + esc(r.hostName) : '') + '</div><div class="d">' + esc(info.join(' \u00b7 ')) + tail.map(function (t) { return '<span class="' + (t === 'Spectators' ? 'opt' : '') + '"> \u00b7 ' + t + '</span>'; }).join('') + '</div></div><div class="rt"><span>' + r.playerCount + '/' + r.maxPlayers + '</span><img src="' + TXG + pingIcon() + '.png" alt=""></div>');
      row.setAttribute('role', 'option'); row.dataset.id = r.id; row.setAttribute('aria-selected', r.id === selId ? 'true' : 'false');
      if (j === false) row.style.opacity = '.7';
      inner.appendChild(row);
    });
    if (keep) c.list.scrollTop = top;
    mpState(); c.sb();
  }
  function selRoom() { return rooms.filter(function (r) { return r.id === selId; })[0] || null; }
  function mpState() { var r = selRoom(), j = r && roomJoinable(r); var b = mp.q('#mp-join'); b.disabled = !r || j === false; b.firstChild.textContent = j === 'spectate' ? 'Spectate Room' : 'Join Room'; }
  function mpSelect(id) { selId = id; [].forEach.call(mp.inner.children, function (n) { var on = n.dataset && n.dataset.id === id; n.classList.toggle('sel', on); n.setAttribute('aria-selected', on ? 'true' : 'false'); }); mpState(); }
  mp.inner.addEventListener('click', function (e) {
    var row = e.target.closest('.mc-row'); if (!row) return; var id = row.dataset.id, now = Date.now();
    if (id === selId && now - lastClick < 400) { MCUI.click(); mpJoin(); return; } mpSelect(id); lastClick = now; mp.list.focus({ preventScroll: true });
  });
  mp.sec.addEventListener('keydown', function (e) {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !(document.activeElement.classList || {}).contains('mc-btn')) {
      e.preventDefault(); var ids = [].map.call(mp.inner.querySelectorAll('.mc-row'), function (n) { return n.dataset.id; }); if (!ids.length) return; var i = ids.indexOf(selId);
      i = i < 0 ? (e.key === 'ArrowDown' ? 0 : ids.length - 1) : Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); mpSelect(ids[i]);
      var n = mp.inner.querySelector('[data-id="' + ids[i] + '"]'); if (n) { var t = n.offsetTop, b = t + n.offsetHeight; if (t < mp.list.scrollTop) mp.list.scrollTop = t - 4; else if (b > mp.list.scrollTop + mp.list.clientHeight) mp.list.scrollTop = b - mp.list.clientHeight + 4; }
    } else if (e.key === 'Enter' && selId && !(document.activeElement.classList || {}).contains('mc-btn')) { e.preventDefault(); MCUI.click(); mpJoin(); }
  });
  function handoff(intent) { intent.t = Date.now(); try { sessionStorage.setItem('mg_mcui_intent', JSON.stringify(intent)); } catch (e) {} location.href = 'room'; }
  function mpJoin() { var r = selRoom(); if (!r || roomJoinable(r) === false) return; if (r.hasPassword) { dcOpen(r.id); return; } handoff({ action: roomJoinable(r) === 'spectate' ? 'spectate' : 'join', roomId: r.id, name: pname() }); }
  function pname() { return (window.MGSkin && MGSkin.getName && MGSkin.getName()) || ''; }
  mp.q('#mp-join').onclick = mpJoin;
  mp.q('#mp-direct').onclick = function () { MCUI.show('dc'); };
  mp.q('#mp-create').onclick = function () { MCUI.show('cr'); };
  mp.q('#mp-class').onclick = function () { handoff({ action: 'class', name: pname() }); };
  mp.q('#mp-refresh').onclick = function () { roomsErr = ''; if (sock && sock.connected) sock.emit('get_public_rooms'); else { disconnect(); connect(); } drawRooms(); };
  mp.q('#mp-back').onclick = function () { MCUI.back(); };
  setInterval(function () { if (MCUI.cur() === 'mp' && sock && sock.connected) sock.emit('get_public_rooms'); }, 15000);

  /* ════════ Direct Connection ════════ */
  var dcSec = el('section', 'h33 f2');
  dcSec.innerHTML = '<div class="mc-head"><h1>Direct Connection</h1></div><div class="mc-sep-top"></div>' +
    '<div style="position:absolute;left:0;right:0;top:calc(33 * var(--u));bottom:calc(60 * var(--u));background:url(assets/mcui/minecraft/textures/gui/menu_list_background.png) 0 0 / calc(16 * var(--u)) calc(16 * var(--u));display:flex;flex-direction:column;align-items:center;gap:calc(4 * var(--u));padding-top:calc(24 * var(--u))">' +
    '<div style="width:calc(200 * var(--u));max-width:calc(100% - 8 * var(--u));color:#a0a0a0">Invitation Code</div><input class="mc-field mc-typing" id="dc-code" maxlength="40" autocomplete="off" spellcheck="false" aria-label="Invitation Code">' +
    '<div id="dc-pwl" style="width:calc(200 * var(--u));max-width:calc(100% - 8 * var(--u));color:#a0a0a0;margin-top:calc(4 * var(--u))" hidden>Password</div><input class="mc-field mc-typing" id="dc-pw" type="password" maxlength="40" autocomplete="off" aria-label="Password" hidden>' +
    '<div class="mc-err" id="dc-err" role="alert" style="margin-top:calc(6 * var(--u))"></div></div>' +
    '<div class="mc-sep-bot" style="bottom:calc(60 * var(--u))"></div>' +
    '<div class="mc-foot" data-col>' + rows([[btn('dc-join', 'Join Room', 'w150'), btn('dc-cancel', 'Cancel', 'w150')]]) + '</div>';
  var dcBusy = false;
  MCUI.reg('dc', { el: dcSec, parent: 'mp', route: false, onShow: function () { $d('dc-err').textContent = ''; setTimeout(function () { $d(dcPwShown ? 'dc-pw' : 'dc-code').focus(); }, 0); } });
  var dcPwShown = false;
  function $d(id) { return dcSec.querySelector('#' + id); }
  function dcOpen(code, pw) { if (pw === undefined) pw = !!code; MCUI.show('dc'); $d('dc-code').value = code || ''; showPw(pw); if (pw) setTimeout(function () { $d('dc-pw').focus(); }, 30); }
  function showPw(on) { dcPwShown = on; $d('dc-pw').hidden = !on; $d('dc-pwl').hidden = !on; }
  function dcErr(m) { $d('dc-err').textContent = m; }
  function dcJoin() {
    if (dcBusy) return; var code = $d('dc-code').value.trim().toLowerCase(); if (!code) { dcErr('Enter an invitation code.'); return; }
    var pw = $d('dc-pw').value.trim(); dcBusy = true; dcErr('');
    fetch('/api/room-info?code=' + encodeURIComponent(code), { cache: 'no-store' }).then(function (r) { if (r.status === 429) throw 429; return r.json(); }).then(function (d) {
      dcBusy = false;
      if (!d || d.state === 'not_found') return dcErr('Room not found. Check the invitation code.');
      if (d.state === 'full') return dcErr('This room is full.');
      if (d.hasPassword && !pw) { showPw(true); $d('dc-pw').focus(); return dcErr('This room is protected. Enter the password.'); }
      handoff({ action: 'join', roomId: code, password: pw || null, name: pname() });
    }).catch(function (e) { dcBusy = false; dcErr(e === 429 ? 'Too many tries. Wait a moment.' : 'Cannot connect to the server.'); });
  }
  $d('dc-join').onclick = dcJoin; $d('dc-cancel').onclick = function () { MCUI.back(); };
  dcSec.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); MCUI.click(); dcJoin(); } });

  /* ════════ Create Room (Tabs Game | Rules | More) ════════ */
  var O = window.MCOpt;   // Optionen-Bausteine aus mg-mcsettings.js
  var FALLBACK = { rounds: [10, 25, 50, 100], answerTime: [8, 10, 15], difficulty: ['mixed', 'easy', 'medium', 'hard'], tf: ['mix', 'only', 'off'], build: ['off', 'mix', 'only'], buildSeconds: [45, 60], onoff: ['on', 'off'], fpv: ['off', 'allowed', 'all'] };
  var schema = null, cr = null;
  function crDefaults() { return { rounds: 10, answerTime: 10, difficulty: 'mixed', categories: [], tf: 'mix', build: 'off', buildSeconds: 60, maxPlayers: 8, lateJoin: 'on', spectators: 'on', emotes: 'on', fpv: 'off', teams: 0, displayName: '', isPublic: true, password: '' }; }
  function field(key) { var f = null; if (schema) schema.groups.forEach(function (g) { g.fields.forEach(function (x) { if (x.key === key) f = x; }); }); return f; }
  function opts(key) { var f = field(key); return f && f.options ? f.options : FALLBACK[key] || FALLBACK.onoff; }
  var LBL = { mixed: 'Mixed', mix: 'Mixed', only: 'Only', off: 'Off', on: 'ON', easy: 'Easy', medium: 'Medium', hard: 'Hard', allowed: 'Host decides', all: 'Everyone' };
  function lb(v) { return LBL[v] != null ? LBL[v] : String(v); }
  var crc = mk('cr', { title: 'Create Room', cls: 'f2', parent: 'mp', tabs: [['game', 'Game'], ['rules', 'Rules'], ['more', 'More']],
    foot: rows([[btn('cr-create', 'Create Room', 'w150'), btn('cr-cancel', 'Cancel', 'w150')]]),
    show: function (c, prev) { if (prev !== 'crcat') cr = crDefaults(); loadCatEn(); fetch('/api/room-settings-schema').then(function (r) { return r.json(); }).then(function (s) { if (s && s.groups) { schema = s; } if (MCUI.cur() === 'cr') { if (schema) { var ms = field('maxPlayers'); } c.setTab(c.tab || 'game'); } }).catch(function () {}); c.setTab(c.tab || 'game'); },
    onTab: function (c, id) { drawCr(c, id); } });
  function drawCr(c, id) {
    var g = el('div', 'mc-opts'); c.inner.innerHTML = ''; c.inner.appendChild(g);
    var W = O.mk(g, function () { return cr; });
    if (id === 'game') {
      W.cycle('Rounds', 'rounds', opts('rounds'), String);
      W.cycle('Answer Time', 'answerTime', opts('answerTime'), function (v) { return v + ' s'; });
      W.cycle('Difficulty', 'difficulty', opts('difficulty'), lb);
      W.action(function () { var n = cr.categories.length; return 'Categories: ' + (n ? n + ' selected' : 'All'); }, function () { MCUI.show('crcat'); });
      W.cycle('True or Myth', 'tf', opts('tf'), lb);
      W.cycle('Crafting Build', 'build', opts('build'), lb);
      if (cr.build !== 'off') W.cycle('Build Time', 'buildSeconds', opts('buildSeconds'), function (v) { return v + ' s'; });
    } else if (id === 'rules') {
      var f = field('maxPlayers') || { min: 2, max: 8 };
      W.slider('Max Players', 'maxPlayers', f.min || 2, f.max || 8, 1, function (v) { return String(v); });
      W.cycle('Late Join', 'lateJoin', opts('lateJoin'), function (v) { return v === 'on' ? 'ON' : 'OFF'; });
      W.cycle('Spectators', 'spectators', opts('spectators'), function (v) { return v === 'on' ? 'ON' : 'OFF'; });
      W.cycle('Emotes', 'emotes', opts('emotes'), function (v) { return v === 'on' ? 'ON' : 'OFF'; });
      W.cycle('First-Person View', 'fpv', opts('fpv'), lb);
      W.cycle('Teams', 'teams', [0, 2, 3, 4], function (v) { return v ? v + ' teams' : 'Off'; });
    } else {
      W.text('Room Name', 'displayName', 30, 'Default name');
      W.cycle('Visibility', 'isPublic', [true, false], function (v) { return v ? 'Public' : 'Private'; });
      W.text('Password (optional)', 'password', 40, '', true);
      W.note('Public rooms appear in the room list. Private rooms are joined with the invitation code.');
    }
    requestAnimationFrame(crc.sb);
  }
  var cats = mk('crcat', { title: 'Categories', cls: 'f1', parent: 'cr', route: false, foot: rows([[btn('cc-done', 'Done', 'w308')]]),
    show: function (c) { var g = el('div', 'mc-opts'); c.inner.innerHTML = ''; c.inner.appendChild(g); var list = (field('categories') || {}).options || []; var W = O.mk(g, function () { return cr; });
      g.appendChild(el('div', 'note', 'Nothing selected means all categories.'));
      list.forEach(function (n) { W.toggleIn('categories', n, cat(n)); }); } });
  cats.q('#cc-done').onclick = function () { MCUI.back(); };
  crc.q('#cr-cancel').onclick = function () { MCUI.back(); };
  crc.q('#cr-create').onclick = function () {
    var p = { rounds: cr.rounds, answerTime: cr.answerTime, difficulty: cr.difficulty, categories: cr.categories.length ? cr.categories.slice() : null, maxPlayers: cr.maxPlayers, isPublic: cr.isPublic, password: cr.password.trim() || null, lateJoin: cr.lateJoin, spectators: cr.spectators, displayName: cr.displayName.trim(), nameIsDefault: !cr.displayName.trim() };
    var st = { tf: cr.tf, build: cr.build, emotes: cr.emotes, fpv: cr.fpv }; if (cr.build !== 'off') st.buildSeconds = cr.buildSeconds;
    handoff({ action: 'create', payload: p, name: pname(), pending: { settings: st, teams: cr.teams ? { enabled: true, count: cr.teams } : null } });
  };

  /* ════════ Changelogs: grosse Karten mit Bild, Detailseite mit grossen Bildern ════════ */
  var news = [], newsErr = '', newsGo = '';   // newsGo: Direktlink #cl=eintrag
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dfmt(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : ''; }
  var CATC = { 'new': ['New', 's-new'], changed: ['Changed', 's-changed'], fixed: ['Fixed', 's-fixed'], removed: ['Removed', 's-removed'] };
  // Bildflaeche: echtes Bild oder (ohne Bild) Kachelwand aus dem Block des Eintrags mit grossem Symbol
  function pic(n, cls) {
    if (n.image) return '<div class="pic ' + (cls || '') + '"><img src="' + esc(n.image) + '" alt="" loading="lazy"></div>';
    var t = n.tile || 'assets/mc/block/crafting_table_front.png', wall = 'assets/mc/block/deepslate_bricks.png';
    return '<div class="pic tile ' + (cls || '') + '"><i style="background-image:url(&quot;' + esc(wall) + '&quot;)"></i><img src="' + esc(t) + '" alt="" loading="lazy"></div>';
  }
  function tags(n) { return (n.sections || []).filter(function (s) { return CATC[s.key]; }).map(function (s) { return '<span class="' + CATC[s.key][1] + '">' + s.items.length + ' ' + CATC[s.key][0] + '</span>'; }).join(''); }
  var cl = mk('cl', { title: 'Changelogs', cls: 'f1 big', role: 'list', parent: 'title', foot: rows([[btn('cl-back', 'Done', 'w308')]]),
    show: function (c, prev) { if (prev !== 'cld' || !news.length) drawNews(); fetch('/api/news', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { var l = d.news || []; var same = l.length === news.length && news.length && l[0].id === news[0].id; news = l; newsErr = ''; if (MCUI.cur() === 'cl' && !same) drawNews(); if (newsGo) { var g = newsGo; newsGo = ''; l.some(function (n, i) { if (n.id === g) { openNews(i); return true; } }); } }).catch(function () { if (!news.length) { newsErr = 'Could not load the changelogs.'; if (MCUI.cur() === 'cl') drawNews(); } }); } });
  function drawNews() {
    cl.inner.innerHTML = '';
    if (!news.length) cl.inner.appendChild(el('div', 'mc-msg', newsErr ? '<span style="color:#ff5555">' + esc(newsErr) + '</span>' : 'Loading\u2026'));
    news.forEach(function (n, i) {
      var r = el('button', 'mc-card' + (i === 0 ? ' first' : ''), pic(n) + '<div class="tx"><div class="nm">' + esc(n.title) + '</div><div class="dt">' + esc(dfmt(n.date)) + (i === 0 ? '<b>Latest</b>' : '') + '</div><div class="d">' + esc(n.summary || '') + '</div><div class="tg">' + tags(n) + '</div></div>');
      r.type = 'button'; r.dataset.i = i; cl.inner.appendChild(r);
    });
    cl.sb();
  }
  cl.inner.addEventListener('click', function (e) { var r = e.target.closest('.mc-card'); if (r) { MCUI.click(); openNews(+r.dataset.i); } });
  cl.q('#cl-back').onclick = function () { MCUI.back(); };
  var cldI = 0;
  var cld = mk('cld', { title: 'Changelog', cls: 'f1 big', parent: 'cl', route: false, foot: rows([[btn('cd-new', 'Newer', 'w98'), btn('cd-back', 'Back', 'w98'), btn('cd-old', 'Older', 'w98')]]) });
  cld.q('#cd-back').onclick = function () { MCUI.back(); };
  cld.q('#cd-new').onclick = function () { fillNews(cldI - 1); }; cld.q('#cd-old').onclick = function () { fillNews(cldI + 1); };
  function fillNews(i) {
    var n = news[i]; if (!n) return; cldI = i; cld.h1.textContent = dfmt(n.date) || 'Changelog';
    cld.q('#cd-new').disabled = i <= 0; cld.q('#cd-old').disabled = i >= news.length - 1;
    var im = (n.images && n.images.length ? n.images : n.image ? [{ src: n.image }] : []);
    var h = '<article class="mc-post"><h2 class="pt">' + esc(n.title) + '</h2><p class="by">Posted by Cuma Asal</p>';
    h += im.length ? '<figure>' + '<img src="' + esc(im[0].src) + '" alt="' + esc(im[0].alt || '') + '">' + (im[0].caption ? '<figcaption>' + esc(im[0].caption) + '</figcaption>' : '') + '</figure>' : pic(n, 'wide');
    if (n.summary) h += '<p class="lead">' + esc(n.summary) + '</p>';
    (n.sections || []).forEach(function (s) { h += '<h3 class="s-' + esc(s.key) + '">' + esc(s.title) + '</h3><ul>' + (s.items || []).map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ul>'; });
    im.slice(1).forEach(function (x) { h += '<figure><img src="' + esc(x.src) + '" alt="' + esc(x.alt || '') + '" loading="lazy">' + (x.caption ? '<figcaption>' + esc(x.caption) + '</figcaption>' : '') + '</figure>'; });
    cld.inner.innerHTML = h + '</article>'; cld.list.scrollTop = 0; setTimeout(function () { cld.list.scrollTop = 0; cld.sb(); }, 0);
    [].forEach.call(cld.inner.querySelectorAll('img'), function (x) { x.onload = cld.sb; });
  }
  function openNews(i) { fillNews(i); MCUI.show('cld'); }

  /* ════════ Textbildschirme ════════ */
  function textScreen(name, title, parent, fill, extraFoot) {
    var c = mk(name, { title: title, cls: 'f1', parent: parent || 'title', foot: rows([[btn(name + '-done', 'Done', 'w308')]]), show: function (c) { if (!c.filled) { c.filled = true; fill(c); } c.list.scrollTop = 0; } });
    c.q('#' + name + '-done').onclick = function () { MCUI.back(); }; return c;
  }
  function lines(n) { var c = n.cloneNode(true); [].forEach.call(c.querySelectorAll('br'), function (b) { b.replaceWith('\n'); }); return c.textContent.split('\n').map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean); }
  function html2mc(root) {
    var out = '', skip = { H1: 1 };
    [].forEach.call(root.children, function (n) {
      var t = n.tagName;
      if (t === 'H1') return;
      if (/^H[2-4]$/.test(t)) out += '<h2>' + esc(n.textContent.trim()) + '</h2>';
      else if (t === 'P' || t === 'ADDRESS') { lines(n).forEach(function (s) { out += '<p>' + esc(s) + '</p>'; }); }
      else if (t === 'UL' || t === 'OL') out += '<ul>' + [].map.call(n.querySelectorAll('li'), function (li) { return '<li>' + esc(li.textContent.replace(/\s+/g, ' ').trim()) + '</li>'; }).join('') + '</ul>';
      else if (t === 'TABLE') out += '<ul>' + [].map.call(n.querySelectorAll('tr'), function (tr) { var cs = [].map.call(tr.children, function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); }); if (tr.querySelector('th')) return ''; return '<li>' + esc(cs.join(': ')) + '</li>'; }).join('') + '</ul>';
      else if (t === 'DIV' || t === 'SECTION' || t === 'ARTICLE' || t === 'DETAILS') out += html2mc(n);
      else if (t === 'DL') out += '<ul>' + [].map.call(n.children, function (x) { return '<li>' + esc(x.textContent.replace(/\s+/g, ' ').trim()) + '</li>'; }).join('') + '</ul>';
    });
    return out;
  }
  function legalFill(url) {
    return function (c) {
      c.inner.innerHTML = '<div class="mc-txt"><p class="dim">Loading\u2026</p></div>';
      fetch(url, { cache: 'force-cache' }).then(function (r) { return r.text(); }).then(function (t) {
        var d = new DOMParser().parseFromString(t, 'text/html'), en = d.querySelector('div[data-lg="en"]') || d.querySelector('main') || d.body;
        c.inner.innerHTML = '<div class="mc-txt">' + html2mc(en) + '</div>'; c.filled = true; c.sb();
      }).catch(function () { c.filled = false; c.inner.innerHTML = '<div class="mc-txt"><p style="color:#ff5555">Could not load this text. Check your connection.</p></div>'; });
    };
  }
  textScreen('imp', 'Imprint', 'title', legalFill('impressum.html'));
  textScreen('pri', 'Privacy', 'title', legalFill('datenschutz.html'));
  textScreen('acc', 'Accessibility', 'title', legalFill('barrierefreiheit.html'));
  /* ════════ How to Play: bebilderte Seiten mit Tabs ════════ */
  var IT = 'assets/mc/item/', BL = 'assets/mc/block/', GU = 'assets/mc/gui/';
  function im(src, c) { return '<img src="' + src + '" alt="" class="' + (c || '') + '">'; }
  function slot(src) { return '<span class="sl">' + (src ? im(src) : '') + '</span>'; }
  function hearts(n) { var h = ''; for (var i = 0; i < 3; i++) h += im(i < n ? GU + 'heart_full.png' : GU + 'heart_container.png', 'ht'); return '<span class="hts">' + h + '</span>'; }
  function grid(cells, out) { return '<span class="cg"><span class="g9">' + cells.map(slot).join('') + '</span><span class="ar"></span>' + slot(out) + '</span>'; }
  function fake(t, c) { return '<span class="fb ' + (c || '') + '">' + esc(t) + '</span>'; }
  function keyc(k) { return '<kbd>' + esc(k) + '</kbd>'; }
  function tip(vis, t, d) { return '<div class="ht-row"><div class="vis">' + vis + '</div><div class="tx"><div class="nm">' + esc(t) + '</div><div class="d">' + esc(d) + '</div></div></div>'; }
  var W = IT + 'wheat.png', HOW = {
    basics: function () { return '<div class="ht-list">' +
      tip(fake('How much health does', 'q') + fake('a Creeper have?', 'q'), 'Read the question', 'Mobs, blocks, items, recipes and more. Every question has one right answer.') +
      tip(fake('20', 'in') + '<span class="two">' + fake('Zombie') + fake('Skeleton') + '</span>', 'Give your answer', 'Type a number, search for a name or pick one of the options.') +
      tip(grid([null, null, null, W, W, W, null, null, null], IT + 'bread.png'), 'Craft it', 'Crafting questions show a recipe. Name the result, or place the items yourself.') +
      tip(hearts(3) + hearts(2), 'Three attempts', 'A wrong answer costs one attempt. True or Myth and Hardcore give you only one.') +
      tip('<span class="rng"><b>10</b></span>', 'Watch the timer', 'The timer shows the seconds left for this attempt.') +
      tip('<span class="two">' + im(IT + 'writable_book.png', 'x2') + im(IT + 'paper.png', 'x2') + '</span>', 'Use a hint', 'Three jokers make a hint free. After that a hint costs points.') +
      tip(im(IT + 'experience_bottle.png', 'x2'), 'Collect points', 'Hard questions and few attempts give the most points.') + '</div>'; },
    modes: function () { return '<div class="ht-list">' + (MCUI.MODES || []).map(function (m) { return m.sec ? '<div class="mc-sec">' + esc(m.sec) + '</div>' : '<div class="ht-row sm"><div class="ic">' + im(m.ic) + '</div><div class="tx"><div class="nm">' + esc(m.n) + '</div><div class="d">' + esc(RULE[m.id] || m.d) + '</div></div></div>'; }).join('') + '</div>'; },
    mp: function () { return '<div class="ht-list">' +
      tip(im(BL + 'grass_block_side.png', 'x2'), 'Create or join a room', 'Pick a room from the list, or use Direct Connection with the invitation code of a friend.') +
      tip(fake('Ready', 'gn'), 'Press Ready', 'The game starts as soon as everyone in the lobby is ready.') +
      tip(fake('Ring the Bell'), 'Ring the bell first', 'Know the answer? Ring the bell. Being first gives bonus points.') +
      tip('<span class="rng"><b>10</b></span>', 'Everyone answers', 'After the bell everyone has a few seconds for one single answer.') +
      tip(im(IT + 'totem_of_undying.png', 'x2'), 'Your totem', 'The totem saves you once per game if you do not answer in time.') +
      tip(im(IT + 'name_tag.png', 'x2'), 'Play fair', 'Names and skins are visible to others. You can report players who break the rules.') + '</div>'; },
    keys: function () { return '<div class="ht-list keys">' + [['Enter', 'Send your answer'], ['T', 'True (True or Myth)'], ['M', 'Myth (True or Myth)'], ['Space', 'Ring the bell in multiplayer'], ['B', 'Open the emote wheel (you can change this key in Settings)'], ['V', 'Switch to first-person view and back'], ['Esc', 'Pause menu, or close a window']].map(function (k) { return '<div class="kr">' + keyc(k[0]) + '<span>' + esc(k[1]) + '</span></div>'; }).join('') + '</div>'; }
  };
  var RULE = { endless: 'No end, no pressure. Choose your topics before you start. Three attempts per question.', blitz: '60 seconds on the clock. Every right answer counts, fast answers give a bonus.', crafting: 'Guess the result of a recipe, build it yourself, or mix both.', hl: 'You see one value. Is the other one higher or lower? Three mistakes end the run.', tf: 'Is the statement true or a myth? One attempt, then you get the explanation.', hardcore: 'One life. No hints. Questions get harder until your first mistake.', daily: 'Five questions, the same for everyone. Come back every day to keep your streak.', riddle: 'One recipe per day with four answers. You have three attempts.', competition: '10 questions, no hints. Your result moves your rank from Copper to Netherite.', challenge: '10 questions. Send the link to friends, they get exactly the same ones.' };
  var how = mk('how', { title: 'How to Play', cls: 'f1', parent: 'title', tabs: [['basics', 'Basics'], ['modes', 'Modes'], ['mp', 'Multiplayer'], ['keys', 'Controls']], foot: rows([[btn('how-done', 'Done', 'w308')]]),
    show: function (c) { c.setTab(MCUI.howTab || 'basics'); MCUI.howTab = null; },
    onTab: function (c, id) { c.inner.innerHTML = HOW[id](); c.list.scrollTop = 0; } });
  how.q('#how-done').onclick = function () { MCUI.back(); };
  textScreen('cred', 'Credits & Attribution', 'set', function (c) {
    c.inner.innerHTML = '<div class="mc-txt"><p>Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</p><p>Minecraft textures and names \u00a9 Mojang Studios / Microsoft.</p><p>Questions and facts are based on content from the Minecraft Wiki (de.minecraft.wiki), licence CC BY-NC-SA 3.0, paraphrased.</p><p>\u00a9 2026\u20132027 Cuma Asal (Aquarius Asal). All rights reserved.</p><p class="dim">The full list of sources and licences is in the Imprint.</p><div style="display:flex;justify-content:center"><button class="mc-btn w150" id="cred-imp"><span>Open Imprint</span></button></div></div>';
    c.q('#cred-imp').onclick = function () { MCUI.show('imp'); };
  });

  /* ════════ Spielstart (Uebergabe an die Spielseite), Themenwahl, Crafting-Variante ════════ */
  MCUI.startGame = function (id, extra) { try { sessionStorage.setItem('mg_mcui_solo', JSON.stringify(Object.assign({ mode: id, t: Date.now() }, extra || {}))); } catch (e) {} location.href = 'play?mode=' + encodeURIComponent(id); };
  MCUI.openView = function (v) { location.href = 'play?view=' + v; };
  var TOPICS = [['Mobs', 'Mobs', IT + 'rotten_flesh.png'], ['Bl\u00f6cke', 'Blocks', BL + 'stone.png'], ['Items', 'Items', IT + 'stick.png'], ['Crafting', 'Crafting', BL + 'crafting_table_front.png'], ['Redstone', 'Redstone', IT + 'redstone.png'], ['Verzauberungen', 'Enchantments', IT + 'enchanted_book.png'], ['Tr\u00e4nke', 'Potions', IT + 'glass_bottle.png'], ['Dimensionen', 'Dimensions', BL + 'netherrack.png'], ['Biome', 'Biomes', BL + 'oak_log.png'], ['Essen & Nahrung', 'Food', IT + 'bread.png'], ['Erze & Ressourcen', 'Ores & Resources', BL + 'diamond_ore.png'], ['Strukturen', 'Structures', BL + 'mossy_cobblestone.png'], ['Gameplay', 'Gameplay', IT + 'iron_sword.png'], ['Spielmechanik', 'Game Mechanics', BL + 'piston_side.png'], ['Geschichte & Updates', 'History & Updates', IT + 'clock_00.png'], ['Weltgenerierung', 'World Generation', IT + 'map.png'], ['Hardcore-Wissen', 'Hardcore Knowledge', IT + 'totem_of_undying.png'], ['Dorfbewohner', 'Villagers', IT + 'emerald.png']];
  var picked = {};
  var tp = mk('topics', { title: 'Choose Topics', cls: 'f5', parent: 'sp', foot: rows([[btn('tp-play', 'Play All Topics', 'w150'), btn('tp-clear', 'Select All', 'w150')], [btn('tp-back', 'Back', 'w308')]]),
    show: function (c) {
      if (!c.filled) { c.filled = true; c.inner.innerHTML = '<div class="tp-grid" role="group" aria-label="Topics">' + TOPICS.map(function (t, i) { return '<button type="button" class="tp" data-i="' + i + '" aria-pressed="false"><span class="cb"></span><img src="' + t[2] + '" alt=""><span class="n">' + esc(t[1]) + '</span></button>'; }).join('') + '</div>'; }
      tpState(); } });
  function tpList() { return TOPICS.filter(function (t) { return picked[t[0]]; }).map(function (t) { return t[0]; }); }
  function tpState() {
    [].forEach.call(tp.inner.querySelectorAll('.tp'), function (b) { b.setAttribute('aria-pressed', picked[TOPICS[+b.dataset.i][0]] ? 'true' : 'false'); });
    var n = tpList().length; tp.q('#tp-play').firstChild.textContent = !n || n === TOPICS.length ? 'Play All Topics' : 'Play ' + n + (n === 1 ? ' Topic' : ' Topics'); tp.q('#tp-clear').firstChild.textContent = n ? 'Clear Selection' : 'Select All';
  }
  tp.inner.addEventListener('click', function (e) { var b = e.target.closest('.tp'); if (!b) return; var k = TOPICS[+b.dataset.i][0]; picked[k] = !picked[k]; MCUI.click(); tpState(); });
  tp.q('#tp-clear').onclick = function () { var n = tpList().length; picked = {}; if (!n) TOPICS.forEach(function (t) { picked[t[0]] = true; }); tpState(); };
  tp.q('#tp-play').onclick = function () { var l = tpList(); MCUI.startGame('endless', { cats: l.length === TOPICS.length ? [] : l }); };
  tp.q('#tp-back').onclick = function () { MCUI.back(); };

  var CV = [['guess', 'Guess', 'You see the recipe and name the result.', IT + 'spyglass.png'], ['build', 'Build', 'You see the result and place the recipe in the grid.', BL + 'crafting_table_front.png'], ['mix', 'Mixed', 'Sometimes guess, sometimes build, in random order.', IT + 'ender_eye.png']];
  var cv = mk('craft', { title: 'Crafting', cls: 'f1', wide: true, parent: 'sp', foot: rows([[btn('cv-play', 'Play', 'w150'), btn('cv-back', 'Back', 'w150')]]), show: function () { cvDraw(); } });
  function cvCur() { var v = ls('mg_craft_mode'); return v === 'build' || v === 'mix' ? v : 'guess'; }
  function cvDraw() { cv.inner.innerHTML = ''; cv.inner.setAttribute('role', 'radiogroup'); CV.forEach(function (o) { var on = o[0] === cvCur(), r = el('div', 'mc-row' + (on ? ' sel' : ''), '<div class="ic"><img src="' + o[3] + '" alt=""></div><div class="tx"><div class="nm">' + o[1] + '</div><div class="d">' + o[2] + '</div></div>'); r.setAttribute('role', 'radio'); r.setAttribute('aria-checked', on ? 'true' : 'false'); r.tabIndex = 0; r.dataset.m = o[0]; cv.inner.appendChild(r); }); }
  function cvPlay() { MCUI.startGame('crafting', { craft: cvCur() }); }
  var cvLast = 0;
  cv.inner.addEventListener('click', function (e) { var r = e.target.closest('.mc-row'); if (!r) return; var same = r.dataset.m === cvCur(), now = Date.now(); ls('mg_craft_mode', r.dataset.m); cvDraw(); if (same && now - cvLast < 400) { MCUI.click(); cvPlay(); } cvLast = now; });
  cv.inner.addEventListener('keydown', function (e) { var r = e.target.closest('.mc-row'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ls('mg_craft_mode', r.dataset.m); cvDraw(); if (e.key === 'Enter') { MCUI.click(); cvPlay(); } } });
  cv.q('#cv-play').onclick = cvPlay; cv.q('#cv-back').onclick = function () { MCUI.back(); };

  /* ════════ My Account + Skin (alles im Minecraft-Stil) ════════ */
  var pv = null;
  function pvStart(h) { pvStop(); try { if (window.MGScene && window.MGSkin) pv = MGScene.createPreview(h, { skin: MGSkin.get(), character: MGSkin.getCharacter() || 'steve' }); } catch (e) {} }
  function pvStop() { if (pv) { try { pv.destroy(); } catch (e) {} pv = null; } }
  window.addEventListener('mg-skin-change', function () { var o = { skin: MGSkin.get(), character: MGSkin.getCharacter() || 'steve' }; [pv, window.__mcSkin].forEach(function (p) { if (p) { try { p.update(o); } catch (e) {} } }); });
  function split(c, right) { c.inner.innerHTML = '<div class="mc-split"><div class="skin mg-preview" aria-label="Your Minecraft skin"></div><div class="col" data-col>' + right + '</div></div>'; pvStart(c.q('.skin')); }
  var me = mk('me', { title: 'My Account', cls: 'f1', wide: true, parent: 'title', foot: rows([[btn('me-done', 'Done', 'w308')]]),
    show: function (c) {
      split(c, '<div class="cap">Player Name</div><input class="mc-field mc-typing" id="me-name" maxlength="20" autocomplete="off" spellcheck="false" aria-label="Player name" placeholder="Steve">' +
        btn('me-skin', 'Skin Customization\u2026', '') + btn('me-prof', 'Profile & Friends\u2026', '') + btn('me-adv', 'Advancements\u2026', '') + btn('me-stat', 'Statistics\u2026', '') + btn('me-rank', 'Leaderboard\u2026', '') + btn('me-login', 'Sign In\u2026', '') +
        '<div class="note">Your name and skin are shown in multiplayer rooms. Signing in with Google saves your progress online.</div>');
      var nm = c.q('#me-name'); nm.value = (window.MGSkin && MGSkin.getName()) || ''; nm.oninput = function () { MGSkin.setName(nm.value.trim()); };
      c.q('#me-skin').onclick = function () { MCUI.show('skin'); };
      [['me-prof', 'profile'], ['me-adv', 'advancements'], ['me-stat', 'stats'], ['me-rank', 'leaderboard'], ['me-login', 'login']].forEach(function (x) { c.q('#' + x[0]).onclick = function () { MCUI.openView(x[1]); }; });
    }, hide: pvStop });
  me.q('#me-done').onclick = function () { MCUI.back(); };
  var SKERR = 'This file is not a valid Minecraft skin. Use a PNG with 64x64 or 64x32 pixels.';
  var sk = mk('skin', { title: 'Skin Customization', cls: 'f1', wide: true, parent: 'me', foot: rows([[btn('sk-done', 'Done', 'w308')]]),
    show: function (c) {
      split(c, btn('sk-up', 'Choose Skin File\u2026', '') + '<input type="file" id="sk-file" accept="image/png" hidden>' + btn('sk-model', '', '') + btn('sk-reset', 'Reset Skin', '') + '<div class="mc-err" id="sk-msg" role="status"></div><div class="note">Skins are PNG files with 64x64 pixels, the same file you use in Minecraft. Your skin stays in this browser and is shown to players in your room.</div>');
      var msg = c.q('#sk-msg'), f = c.q('#sk-file');
      function say(t, ok) { msg.textContent = t; msg.style.color = ok ? '#55ff55' : ''; }
      function upd() { c.q('#sk-model').firstChild.textContent = 'Player Model: ' + (MGSkin.getCharacter() === 'alex' ? 'Alex (slim)' : 'Steve (wide)'); c.q('#sk-reset').disabled = !MGSkin.get(); }
      c.q('#sk-up').onclick = function () { f.click(); };
      f.onchange = function () { var file = f.files && f.files[0]; if (!file) return; MGSkin.fromFile(file).then(function (d) { if (typeof d === 'string') MGSkin.save(d); upd(); say('Skin saved.', true); }).catch(function () { say(SKERR); }); f.value = ''; };
      c.q('#sk-model').onclick = function () { MGSkin.setCharacter(MGSkin.getCharacter() === 'alex' ? 'steve' : 'alex'); upd(); };
      c.q('#sk-reset').onclick = function () { MGSkin.save(null); upd(); say('Skin reset.', true); };
      upd();
    }, hide: pvStop });
  sk.q('#sk-done').onclick = function () { MCUI.back(); };

  /* ════════ Report a Problem ════════ */
  var REP = [['bug', 'Technical Problem'], ['vorschlag', 'Suggestion'], ['cheat', 'Cheating or Rule Break'], ['name', 'Inappropriate Name or Skin'], ['sonstiges', 'Something Else']], rep = { i: 0, text: '', opened: 0 };
  var rp = mk('rep', { title: 'Report a Problem', cls: 'f1', parent: 'set', foot: rows([[btn('rp-send', 'Send Report', 'w150'), btn('rp-back', 'Cancel', 'w150')]]),
    show: function (c) {
      rep.opened = Date.now(); c.inner.innerHTML = '<div class="mc-opts"><div class="cap">What is it about?</div>' + btn('rp-cat', '', 'wide') + '<div class="cap">What happened?</div><textarea class="mc-field mc-area wide" id="rp-text" maxlength="300" aria-label="What happened?"></textarea><div class="note" id="rp-n">0 / 300</div><div class="mc-err wide" id="rp-msg" role="status"></div><div class="note">Please do not write personal data. We send your text and your device type, no IP address. To report a question, use Report during the game.</div></div>';
      var ta = c.q('#rp-text'), cb = c.q('#rp-cat'); ta.value = rep.text;
      function upd() { cb.firstChild.textContent = 'Topic: ' + REP[rep.i][1]; c.q('#rp-n').textContent = ta.value.length + ' / 300'; c.q('#rp-send').disabled = !ta.value.trim(); }
      cb.onclick = function () { rep.i = (rep.i + 1) % REP.length; upd(); }; ta.oninput = function () { rep.text = ta.value; upd(); }; upd(); } });
  rp.q('#rp-back').onclick = function () { MCUI.back(); };
  rp.q('#rp-send').onclick = function () {
    var b = rp.q('#rp-send'), m = rp.q('#rp-msg'); b.disabled = true; m.style.color = ''; m.textContent = '';
    fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: REP[rep.i][0], mode: 'menu', text: rep.text.trim().slice(0, 300), elapsed: Date.now() - rep.opened, website: '', lang: 'en', context: { app: '', device: matchMedia('(pointer: coarse)').matches ? 'mobil' : 'desktop', errors: [], ts: Date.now() } }) })
      .then(function (r) { if (r.status === 429) { m.textContent = 'Please wait a moment before you report again.'; b.disabled = false; return; } if (!r.ok) throw 0; rep.text = ''; rp.q('#rp-text').value = ''; rp.q('#rp-n').textContent = '0 / 300'; m.style.color = '#55ff55'; m.textContent = 'Thank you! Your report was sent.'; })
      .catch(function () { m.textContent = 'The report could not be sent. Please try again later.'; b.disabled = false; });
  };

  /* ════════ Music ════════ */
  var mus = mk('music', { title: 'Music', cls: 'f1', parent: 'set-snd', route: false, foot: rows([[btn('mu-done', 'Done', 'w308')]]), show: function (c) {
    var ok = window.MGConsent && MGConsent.allowed(), src = window.MGSpotify && MGSpotify.toEmbed(window.MG_SPOTIFY_URL);
    if (c.q('iframe') && ok) return;
    if (!src) { c.inner.innerHTML = '<div class="mc-msg">No music is available right now.</div>'; return; }
    if (!ok) { c.inner.innerHTML = '<div class="mc-opts"><div class="note">The music player is from Spotify. It is off because you allowed only necessary storage.</div>' + btn('mu-ok', 'Change Storage Choice\u2026', 'wide') + '</div>'; c.q('#mu-ok').onclick = function () { MCUI.askStorage(true); }; return; }
    c.inner.innerHTML = '<div class="mc-opts"><div class="wide mu"></div><div class="note">The player loads content from Spotify and sends data such as your IP address to Spotify. Change its volume inside the player.</div></div>';
    var f = document.createElement('iframe'); f.src = src; f.title = 'Spotify player'; f.height = 352; f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'; f.style.cssText = 'width:100%;border:0;display:block'; c.q('.mu').appendChild(f); } });
  document.addEventListener('mg-consent', function () { var f = mus.q('iframe'); if (f) f.remove(); if (MCUI.cur() === 'music') MCUI.screens.music.onShow('music'); });
  mus.q('#mu-done').onclick = function () { MCUI.back(); };

  /* ════════ Language ════════ */
  var lg = mk('lng', { title: 'Language', cls: 'f1', parent: 'title', role: 'listbox', foot: rows([[btn('lg-done', 'Done', 'w308')]]),
    show: function (c) { c.inner.innerHTML = ''; [['English', 'English (US)', true]].concat([['Deutsch', 'German'], ['T\u00fcrk\u00e7e', 'Turkish'], ['Fran\u00e7ais', 'French'], ['Espa\u00f1ol', 'Spanish'], ['Italiano', 'Italian'], ['\u0420\u0443\u0441\u0441\u043a\u0438\u0439', 'Russian'], ['Svenska', 'Swedish'], ['Nederlands', 'Dutch'], ['\u4e2d\u6587', 'Chinese']].map(function (l) { return [l[0], l[1] + ' \u2013 Coming soon', false]; })).forEach(function (l) {
      var r = el('div', 'mc-row' + (l[2] ? ' sel' : ''), '<div class="tx" style="padding-right:0"><div class="nm"' + (l[2] ? '' : ' style="color:#808080"') + '>' + esc(l[0]) + '</div><div class="d">' + esc(l[1]) + '</div></div>'); r.style.minHeight = 'calc(24 * var(--u))'; r.setAttribute('role', 'option'); r.setAttribute('aria-selected', l[2] ? 'true' : 'false'); if (!l[2]) r.setAttribute('aria-disabled', 'true'); c.inner.appendChild(r); }); } });
  lg.q('#lg-done').onclick = function () { MCUI.back(); };

  // Speicher-Hinweis im Minecraft-Stil (Confirm-Bildschirm); ersetzt die alte Leiste auf dieser Seite
  // Rueckkehr von der Spielseite mit Meldung, Einladungslink #join=CODE
  var _start = MCUI.start;
  MCUI.start = function () {
    var m = null; try { m = JSON.parse(sessionStorage.getItem('mg_mcui_msg') || 'null'); sessionStorage.removeItem('mg_mcui_msg'); } catch (e) {}
    if (m && !(Date.now() - m.t < 30000)) m = null;
    var j = /^#join=([^&]+)/.exec(location.hash);
    if (j) { var code = ''; try { code = decodeURIComponent(j[1]); } catch (e) {} try { history.replaceState(null, '', '#mp'); } catch (e) {} MCUI.show('mp', true); dcOpen(code, !!(m && /pass/i.test(m.msg))); setTimeout(function () { if (m) dcErr(m.msg); else if (code) $d('dc-err').textContent = ''; }, 40); return; }
    var ng = /^#cl=([\w-]+)$/.exec(location.hash); if (ng) { newsGo = ng[1]; try { history.replaceState(null, '', '#cl'); } catch (e) {} }
    _start(); if (m) MCUI.confirm({ title: 'Disconnected', text: m.msg, yes: 'Back to Room List' });
  };
  MCUI.askStorage = function (force) {
    var C = window.MGConsent; if (!C) return;
    if (!force && C.get() && !(C.allowed() && !C.statsAllowed())) return;
    if (ui.querySelector('.mc-modal')) return;
    MCUI.confirm({ title: 'Storage Notice', text: 'MineGuess stores your settings, profile and progress in this browser. With Accept All, Google Firebase and the music player may load and anonymous error reports are allowed. You can change this in Settings > Privacy.', yes: 'Accept All', no: 'Necessary Only',
      onYes: function () { C.set('all'); }, onNo: function () { C.set('necessary'); } });
  };
})();
