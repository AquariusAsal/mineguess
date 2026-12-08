const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { entries, latest, payload } = require('../tools/discord-news.js');

const news = () => fs.readFileSync(path.join(__dirname, '..', 'news.html'), 'utf8');

test('Discord: neuester Eintrag aus news.html passt in eine Nachricht', () => {
  const e = latest(news());
  assert.ok(e && e.id && e.title && e.sections.length);
  const p = payload(e);
  assert.ok(p.embeds[0].description.length <= 4096);
  assert.ok(p.embeds[0].url.endsWith('#' + e.id));
  assert.deepStrictEqual(p.allowed_mentions, { parse: [] });
});

test('Discord: Kommentare ignorieren, Entitaeten lesen, lange Listen kuerzen', () => {
  const li = '<li>Tom &amp; Jerry</li>'.repeat(600);
  const e = latest(`<!-- <article id="x"> --><article class="news-post" id="neu"><h2>A &middot; B</h2><p>S</p><h3>New</h3><ul>${li}</ul></article>`);
  assert.strictEqual(e.id, 'neu');
  assert.strictEqual(e.title, 'A · B');
  assert.strictEqual(e.sections[0].items[0], 'Tom & Jerry');
  const d = payload(e).embeds[0].description;
  assert.ok(d.length <= 4096 && d.includes('Read the full list'));
});

test('Discord: auch alle alten Eintraege sind vollstaendig und passen', () => {
  const html = news().replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
  const all = entries(html);
  const articles = html.match(/<article\b[\s\S]*?<\/article>/g) || [];
  assert.strictEqual(all.length, articles.length);
  const items = all.reduce((n, e) => n + e.sections.reduce((m, s) => m + s.items.length, 0), 0);
  assert.strictEqual(items, (articles.join('').match(/<li\b/g) || []).length, 'ein Listenpunkt wird nicht erfasst');
  for (const e of all) assert.ok(e.date && payload(e).embeds[0].description.length <= 4096, e.id);
});
