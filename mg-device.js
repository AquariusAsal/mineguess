/* MineGuess Geraete-Helfer: Bildschirm wach halten (Wake Lock), Vibration bei richtig/falsch, eingeblendete Tastatur
   (Frage und Eingabe bleiben sichtbar). Alles ohne Server und ohne Speicherung ausser der Einstellung mg_vibrate. */
(function (global) {
  'use strict';
  var doc = global.document;
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  // ── Vibration: nur bei der EIGENEN Antwort aufrufen ──
  function canVibrate() { return !!(global.navigator && navigator.vibrate && global.matchMedia && matchMedia('(pointer: coarse)').matches); }
  function buzz(ok) { if (!canVibrate() || ls('mg_vibrate') === '0') return; try { navigator.vibrate(ok ? 35 : [70, 60, 70]); } catch (e) {} }

  // ── Wake Lock: solange eine Frage, ein Raum oder Hoeher/Tiefer sichtbar ist ──
  var lock = null, asking = false;
  var PLAY = ['#game-wrapper', '#mg-hl:not([hidden])', '#lobby-screen', '#game-screen'];
  function playing() { return PLAY.some(function (s) { var el = doc.querySelector(s); return !!el && el.getClientRects().length > 0; }); }
  function release() { var l = lock; lock = null; if (l) l.release().catch(function () {}); }
  function sync() {
    if (!global.navigator || !navigator.wakeLock) return;
    var want = doc.visibilityState === 'visible' && playing();
    if (!want) { release(); return; }
    if (lock || asking) return;
    asking = true;
    navigator.wakeLock.request('screen').then(function (l) {
      asking = false; lock = l;
      l.addEventListener('release', function () { if (lock === l) lock = null; });
    }, function () { asking = false; });
  }

  // ── Eingeblendete Tastatur (visualViewport). Die Crafting-Suche (#cb-q) regelt das selbst (mg-craft-build.js) ──
  var vv = global.visualViewport, bar = null, kbTimer = 0;
  function answerInput() {
    var a = doc.activeElement;
    return a && a.tagName === 'INPUT' && !/^(checkbox|radio|range|button)$/.test(a.type) && a.closest('#input-area, #answer-area') ? a : null;
  }
  function hideBar() { if (bar) bar.hidden = true; }
  function keyboard() {
    var inp = answerInput(), q = doc.getElementById('question-text');
    if (!vv || !inp || !q || global.innerHeight - vv.height < 120 || doc.body.classList.contains('fpv-on')) { hideBar(); return; }
    var qr = q.getBoundingClientRect(), ir = inp.getBoundingClientRect(), top = vv.offsetTop, h = vv.height;
    // passt beides in den sichtbaren Teil: Frage nach oben; sonst Eingabe in die Mitte und die Frage als feste Zeile oben
    var fits = ir.bottom - qr.top <= h - 70;
    global.scrollBy(0, fits ? qr.top - top - 8 : ir.bottom - (top + h * 0.62));
    if (fits) { hideBar(); return; }
    if (!bar) { bar = doc.createElement('div'); bar.id = 'mg-kbq'; bar.setAttribute('aria-hidden', 'true'); bar.setAttribute('translate', 'no'); doc.body.appendChild(bar); }
    bar.textContent = q.textContent; bar.style.top = top + 'px'; bar.hidden = false;
  }
  function kbSoon() { clearTimeout(kbTimer); kbTimer = setTimeout(keyboard, 180); }
  if (vv) {
    vv.addEventListener('resize', kbSoon);
    doc.addEventListener('focusin', kbSoon);
    doc.addEventListener('focusout', function () { setTimeout(function () { if (!answerInput()) hideBar(); }, 100); });
  }

  setInterval(sync, 1500);
  doc.addEventListener('visibilitychange', sync);
  global.MGDevice = { buzz: buzz, canVibrate: canVibrate, playing: playing, sync: sync, hasLock: function () { return !!lock; } };
})(window);
