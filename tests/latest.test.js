// Startseiten-Kasten "neuestes Update": der erste Eintrag von news.html muss lesbar sein.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { parse } = require('../mg-latest.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'news.html'), 'utf8');

test('News: erster Eintrag hat Slug, Datum, Titel und Anriss', () => {
  const n = parse(html);
  assert.ok(n, 'kein Eintrag gefunden');
  assert.ok(html.includes('id="' + n.slug + '"') && n.slug !== 'slug', 'Slug');
  assert.match(n.date, /\d{4}$/);
  assert.ok(n.title.length > 5 && n.excerpt.length > 20 && !/[<>]/.test(n.title + n.excerpt));
});

test('News: Eintraege stehen neueste zuerst, ohne Eintrag kommt null', () => {
  const dates = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<time datetime="(\d{4}-\d\d-\d\d)"/g)].map((m) => m[1]);
  assert.strictEqual(dates[0], dates.slice().sort().reverse()[0]);
  assert.strictEqual(parse('<main></main>'), null);
});
