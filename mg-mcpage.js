/* MineGuess: Rechts- und Textseiten (Impressum, Datenschutz, Barrierefreiheit) im Minecraft-Stil: Kopfzeile mit Titel, Sprachen und Done.
   news.html dient nur noch als Datenquelle fuer /api/news: Besucher landen im Changelogs-Bildschirm. */
(function () {
  'use strict';
  var d = document, H = d.documentElement;

  if (/news(\.html)?$/.test(location.pathname)) { location.replace('./#cl' + (location.hash.length > 1 ? '=' + location.hash.slice(1) : '')); return; }
  H.classList.add('mcskin', 'mcpage');
  function scale() { var s = Math.max(2, Math.min(4, Math.floor(Math.min(innerWidth / 560, innerHeight / 350)))); H.style.setProperty('--u', s + 'px'); }
  scale(); addEventListener('resize', scale);
  d.addEventListener('DOMContentLoaded', function () {
    var b = d.createElement('div'); b.className = 'mcg-bar'; var cur = H.getAttribute('data-lang') || 'en';
    b.innerHTML = '<span class="t"></span><span class="st"></span><span class="lg" role="group" aria-label="Language">' + ['en', 'de', 'tr'].map(function (l) { return '<button type="button" class="mc-btn" data-l="' + l + '"' + (l === cur ? ' disabled' : '') + '><span>' + l.toUpperCase() + '</span></button>'; }).join('') + '</span><button type="button" class="mc-btn" data-x><span>Done</span></button>';
    function title() { b.querySelector('.t').textContent = d.title.split(/ [–-] /)[0]; } setTimeout(title, 0); d.body.insertBefore(b, d.body.firstChild);
    b.onclick = function (e) { var k = e.target.closest('button'); if (!k) return; if (k.dataset.l) { MGLegal.show(k.dataset.l); [].forEach.call(b.querySelectorAll('[data-l]'), function (n) { n.disabled = n === k; }); title(); } else if (history.length > 1 && d.referrer.indexOf(location.origin) === 0) history.back(); else location.href = './'; };
  });
})();
