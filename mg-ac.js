/* MineGuess Autovervollstaendigung fuer Freitext-Antworten (Solo und Multiplayer).
   Quelle: GET /api/names?lang=&cat= (volle Namensliste der Kategorie, nicht nach Frage gefiltert).
   Sprachen: DE und TR bieten zusaetzlich den englischen Zweitnamen an (Name · English Name, Suche in beiden, Auswahl setzt den Namen der
   Spielsprache), EN nur englisch. MGAc.native(eingabe) uebersetzt einen eingetippten englischen Namen fuer die Pruefung im Browser (Solo).
   Regeln: ab 2 Zeichen, Suche ueber mg-find.js (Zweitnamen, Wortreihenfolge, Tippfehler), Pfeile/Enter/Esc/Tab, nicht bei Zahlfragen (dort wird
   nicht angehaengt). Immer die Liste ALLER Namen, nie die der Fragekategorie: eine kurze Liste wuerde die Loesung verraten. Gilt in allen Modi.
   MGAc.guard(input, text, weiter): kennt die Liste den Text nicht, aber etwas Aehnliches, erscheint "Do you mean ...?" (kein Versuch verbraucht);
   gibt dann true zurueck und ruft spaeter weiter(text) auf. */
(function (global) {
  'use strict';
  var MAX = 8, MIN = 2, cache = {};
  var fold = MGFind.fold, known = {};   // known: fertig geladene Listen (fuer guard, ohne Warten)
  function lang() { try { return (global.MGI18n && MGI18n.lang) || localStorage.getItem('mg_lang') || 'en'; } catch (e) { return 'en'; } }
  // Namenstabellen: de -> en (und fuer TR de -> tr), je einmal
  var maps = null, ready = null;
  function readJSON(u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function loadMaps(l) {
    if (l === 'en') return Promise.resolve(null);
    if (!ready) ready = Promise.all([readJSON('assets/mc/answers.en.json'), l === 'tr' ? readJSON('assets/mc/answers.tr.json') : Promise.resolve(null)]).then(function (r) {
      if (!r[0] || !r[0].toEn) { ready = null; return null; }
      var m = { toEn: r[0].toEn, en2de: {}, local2de: {}, toTr: (r[1] && r[1].toTr) || null };
      Object.keys(m.toEn).forEach(function (de) { m.en2de[fold(m.toEn[de])] = de; });
      var al = r[0].aliases || {}; Object.keys(al).forEach(function (a) { var de = m.en2de[fold(al[a])]; if (de && !m.en2de[fold(a)]) m.en2de[fold(a)] = de; });
      if (m.toTr) Object.keys(m.toTr).forEach(function (de) { m.local2de[m.toTr[de]] = de; });
      maps = m; return m;
    });
    return ready;
  }
  // englische Eingabe -> Name in der Datenbank (Deutsch); null, wenn unbekannt
  function native(raw) { return (maps && maps.en2de[fold(raw)]) || null; }

  function load(l) {
    var key = l;
    if (!cache[key]) {
      cache[key] = Promise.all([fetch('/api/names?lang=' + encodeURIComponent(l))
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }), loadMaps(l)])
        .then(function (res) {
          var out = [], dup = {}, c = (res[0] && res[0].categories) || {}, m = res[1];
          Object.keys(c).forEach(function (k) { (c[k] || []).forEach(function (n) {
            var fn = fold(n); if (dup[fn]) return; dup[fn] = 1;
            var de = l === 'de' ? n : ((m && m.local2de[n]) || (global.MGQ && MGQ.deName ? MGQ.deName(n) : n));
            var en = l === 'en' || !m ? '' : (m.toEn[de] || '');
            if (en && fold(en) === fold(n)) en = '';
            out.push({ n: n, de: de, en: en, keys: en ? [fn, fold(en)] : [fn] });
          }); });
          known[l] = out; return out;
        })
        .catch(function () { delete cache[key]; return []; });
    }
    return cache[key];
  }
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }

  /* opts: enabled() -> bool, onPick(value) -> wird nach Auswahl per Enter/Klick aufgerufen (z. B. Absenden) */
  function attach(input, opts) {
    opts = opts || {};
    if (!input || input.__mgac) return;
    input.__mgac = true;
    var wrap = document.createElement('div');
    wrap.className = 'mg-ac-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    var list = document.createElement('div');
    list.className = 'mg-ac'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', t('Antwortvorschlaege')); list.hidden = true;
    list.id = 'mg-ac-' + Math.random().toString(36).slice(2, 7);
    wrap.appendChild(list);
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-controls', list.id);
    var items = [], idx = -1, token = 0;
    function on() { try { return !opts.enabled || opts.enabled() !== false; } catch (e) { return false; } }
    function close() { list.hidden = true; list.innerHTML = ''; items = []; idx = -1; ask = null; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function mark(i) {
      idx = i;
      Array.prototype.forEach.call(optionEls(), function (el, k) { el.classList.toggle('selected', k === i); el.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      var cur = i >= 0 && optionEls()[i];
      if (cur) { input.setAttribute('aria-activedescendant', cur.id); if (i) cur.scrollIntoView({ block: 'nearest' }); else list.scrollTop = 0; } else input.removeAttribute('aria-activedescendant');
    }
    function pick(v, submit) { input.value = v; token++; close(); if (submit && opts.onPick) opts.onPick(v); else input.focus(); }
    function head(text) { var h = document.createElement('div'); h.className = 'mg-ac-head'; h.setAttribute('role', 'presentation'); h.textContent = text; return h; }
    function optionEls() { return list.querySelectorAll('.mg-ac-item'); }
    var ask = null;   // offene Rueckfrage "Do you mean": { raw, go }
    function render(q, names) {
      var hits = MGFind.rank(names, q, MAX); ask = null;
      items = hits.map(function (h) { return h.it; });
      list.innerHTML = '';
      if (!items.length) { close(); return; }
      if (hits[0].s < MGFind.LITERAL) list.appendChild(head(t('Do you mean')));
      fill(function (it) { pick(it.n, true); });
    }
    function fill(onItem) {
      items.forEach(function (it, k) {
        var d = document.createElement('div');
        d.className = 'mg-ac-item'; d.setAttribute('role', 'option'); d.id = list.id + '-' + k;
        if (global.MGIcon && MGIcon.forLabel) {
          var im = document.createElement('img'); im.alt = ''; im.width = 28; im.height = 28; im.className = 'mc-icon';
          im.setAttribute('data-iso-label', it.de || it.n);
          var p = ''; try { p = MGIcon.forLabel(it.n, ''); } catch (e) {}
          if (p && p !== 'item/barrier') { im.src = (MGIcon.base || 'assets/mc/') + p + '.png'; im.onerror = function () { this.remove(); }; d.appendChild(im); }
        }
        var sp = document.createElement('span'); sp.textContent = it.n; d.appendChild(sp);
        if (it.en) { var se = document.createElement('span'); se.className = 'mg-ac-en'; se.textContent = '· ' + it.en; se.setAttribute('translate', 'no'); d.appendChild(se); }
        d.addEventListener('mousedown', function (e) { e.preventDefault(); onItem(it); });
        list.appendChild(d);
      });
      list.hidden = false; input.setAttribute('aria-expanded', 'true'); idx = -1; room();
    }
    // Handy: Feld nach oben schieben, damit die Liste ueber der Bildschirmtastatur Platz hat
    function room() {
      var vv = global.visualViewport, h = vv ? vv.height : innerHeight, r = list.getBoundingClientRect(), top = input.getBoundingClientRect().top;
      if (innerWidth < 760 && r.bottom > h - 6 && top > 64) global.scrollBy(0, Math.min(r.bottom - h + 10, top - 58));
    }
    function accept(it) { var go = ask && ask.go; ask = null; input.value = it.n; token++; close(); if (go) go(it.n); }
    // Rueckfrage vor dem Absenden. Enter nimmt den ersten Vorschlag, die letzte Zeile sendet den Text so ab.
    input.__mgacGuard = function (raw, go) {
      var names = known[lang()], q = fold(raw);
      if (!on() || !names || q.length < MIN) return false;
      var hits = MGFind.rank(names, raw, 3);
      if (!hits.length || hits[0].s >= MGFind.EXACT) return false;
      token++; items = hits.map(function (h) { return h.it; }); list.innerHTML = '';
      var h = head(t('Do you mean') + ' ' + items[0].n + '?'); h.setAttribute('role', 'status'); list.appendChild(h);
      ask = { raw: raw, go: go }; fill(accept);
      var no = document.createElement('div'); no.className = 'mg-ac-keep'; no.setAttribute('role', 'button'); no.textContent = t('No, send') + ' \u201c' + raw + '\u201d';
      no.addEventListener('mousedown', function (e) { e.preventDefault(); ask = null; token++; close(); go(raw); });
      list.appendChild(no); mark(0); input.focus({ preventScroll: true });
      return true;
    };
    function update() {
      var q = fold(input.value);
      if (!on() || q.length < MIN) { close(); return; }
      var my = ++token;
      load(lang()).then(function (names) { if (my === token && on() && fold(input.value) === q) render(q, names); });
    }
    input.addEventListener('input', update);
    input.addEventListener('keydown', function (e) {
      if (list.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(Math.min(idx + 1, items.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark(Math.max(idx - 1, -1)); }
      else if (e.key === 'Enter' && idx >= 0) { e.preventDefault(); e.stopImmediatePropagation(); if (ask) accept(items[idx]); else pick(items[idx].n, true); }
      else if (e.key === 'Tab' && idx >= 0) { e.preventDefault(); pick(items[idx].n, false); }
      else if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }, true);
    input.addEventListener('blur', function () { setTimeout(function () { if (document.activeElement !== input) close(); }, 150); });
    if (on()) load(lang());   // vorladen
  }
  loadMaps(lang());   // vorladen, damit eingetippte englische Namen auch ohne Vorschlagsliste gewertet werden
  global.MGAc = { guard: function (input, raw, go) { return !!(input && input.__mgacGuard && input.__mgacGuard(raw, go)); }, attach: attach, fold: fold, native: native };
})(window);
