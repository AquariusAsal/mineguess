/**
 * MineGuess – gemeinsame Antwortprüfung (Server + Browser).
 * Eine Quelle für Normalisierung, Zahlen-Parsing und Toleranz.
 * Browser: window.MGAnswer, Node: require('./answer-check.js')
 */
(function (root) {
  'use strict';

  // Umlaute/ß falten, Diakritika entfernen, nur a-z0-9 behalten,
  // führende Artikel (der/die/das/ein/eine/the/a) ignorieren.
  function normText(raw) {
    var s = String(raw == null ? '' : raw).toLowerCase().trim();
    s = s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
    if (s.normalize) s = s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/^(der|die|das|ein|eine|the|a|an)\s+/, '');
    return s.replace(/[^a-z0-9]/g, '');
  }

  // Tuerkisch-tolerante Normalisierung: i/ı/İ/I, s/ş, c/ç, g/ğ, o/ö, u/ü werden gleichgesetzt (Eingabe ohne tuerkische Tastatur), Gross-/Kleinschreibung egal.
  function normTR(raw) {
    var s = String(raw == null ? '' : raw).trim();
    s = s.replace(/İ/g, 'i').replace(/I/g, 'i').replace(/ı/g, 'i').toLowerCase();
    s = s.replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');
    if (s.normalize) s = s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    return s.replace(/[^a-z0-9]/g, '');
  }

  // Liefert Kandidatenwerte (Array) oder null, wenn keine Zahl erkennbar ist.
  // Akzeptiert "1,5", "1.5", "1.561", "1 561", "64 Blöcke", "-3".
  function parseNumbers(raw) {
    var s = String(raw == null ? '' : raw).toLowerCase().replace(/[  ]/g, ' ').trim();
    s = s.replace(/(\d)[ '’](?=\d{3}(?!\d))/g, '$1');
    var m = s.match(/-?(?:\d[\d.,]*|[.,]\d+)/);
    if (!m) return null;
    var t = m[0].replace(/[.,]+$/, '');
    var neg = t.charAt(0) === '-';
    if (neg) t = t.slice(1);
    if (/^[.,]/.test(t)) t = '0' + t;
    var out = [];
    var dots = (t.match(/\./g) || []).length;
    var commas = (t.match(/,/g) || []).length;
    if (dots && commas) {
      var dec = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
      var th = dec === '.' ? ',' : '.';
      out.push(parseFloat(t.split(th).join('').replace(dec, '.')));
    } else if (dots + commas > 1) {
      out.push(parseFloat(t.replace(/[.,]/g, '')));
    } else if (dots + commas === 1) {
      out.push(parseFloat(t.replace(',', '.')));
      if (/^\d{1,3}[.,]\d{3}$/.test(t)) out.push(parseFloat(t.replace(/[.,]/g, '')));
    } else {
      out.push(parseFloat(t));
    }
    out = out.filter(function (n) { return isFinite(n); }).map(function (n) { return neg ? -n : n; });
    return out.length ? out : null;
  }

  // q: { type, answer, tolerance, acceptedAnswers }
  // Rückgabe: { valid, correct, dir: 'ok'|'low'|'high'|'wrong', close }
  // Erlaubte Abweichung: max(tolerance, |answer| * tolerancePct/100, toleranceMin)
  function tolerance(q) {
    var tol = Number(q && q.tolerance) || 0;
    if (q && q.tolerancePct) {
      tol = Math.max(tol, Math.abs(q.answer) * Number(q.tolerancePct) / 100, Number(q.toleranceMin) || 0);
    }
    return tol;
  }

  function check(q, raw) {
    if (!q) return { valid: false, correct: false, dir: 'wrong', close: false };
    var input = String(raw == null ? '' : raw);
    if (!input.trim()) return { valid: false, correct: false, dir: 'wrong', close: false };

    if (q.type === 'number') {
      var cands = parseNumbers(input);
      if (!cands) return { valid: false, correct: false, dir: 'wrong', close: false };
      var tol = tolerance(q);
      // nächster Kandidat (mehrdeutige Schreibweisen wie "1.561")
      var v = cands[0], diff = Math.abs(v - q.answer);
      for (var i = 1; i < cands.length; i++) {
        var dd = Math.abs(cands[i] - q.answer);
        if (dd < diff) { diff = dd; v = cands[i]; }
      }
      if (diff <= tol + 1e-9) return { valid: true, correct: true, dir: 'ok', close: true, diff: diff, value: v };
      var pct = diff / Math.max(Math.abs(q.answer), 1);
      return { valid: true, correct: false, dir: v < q.answer ? 'low' : 'high', close: pct <= 0.15 || diff <= 2, diff: diff, value: v };
    }

    var n = normText(input);
    if (!n) return { valid: false, correct: false, dir: 'wrong', close: false };
    var list = (q.acceptedAnswers && q.acceptedAnswers.length ? q.acceptedAnswers : [q.answer]).concat([q.answer]);
    if (q.en) list = list.concat(q.en.acceptedAnswers || [], q.en.answer ? [q.en.answer] : []);      // englische UND deutsche Schreibweise gelten (q.en aus questions.en.json)
    for (var j = 0; j < list.length; j++) {
      if (normText(list[j]) === n) return { valid: true, correct: true, dir: 'ok', close: true };
    }
    if (q.tr) {                                  // tuerkische Fassung: tolerant gegenueber ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u
      var tl = (q.tr.acceptedAnswers || []).concat(q.tr.answer ? [q.tr.answer] : []), nt = normTR(input);
      if (nt) for (var k = 0; k < tl.length; k++) if (normTR(tl[k]) === nt) return { valid: true, correct: true, dir: 'ok', close: true };
    }
    return { valid: true, correct: false, dir: 'wrong', close: false };
  }

  // Ist raw eine der Optionen (deutsch, englisch oder tuerkisch)? Fuer ODER- und Wahr/Mythos-Fragen.
  function choiceOk(q, raw) {
    var n = normText(raw), list = (q && q.choices ? q.choices : []).concat(q && q.en && q.en.choices ? q.en.choices : []);
    for (var i = 0; i < list.length; i++) if (normText(list[i]) === n) return true;
    var tl = q && q.tr && q.tr.choices ? q.tr.choices : [], nt = normTR(raw);
    if (nt) for (var k = 0; k < tl.length; k++) if (normTR(tl[k]) === nt) return true;
    return false;
  }

  var api = { normTR: normTR, normText: normText, parseNumbers: parseNumbers, check: check, tolerance: tolerance, choiceOk: choiceOk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MGAnswer = api;
})(typeof window !== 'undefined' ? window : this);
