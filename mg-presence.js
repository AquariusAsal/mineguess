/* Aktive Spieler je Modus (game.html): meldet den aktuellen Modus anonym (Zufalls-ID nur im Speicher dieses Tabs) und zeigt
   die echten Zahlen des Servers auf den Moduskarten. Bei Fehler oder offline wird nichts angezeigt. */
(function (global) {
  'use strict';
  var MODES = ['endless', 'blitz', 'crafting', 'multiplayer', 'ranked', 'daily', 'higherlower', 'challenge', 'tf', 'hardcore'];
  var id = '', abc = 'abcdefghijklmnopqrstuvwxyz0123456789', every = 20000, sentAt = 0, sentMode = null, busy = false;
  for (var i = 0; i < 24; i++) id += abc.charAt(Math.floor(Math.random() * abc.length));

  function visible(n) { return !!n && !n.hidden && !n.classList.contains('hidden') && n.style.display !== 'none'; }
  function mode() {
    var hl = document.getElementById('mg-hl');
    if (hl && !hl.hidden) return 'higherlower';
    var game = document.getElementById('game-wrapper');
    if (!game || game.style.display === 'none' || !game.style.display) return 'menu';
    var m = ''; try { m = gameMode; } catch (e) {}   // globale Variable aus game.html
    if (m === 'competition') m = 'ranked';
    return MODES.indexOf(m) >= 0 && m !== 'multiplayer' ? m : 'menu';
  }
  function modeOfCard(card) {
    var o = card.getAttribute('onclick') || '', m = o.match(/selectMode\('([a-z]+)'\)/);
    if (m) return m[1] === 'competition' ? 'ranked' : m[1];
    if (/MGHL/.test(o)) return 'higherlower';
    if (/playChallenge/.test(o)) return 'challenge';
    return /multiplayer\.html/.test(o) ? 'multiplayer' : '';
  }
  function show(counts) {
    [].forEach.call(document.querySelectorAll('#mode-screen .mode-card'), function (card) {
      var n = counts ? counts[modeOfCard(card)] : undefined, el = card.querySelector('.mode-count');
      if (typeof n !== 'number' || n <= 0) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('span'); el.className = 'mode-count'; card.appendChild(el); }
      if (el.getAttribute('data-n') === String(n)) return;
      el.setAttribute('data-n', String(n)); el.classList.toggle('zero', n === 0);
      el.innerHTML = '<i aria-hidden="true"></i><b aria-hidden="true">' + n + '</b><span class="mc-sr">' + n + ' Spieler aktiv</span>';
    });
  }
  function send() {
    if (busy || document.hidden || !global.fetch) return;
    busy = true; sentAt = Date.now(); sentMode = mode();
    fetch('/api/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, mode: sentMode }), cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('presence'); return r.json(); })
      .then(function (d) { if (d.interval > 5) every = d.interval * 1000; show(d.modes); })
      .catch(function () { show(null); })
      .then(function () { busy = false; });
  }
  document.addEventListener('DOMContentLoaded', function () {
    send();
    setInterval(function () { if (mode() !== sentMode || Date.now() - sentAt >= every) send(); }, 1500);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) send(); });
    global.addEventListener('offline', function () { show(null); });
    global.addEventListener('pagehide', function () {
      try { navigator.sendBeacon('/api/presence', new Blob([JSON.stringify({ id: id, mode: 'menu' })], { type: 'application/json' })); } catch (e) {}
    });
  });
})(window);
