'use strict';
// Sammelt deutsche Oberflaechentexte, die erst zur Laufzeit ins DOM kommen (JS-Dateien, Inline-Skripte, Template-Strings,
// Meldungen vom Server) und prueft sie mit der ECHTEN Uebersetzungsfunktion aus mg-i18n.js. Aufruf: node tests/i18n-scan.js [--json]
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ── Zeichenketten aus JavaScript holen (Kommentare und regulaere Ausdruecke ueberspringen) ──
// Template-Platzhalter ${...} werden zu \u0001; "a" + wert + "b" wird zu "a\u0001b" zusammengesetzt.
function tokens(src) {
  const out = [];
  let i = 0, last = '', word = '';
  const n = src.length;
  function str(q) {
    let s = '';
    for (i++; i < n && src[i] !== q; i++) {
      if (src[i] === '\\') {
        const c = src[++i];
        if (c === 'u') { s += String.fromCharCode(parseInt(src.substr(i + 1, 4), 16)); i += 4; } else s += c === 'n' || c === 't' ? ' ' : c;
      } else s += src[i];
    }
    i++; return s;
  }
  function template() {
    let s = '';
    for (i++; i < n && src[i] !== '`'; i++) {
      if (src[i] === '\\') { s += src[++i]; continue; }
      if (src[i] === '$' && src[i + 1] === '{') {
        i += 2; code(true); s += '\u0001'; i--; continue;
      }
      s += src[i];
    }
    i++; return s;
  }
  function code(inTemplate) {
    let depth = 0;
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? n : i + 2; continue; }
      if (c === '/' && (/[(,=:[!&|?{};+\-*%<>^~]/.test(last) || last === '' || /^(return|typeof|case)$/.test(word))) {
        let cls = false;
        for (i++; i < n && (src[i] !== '/' || cls); i++) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; else if (src[i] === '\n') break; }
        i++; last = ')'; word = ''; continue;
      }
      if (c === "'" || c === '"') { const at = i, v = str(c); out.push({ v, at, end: i }); last = ')'; word = ''; continue; }
      if (c === '`') { const at = i, v = template(); out.push({ v, at, end: i }); last = ')'; word = ''; continue; }
      if (c === '{') depth++;
      if (c === '}') { if (inTemplate && depth === 0) { i++; return; } depth--; }
      if (/[A-Za-z_$]/.test(c)) { let w = ''; while (i < n && /[\w$]/.test(src[i])) w += src[i++]; word = w; last = 'a'; continue; }
      if (!/\s/.test(c)) { last = c; word = ''; }
      i++;
    }
  }
  code(false);
  return out.sort((a, b) => a.at - b.at);
}

const PLACE = '\u0001';
// Literale mit "+ ausdruck +" dazwischen gehoeren zusammen (nur auf derselben Anweisung)
function joined(src) {
  const t = tokens(src), res = [];
  for (let i = 0; i < t.length; i++) {
    let v = t[i].v, end = t[i].end;
    while (i + 1 < t.length) {
      const gap = src.slice(end, t[i + 1].at);
      if (/^\s*\+\s*$/.test(gap)) v += t[i + 1].v;
      else if (/^\s*\+[^;{}?:'"`]{1,70}\+\s*$/.test(gap)) v += PLACE + t[i + 1].v;
      else break;
      end = t[i + 1].end; i++;
    }
    res.push(v);
  }
  return res;
}

// ── HTML-Anteile in Texte und Attribute zerlegen ──
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&times;': '×', '&middot;': '·', '&nbsp;': ' ', '&ndash;': '–' };
function segments(v) {
  const out = [];
  if (/<[a-z/!]|="/i.test(v)) {
    v.replace(/\b(?:aria-label|title|placeholder|alt)="([^"]*)"/g, (m, a) => { out.push(a); return m; });
    // angeschnittene Tags am Anfang/Ende entfernen
    let h = v.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '<x>').replace(/<[a-z/!][^<>]*>/gi, '\u0002');
    h = h.replace(/<[a-z/!][^<>]*$/i, '').replace(/^[^<>\u0002]*"[^<>\u0002]*>/, '');
    h.split('\u0002').forEach((s) => out.push(s));
  } else out.push(v);
  return out.map((s) => s.replace(/&[a-z#0-9]+;/g, (e) => ENT[e] || ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// ── Ist das deutscher Text? Wortschatz aus den deutschen Fragen und Woerterbuch-Schluesseln ──
let vocab = null;
function germanWords() {
  if (vocab) return vocab;
  vocab = new Set();
  const add = (s) => (String(s).match(/[A-Za-zÄÖÜäöüß]{3,}/g) || []).forEach((w) => vocab.add(w.toLowerCase()));
  const walk = (o) => { if (typeof o === 'string') add(o); else if (o && typeof o === 'object') Object.keys(o).forEach((k) => walk(o[k])); };
  walk(JSON.parse(read('questions.json')));
  Object.keys(JSON.parse(read('i18n-en.json'))).forEach(add);
  // Woerter, die auch Englisch oder Code sind
  ('the and for not you are was all can has had her his its one two new now off out own say she too use max min key set get add map end top left right start stop level mode type name value data item text list menu page link code game play ' +
    'error true false null host join room chat ping pong auto info status test open close click select option button input label focus hidden show style color width height border margin padding display flex grid block inline none center size ' +
    'team slot skin head face body arm leg walk idle jump hand bell ring wave box card panel tab row col dialog modal toast chip icon image video audio sound music offline online server client socket event timer round score points rank player players ' +
    'blitz daily ranked hardcore challenge crafting multiplayer endless profile gear lang theme dark light high low easy medium hard seed share copy report block blocks mob mobs items biome redstone nether creeper enderman steve alex minecraft mineguess spotify google firebase discord').split(' ').forEach((w) => vocab.delete(w));
  return vocab;
}
// Typische UI-Woerter, die in den Fragen selten vorkommen
const EXTRA = /(^|[^A-Za-zÄÖÜäöüß])(Zu (hoch|niedrig|spät|früh|viele|wenig)|Richtig|Falsch|Weiter|Zurück|Abbrechen|Speichern|Löschen|Fertig|Nochmal|Verloren|Gewonnen|Anmelden|Abmelden|Beitreten|Verlassen|Bereit|Warte|Laden|Lade|Fehler|Kopiert|Teilen|Gesperrt|Punkte|Serie|Versuch\w*|Tipp\w*|Joker|Frage\w*|Antwort\w*|Runde\w*|Spieler\w*|Raum|Zeit|Keine?|Nicht|Noch|Bitte|Dein\w*|Du)($|[^A-Za-zÄÖÜäöüß])/;
function looksGerman(s) {
  const plain = s.replace(/\u0001/g, ' ');
  if (!/[A-Za-zÄÖÜäöüß]{2}/.test(plain)) return false;
  if (/^(https?:|assets\/|sounds\/|\.?\/|data:|#|\.[a-z]|\[|--|mg[_-]|image\/|text\/|application\/)/.test(s)) return false;
  if (/[{}=;]|\\|\.(js|png|json|css|html|mp3|jpg|webp)\b|\b[a-z]+-[a-z]+-[a-z]+\b|^\w+(\.\w+)+$|^[a-z0-9_\-]+$|^[a-z]+[A-Z]\w*$/.test(plain)) return false;
  const words = plain.match(/[A-Za-zÄÖÜäöüß]{2,}/g) || [];
  if (words.every((w) => /^[a-z]+$/.test(w)) && words.length < 3 && !/[äöüß]/.test(plain)) return false;   // CSS-Klassen, Schluessel
  if (/[ÄÖÜäöüß]/.test(plain)) return true;
  if (EXTRA.test(plain)) return true;
  const v = germanWords(), hit = words.filter((w) => w.length >= 3 && v.has(w.toLowerCase())).length;
  return hit >= 1 && (hit / words.length >= 0.5) && /[A-ZÄÖÜ]/.test(plain);
}

// ── Quellen ──
function sources() {
  const out = [];
  const root = fs.readdirSync(ROOT);
  root.filter((f) => /\.js$/.test(f) && !/^(mg-i18n|sw|server|playwright\.config|firebase-config|multiplayer-config|spotify-config)\.js$/.test(f)).forEach((f) => out.push({ f, js: read(f) }));
  ['index.html', 'game.html', 'multiplayer.html'].forEach((f) => {
    const h = read(f);
    let m; const re = /<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld)[^>]*>([\s\S]*?)<\/script>/g;
    while ((m = re.exec(h))) out.push({ f, js: m[1] });
    out.push({ f, html: h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ') });
  });
  // Server und lib: nur Texte, die an den Client gehen (keine Protokoll- oder Mailtexte)
  ['server.js'].concat(fs.readdirSync(path.join(ROOT, 'lib')).filter((f) => /\.js$/.test(f) && !/^(mailer|reports|store|privacy)\.js$/.test(f)).map((f) => 'lib/' + f))
    .forEach((f) => out.push({ f, js: read(f).replace(/^.*(console\.|new Error\().*$/gm, ''), server: true }));
  return out;
}
function collect() {
  const found = new Map();
  for (const s of sources()) {
    const lits = s.html ? [s.html] : joined(s.js);
    for (const lit of lits) {
      if (s.server && !/[ÄÖÜäöüß]| /.test(lit)) continue;
      for (const seg of segments(lit)) {
        // fuehrende/abschliessende Platzhalter und Satzzeichen-Reste ignorieren
        const t = seg.replace(/^(\u0001\s*)+$/, '').trim();
        if (t.length < 2 || t.length > 600 || !looksGerman(t)) continue;
        if (!found.has(t)) found.set(t, s.f);
      }
    }
  }
  return found;
}

// ── Echte mg-i18n.js mit Attrappen-DOM laden ──
async function translator(lang) {
  const dict = JSON.parse(read('i18n-' + lang + '.json'));
  const el = { setAttribute() {}, style: {}, nodeType: 0 };
  const win = {};
  const ctx = {
    window: win, localStorage: { getItem: (k) => (k === 'mg_lang' ? lang : null), setItem() {} }, navigator: { language: lang },
    document: { documentElement: el, readyState: 'complete', title: '', querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, styleSheets: [] },
    location: { pathname: '/game.html', reload() {} }, setTimeout: () => 0, requestAnimationFrame: () => 0,
    MutationObserver: class { observe() {} }, NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 }, Event: class {},
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(dict) }),
  };
  win.addEventListener = () => {}; win.dispatchEvent = () => {};
  vm.runInNewContext(read('mg-i18n.js'), ctx);
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
  return { api: win.MGI18n, dict };
}

// Platzhalter mit Beispielwerten fuellen: erst Zahl, sonst Wort
function samples(s) { return s.indexOf(PLACE) < 0 ? [s] : [s.split(PLACE).join('7'), s.split(PLACE).join('Xyz')]; }
async function missing(lang, found) {
  const { api, dict } = await translator(lang);
  const allow = JSON.parse(read('tests/i18n-runtime.allow.json'));
  const same = new Set(Object.keys(dict).filter((k) => dict[k] === k));
  const miss = [];
  for (const [t, f] of found || collect()) {
    const shown = t.split(PLACE).join('{}');
    if (allow[shown]) continue;
    const ok = samples(t).some((x) => { const n = x.replace(/\s+/g, ' ').trim(); return same.has(n) || n in dict || api.t(x) !== x; });
    // Anfang/Ende eines zusammengesetzten Satzes: reicht, wenn ein Schluessel ihn enthaelt
    const part = !ok && t.replace(/^\u0001+|\u0001+$/g, '').trim();
    if (!ok && part !== t && (part in dict || api.t(part) !== part)) continue;
    if (!ok) miss.push({ text: shown, file: f });
  }
  return miss;
}
module.exports = { collect, missing, translator, joined, segments };

if (require.main === module) {
  (async () => {
    const found = collect();
    for (const lang of ['en', 'tr']) {
      const m = await missing(lang, found);
      console.log(`${lang}: ${found.size} Texte gefunden, ${m.length} ohne Uebersetzung`);
      if (process.argv.includes('--' + lang)) m.forEach((x) => console.log(x.file + '\t' + JSON.stringify(x.text)));
    }
  })();
}
