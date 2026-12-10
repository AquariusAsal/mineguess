/* Teilen mit Link: System-Teilen (Web Share API), sonst Zwischenablage. Der Text enthaelt keine Namen oder persoenlichen Daten. */
(function (global) {
  'use strict';
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function link(page, query) { return location.origin + location.pathname.replace(/[^/]*$/, '') + page + (query || ''); }
  var SITE = 'https://mineguess.com';   // Ergebnisse verweisen immer auf die eigene Adresse
  function toast(msg) { if (typeof global.showToast === 'function') global.showToast(msg, 2500); }
  function copy(text) {
    if (!navigator.clipboard) { toast('Kopieren nicht möglich'); return Promise.resolve('fail'); }
    return navigator.clipboard.writeText(text).then(function () { toast('Kopiert!'); return 'copied'; }, function () { toast('Kopieren nicht möglich'); return 'fail'; });
  }
  function send(text) {
    if (!navigator.share) return copy(text);
    return navigator.share({ text: text }).then(function () { return 'shared'; }, function (e) { return e && e.name === 'AbortError' ? 'cancel' : copy(text); });
  }
  function date() { try { return new Date().toLocaleDateString((global.MGI18n && MGI18n.lang) || 'de'); } catch (e) { return ''; } }
  // lines: Ergebniszeilen unter der Kopfzeile "MineGuess · Modus · Datum"
  function result(mode, lines) { return send(['MineGuess · ' + t(mode) + ' · ' + date()].concat(lines.filter(Boolean), SITE).join('\n')); }
  // "x % haben das gewusst": erst nach der Aufloesung aufrufen. Zu wenige Antworten oder Fehler = keine Anzeige.
  function knew(after, id) {
    if (!after || !after.parentNode) return;
    var box = after.parentNode.querySelector('.mg-knew');
    if (!box) { box = document.createElement('div'); box.className = 'mg-knew'; after.parentNode.insertBefore(box, after.nextSibling); }
    box.textContent = ''; box.hidden = true;
    var want = String(Number(id) || 0); box.setAttribute('data-q', want);
    if (want === '0') return;
    fetch('api/question-stats?id=' + want).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.enough || box.getAttribute('data-q') !== want) return;
      box.textContent = Math.round(j.pct) + ' % haben das gewusst'; box.hidden = false;
    }).catch(function () {});
  }
  global.MGShare = { send: send, result: result, link: link, knew: knew };
})(window);
