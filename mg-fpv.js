/* MineGuess Ich-Ansicht (FPV), Etappe 1: Solo-Modi. Die Kamera der Szene (mg-scene.js) wechselt auf Augenhoehe der eigenen Figur
   (Yaw +-100 Grad), zwei 3D-Arme mit dem eigenen Skin halten die Karte, der Reporter steht gegenueber, rundum die Landschaft aus mg-world.js.
   Die Frage-/Antwort-Spalte (<main>) wird zur "Karte" in der Hand (Frage oben, Antwortfeld unten). Dieselbe Szene, nur Kamera und Sichtbarkeit:
   kein Neuladen, Wechsel in 0,25 s (bei reduzierter Bewegung sofort). Crafting: Ich-Sicht auf die Werkbank (Perspektive, Skin-Hand).
   Bedienung: Knopf "Ich-Ansicht", Taste V, Zahnrad "Ansicht: Normal / Ich-Ansicht". Klick auf den Knopf aktiviert Vollbild (Fehler -> Hinweis, Fenster).
   Umsehen: Maus ziehen (oder "Maus fangen" = Pointer Lock), Pfeiltasten, Wischen. Esc beendet Vollbild und Ich-Ansicht. */
(function (global) {
  'use strict';
  var cfg = {}, poseIv = 0, lastPose = { y: 99, p: 99 }, on = false, fsOwn = false, btn = null, host = null, home = null, toastEl = null, auto = false;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function tr(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'fpv-toast'; toastEl.setAttribute('role', 'status'); toastEl.setAttribute('aria-live', 'polite'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.hidden = true; }, 2600);
  }
  function scene() { return cfg.getScene ? cfg.getScene() : null; }
  function gameVisible() { var g = document.getElementById(cfg.mode === 'mp' ? 'game-screen' : 'game-wrapper'); return !!(g && g.offsetParent !== null); }
  // Aktuelle Frage (game.html: question, multiplayer.html: currentQ; globale let-Variablen) und Sperrliste
  function curQ() { try { if (cfg.mode === 'mp') return typeof currentQ !== 'undefined' ? currentQ : null; return typeof question !== 'undefined' ? question : null; } catch (e) { return null; } }
  function overlayOpen() { var sel = '#blitz-end,#daily-end,.hl-end,.hc-end,#mg-hl,#mg-rounds,#mg-profile,#mg-social,#lb-modal,#rankup,#stats-modal,#badge-modal'; var l = document.querySelectorAll(sel); for (var i = 0; i < l.length; i++) { var e = l[i]; if (e.offsetParent !== null && !e.hidden && getComputedStyle(e).display !== 'none') return true; } return false; }
  // Zentral: Ich-Ansicht nur bei klassischen Fragen (Zahl, Entity, ODER, Wahr/Mythos); nie bei Crafting, Hoeher/Tiefer, Sonderformaten, Menue/Endkarten
  function blocked() { var q = curQ(); return craftActive() || overlayOpen() || !(global.MGFpvRules && q && MGFpvRules.fpvAllowed(q)); }
  function craftActive() { var c = document.getElementById('craft-host'); return !!(c && c.offsetParent !== null && c.querySelector('.craft-panel')); }
  function typing(e) { var t = e.target; if (!t) return false; var n = t.tagName; return n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || t.isContentEditable; }
  function eyeSvg() { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'; }

  // Gemeinsames Layout: Elemente fuer Solo und Multiplayer mit denselben Klassen markieren
  var TAGS = [['fpv-map', '#game-wrapper main, #game-screen > div.card:nth-of-type(1), #game-screen > #result-panel'], ['fpv-timer', '#timer-wrap, #game-screen .timer-wrap'], ['fpv-att', '#attempts-bar, .attempt-label'], ['fpv-side', '.hint-area'], ['fpv-sidel', '#game-screen #totem-row'], ['fpv-hist', '#guesses-list']];
  function tag(on) { TAGS.forEach(function (t) { document.querySelectorAll(t[1]).forEach(function (e) { e.classList.toggle(t[0], !!on); }); }); }
  function moveSceneToBody() {
    var s = document.getElementById(cfg.sceneId || 'solo-scene'); if (!s || host) return;
    host = s; s.classList.add('fpv-scene'); home = { parent: s.parentNode, next: s.nextSibling }; document.body.appendChild(s);
  }
  function moveSceneHome() { if (host) host.classList.remove('fpv-scene'); if (!host || !home) return; try { home.parent.insertBefore(host, home.next && home.next.parentNode === home.parent ? home.next : null); } catch (e) {} host = null; home = null; }

  var fitMo = null;
  // Fragetext auf der Karte: Schrift verkleinern statt abschneiden (11-16 px)
  function fitQuestion() {
    var q = document.getElementById('question-text'); if (!q) return; if (!on || document.body.classList.contains('fpv-craft')) { q.style.fontSize = ''; return; }
    var fs = 16; q.style.fontSize = fs + 'px';
    while (fs > 11 && q.scrollHeight > q.clientHeight + 1 || fs > 11 && q.scrollHeight > Math.max(60, innerHeight * 0.13)) { fs -= 1; q.style.fontSize = fs + 'px'; }
  }
  // Karte in den Haenden: Lage an die Szene melden (die 3D-Arme greifen die unteren Ecken, der Blick bekommt die freie Flaeche darueber oder daneben),
  // und die Schwingung der Szene auf die Karte uebertragen (Umsehen, neue Frage, Hereinnehmen).
  var cardIv = 0, view = { x: 0, y: 0 };
  function cards() { return [].filter.call(document.querySelectorAll('.fpv-map'), function (e) { return e.getClientRects().length > 0; }); }
  function measure() {
    var sc = scene(), c = on && cards()[0]; if (!sc || !sc.setCard) return; if (!c) { sc.setCard(null); return; }
    var r = c.getBoundingClientRect(), W = innerWidth, H = innerHeight, q = { l: r.left - view.x, r: r.right - view.x, t: r.top - view.y, b: r.bottom - view.y };
    if (H < 520 && W > H && q.l > W * 0.25) { q.cx = q.l / W - 1; q.cy = 0; } else { q.cx = 0; q.cy = Math.max(0, Math.min(0.55, 1 - (q.t + Math.min(70, q.t * 0.25)) / H)); }
    sc.setCard(q);
  }
  function onView(x, y, rot) { view.x = x; view.y = y; var still = Math.abs(x) < 0.05 && Math.abs(y) < 0.05 && Math.abs(rot) < 0.0005; document.querySelectorAll('.fpv-map').forEach(function (e) { if (still) e.style.removeProperty('transform'); else e.style.setProperty('transform', 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) rotate(' + (rot * 20).toFixed(3) + 'deg)', 'important'); }); if (still) view.x = view.y = 0; }
  // Bildschirmtastatur am Handy: Karte rutscht ueber die Tastatur
  function keyboard() { var v = global.visualViewport, k = v && on ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0; document.documentElement.style.setProperty('--kb', (k > 90 ? Math.round(k) : 0) + 'px'); if (on) measure(); }
  if (global.visualViewport) { visualViewport.addEventListener('resize', keyboard); visualViewport.addEventListener('scroll', keyboard); }
  function enter(gesture) {
    if (on) return;
    var sc = scene(), craft = blocked();
    if (craft) { toast(tr('Bei Crafting-Fragen nicht verfügbar')); return; }
    if (!sc) { toast(tr('Die Ich-Ansicht ist hier nicht verfügbar.')); return; }
    if (sc && !sc.isGL()) { toast(tr('Ich-Ansicht braucht WebGL. Du bleibst in der Normalansicht.')); return; }
    on = true; document.body.classList.add('fpv-on'); tag(true);
    if (sc) { if (!sc.world) moveSceneToBody(); else host = document.getElementById(cfg.sceneId || 'solo-scene'); sc.setFpv(true, (typeof cfg.id === 'function' ? cfg.id() : cfg.id) || 'player'); }
if (global.MGHand) MGHand.hide();
    sc.onView = onView; if (!document.documentElement.matches('[data-motion=reduce]') && !(global.MGScene && MGScene.reducedMotion)) onView(0, innerHeight, 0); clearInterval(cardIv); cardIv = setInterval(measure, 220);
    fitQuestion(); measure(); if (!fitMo && global.MutationObserver) { var qt = document.getElementById('question-text'); if (qt) { fitMo = new MutationObserver(fitQuestion); fitMo.observe(qt, { childList: true, characterData: true, subtree: true }); } }
    document.body.classList.toggle('fpv-mp', cfg.mode === 'mp'); ls('mg_view', 'fpv'); update();
    if (cfg.onChange) cfg.onChange(true);
    if (cfg.sendPose) { clearInterval(poseIv); poseIv = setInterval(sendPose, 100); }
    var fsAuto = true; try { fsAuto = ls('mg_fpv_fs') !== '0'; } catch (e) {}
    if (gesture && fsAuto) fullscreen();
    try { global.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function exit(keepPref) {
    if (!on) return; on = false;
    var sc = scene(); if (sc) sc.setFpv(false);
    clearInterval(cardIv); onView(0, 0, 0); if (sc) { sc.onView = null; sc.setCard(null); } document.body.classList.remove('fpv-on', 'fpv-craft'); tag(false); if (home) moveSceneHome(); else host = null; document.documentElement.style.removeProperty('--kb');
    var qq = document.getElementById('question-text'); if (qq) qq.style.fontSize = ''; if (fitMo) { fitMo.disconnect(); fitMo = null; } if (global.MGStage) MGStage.refresh();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
    if (fsOwn && document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) {} }
    fsOwn = false; if (!keepPref) ls('mg_view', 'normal'); update(); clearInterval(poseIv); document.body.classList.remove('fpv-mp');
    if (cfg.onChange) cfg.onChange(false);
    try { global.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function fullscreen() {
    var de = document.documentElement, rq = de.requestFullscreen || de.webkitRequestFullscreen;
    if (!rq || document.fullscreenEnabled === false) { toast(tr('Vollbild ist auf diesem Gerät nicht möglich. Die Ansicht läuft im Fenster.')); return; }
    toast(tr('Vollbildmodus wird aktiviert'));
    try { var p = rq.call(de); fsOwn = true; if (p && p.catch) p.catch(function () { fsOwn = false; toast(tr('Vollbild wurde nicht erlaubt. Die Ansicht läuft im Fenster.')); }); } catch (e) { fsOwn = false; toast(tr('Vollbild wurde nicht erlaubt. Die Ansicht läuft im Fenster.')); }
  }
  function sendPose() {
    var sc = scene(); if (!sc || !on || !cfg.sendPose || blocked()) return;   // pose nur bei klassischen Fragen
    var y = Math.round(sc.fpvYaw * 180 / Math.PI * 10) / 10, p = Math.round(sc.fpvPitch * 180 / Math.PI * 10) / 10;
    if (Math.abs(y - lastPose.y) < 1 && Math.abs(p - lastPose.p) < 1) return; lastPose = { y: y, p: p }; cfg.sendPose(y, p);
  }
  // Angebot des Hosts ("Ich-Ansicht fuer alle"): jeder entscheidet selbst, 15 s ohne Antwort = Normalansicht
  function offer(by) {
    var old = document.getElementById('fpv-offer'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'fpv-offer'; d.className = 'fpv-offer'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'fpv-offer-t');
    d.innerHTML = '<div class="fpv-offer-box"><p id="fpv-offer-t">' + tr('Der Host möchte die Ich-Ansicht aktivieren.') + '<br><small>' + tr('Hinweis: Die Ich-Ansicht ist noch in der Alpha-Phase.') + '</small></p><div class="fpv-offer-row"><button type="button" class="btn btn-primary" data-a="1">' + tr('Mitmachen') + '</button><button type="button" class="btn" data-a="0">' + tr('Normale Ansicht') + '</button></div></div>';
    document.body.appendChild(d);
    var fin = function (yes) {
      clearTimeout(t); d.remove();
      if (!yes) { wantFpv = false; if (cfg.onChange) cfg.onChange(false); return; }
      if (cfg.onChange) cfg.onChange(true);   // Zusage sofort an den Server (fpv_respond), auch wenn noch keine Frage laeuft
      if (blocked() || !scene()) { wantFpv = true; toast(tr('Die Ich-Ansicht startet mit der ersten passenden Frage.')); } else enter(true);
    };
    var t = setTimeout(function () { fin(false); }, 15000);
    d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) fin(b.getAttribute('data-a') === '1'); });
    var nb = d.querySelector('[data-a="0"]'); if (nb) nb.focus();
  }
  // Alpha-Hinweis: Wechsel in die Ich-Ansicht braucht eine Bestaetigung (einmal je Browser-Sitzung)
  function alphaOk() { try { return sessionStorage.getItem('mg_fpv_alpha') === '1'; } catch (e) { return false; } }
  function askAlpha(go) {
    var old = document.getElementById('fpv-alpha'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'fpv-alpha'; d.className = 'fpv-offer'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'fpv-alpha-t');
    d.innerHTML = '<div class="fpv-offer-box"><p id="fpv-alpha-t"><b>' + tr('Ich-Ansicht (Alpha-Phase)') + '</b><br>' + tr('Die Ich-Ansicht ist noch in der Alpha-Phase. Es kann zu Fehlern kommen. Möchtest du trotzdem wechseln?') + '</p><div class="fpv-offer-row"><button type="button" class="btn btn-primary" data-a="1">' + tr('Trotzdem wechseln') + '</button><button type="button" class="btn" data-a="0">' + tr('Abbrechen') + '</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; d.remove(); if (b.getAttribute('data-a') === '1') { try { sessionStorage.setItem('mg_fpv_alpha', '1'); } catch (er) {} go(); } });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); d.remove(); } });
    var nb = d.querySelector('[data-a="1"]'); if (nb) nb.focus();
  }
  function toggle(gesture) { if (on) { exit(); return; } if (alphaOk()) { enter(gesture); return; } askAlpha(function () { enter(true); }); }

  // ── Umsehen ──
  var drag = null, K = 0.004;
  function look(dx, dy) { var sc = scene(); if (sc && on && !document.body.classList.contains('fpv-craft')) sc.fpvLook(-dx * K * (parseFloat(ls('mg_fpv_sens')) || 1), -dy * K * (parseFloat(ls('mg_fpv_sens')) || 1)); }
  document.addEventListener('pointerdown', function (e) {
    if (!on || !host || !host.contains(e.target)) return;
    if (ls('mg_fpv_lock') === '1' && e.pointerType === 'mouse' && host.requestPointerLock && !document.pointerLockElement) { try { host.requestPointerLock(); } catch (x) {} }
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, x0: e.clientX, y0: e.clientY, far: false };
  });
  document.addEventListener('pointermove', function (e) {
    if (!on) return;
    if (document.pointerLockElement) { look(e.movementX || 0, e.movementY || 0); return; }
    if (!drag || e.pointerId !== drag.id) return; look((e.clientX - drag.x) * (e.pointerType === 'touch' ? 1.5 : 1), (e.clientY - drag.y) * (e.pointerType === 'touch' ? 1.3 : 1)); drag.x = e.clientX; drag.y = e.clientY;
  });
  document.addEventListener('pointerup', function () { drag = null; }); document.addEventListener('pointercancel', function () { drag = null; });
  document.addEventListener('dblclick', function (e) { var sc = scene(); if (on && host && host.contains(e.target) && sc && sc.recenter) sc.recenter(); });   // Doppeltipp: wieder geradeaus
  document.addEventListener('pointerdown', function (e) { var sc = scene(); if (on && sc && sc.tapHand && e.target.closest && e.target.closest('.fpv-map button')) sc.tapHand(); });
  document.addEventListener('focusin', function (e) { if (document.pointerLockElement && typing(e)) { try { document.exitPointerLock(); } catch (x) {} } });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    if ((e.key === 'v' || e.key === 'V') && gameVisible() && !blocked() && scene()) { e.preventDefault(); if (blocked()) { toast(tr('Bei Crafting-Fragen nicht verfügbar')); return; } toggle(false); return; }
    if (!on) return;
    var st = 0.06;
    if (e.key === 'ArrowLeft') { var s1 = scene(); if (s1) { e.preventDefault(); s1.fpvLook(st, 0); } }
    else if (e.key === 'ArrowRight') { var s2 = scene(); if (s2) { e.preventDefault(); s2.fpvLook(-st, 0); } }
    else if (e.key === 'ArrowUp') { var s3 = scene(); if (s3) { e.preventDefault(); s3.fpvLook(0, 0.05); } }
    else if (e.key === 'ArrowDown') { var s4 = scene(); if (s4) { e.preventDefault(); s4.fpvLook(0, -0.05); } }
  });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && fsOwn && on) { fsOwn = false; exit(); } });

  // ── Knopf ──
  // Fragewechsel Crafting <-> Szene-Frage: Variante der Ich-Ansicht passend nachziehen (ohne Neuladen)
  function syncMode() {
    if (!on) return;
    if (blocked()) { exit(true); return; }   // Crafting: nie Ich-Ansicht, Auswahl bleibt fuer die naechste Frage erhalten
    tag(true);
    var sc = scene();
    if (sc && !host && !sc.world) { moveSceneToBody(); sc.setFpv(true, (typeof cfg.id === 'function' ? cfg.id() : cfg.id) || 'player'); }
  }
  var wantFpv = false;   // Zusage gegeben, Ich-Ansicht startet sobald eine klassische Frage laeuft
  function update() {
    if (!btn) return;
    if (wantFpv && !on && !blocked() && scene() && gameVisible()) { wantFpv = false; enter(false); }
    syncMode();
    var craftNow = blocked(), vis = gameVisible() && !craftNow && !!scene() && (!cfg.canUse || cfg.canUse());
    btn.hidden = !vis;
    btn.disabled = craftNow; btn.setAttribute('aria-disabled', craftNow ? 'true' : 'false'); btn.title = craftNow ? tr('Bei Crafting-Fragen nicht verfügbar') : '';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.innerHTML = eyeSvg() + '<span>' + tr(on ? 'Normalansicht' : 'Ich-Ansicht') + '</span>';
    btn.setAttribute('aria-label', tr(on ? 'Zur Normalansicht wechseln (Taste V)' : 'Ich-Ansicht einschalten (Taste V, aktiviert Vollbild)'));
    if (!vis && on) exit(true);
    // Voreinstellung "Ansicht: Ich-Ansicht" (ohne Vollbild, da keine Geste)
    if (vis && !on && !auto && ls('mg_view') === 'fpv' && scene()) { auto = true; enter(false); }
    if (!vis) auto = false;
  }
  // Handy: Ich-Ansicht- und Emote-Knopf stehen in einer eigenen Zeile unter der Eingabe statt fest ueber "Antworten"/"Melden"
  function dock() {
    var d = document.getElementById('mg-fab-dock'); if (!d) return;
    var use = !document.body.classList.contains('fpv-on') && !!d.parentNode.offsetParent;
    if (!d.getAttribute('role')) { d.setAttribute('role', 'toolbar'); d.setAttribute('aria-label', tr('Aktionen')); }
    [document.querySelector('.mg-speak'), btn, document.querySelector('.mge-fab')].forEach(function (el) {
      if (!el) return;
      if (!use && el.classList.contains('mg-speak')) { var qt = document.getElementById('question-text'); if (qt && el.previousSibling !== qt && qt.parentNode) qt.parentNode.insertBefore(el, qt.nextSibling); el.classList.remove('docked'); return; }
      var to = use ? d : document.body;
      if (el.parentNode !== to) to.appendChild(el);
      el.classList.toggle('docked', use);
    });
  }
  function init(o) {
    cfg = o || {};
    if (!btn) {
      btn = document.createElement('button'); btn.type = 'button'; btn.className = 'fpv-btn'; btn.hidden = true;
      btn.addEventListener('click', function () { toggle(true); });
      document.body.appendChild(btn);
      setInterval(function () { update(); dock(); }, 150);
    }
    update();
  }
  global.MGFpv = { init: init, enter: enter, exit: exit, toggle: toggle, isOn: function () { return on; }, offer: offer };
})(window);
