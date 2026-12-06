/* MineGuess Tutorial (nur game.html): 3 Schritte mit einer echten Uebungsfrage, ohne Wertung, ohne Server, ohne Ranked.
   (1) So funktioniert es, (2) Uebungsfrage beantworten (Antwortfeld mit Autovervollstaendigung), (3) Los geht's: "Sofort spielen" / "Zum Menue".
   Beim allerersten Besuch automatisch (Flag mg_tut_done, erst am Ende oder beim Ueberspringen gesetzt; das alte Flag mg_tutorial_done zaehlt ebenfalls).
   Immer ueberspringbar (Esc, "Ueberspringen"), tastaturbedienbar, aria-live, Fokus-Falle. Spaeter ueber "Wie spielt man?" / Einstellungen aufrufbar. */
(function (global) {
  'use strict';
  var KEY = 'mg_tut_done', OLD = 'mg_tutorial_done';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function fold(s) { return (global.MGAc && MGAc.fold) ? MGAc.fold(s) : String(s || '').toLowerCase().trim(); }
  var dlg = null, step = 0, last = null, answered = false, ok = false;
  var STEPS = 3;

  function mockCard() {
    return '<div class="tu-mock" aria-hidden="true"><div class="tu-mock-q">' + t('Wie viele Blöcke hoch ist der Mob „Enderman“?') + '</div><div class="tu-mock-in">' + t('Zahl eingeben…') + '</div><div class="tu-mock-btn">' + t('Antworten') + '</div></div>';
  }
  function render() {
    var body = dlg.querySelector('.tu-body'), next = dlg.querySelector('#tu-next'), back = dlg.querySelector('#tu-back');
    var html = '';
    if (step === 0) {
      html = '<h2 id="tu-title">' + t('So funktioniert es') + '</h2>' + mockCard() + '<p>' + t('Du bekommst eine Frage zu Minecraft. Tippe die Antwort ein oder wähle sie aus. Je früher richtig, desto mehr Punkte.') + '</p>';
    } else if (step === 1) {
      html = '<h2 id="tu-title">' + t('Probier es aus') + '</h2><p class="tu-q">' + t('Welcher grüne Mob explodiert, wenn er dir zu nahe kommt?') + '</p>' +
        '<div class="tu-try"><input id="tu-input" class="form-input" type="text" autocomplete="off" spellcheck="false" aria-label="' + t('Deine Antwort') + '" placeholder="' + t('Mob eingeben…') + '"><button type="button" class="btn btn-primary" id="tu-check">' + t('Antworten') + '</button></div>' +
        '<p class="tu-fb" id="tu-fb" role="status" aria-live="polite"></p><p class="tu-note">' + t('Übung: zählt nicht und wird nicht gespeichert.') + '</p>';
    } else {
      html = '<h2 id="tu-title">' + t('Los geht’s!') + '</h2><p>' + t('Wähle einen Modus im Menü oder starte sofort mit der ersten Frage.') + '</p>' +
        '<div class="tu-end"><button type="button" class="btn btn-primary" id="tu-play">' + t('Sofort spielen') + '</button><button type="button" class="btn btn-ghost" id="tu-menu">' + t('Zum Menü') + '</button></div>';
    }
    body.innerHTML = html;
    dlg.querySelector('.tu-dots').innerHTML = [0, 1, 2].map(function (i) { return '<span class="tu-dot' + (i === step ? ' on' : '') + '"></span>'; }).join('');
    dlg.querySelector('.tu-dots').setAttribute('aria-label', t('Schritt') + ' ' + (step + 1) + ' / ' + STEPS);
    back.style.visibility = step ? 'visible' : 'hidden';
    next.hidden = step === 2;
    next.textContent = t('Weiter');
    next.disabled = step === 1 && !answered;
    var focusEl = step === 1 ? body.querySelector('#tu-input') : (step === 2 ? body.querySelector('#tu-play') : next);
    if (step === 1) bindTry();
    if (step === 2) {
      body.querySelector('#tu-play').addEventListener('click', function () { finish(); if (global.playNow) global.playNow(); });
      body.querySelector('#tu-menu').addEventListener('click', finish);
    }
    if (focusEl) setTimeout(function () { try { focusEl.focus(); } catch (e) {} }, 0);
  }
  function bindTry() {
    var inp = dlg.querySelector('#tu-input'), btn = dlg.querySelector('#tu-check'), fb = dlg.querySelector('#tu-fb');
    function check() {
      var v = inp.value.trim(); if (!v) { fb.textContent = t('Bitte eine Antwort eingeben!'); return; }
      ok = fold(v) === 'creeper'; answered = true;
      fb.className = 'tu-fb ' + (ok ? 'ok' : 'bad');
      fb.textContent = ok ? t('Richtig! Es ist der Creeper. Im Spiel gibt es dafür Punkte.') : t('Nicht ganz: die Antwort ist „Creeper“. Im Spiel hast du mehrere Versuche.');
      dlg.querySelector('#tu-next').disabled = false; dlg.querySelector('#tu-next').focus();
    }
    btn.addEventListener('click', check);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(); } });
    if (global.MGAc) MGAc.attach(inp, { cat: function () { return 'Mobs'; }, enabled: function () { return true; }, onPick: check });
  }
  function build() {
    dlg = document.createElement('div'); dlg.id = 'mg-tutorial'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'tu-title');
    dlg.innerHTML = '<div class="tu-card"><button type="button" class="mg-close mg-close-abs" id="tu-x" aria-label="' + t('Einführung schließen') + '"></button>' +
      '<div class="tu-body" aria-live="polite"></div><div class="tu-dots" role="img"></div>' +
      '<div class="tu-nav"><button type="button" class="btn btn-ghost" id="tu-back">' + t('Zurück') + '</button><button type="button" class="btn btn-primary" id="tu-next">' + t('Weiter') + '</button></div>' +
      '<button type="button" class="tu-skip" id="tu-skip">' + t('Überspringen') + '</button></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('#tu-next').addEventListener('click', function () { if (step < STEPS - 1) { step++; render(); } });
    dlg.querySelector('#tu-back').addEventListener('click', function () { if (step) { step--; render(); } });
    dlg.querySelector('#tu-skip').addEventListener('click', finish);
    dlg.querySelector('#tu-x').addEventListener('click', finish);
    document.addEventListener('keydown', function (e) {
      if (!dlg.classList.contains('open')) return;
      if (e.key === 'Escape') { e.stopPropagation(); finish(); }
      else if (e.key === 'Tab') {
        var f = [].filter.call(dlg.querySelectorAll('button, input'), function (n) { return n.offsetParent !== null && !n.disabled && getComputedStyle(n).visibility !== 'hidden'; });
        if (!f.length) return;
        if (!dlg.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); }
        else if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    }, true);
  }
  function open() {
    if (!dlg) build();
    last = document.activeElement; step = 0; answered = false; ok = false; render();
    dlg.classList.add('open');
  }
  function finish() {
    if (!dlg) return;
    var was = dlg.classList.contains('open');
    dlg.classList.remove('open'); ls(KEY, '1'); ls(OLD, '1');
    if (was && last && last.focus) try { last.focus(); } catch (e) {}
  }
  function watch(ms) {   // Verschwindet das Menue (Spiel startet), darf das Tutorial nicht daruebergelegt bleiben
    try { new MutationObserver(function (_, o) { if (ms.classList.contains('hidden') && dlg && dlg.classList.contains('open')) { finish(); o.disconnect(); } }).observe(ms, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  }
  function auto() {
    if (ls(KEY) === '1' || ls(OLD) === '1' || !/game\.html$|\/game$/.test(location.pathname) || /[?&]c=/.test(location.search)) return;
    var tries = 0, iv = setInterval(function () {
      tries++;
      var auth = document.getElementById('auth-modal'), ms = document.getElementById('mode-screen');
      var authOpen = auth && !auth.classList.contains('hidden');
      if (!authOpen && ms && !ms.classList.contains('hidden')) { clearInterval(iv); setTimeout(function () { if (ls(KEY) !== '1' && ms && !ms.classList.contains('hidden')) { open(); watch(ms); } }, 600); }
      else if (tries > 60) clearInterval(iv);
    }, 500);
  }
  document.addEventListener('DOMContentLoaded', function () { if (location.hash === '#tutorial') open(); else auto(); });
  global.MGTutorial = { open: open, close: finish };
})(window);
