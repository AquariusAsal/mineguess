/* MineGuess Fragen vorlesen: nur lokale Stimmen des Geraets (localService === true) in der Spielsprache, nur auf Knopfdruck.
   Gelesen wird nur der sichtbare Fragetext, nie die Aufloesung. Ohne passende Stimme gibt es keinen Knopf. */
(function (global) {
  'use strict';
  var synth = global.speechSynthesis;
  if (!synth || !global.SpeechSynthesisUtterance) return;
  var lang = (global.MGI18n && MGI18n.lang) || 'de', voice = null, items = [], talking = null, timer = null;
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function pick() {
    var list = synth.getVoices() || [];
    voice = list.filter(function (v) { return v.localService === true && String(v.lang).toLowerCase().replace('_', '-').split('-')[0] === lang; })
      .sort(function (a, b) { return (b.default ? 1 : 0) - (a.default ? 1 : 0); })[0] || null;
    refresh();
  }
  function textOf(el) { var s = (el.textContent || '').trim(); return /…$/.test(s) ? '' : s; }   // Platzhalter mit Auslassungspunkten nicht
  function refresh() { items.forEach(function (i) { var h = !voice || !textOf(i.el) || !i.el.getClientRects().length; if (i.btn.hidden !== h) i.btn.hidden = h; }); }
  function stop() {
    if (!talking) return;
    talking.btn.setAttribute('aria-pressed', 'false'); talking = null; clearInterval(timer); synth.cancel();
  }
  function speak(item) {
    var text = textOf(item.el);
    if (talking === item) { stop(); return; }
    stop(); if (!voice || !text) return;
    var u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.rate = 0.95;
    u.onend = u.onerror = function () { if (talking === item) { item.btn.setAttribute('aria-pressed', 'false'); talking = null; clearInterval(timer); } };
    synth.cancel(); talking = item; item.btn.setAttribute('aria-pressed', 'true'); synth.speak(u);
    timer = setInterval(function () { if (!item.el.getClientRects().length) stop(); }, 500);   // Frage nicht mehr sichtbar
  }
  function attach(el) {
    if (!el || el.__mgSpeak) return;
    el.__mgSpeak = true;
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-ghost mg-speak';
    btn.textContent = t('Vorlesen'); btn.setAttribute('aria-pressed', 'false'); btn.hidden = true;
    el.parentNode.insertBefore(btn, el.nextSibling);
    var item = { el: el, btn: btn, last: textOf(el) }; items.push(item);
    btn.addEventListener('click', function () { speak(item); });
    new MutationObserver(function () {
      var now = textOf(el); if (now !== item.last) { item.last = now; if (talking === item) stop(); }
      refresh();
    }).observe(el, { childList: true, characterData: true, subtree: true });
    if (global.ResizeObserver) new ResizeObserver(refresh).observe(el);   // ausgeblendete Frage: kein Knopf
    refresh();
  }
  function init() { attach(document.getElementById('question-text')); pick(); }
  if (synth.addEventListener) synth.addEventListener('voiceschanged', pick);
  global.addEventListener('pagehide', function () { synth.cancel(); });
  document.addEventListener('mg:question', stop);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  global.MGSpeak = { attach: attach, stop: stop, refresh: pick };
})(window);
