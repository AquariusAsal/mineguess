/* MineGuess anonyme Fehlerberichte und Abbruch-Zaehler. Gesendet wird NUR mit Einwilligung (MGConsent.statsAllowed),
   ohne IDs, Namen, Eingaben, Raumcodes oder Query-Strings. Jeder Schritt und jeder Fehler hoechstens einmal je Seitenaufruf. */
(function (global) {
  'use strict';
  var sent = {}, errors = 0, version = '';
  var page = (location.pathname.split('/').pop() || 'index.html').replace(/^play$/, 'game.html').replace(/^room$/, 'multiplayer.html').replace(/[^A-Za-z0-9._-]/g, '');
  if (!/\.html$/.test(page)) page = 'index.html';
  try { if (global.caches) caches.keys().then(function (k) { k.forEach(function (n) { var m = /^mineguess-(v\d+)$/.exec(n); if (m) version = m[1]; }); }).catch(function () {}); } catch (e) {}
  function allowed() { return !!(global.MGConsent && MGConsent.statsAllowed()); }
  function post(url, body) {
    if (!allowed()) return false;
    body.consent = true;
    try { fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true, body: JSON.stringify(body) }).catch(function () {}); } catch (e) {}
    return true;
  }
  function step(name) { if (!sent[name] && post('/api/funnel', { step: name })) sent[name] = true; }
  function clean(s) {
    return String(s || '').replace(/\b[a-z]+:\/\/\S+/gi, '<url>').replace(/\S+@\S+/g, '<mail>').replace(/(["'`])(?:(?!\1).)*\1/g, '<text>')
      .replace(/\?\S+/g, '').replace(/\b[A-Za-z0-9_-]{16,}\b/g, '<id>').replace(/\d+/g, '<n>').slice(0, 160);
  }
  // nur eigene Dateien (gleiche Herkunft): Dateiname ohne Pfad und Query
  function own(url) {
    var s = String(url || '');
    if (s.indexOf(location.origin + '/') !== 0) return null;
    return s.slice(location.origin.length).split(/[?#]/)[0].split('/').pop() || page;
  }
  function report(err, message, url, line) {
    var file = own(url);
    if (file === null && err && err.stack) {
      var i = String(err.stack).indexOf(location.origin + '/');
      var m = i >= 0 && /^(.*?):(\d+):\d+/.exec(String(err.stack).slice(i).split('\n')[0]);
      if (m) { file = own(m[1]); line = Number(m[2]); }
    }
    if (file === null) return;   // fremde oder unbekannte Quelle (z. B. Erweiterungen)
    var type = String((err && err.name) || 'Error').replace(/[^A-Za-z]/g, '').slice(0, 30) || 'Error';
    var msg = clean((err && err.message) || message), key = type + '|' + msg + '|' + file + '|' + line;
    if (sent[key] || errors >= 5) return;
    if (post('/api/client-error', { type: type, message: msg, file: file, line: Math.max(0, parseInt(line, 10) || 0), page: page, version: version })) { sent[key] = true; errors++; }
  }
  global.addEventListener('error', function (e) { if (e && e.message) report(e.error, e.message, e.filename, e.lineno); });
  global.addEventListener('unhandledrejection', function (e) { var r = e && e.reason; if (r && r.stack) report(r, r.message, '', 0); });

  // Schritte: vorhandene globale Funktionen umhuellen (nach den Seiten-Skripten)
  function hook(name, s) {
    var f = global[name];
    if (typeof f !== 'function') return;
    global[name] = function () { step(s); return f.apply(this, arguments); };
  }
  // Startseite: Aufruf zaehlen, dazu ob ueber den YouTube-Link (?von=yt) gekommen. Neue Besucher stimmen erst nach dem
  // Laden zu, deshalb auch beim Zustimmen zaehlen (je Seitenaufruf hoechstens einmal).
  function visit() {
    step('start_open');
    if (/[?&]von=yt(&|$)/.test(location.search || '')) step('from_youtube');
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (page === 'index.html') { visit(); document.addEventListener('mg-consent', visit); }
    if (page === 'game.html') {
      step('open');
      hook('actualStartMode', 'mode_selected'); hook('recordCatStat', 'first_answer');
      ['showBlitzEnd', 'showChallengeEnd', 'showHardcoreEnd', 'showDailyEnd', 'showCompEnd'].forEach(function (n) { hook(n, 'round_finished'); });
    }
    if (page === 'multiplayer.html') {
      step('multiplayer_open');
      var sock = null; try { sock = socket; } catch (e) {}
      if (!sock) return;
      var created = false;
      if (sock.onAnyOutgoing) sock.onAnyOutgoing(function (ev) {
        if (ev === 'create_room' || ev === 'create_class') created = true;
        else if (ev === 'join_room' || ev === 'join_class') created = false;
        else if (ev === 'submit_answer') step('first_answer');
      });
      sock.on('joined', function (d) { if (!d || !d.rejoined) step(created ? 'room_created' : 'room_joined'); });
      sock.on('game_over', function () { step('round_finished'); });
    }
  });
  global.MGTel = { step: step, report: report, clean: clean };
})(window);
