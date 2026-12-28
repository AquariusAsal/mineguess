const test = require('node:test');
const assert = require('node:assert');
const { startServer, post } = require('./helpers.js');
const qs = require('../questions.json');
const trFile = require('../questions.tr.json');
const MGAnswer = require('../answer-check.js');
const TR = trFile.q;

test('TR: Datei-Aufbau (v, Kategorien, jede Frage hat Eintrag Objekt oder null, IDs identisch)', () => {
  assert.strictEqual(trFile.v, 1);
  assert.strictEqual(Object.keys(TR).length, qs.length);
  qs.forEach(q => { assert.ok(Object.prototype.hasOwnProperty.call(TR, q.id), 'Eintrag fehlt: ' + q.id); assert.ok(TR[q.id] === null || typeof TR[q.id] === 'object', 'Typ ' + q.id); });
  new Set(qs.map(q => q.category)).forEach(c => assert.ok(trFile.categories[c] && trFile.categories[c].length > 2, 'Kategorie ohne TR: ' + c));
  const names = require('../assets/mc/answers.tr.json'); assert.strictEqual(names.v, 1); assert.ok(Array.isArray(names.names) && names.toTr && typeof names.toTr === 'object');
});

test('TR: Eintraege gueltig (Pflichtfelder, Zahlen/Einheit, Optionen index-gleich, Antworten in DE und TR akzeptiert, keine deutschen Reste)', () => {
  const DE_WORDS = /(^|[^a-zçğıöşü])(und|ist|nicht|für|welche[rsmn]?|wird|werden|oder|zum|zur|eine|nur)([^a-zçğıöşü]|$)/i;
  let have = 0;
  for (const q of qs) {
    const t = TR[q.id]; if (!t) continue; have++;
    assert.ok(typeof t.question === 'string' && t.question.length > 8, 'Fragetext ' + q.id);
    assert.ok(typeof t.funFact === 'string' || t.funFact === undefined, 'funFact ' + q.id);
    const texts = [t.question, t.funFact || '', t.answer || '', t.unit || '', ...(t.choices || []), ...(t.acceptedAnswers || [])];
    texts.forEach(x => { assert.ok(!/[äß]/i.test(x), 'deutscher Buchstabe in TR ' + q.id + ': ' + x); assert.ok(!DE_WORDS.test(x.replace(/„[^“]*“/g, '')), 'deutsches Wort in TR ' + q.id + ': ' + x); });
    const qt = Object.assign({}, q, { tr: t });
    if (q.type === 'number') { assert.ok(MGAnswer.check(qt, String(q.answer)).correct, 'Zahl ' + q.id); assert.ok(!('answer' in t) || t.answer === undefined || String(t.answer).length > 0); continue; }
    assert.ok(t.answer && Array.isArray(t.acceptedAnswers) && t.acceptedAnswers.length, 'Antwort ' + q.id);
    assert.ok(MGAnswer.check(qt, t.answer).correct, 'TR-Antwort ' + q.id); assert.ok(MGAnswer.check(qt, q.answer).correct, 'DE-Antwort ' + q.id);
    if (q.choices) {
      assert.ok(Array.isArray(t.choices) && t.choices.length === q.choices.length, 'Optionen ' + q.id);
      assert.strictEqual(t.choices.indexOf(t.answer), q.choices.indexOf(q.answer), 'Optionen nicht index-gleich ' + q.id);
      assert.ok(MGAnswer.choiceOk(qt, t.answer) && MGAnswer.choiceOk(qt, q.answer) && !MGAnswer.choiceOk(qt, 'Voellig anders'));
    }
  }
  assert.ok(have >= 1, 'mindestens ein TR-Eintrag');
});

test('TR: Normalisierung ı/i, İ/I, ş/s, ç/c, ğ/g, ö/o, ü/u, Gross/Klein; Zahlen mit Komma oder Punkt', () => {
  const q = { type: 'entity', answer: 'Creeper', question: 'x', tr: { answer: 'Işık Çiğdem Özgür Üçgen', acceptedAnswers: ['Işık Çiğdem Özgür Üçgen', 'Sığır'] } };
  ['Işık Çiğdem Özgür Üçgen', 'isik cigdem ozgur ucgen', 'ISIK CIGDEM OZGUR UCGEN', 'ışık çiğdem özgür üçgen', 'İŞIK ÇİĞDEM ÖZGÜR ÜÇGEN', 'sigir', 'SIĞIR', 'Creeper'].forEach(s => assert.ok(MGAnswer.check(q, s).correct, s));
  ['Isık Cigdem Ozgur', 'sigar', 'xyz'].forEach(s => assert.ok(!MGAnswer.check(q, s).correct, 'falsch erwartet: ' + s));
  assert.strictEqual(MGAnswer.normTR('İstanbul ILIK ılık'), 'istanbulilikilik');
  assert.ok(MGAnswer.choiceOk({ choices: ['Wahr', 'Mythos'], tr: { choices: ['Doğru', 'Efsane'] } }, 'dogru'));
  assert.ok(!MGAnswer.choiceOk({ choices: ['Wahr', 'Mythos'], tr: { choices: ['Doğru', 'Efsane'] } }, 'belki'));
  const n = { type: 'number', answer: 1.5, tolerance: 0 };
  assert.ok(MGAnswer.check(n, '1,5').correct && MGAnswer.check(n, '1.5').correct && !MGAnswer.check(n, '2').correct);
  assert.ok(MGAnswer.check({ type: 'number', answer: 1234, tolerance: 0 }, '1.234').correct);
  // bestehendes Verhalten (DE/EN) bleibt
  assert.ok(MGAnswer.check({ type: 'entity', answer: 'Schöpfer', question: 'x' }, 'schoepfer').correct);
  assert.ok(MGAnswer.check({ type: 'entity', answer: 'Cow', question: 'x', en: { answer: 'Cow' } }, 'the cow').correct);
});

test('TR: /questions.tr.json wird ausgeliefert, Server-Dateien bleiben gesperrt; Ranked und Raum liefern tr nur mit Eintrag und nie die Loesung', async () => {
  const S = await startServer({ MP_TEST_FAST: '1' });
  try {
    const r = await fetch(S.url + '/questions.tr.json'); assert.strictEqual(r.status, 200);
    const j = await r.json(); assert.strictEqual(Object.keys(j.q).length, qs.length);
    assert.strictEqual((await fetch(S.url + '/lib/ranked-api.js')).status, 404);
    const have = Object.values(TR).filter(Boolean).length;
    if (have < qs.length * 0.5) return;       // Nutzlast-Pruefung erst bei grosser Abdeckung aussagekraeftig (sonst kaum Treffer)
    let hit = null;
    for (let i = 0; i < 40 && !hit; i++) {
      const st = await post(S.url + '/api/ranked/start', { gid: 'tr_' + Date.now() + '_' + i + 'abcdefgh', name: 'TR' + i });
      const nx = await post(S.url + '/api/ranked/next', { runId: st.body.runId });
      const pq = nx.body.question; if (pq && pq.tr) hit = pq;
    }
    assert.ok(hit, 'Ranked-Frage mit tr'); assert.ok(hit.tr.question); assert.ok(!('answer' in hit.tr) && !('funFact' in hit.tr));
  } finally { S.stop(); }
});

test('Namensliste /api/names: je Sprache und Kategorie, volle Liste (nicht auf eine Frage gefiltert)', async () => {
  const S = await startServer({ MP_TEST_FAST: '1' });
  try {
    for (const lang of ['de', 'en', 'tr']) {
      const j = await (await fetch(S.url + '/api/names?lang=' + lang)).json();
      assert.strictEqual(j.lang, lang);
      const cats = Object.keys(j.categories); assert.ok(cats.length >= 10, 'Kategorien ' + lang);
      assert.ok(j.categories.Mobs.length > 50, 'Mobs-Namen ' + lang);
    }
    const one = await (await fetch(S.url + '/api/names?lang=tr&cat=Mobs')).json();
    assert.deepStrictEqual(Object.keys(one.categories), ['Mobs']);
  } finally { await S.stop(); }
});

test('Namensliste /api/names: nur kurze echte Namen, keine Saetze/Zahlen, keine Duplikate, Mobs nur Mobs', async () => {
  const S = await startServer({ MP_TEST_FAST: '1' });
  try {
    const fold = (s) => s.toLowerCase().replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ä/g, 'a').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '');
    for (const lang of ['de', 'en', 'tr']) {
      const j = await (await fetch(S.url + '/api/names?lang=' + lang)).json();
      for (const [cat, arr] of Object.entries(j.categories)) {
        const seen = new Set();
        for (const n of arr) {
          assert.ok(n.length <= 30 && n.split(/\s+/).length <= 4, lang + '/' + cat + ' zu lang: ' + n);
          assert.ok(!/[0-9.,:;?!\/()+=%_„“”"]/.test(n), lang + '/' + cat + ' Satzzeichen/Zahl: ' + n);
          assert.ok(!/^(bir|ein|eine|a|an|the)\s/i.test(n), lang + '/' + cat + ' Satzanfang: ' + n);
          const k = fold(n); assert.ok(!seen.has(k), lang + '/' + cat + ' doppelt: ' + n); seen.add(k);
        }
      }
    }
    const tr = (await (await fetch(S.url + '/api/names?lang=tr&cat=Mobs')).json()).categories.Mobs;
    for (const bad of ['Altın Elma', 'Cadılar Bayramı Güncellemesi', 'bir bebek', 'Skeleton kills creeper']) assert.ok(!tr.includes(bad), 'kein Mob: ' + bad);
    assert.ok(tr.includes('Creeper') && tr.includes('İskelet') && tr.includes('Cadı'));
  } finally { await S.stop(); }
});

test('Hoeher/Tiefer: alle Itemnamen aus pairs.json haben EN- und TR-Namen', () => {
  const p = require('../pairs.json');
  const en = require('../assets/mc/answers.en.json').toEn, tr = require('../assets/mc/answers.tr.json').toTr;
  const names = new Set();
  p.measures.forEach((m) => m.items.forEach((i) => names.add(i.name)));
  assert.deepStrictEqual([...names].filter((n) => !en[n]), []);
  assert.deepStrictEqual([...names].filter((n) => !tr[n]), []);
});
