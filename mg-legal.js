/* MineGuess Rechtsseiten (Impressum, Datenschutz, Barrierefreiheit): alle drei Sprachfassungen stehen in der Seite, gezeigt wird nur die gewaehlte
   (Umschalten ohne Neuladen ueber mg-lang.js). Hier: Kopf/Fuss, Seitentitel und Sprungmarken in der jeweiligen Sprache. */
(function (global) {
  'use strict';
  var LANGS = ['de', 'en', 'tr'], root = document.documentElement;
  var original = [];
  var api = { lang: LANGS.indexOf(root.getAttribute('data-lang')) >= 0 ? root.getAttribute('data-lang') : 'de', set: set, show: function (l) { if (LANGS.indexOf(l) >= 0) { api.lang = l; apply(); } } };
  global.MGLegal = api;
  function each(sel, fn) { [].forEach.call(document.querySelectorAll(sel), fn); }
  // Kopf/Fuss: Deutsch steht im HTML, die anderen Fassungen in data-Attributen desselben Elements
  function text(el, kind) {
    var o = original.filter(function (x) { return x.el === el && x.kind === kind; })[0];
    if (!o) { o = { el: el, kind: kind, v: kind === 'aria' ? el.getAttribute('aria-label') : kind === 'html' ? el.innerHTML : el.textContent }; original.push(o); }
    var v = api.lang === 'de' ? o.v : el.getAttribute((kind === 'aria' ? 'data-aria-' : 'data-') + api.lang) || o.v;
    if (kind === 'aria') el.setAttribute('aria-label', v); else if (kind === 'html') el.innerHTML = v; else el.textContent = v;
  }
  // Sprungmarken (#speicher, #lizenzen ...) liegen immer auf der sichtbaren Fassung
  function anchors() {
    each('[data-anchor]', function (el) {
      var box = el.closest('[data-lg]');
      if (box && box.getAttribute('data-lg') === api.lang) el.id = el.getAttribute('data-anchor'); else el.removeAttribute('id');
    });
  }
  function jump() {
    var h = (location.hash || '').slice(1);
    var el = h && /^[a-z-]+$/.test(h) && document.getElementById(h);
    if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function apply() {
    root.setAttribute('data-lang', api.lang); root.setAttribute('lang', api.lang);
    var title = document.querySelector('meta[name="mg-titles"]'); if (title) document.title = title.getAttribute('data-' + api.lang) || document.title;
    each('[data-t]', function (el) { text(el, 'text'); });
    each('[data-t-html]', function (el) { text(el, 'html'); });
    each('[data-t-aria]', function (el) { text(el, 'aria'); });
    anchors();
  }
  function set(l) {
    if (LANGS.indexOf(l) < 0) return;
    try { localStorage.setItem('mg_lang', l); } catch (e) {}
    api.lang = l; apply();
  }
  document.addEventListener('DOMContentLoaded', function () { apply(); jump(); });
  global.addEventListener('load', jump);
  global.addEventListener('hashchange', jump);
})(window);
