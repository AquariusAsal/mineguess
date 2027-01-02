// Namenssuche (mg-find.js): "Do you mean" muss gaengige Eingaben auf den richtigen Namen fuehren.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const F = require('../mg-find.js');
const cats = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/mc/names.json'), 'utf8')).categories;
const names = [...new Set(Object.values(cats).flatMap(c => c.en))].map(n => ({ n, keys: [F.fold(n)] }));
const top = (q) => (F.rank(names, q, 8)[0] || { it: {} }).it.n;

test('Suche: Zweitnamen, Wortreihenfolge, Tippfehler', () => {
  for (const [q, want] of [['gold pressure plate', 'Light Weighted Pressure Plate'], ['golden pressure plate', 'Light Weighted Pressure Plate'], ['iron pressure plate', 'Heavy Weighted Pressure Plate'],
    ['workbench', 'Crafting Table'], ['bookcase', 'Bookshelf'], ['enchantment table', 'Enchanting Table'], ['ender eye', 'Eye of Ender'], ['stone cutter', 'Stonecutter'],
    ['piston sticky', 'Sticky Piston'], ['crafing table', 'Crafting Table'], ['enderperl', 'Ender Pearl'], ['skelton', 'Skeleton'], ['brewing stnad', 'Brewing Stand'], ['zombie pigman', 'Zombified Piglin'], ['jack o lantern', "Jack o'Lantern"]]) {
    assert.ok(names.some(x => x.n === want), 'fehlt in names.json: ' + want);
    assert.strictEqual(top(q), want, q);
  }
});
test('Suche: jeder Name findet sich selbst zuerst und gilt als exakt', () => {
  for (const x of names) { const r = F.rank(names, x.n, 1)[0]; assert.ok(r && r.s >= F.EXACT && F.fold(r.it.n).replace(/ /g, '') === F.fold(x.n).replace(/ /g, ''), x.n); }
});
test('Suche: Unsinn bekommt keinen Vorschlag', () => { for (const q of ['xqzt', 'asdfgh', 'hello my friend', '12345']) assert.strictEqual(F.rank(names, q).length, 0, q + ' -> ' + top(q)); });
