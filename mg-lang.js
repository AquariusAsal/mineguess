/* MineGuess Sprachwahl: Knopf in der Kopfzeile (links neben dem Zahnrad) mit kleinem Menue DE / EN / TR. Flaggen als eigene Inline-SVG (keine Emojis).
   Speichert mg_lang (wie mg-i18n.js). Waehrend einer laufenden Runde / im Multiplayer-Raum wird NICHT neu geladen: die Wahl wird gespeichert,
   ein Hinweis erscheint und die Seite uebernimmt sie, sobald sie im Menue/Leerlauf ist. Auf Impressum/Datenschutz/Barrierefreiheit wird der Knopf automatisch in die Navigation gesetzt. */
(function (global) {
  'use strict';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  var LANGS = ['de', 'en', 'tr'], NAMES = { de: 'Deutsch', en: 'English', tr: 'Türkçe' }, CODE = { de: 'DE', en: 'EN', tr: 'TR' };
  var saved = ls('mg_lang');
  function cur() { if (global.MGLegal) return MGLegal.lang; return (global.MGI18n && MGI18n.lang) || (LANGS.indexOf(saved) >= 0 ? saved : (/^en/i.test(navigator.language || '') ? 'en' : /^tr/i.test(navigator.language || '') ? 'tr' : 'de')); }
  var FLAG = {
    de: '<svg class="mg-flag" viewBox="0 0 30 20" width="24" height="16" aria-hidden="true" focusable="false"><rect width="30" height="7" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#dd0000"/><rect y="13.33" width="30" height="6.67" fill="#ffce00"/></svg>',
    en: '<svg class="mg-flag" viewBox="0 0 60 40" width="24" height="16" aria-hidden="true" focusable="false"><rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" stroke-width="3"/><path d="M30 0V40M0 20H60" stroke="#fff" stroke-width="13"/><path d="M30 0V40M0 20H60" stroke="#c8102e" stroke-width="8"/></svg>',
    tr: '<svg class="mg-flag" viewBox="0 0 30 20" width="24" height="16" aria-hidden="true" focusable="false"><rect width="30" height="20" fill="#e30a17"/><circle cx="11.2" cy="10" r="5" fill="#fff"/><circle cx="12.6" cy="10" r="4" fill="#e30a17"/><polygon points="19.10,10.00 17.23,10.61 17.23,12.57 16.08,10.98 14.22,11.59 15.37,10.00 14.22,8.41 16.08,9.02 17.23,7.43 17.23,9.39" fill="#fff"/></svg>'
  };
  function busy() { try { return !!(global.MGSettings && MGSettings.isBusy && MGSettings.isBusy()); } catch (e) { return false; } }
  var NOTE = { de: 'Sprache gespeichert. Sie gilt nach dieser Runde.', en: 'Language saved. It applies after this round.', tr: 'Dil kaydedildi. Bu turdan sonra geçerli olur.' };
  function note(msg) {
    var n = document.getElementById('mg-lang-note');
    if (!n) { n = document.createElement('div'); n.id = 'mg-lang-note'; n.setAttribute('role', 'status'); n.className = 'mg-lang-note'; document.body.appendChild(n); }
    n.textContent = msg; n.hidden = false; setTimeout(function () { n.hidden = true; }, 5000);
  }
  function choose(l) {
    if (LANGS.indexOf(l) < 0) return;
    if (global.MGLegal) { MGLegal.set(l); refresh(l); return; }   // Rechtsseiten: alle Sprachen stehen schon in der Seite
    if (l === cur() && !(ls('mg_lang') && ls('mg_lang') !== cur())) return;
    if (!busy()) { if (global.MGI18n) MGI18n.set(l); else { ls('mg_lang', l); location.reload(); } return; }
    ls('mg_lang', l);
    if (global.MGAudio) MGAudio.play('lang');
    note(NOTE[l]);
    var iv = setInterval(function () { if (!busy()) { clearInterval(iv); location.reload(); } }, 2500);
    refresh(l);
  }
  var buttons = [], menu = null, menuBtn = null;
  var ARIA = { de: 'Sprache: Deutsch. Sprache wählen', en: 'Language: English. Choose language', tr: 'Dil: Türkçe. Dil seç' };
  function refresh(l) {
    buttons.forEach(function (b) {
      b.innerHTML = FLAG[l] + '<span class="mg-chip-label mg-lang-code" aria-hidden="true">' + CODE[l] + '</span>';
      b.setAttribute('aria-label', ARIA[l]); b.title = ARIA[l];
    });
  }
  function closeMenu(focusBack) {
    if (!menu) return; menu.remove(); menu = null;
    if (menuBtn) { menuBtn.setAttribute('aria-expanded', 'false'); if (focusBack) menuBtn.focus(); }
    document.removeEventListener('mousedown', outside, true);
  }
  function outside(e) { if (menu && !menu.contains(e.target) && e.target !== menuBtn && !(menuBtn && menuBtn.contains(e.target))) closeMenu(false); }
  function openMenu(btn) {
    closeMenu(false); menuBtn = btn; btn.setAttribute('aria-expanded', 'true');
    var c = cur(), r = btn.getBoundingClientRect();
    menu = document.createElement('div'); menu.className = 'mg-lang-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Sprache / Language / Dil');
    LANGS.forEach(function (l) {
      var it = document.createElement('button'); it.type = 'button'; it.setAttribute('role', 'menuitemradio'); it.setAttribute('aria-checked', l === c ? 'true' : 'false'); it.setAttribute('lang', l); it.setAttribute('data-l', l);
      it.className = 'mg-lang-item' + (l === c ? ' on' : ''); it.tabIndex = l === c ? 0 : -1;
      it.innerHTML = FLAG[l] + '<span>' + NAMES[l] + '</span>';
      it.addEventListener('click', function () { closeMenu(false); choose(l); });
      menu.appendChild(it);
    });
    document.body.appendChild(menu);
    var w = menu.offsetWidth; menu.style.top = (r.bottom + 6) + 'px'; menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    menu.addEventListener('keydown', function (e) {
      var items = [].slice.call(menu.querySelectorAll('.mg-lang-item')), i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); closeMenu(true); }
    });
    document.addEventListener('mousedown', outside, true);
    var on = menu.querySelector('.on') || menu.firstChild; on.focus();
  }
  function mount(container, before) {
    if (!container || container.querySelector('.mg-lang')) return null;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'mg-chip mg-lang compact'; b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', function () { if (menu) closeMenu(true); else openMenu(b); });
    buttons.push(b);
    if (before && before.parentNode === container) container.insertBefore(b, before); else container.insertBefore(b, container.firstChild);
    refresh(LANGS.indexOf(ls('mg_lang')) >= 0 ? ls('mg_lang') : cur());
    return b;
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (/(impressum|datenschutz|barrierefreiheit)/i.test(location.pathname)) { var nav = document.querySelector('.mg-nav-links'); if (nav) mount(nav); }
  });
  global.MGLang = { mount: mount, choose: choose, get: cur, langs: LANGS };
})(window);
