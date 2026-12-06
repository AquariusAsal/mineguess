/* MineGuess Autovervollstaendigung fuer Freitext-Antworten (Solo und Multiplayer).
   Quelle: GET /api/names?lang=&cat= (volle Namensliste der Kategorie, nicht nach Frage gefiltert).
   Regeln: ab 2 Zeichen, tolerant fuer ı ş ç ğ ö ü ä ß, Pfeile/Enter/Esc/Tab, nicht bei Zahlfragen (dort wird nicht angehaengt),
   nicht in Ranked/Hardcore/Challenge (opts.enabled() == false). Keine Treffer = keine Liste. */
(function (global) {
  'use strict';
  var MAX = 8, MIN = 2, cache = {};
  function fold(s) {
    return String(s == null ? '' : s).replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase()
      .replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  }
  function lang() { try { return (global.MGI18n && MGI18n.lang) || localStorage.getItem('mg_lang') || 'de'; } catch (e) { return 'de'; } }
  function load(l, cat) {
    var key = l + '|' + (cat || '');
    if (!cache[key]) {
      cache[key] = fetch('/api/names?lang=' + encodeURIComponent(l) + (cat ? '&cat=' + encodeURIComponent(cat) : ''))
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) {
          var out = [], c = (j && j.categories) || {};
          Object.keys(c).forEach(function (k) { (c[k] || []).forEach(function (n) { out.push({ n: n, f: fold(n) }); }); });
          return out;
        })
        .catch(function () { delete cache[key]; return []; });
    }
    return cache[key];
  }
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }

  /* opts: cat() -> Kategorie, enabled() -> bool, onPick(value) -> wird nach Auswahl per Enter/Klick aufgerufen (z. B. Absenden) */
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
    function close() { list.hidden = true; list.innerHTML = ''; items = []; idx = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function mark(i) {
      idx = i;
      Array.prototype.forEach.call(list.children, function (el, k) { el.classList.toggle('selected', k === i); el.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
      if (i >= 0 && list.children[i]) { input.setAttribute('aria-activedescendant', list.children[i].id); list.children[i].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
    }
    function pick(v, submit) { input.value = v; token++; close(); if (submit && opts.onPick) opts.onPick(v); else input.focus(); }
    function render(q, names) {
      var starts = [], inc = [];
      for (var i = 0; i < names.length && starts.length < MAX; i++) {
        var f = names[i].f, at = f.indexOf(q);
        if (at === 0) starts.push(names[i]); else if (at > 0 && inc.length < MAX) inc.push(names[i]);
      }
      items = starts.concat(inc).slice(0, MAX);
      list.innerHTML = '';
      if (!items.length) { close(); return; }
      items.forEach(function (it, k) {
        var d = document.createElement('div');
        d.className = 'mg-ac-item'; d.setAttribute('role', 'option'); d.id = list.id + '-' + k;
        if (global.MGIcon && MGIcon.forLabel) {
          var im = document.createElement('img'); im.alt = ''; im.width = 28; im.height = 28; im.className = 'mc-icon';
          im.setAttribute('data-iso-label', it.n);
          var p = ''; try { p = MGIcon.forLabel(it.n, ''); } catch (e) {}
          if (p && p !== 'item/barrier') { im.src = (MGIcon.base || 'assets/mc/') + p + '.png'; im.onerror = function () { this.remove(); }; d.appendChild(im); }
        }
        var sp = document.createElement('span'); sp.textContent = it.n; d.appendChild(sp);
        d.addEventListener('mousedown', function (e) { e.preventDefault(); pick(it.n, true); });
        list.appendChild(d);
      });
      list.hidden = false; input.setAttribute('aria-expanded', 'true'); idx = -1;
    }
    function update() {
      var q = fold(input.value);
      if (!on() || q.length < MIN) { close(); return; }
      var my = ++token;
      load(lang(), opts.cat && opts.cat()).then(function (names) { if (my === token && on() && fold(input.value) === q) render(q, names); });
    }
    input.addEventListener('input', update);
    input.addEventListener('keydown', function (e) {
      if (list.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(Math.min(idx + 1, items.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark(Math.max(idx - 1, -1)); }
      else if (e.key === 'Enter' && idx >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pick(items[idx].n, true); }
      else if (e.key === 'Tab' && idx >= 0) { e.preventDefault(); pick(items[idx].n, false); }
      else if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }, true);
    input.addEventListener('blur', function () { setTimeout(close, 150); });
    if (on()) load(lang(), opts.cat && opts.cat());   // vorladen
  }
  global.MGAc = { attach: attach, fold: fold };
})(window);
