/* MineGuess Oberflaechen-Uebersetzung DE/EN/TR.
   - Sprache: localStorage mg_lang ('de'|'en'|'tr'), Standard nach Browsersprache; setzt <html lang>.
   - Deutsch ist die Quellsprache: Texte (Text-Knoten und aria-label/title/placeholder/alt) werden live ersetzt, auch wenn Module sie spaeter einfuegen.
   - Woerterbuch i18n-<sprache>.json (i18n-en.json, i18n-tr.json): { "Deutscher Text": "Uebersetzung" }. Zahlen werden als {n} normalisiert ("Frage {n}"),
     freie Teile als {} (Wert: {1}, {2}), z. B. "{} hat gewonnen": "{1} won". Unbekannte Texte bleiben Deutsch.
   - Sprache wechseln: MGI18n.set('en') speichert und laedt die Seite neu. Entwicklung: localStorage mg_i18n_debug=1 sammelt fehlende Texte in window.__i18nMiss. */
(function (global) {
  'use strict';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  var LANGS = ['de', 'en', 'tr'], saved = ls('mg_lang'), nav = (navigator.language || ''), lang = LANGS.indexOf(saved) >= 0 ? saved : (/^en/i.test(nav) ? 'en' : /^tr/i.test(nav) ? 'tr' : 'de');
  document.documentElement.setAttribute('lang', lang);
  var api = { lang: lang, langs: LANGS, set: function (l) { ls('mg_lang', LANGS.indexOf(l) >= 0 ? l : 'de'); var go = function () { location.reload(); }; if (global.MGAudio && MGAudio.playThen) MGAudio.playThen('lang', 700).then(go); else go(); }, t: function (s) { return s; } };
  global.MGI18n = api;
  var debug = ls('mg_i18n_debug') === '1', miss = global.__i18nMiss = {};

  // Hinweis auf rein deutschen Seiten (Datenschutz, Impressum)
  function germanOnlyNote() {
    if (lang === 'de' || !/(datenschutz|impressum)/i.test(location.pathname)) return;
    document.addEventListener('DOMContentLoaded', function () {
      var n = document.createElement('p'); n.className = 'mg-i18n-note'; n.setAttribute('role', 'note'); n.setAttribute('lang', lang);
      n.textContent = lang === 'tr' ? 'Bu sayfa yalnızca Almanca olarak mevcuttur.' : 'This page is only available in German.';
      document.body.insertBefore(n, document.body.firstChild);
    });
  }
  germanOnlyNote();
  if (lang === 'de') return;

  // Kein deutsches Aufblitzen: Seite unsichtbar halten, bis Woerterbuch geladen UND DOM uebersetzt ist (Notausgang nach 2,5 s).
  var root = document.documentElement; root.style.visibility = 'hidden';
  function reveal() { root.style.visibility = ''; }
  var ready = false;   // Woerterbuch geladen
  setTimeout(function () { if (ready) walk(document.documentElement); reveal(); }, 4000);

  var dict = null, exact = {}, tmpl = [];
  var SKIP = /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE|NOSCRIPT)$/;
  var ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
  var NUM = /\d+(?:[.,]\d+)*/g, SIGNED = /-?\d+(?:[.,]\d+)*/g;   // zweiter Versuch mit Vorzeichen ("-300 Pkt.")

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function build(d) {
    dict = d || {};
    Object.keys(dict).forEach(function (k) {
      if (k.indexOf('{}') >= 0) {
        var parts = k.split('{}'), re = '^' + parts.map(function (p) { return esc(p).replace(/\\\{n\\\}/g, '(\\d+(?:[.,]\\d+)*)'); }).join('(.+?)') + '$';
        tmpl.push({ re: new RegExp(re), out: dict[k] });
      } else exact[k] = dict[k];
    });
    tmpl.sort(function (a, b) { return b.re.source.length - a.re.source.length; });
  }
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  function lookup(core) {
    if (exact.hasOwnProperty(core)) return exact[core];
    var res = [NUM, SIGNED];
    for (var r = 0; r < res.length; r++) {
      var nums = core.match(res[r]); if (!nums) break;
      var k = core.replace(res[r], '{n}');
      if (exact.hasOwnProperty(k)) { var i = 0; return exact[k].replace(/\{n\}/g, function () { return nums[i++] || ''; }); }
    }
    for (var t = 0; t < tmpl.length; t++) {
      var m = tmpl[t].re.exec(core);
      if (m) return tmpl[t].out.replace(/\{(\d+)\}/g, function (_, n) { return m[+n] == null ? '' : m[+n]; });
    }
    return parts(core);
  }
  // Zusammengesetzte Texte ("Zu niedrig – aber nah dran!", "Falsch. Zu hoch."): nur wenn JEDER Teil mit Woertern bekannt ist
  function parts(core) {
    var seg = core.split(/( [–·|] |: |[.!?] )/); if (seg.length < 3) return null;
    var out = '';
    for (var i = 0; i < seg.length; i += 2) {
      var p = seg[i], sep = seg[i + 1] || '', end = /^[.!?] $/.test(sep) ? sep.charAt(0) : '';
      if (/[A-Za-zÄÖÜäöüß]{2}/.test(p)) {
        var o = lookup(p + end); if (o == null && end) { o = lookup(p); if (o != null) o += end; }
        if (o == null) return null;
        out += o;
      } else out += p + end;
      out += end ? ' ' : sep;
    }
    return out;
  }
  function tr(s) {
    if (!s || !/[A-Za-zÄÖÜäöüß]/.test(s)) return null;
    var lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = norm(s);
    if (!core) return null;
    var o = lookup(core);
    if (o == null) { if (debug && core.length > 2) miss[core] = 1; return null; }
    return lead + o + tail;
  }
  var done = new WeakMap();
  function doText(n) {
    if (!ready) return;   // vor dem Woerterbuch nichts anfassen: brandWrap wuerde Saetze zerteilen
    var p = n.parentNode; if (!p || (p.nodeType === 1 && (SKIP.test(p.nodeName) || p.closest && p.closest('[translate="no"],.notranslate')))) return;
    var cur = n.nodeValue, rec = done.get(n); if (rec && rec.out === cur) return;
    var onButton = p.nodeType === 1 && p.closest && p.closest('button') && exact[norm(cur) + '@button'];
    var out = onButton ? cur.replace(cur.trim(), onButton) : tr(cur); if (out != null && out !== cur) { done.set(n, { src: cur, out: out }); n.nodeValue = out; }
    if (lang === 'tr') brandWrap(n);
  }
  // Tuerkisch: Eigennamen mit i (Minecraft, MineGuess ...) duerfen bei text-transform:uppercase kein Punkt-I bekommen: in <span lang=en translate=no> kapseln
  var BRAND = /(Minecraft|MineGuess|Microsoft|Netherite|Diamond|Piglin|Wither|Spotify|Discord|Firebase)/;
  function brandWrap(n) {
    var p = n.parentNode; if (!p || p.nodeType !== 1 || /^(OPTION|TITLE|SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/.test(p.nodeName) || (p.closest && p.closest('[translate="no"]'))) return;
    var v = n.nodeValue, m = BRAND.exec(v); if (!m) return;
    if (v === m[0] && p.className === 'mg-brand') return;
    var after = n.splitText(m.index + m[0].length);   // n = Text bis einschliesslich Name
    var mid = n.splitText(m.index);                      // mid = nur der Name
    var sp = document.createElement('span'); sp.className = 'mg-brand'; sp.setAttribute('lang', 'en'); sp.setAttribute('translate', 'no');
    p.insertBefore(sp, mid); sp.appendChild(mid);
    if (after.nodeValue && BRAND.test(after.nodeValue)) brandWrap(after);
  }
  function doAttrs(el) {
    if (!ready || !el.getAttribute) return;   // vor dem Woerterbuch nichts pruefen (sonst gelten uebersetzte Attribute als fehlend)
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a); if (!v) continue;
      var key = '__mgi_' + a; if (el[key] === v) continue;
      var out = tr(v); if (out != null && out !== v) { el[key] = out; el.setAttribute(a, out); }
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1) return;
    if (root.nodeName === 'TEXTAREA') { doAttrs(root); return; }   // Platzhalter uebersetzen, Inhalt nicht
    if (SKIP.test(root.nodeName)) return;
    doAttrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
    var n; while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else if (n.nodeName === 'TEXTAREA' || !SKIP.test(n.nodeName)) doAttrs(n); }
  }
  var pending = [], timer = 0;
  function flush() { timer = 0; var q = pending; pending = []; for (var i = 0; i < q.length; i++) { var r = q[i]; if (r.t === 'text') doText(r.n); else if (r.t === 'attr') doAttrs(r.n); else walk(r.n); } }
  function queue(r) { pending.push(r); if (!timer) timer = requestAnimationFrame(flush); }
  var obs = new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      if (m.type === 'childList') { for (var j = 0; j < m.addedNodes.length; j++) queue({ t: 'node', n: m.addedNodes[j] }); }
      else if (m.type === 'characterData') queue({ t: 'text', n: m.target });
      else if (m.type === 'attributes') queue({ t: 'attr', n: m.target });
    }
  });
  function start() { obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); }
  start();
  // Titel und Meta-/OG-Texte (Seitentitel, Beschreibung, Teilen-Vorschau) in der Sprache der Seite
  function metaTr() {
    try {
      var t = document.title && tr(document.title); if (t) document.title = t;
      var ms = document.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]');
      for (var i = 0; i < ms.length; i++) { var c = ms[i].getAttribute('content'), o = c && tr(c); if (o) ms[i].setAttribute('content', o); }
      var ol = document.querySelector('meta[property="og:locale"]'); if (ol) ol.setAttribute('content', lang === 'tr' ? 'tr_TR' : 'en_US');
    } catch (e) {}
  }
  api.flush = function () { walk(document.documentElement); };   // Pruefung/Debug: sofort alles uebersetzen
  api.t = function (s) { var o = tr(s); return o == null ? s : o; };
  fetch('i18n-' + lang + '.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (d) {
    build(d); ready = true;
    function done() { walk(document.documentElement); metaTr(); reveal(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', done); else done();
    try { global.dispatchEvent(new Event('mg-i18n-ready')); } catch (e) {}
  });
  // Tuerkisch: Silkscreen zeigt Kleinbuchstaben als Grossbuchstaben ohne Punkt (i -> I). Alle Elemente mit Pixelschrift werden daher
  // mit text-transform:uppercase (lang=tr) dargestellt, dann ergibt i -> İ und ı -> I. Die Regeln werden aus den vorhandenen Stylesheets abgeleitet.
  if (lang === 'tr') {
    var trDone = false;
    var trUpper = function () {
      if (trDone) return; var sels = [];
      var scan = function (rules) {
        for (var i = 0; i < rules.length; i++) {
          var r = rules[i];
          if (r.cssRules && !r.selectorText) { scan(r.cssRules); continue; }
          if (!r.selectorText || !r.style) continue;
          var v = (r.style.fontFamily || '') + ' ' + (r.style.font || '') + ' ' + r.cssText;
          if (/font-px|Silkscreen/.test(v) && !/@font-face/.test(r.cssText) && !/^:root|^html\[data-font/.test(r.selectorText)) sels.push(r.selectorText);
        }
      };
      for (var k = 0; k < document.styleSheets.length; k++) { try { scan(document.styleSheets[k].cssRules); } catch (e) {} }
      if (!sels.length) return; trDone = true;
      var st = document.createElement('style'); st.setAttribute('data-mg-tr-upper', '');
      st.textContent = sels.map(function (s) { return 'html[lang="tr"]:not([data-font="read"]) ' + s.split(',').join(', html[lang="tr"]:not([data-font="read"]) '); }).join(',\n') + ' { text-transform:uppercase; }';
      document.head.appendChild(st);
    };
    document.addEventListener('DOMContentLoaded', trUpper); global.addEventListener('load', trUpper); setTimeout(trUpper, 400);
  }
  // Entwicklung: fehlende Texte nach kurzer Zeit auflisten
  if (debug) global.__i18nDump = function () { return Object.keys(miss); };
})(window);
