/* Raum-Werkzeuge im Multiplayer: QR-Code zum Raum, Streamer-Ansicht (lokal), Ping, Zuschauen, spaeter Einsteigen, Neustart-Hinweis.
   Der QR-Code enthaelt nur den Einladungslink (Raum-Code), nie das Passwort. */
(function (global) {
  'use strict';
  var doc = global.document, main = doc.getElementById('main'), box = doc.querySelector('#lobby-screen .room-code-box');
  if (!main || !box) return;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function room() { return typeof myRoomId === 'string' && myRoomId ? myRoomId : ''; }
  function el(tag, attrs, text) {
    var e = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text) e.textContent = text;
    return e;
  }

  // ── Leiste oben: Ping, Streamer-Ansicht ──
  var bar = el('div', { id: 'mg-roombar', hidden: '' });
  var ping = el('span', { id: 'mg-ping', translate: 'no', title: 'Ping' }, 'Ping – ms');
  var toggle = el('button', { type: 'button', id: 'mg-streamer-btn', 'class': 'btn btn-ghost', 'aria-pressed': 'false' }, 'Streamer-Ansicht');
  var namesRow = el('label', { id: 'mg-names-row' }), names = el('input', { type: 'checkbox', id: 'mg-streamer-names' });
  namesRow.appendChild(names); namesRow.appendChild(el('span', {}, 'Namen verbergen'));
  bar.appendChild(ping); bar.appendChild(toggle); bar.appendChild(namesRow);
  main.insertBefore(bar, main.firstChild);

  // ── QR-Code ──
  var qrBtn = el('button', { type: 'button', id: 'mg-qr-btn', 'class': 'copy-btn', 'aria-expanded': 'false' }, 'QR-Code zeigen');
  var qr = el('canvas', { id: 'mg-qr', role: 'img', 'aria-label': 'QR-Code mit dem Einladungslink', hidden: '' });
  box.appendChild(qrBtn); box.appendChild(qr);
  var qrRoom = '';
  function showQr(on) {
    on = !!(on && room() && global.MGQR && global.MGShare);
    if (on) { qrRoom = room(); MGQR.draw(qr, MGShare.link('multiplayer.html', '?room=' + encodeURIComponent(qrRoom))); }
    qr.hidden = !on; qrBtn.setAttribute('aria-expanded', String(on));
    qrBtn.textContent = on ? 'QR-Code verbergen' : 'QR-Code zeigen';
  }
  qrBtn.addEventListener('click', function () { showQr(qr.hidden); });

  // ── Streamer-Ansicht: Raum-Code, Link und QR weg, grosse Frage, auf Wunsch Namen als Platzhalter ──
  var known = [], rooms = [], changed = [], observer = null;
  function addRoomName(d) { if (d && d.displayName && rooms.indexOf(d.displayName) < 0) rooms.push(d.displayName); }
  socket.on('joined', addRoomName); socket.on('spectating', addRoomName);
  function secrets() {
    var list = [];
    if (typeof roster === 'object') Object.keys(roster).forEach(function (id) { var n = roster[id] && roster[id].name; if (n && known.indexOf(n) < 0) known.push(n); });
    known.forEach(function (n, i) { list.push([n, '•••' + (i + 1)]); });
    rooms.forEach(function (n) { list.push([n, '•••']); });   // Raumname enthaelt oft den Host-Namen
    return list.sort(function (a, b) { return b[0].length - a[0].length; });
  }
  function maskText(node, list) {
    var p = node.parentNode;
    if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName)) return;
    var out = node.nodeValue;
    list.forEach(function (s) {
      if (out.indexOf(s[0]) < 0) return;
      var safe = s[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp('(^|[^\\p{L}\\p{N}_])' + safe + '(?![\\p{L}\\p{N}_])', 'gu'), function (m, before) { return before + s[1]; });
    });
    if (out === node.nodeValue) return;
    if (changed.indexOf(node) < 0) changed.push(node);
    node.mgOrig = node.nodeValue; node.mgMasked = out; node.nodeValue = out;
  }
  function maskTree(root, list) {
    if (root.nodeType === 3) { maskText(root, list); return; }
    var walk = doc.createTreeWalker(root, 4), nodes = [], n;
    while ((n = walk.nextNode())) nodes.push(n);
    nodes.forEach(function (t) { maskText(t, list); });
  }
  function setNames(on) {
    if (on && !observer) {
      observer = new MutationObserver(function (muts) {
        var list = secrets();
        muts.forEach(function (m) {
          if (m.type === 'characterData') maskText(m.target, list);
          else Array.prototype.forEach.call(m.addedNodes, function (a) { maskTree(a, list); });
        });
      });
      observer.observe(doc.body, { subtree: true, childList: true, characterData: true });
      maskTree(doc.body, secrets());
    } else if (!on && observer) {
      observer.disconnect(); observer = null;
      changed.forEach(function (t) { if (t.nodeValue === t.mgMasked) t.nodeValue = t.mgOrig; });
      changed = [];
    }
  }
  function apply() {
    var on = ls('mg_streamer') === '1', hide = on && ls('mg_streamer_names') === '1';
    doc.body.classList.toggle('mg-streamer', on);
    toggle.setAttribute('aria-pressed', String(on));
    namesRow.hidden = !on; names.checked = ls('mg_streamer_names') === '1';
    if (on) showQr(false);
    setNames(hide);
  }
  toggle.addEventListener('click', function () { save('mg_streamer', ls('mg_streamer') === '1' ? '0' : '1'); apply(); });
  names.addEventListener('change', function () { save('mg_streamer_names', names.checked ? '1' : '0'); apply(); });

  // ── Eigener Ping (misst der Server ueber sync_ping, kommt als ping_info zurueck) ──
  socket.on('ping_info', function (d) { var ms = d && Number(d.rtt); ping.textContent = ms >= 0 ? 'Ping ' + Math.round(ms) + ' ms' : 'Ping – ms'; });
  socket.on('disconnect', function () { ping.textContent = 'Ping – ms'; });

  // ── Hinweis-Zeile im Raum: Zuschauer oder "ab der naechsten Frage" ──
  var info = el('div', { id: 'mg-roominfo', role: 'status', hidden: '' }), infoText = el('span', {});
  var leave = el('button', { type: 'button', id: 'mg-spec-leave', 'class': 'btn btn-ghost' }, 'Zuschauen beenden');
  info.appendChild(infoText); info.appendChild(leave); main.insertBefore(info, bar.nextSibling);
  var spectating = false, waitRound = null, isWaiting = false;
  function paint() {
    doc.body.classList.toggle('mg-spectator', spectating);
    doc.body.classList.toggle('mg-waiting', !spectating && isWaiting);
    info.hidden = !(spectating || isWaiting) || !room();
    infoText.textContent = spectating ? 'Du schaust nur zu.' : 'Du spielst ab der nächsten Frage mit.';
    leave.hidden = !spectating;
  }
  function backToStart() {
    spectating = false; isWaiting = false; waitRound = null;
    myRoomId = null; Object.keys(roster).forEach(function (k) { delete roster[k]; });
    clearInterval(nextInterval); el2('result-panel').classList.remove('show');
    hide('lobby-screen'); hide('game-screen'); show('join-screen');
    el2('room-status').textContent = 'Multiplayer'; myPhase = 'idle'; mpGameStarted = false;
    paint(); requestPublicRooms();
  }
  function el2(id) { return doc.getElementById(id); }
  var SPEC_ERR = { not_found: 'Dieser Raum wurde nicht gefunden.', off: 'Zuschauen ist in diesem Raum ausgeschaltet.', full: 'Es schauen schon zu viele zu.',
    password: 'Falsches Passwort.', banned: 'Du kannst diesem Raum gerade nicht beitreten.', rate: 'Bitte kurz warten.' };
  function spectate(roomId, password) {
    if (!roomId) { showToast('Bitte Raum-Code eingeben'); return; }
    socket.emit('spectate_room', { roomId: roomId, password: password || null });
  }
  socket.on('spectating', function (d) {
    spectating = true; myId = null; myRoomId = d.roomId; hostId = d.hostId;
    clearSession(); if (d.settings) applySettings(d.settings);
    Object.keys(roster).forEach(function (k) { delete roster[k]; });
    (d.players || []).forEach(function (p) { roster[p.id] = p; });
    syncRoster(); sceneInit(); sceneSync();
    el2('room-status').textContent = (window.roomLabel ? window.roomLabel(d) : d.displayName) || '';
    el2('lobby-code').textContent = d.roomId;
    hide('join-screen'); show('lobby-screen'); paint();
  });
  socket.on('spectate_error', function (d) { showToast(SPEC_ERR[d && d.code] || 'Zuschauen ist gerade nicht möglich.', 4000); });
  socket.on('spectate_ended', function (d) {
    if (!spectating) return;
    if (d && d.reason === 'off') showToast('Der Host hat das Zuschauen ausgeschaltet.', 4000);
    backToStart();
  });
  socket.on('room_closed', function () { if (spectating) { spectating = false; paint(); } });
  leave.addEventListener('click', function () { socket.emit('leave_room'); });

  // spaeter eingestiegen: bis zur naechsten Frage nur zusehen
  socket.on('room_state', function (d) {
    var me = !spectating && d && (d.players || []).filter(function (p) { return p.id === myId; })[0];
    isWaiting = !!(me && me.waiting); if (!isWaiting) waitRound = null;
    paint();
  });
  socket.on('question', function (q) {
    if (!isWaiting || !q) return;
    if (waitRound === null) waitRound = q.roundNum;
    else if (q.roundNum !== waitRound) { isWaiting = false; waitRound = null; paint(); }
  });
  socket.on('answer_rejected', function (d) { if (d && d.reason === 'wait') showToast('Du spielst ab der nächsten Frage mit.', 2500); });
  socket.on('joined', function () { spectating = false; paint(); });

  // Knopf "Nur zuschauen" beim Beitreten mit Code
  var joinBtn = doc.querySelector('#tab-private button[onclick="joinPrivateRoom()"]');
  if (joinBtn) {
    var watch = el('button', { type: 'button', id: 'mg-spec-join', 'class': 'btn btn-ghost' }, 'Nur zuschauen');
    watch.addEventListener('click', function () { spectate(el2('input-room-code').value.trim().toLowerCase(), el2('input-join-pw').value.trim()); });
    joinBtn.parentNode.insertBefore(watch, joinBtn.nextSibling);
  }

  // ── Ankuendigung vor Neustarts (feste Texte, kein Freitext) ──
  var NOTICE = { restart_10: 'Der Server startet in etwa 10 Minuten neu.', restart_5: 'Der Server startet in etwa 5 Minuten neu.',
    restart_1: 'Der Server startet in etwa 1 Minute neu.', restart_now: 'Der Server startet jetzt neu. Lade die Seite gleich neu.',
    maintenance: 'Bald folgt eine Wartung am Server.', cancelled: 'Der angekündigte Neustart ist abgesagt.' };
  var notice = el('div', { id: 'mg-notice', role: 'alert', hidden: '' }), noticeText = el('span', {});
  var close = el('button', { type: 'button', 'class': 'btn btn-ghost' }, 'Verstanden');
  notice.appendChild(noticeText); notice.appendChild(close); doc.body.appendChild(notice);
  close.addEventListener('click', function () { notice.hidden = true; });
  socket.on('server_notice', function (d) {
    var t = d && NOTICE[d.code];
    if (!t) return;
    noticeText.textContent = t; notice.hidden = false;
  });

  setInterval(function () {
    var code = room();
    var isH = false; try { isH = !!(hostId && hostId === myId); } catch (e) {}
    bar.hidden = !code || !(isH || ls('mg_streamer') === '1');   // Technik (Ping, Streamer-Ansicht) nur fuer den Host
    if (!code) info.hidden = true;
    if (code !== qrRoom && !qr.hidden) showQr(false);
  }, 800);
  apply();
  global.MGRoomTools = { apply: apply, spectate: spectate };
})(window);
