/* Startseite: neuestes Update. Einzige Quelle ist der erste Artikel in news.html. Fehler oder offline: Kasten bleibt weg. */
(function (global) {
  'use strict';
  var ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&middot;': '·' };
  function text(html) {
    return html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|#39|middot);/g, function (e) { return ENT[e]; }).replace(/\s+/g, ' ').trim();
  }
  function parse(html) {
    var a = /<article class="news-post" id="([a-z0-9-]+)"[^>]*>([\s\S]*?)<\/article>/.exec(String(html).replace(/<!--[\s\S]*?-->/g, ''));
    if (!a) return null;
    var date = /<time\b[^>]*>([\s\S]*?)<\/time>/.exec(a[2]), title = /<h2>([\s\S]*?)<\/h2>/.exec(a[2]), first = /<p>([\s\S]*?)<\/p>/.exec(a[2]);
    if (!date || !title) return null;
    return { slug: a[1], date: text(date[1]), title: text(title[1]), excerpt: first ? text(first[1]) : '' };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { parse: parse }; return; }

  var box = global.document.getElementById('mg-latest');
  if (!box || !global.fetch || navigator.onLine === false) return;
  fetch('news.html', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
    var n = parse(html);
    if (!n) return;
    ['date', 'title', 'excerpt'].forEach(function (k) { box.querySelector('.mgl-' + k).textContent = n[k]; });
    box.href = 'news.html#' + n.slug;
    box.hidden = false;
  }).catch(function () {});
})(this);
