// News/Changelog-Daten aus news.html (Quelle bleibt news.html; die News-Regel gilt unveraendert).
// Parser fuer <article class="news-post" id data-cat data-tile>: Datum, Titel, Kurztext, Bild, Abschnitte (h3 + ul/li). Gecacht nach Aenderungszeit der Datei.
'use strict';
const fs = require('fs');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', mdash: '—', ndash: '–', hellip: '…' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] !== undefined ? ENT[e.toLowerCase()] : m;
});
const text = (h) => decode(String(h).replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
const attr = (tag, name) => { const m = new RegExp('\\b' + name + '="([^"]*)"', 'i').exec(tag); return m ? decode(m[1]) : null; };

function parse(html) {
  html = String(html).replace(/<!--[\s\S]*?-->/g, '');
  const out = [];
  const re = /<article\b([^>]*class="[^"]*\bnews-post\b[^"]*"[^>]*)>([\s\S]*?)<\/article>/gi;
  let m;
  while ((m = re.exec(html))) {
    const head = m[1], body = m[2];
    const id = attr(head, 'id'); if (!id) continue;
    const time = /<time\b[^>]*datetime="([^"]+)"/i.exec(body);
    const title = /<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(body);
    const afterTitle = title ? body.slice(body.indexOf(title[0]) + title[0].length) : body;
    const sum = /<p\b(?![^>]*class="meta")[^>]*>([\s\S]*?)<\/p>/i.exec(afterTitle);
    const img = /<img\b[^>]*\bsrc="([^"]+)"/i.exec(body);
    const images = [];
    for (const f of body.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure>/gi)) { const t = /<img\b[^>]*>/i.exec(f[1]); const src = t && attr(t[0], 'src'); const cap = /<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i.exec(f[1]); if (src) images.push({ src, alt: attr(t[0], 'alt') || '', caption: cap ? text(cap[1]) : '' }); }
    const sections = [];
    const sre = /<h3\b[^>]*>([\s\S]*?)<\/h3>\s*<ul\b[^>]*>([\s\S]*?)<\/ul>/gi; let s;
    while ((s = sre.exec(body))) {
      const t = text(s[1]);
      sections.push({ key: t.toLowerCase().replace(/[^a-z]+/g, '') || 'other', title: t, items: [...s[2].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(x => text(x[1])).filter(Boolean) });
    }
    out.push({ id, date: time ? time[1] : null, title: title ? text(title[1]) : id, summary: sum ? text(sum[1]) : '',
      categories: (attr(head, 'data-cat') || '').split(/\s+/).filter(Boolean), image: img ? img[1] : null, images, tile: attr(head, 'data-tile'), sections });
  }
  return out;
}

function create(file) {
  let cache = { mtime: 0, list: [] };
  return {
    list() {
      try {
        const st = fs.statSync(file);
        if (st.mtimeMs !== cache.mtime) cache = { mtime: st.mtimeMs, list: parse(fs.readFileSync(file, 'utf8')) };
      } catch (e) { /* Datei fehlt: letzte Liste behalten */ }
      return cache.list;
    },
  };
}
module.exports = { create, parse };
