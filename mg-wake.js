/* Hinweis beim Server-Kaltstart: antwortet /health nicht innerhalb weniger Sekunden, erscheint ein kleiner Hinweis.
   Er verschwindet von selbst, sobald der Server antwortet; er blockiert nichts und hat keine Mindestzeit. */
(function (global) {
  'use strict';
  var WAIT = 4000, GIVE_UP = 90000, box = null, done = false, start = Date.now(), timer = 0;
  function show() {
    if (done || box || navigator.onLine === false || !document.body) return;
    box = document.createElement('div'); box.id = 'mg-wake'; box.setAttribute('role', 'status');
    box.textContent = 'Der Server wacht gerade auf. Das kann bis zu einer Minute dauern.';
    document.body.appendChild(box);
  }
  function finish() { done = true; clearTimeout(timer); if (box) { box.remove(); box = null; } }
  function ping() {
    if (done) return;
    if (Date.now() - start > GIVE_UP || navigator.onLine === false) { finish(); return; }
    fetch('health', { cache: 'no-store' }).then(function (r) { if (r.ok) finish(); else setTimeout(ping, 3000); }, function () { setTimeout(ping, 3000); });
  }
  if (!global.fetch || location.protocol === 'file:') return;
  timer = setTimeout(function () { if (document.body) show(); else document.addEventListener('DOMContentLoaded', show); }, WAIT);
  ping();
})(window);
