/* MineGuess Tutorial (nur game.html): Vollbild, ein Schritt pro Bildschirm, jeder Modus mit einem Mini-Beispiel zum Antippen.
   Alle Beispiele sind rein lokal (keine Statistik, kein MMR, keine Server-Runde). Beim ersten Besuch automatisch
   (Flag mg_tut_done, erst am Ende oder beim Ueberspringen gesetzt; das alte Flag mg_tutorial_done zaehlt ebenfalls),
   spaeter ueber "Wie spielt man?" / Einstellungen. Esc/Ueberspringen immer moeglich; Fokus-Falle, aria-live.
   Echte Fullscreen-API nur nach dem Klick auf "Los geht's" (ohne Unterstuetzung, z. B. iOS Safari, bleibt es beim Overlay). */
(function (global) {
  'use strict';
  var KEY = 'mg_tut_done', OLD = 'mg_tutorial_done';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fold(s) { return (global.MGAc && MGAc.fold) ? MGAc.fold(s) : String(s || '').toLowerCase().trim(); }
  function img(path, size) { return '<img src="assets/mc/' + path + '.png" alt="" width="' + (size || 32) + '" height="' + (size || 32) + '">'; }
  function item(label, fallback) {   // Item-/Mob-Bild wie ueberall im Spiel (MGIcon.forLabel)
    var p = ''; try { if (global.MGIcon && MGIcon.forLabel) p = MGIcon.forLabel(label, ''); } catch (e) {}
    return img(p && p !== 'item/barrier' ? p : fallback, 32);
  }

  // choice: [Antworten], right: Index; say: Rueckmeldung nach der Wahl (richtig/falsch wird davor gesetzt)
  var STEPS = [
    { id: 'intro', title: 'So funktioniert es', text: 'Du bekommst Fragen zu Minecraft. In diesen paar Schritten probierst du jeden Modus einmal aus.', art: 'block/grass_block_side', next: 'Los geht’s' },
    { id: 'endless', title: 'Endlosmodus', text: 'Fragen ohne Ende. Tippe die Antwort ein, Vorschläge helfen dir.', type: 'input', q: 'Welcher grüne Mob explodiert, wenn er dir zu nahe kommt?' },
    { id: 'blitz', title: 'Blitz-Modus', text: '60 Sekunden, so viele Fragen wie möglich. Schnell sein bringt Bonus.', q: 'Wie viele Herzen hat ein Spieler normalerweise?', choice: [['10', 'gui/heart_full'], ['5', 'gui/heart_full']], right: 0, timer: true },
    { id: 'daily', title: 'Tägliche Challenge', text: '5 Fragen pro Tag, für alle gleich. So baust du eine Serie auf.', q: 'Welches Tier legt Eier?', choice: [['Huhn', 'item/egg'], ['Kuh', 'item/leather']], right: 0 },
    { id: 'joker', title: 'Joker und Tipps', text: 'Du hast 3 Joker: Ein Tipp ist damit kostenlos, danach kostet er Punkte.', type: 'hint', q: 'Welcher grüne Mob explodiert, wenn er dir zu nahe kommt?' },
    { id: 'cats', title: 'Kategorien', text: 'Vor dem Endlosmodus wählst du aus, worüber du gefragt wirst.', type: 'chips', q: 'Tippe eine Kategorie an.', chips: ['Mobs', 'Blöcke', 'Items'] },
    { id: 'hardcore', title: 'Hardcore', text: 'Ein Leben, steigende Schwierigkeit. Beim ersten Fehler ist Schluss.', q: 'Womit baust du Diamanterz ab?', choice: [['Eisenspitzhacke', 'item/iron_pickaxe'], ['Holzspitzhacke', 'item/wooden_pickaxe']], right: 0, heart: true },
    { id: 'challenge', title: 'Herausforderung', text: '10 Fragen, die für alle mit demselben Link gleich sind. Teile dein Ergebnis ohne Spoiler.', type: 'share', q: 'Tippe auf den Knopf.' },
    { id: 'ranked', title: 'Ranked', text: '10 Fragen, 3 Versuche in 15 Sekunden. Mit Konto steigst du von Copper bis Netherite auf.', q: 'Woraus baust du ein Netherportal?', choice: [['Obsidian', 'block/obsidian'], ['Bruchstein', 'block/cobblestone']], right: 0 },
    { id: 'hl', title: 'Höher oder Tiefer', text: 'Zwei Dinge, ein Wert, drei Herzen: Ist das zweite höher oder tiefer?', q: 'Creeper: 1,7 Blöcke hoch. Und der Enderman?', choice: [['Höher', 'item/arrow'], ['Tiefer', 'item/arrow']], right: 0 },
    { id: 'tf', title: 'Wahr oder Mythos', text: 'Stimmt die Aussage? Du hast einen Versuch und bekommst eine Erklärung.', q: 'Creeper laufen vor Katzen davon.', choice: [['Wahr', 'item/emerald'], ['Mythos', 'block/tnt_side']], right: 0 },
    { id: 'guess', title: 'Crafting erraten', text: 'Du siehst das Raster und nennst, was dabei entsteht.', q: 'Vier Bretter im Quadrat ergeben ...?', grid: [1, 1, 0, 1, 1, 0, 0, 0, 0], choice: [['Werkbank', 'block/crafting_table_front'], ['Stock', 'item/stick']], right: 0 },
    { id: 'build', title: 'Crafting bauen', text: 'Du siehst das Ergebnis und legst das Rezept selbst ins Raster.', type: 'build', q: 'Lege die vier Bretter auf die markierten Felder.' },
    { id: 'mp', title: 'Multiplayer', text: 'Bis zu 8 Spieler in einem Raum. Läute die Glocke, dann bist du dran. Wer am nächsten liegt, gewinnt.', type: 'bell', q: 'Tippe auf die Glocke.' },
    { id: 'teams', title: 'Teams und Klassenraum', text: 'Der Host kann Teams einschalten. Der Klassenraum ist für Schulklassen, ohne Konto und ohne Chat.', type: 'chips', q: 'Tippe ein Team an.', chips: ['Team A', 'Team B'] },
    { id: 'end', title: 'Los geht’s!', text: 'Wähle einen Modus im Menü oder starte sofort mit der ersten Frage.', art: 'item/firework_rocket' }
  ];

  var dlg = null, step = 0, last = null, answered = false, usedFs = false;

  function done(okFlag, msg) {
    answered = true;
    var fb = dlg.querySelector('#tu-fb');
    fb.className = 'tu-fb ' + (okFlag ? 'ok' : 'bad');
    fb.textContent = msg;
    var next = dlg.querySelector('#tu-next'); next.disabled = false; next.focus();
    [].forEach.call(dlg.querySelectorAll('.tu-point'), function (n) { n.classList.remove('tu-point'); });
  }

  function interactive(s) {
    if (s.type === 'input') return '<div class="tu-try"><input id="tu-input" class="tu-input" type="text" autocomplete="off" spellcheck="false" aria-label="' + esc(t('Deine Antwort')) + '" placeholder="' + esc(t('Mob eingeben…')) + '"><button type="button" class="btn btn-primary tu-point" id="tu-check">' + esc(t('Antwort prüfen')) + '</button></div>';
    if (s.type === 'hint') return '<button type="button" class="btn tu-big tu-point" id="tu-hint">' + img('item/totem_of_undying', 28) + '<span>' + esc(t('Tipp (Joker)')) + '</span></button>';
    if (s.type === 'chips') return '<div class="tu-chips">' + s.chips.map(function (c, i) { return '<button type="button" class="btn tu-chip' + (i === 0 ? ' tu-point' : '') + '" data-chip="' + i + '">' + esc(t(c)) + '</button>'; }).join('') + '</div>';
    if (s.type === 'share') return '<button type="button" class="btn tu-big tu-point" id="tu-share">' + img('item/spyglass', 28) + '<span>' + esc(t('Link teilen')) + '</span></button>';
    if (s.type === 'bell') return '<button type="button" class="tu-bell tu-point" id="tu-bell">' + img('block/bell_side', 56) + '<span>' + esc(t('Läuten')) + '</span></button>';
    if (s.type === 'build') {
      var cells = ''; for (var i = 0; i < 9; i++) { var target = [0, 1, 3, 4].indexOf(i) >= 0; cells += '<button type="button" class="tu-cell' + (target ? ' tu-point' : '') + '" data-cell="' + i + '" aria-label="' + esc(t('Feld') + ' ' + (i + 1)) + '"' + (target ? '' : ' disabled') + '></button>'; }
      return '<div class="tu-craft"><div class="tu-grid">' + cells + '</div><span class="tu-arrow" aria-hidden="true">→</span><div class="tu-cell tu-result" id="tu-result">' + img('block/crafting_table_front', 32) + '</div></div>';
    }
    var extra = '';
    if (s.grid) extra += '<div class="tu-craft"><div class="tu-grid" aria-hidden="true">' + s.grid.map(function (v) { return '<span class="tu-cell">' + (v ? img('block/oak_planks', 32) : '') + '</span>'; }).join('') + '</div><span class="tu-arrow" aria-hidden="true">→</span><span class="tu-cell tu-result">?</span></div>';
    if (s.timer) extra += '<div class="tu-timer" aria-hidden="true"><i></i></div>';
    if (s.heart) extra += '<div class="tu-heart" aria-hidden="true">' + img('gui/heart_hardcore_full', 32) + '</div>';
    return extra + '<div class="tu-choices">' + s.choice.map(function (c, i) {
      var pic = (s.id === 'hl') ? img(c[1], 32).replace('<img ', '<img class="' + (i === 0 ? 'tu-up' : 'tu-down') + '" ') : (s.id === 'tf' || s.id === 'blitz' ? img(c[1], 32) : item(c[0], c[1]));
      return '<button type="button" class="btn tu-choice' + (i === s.right ? ' tu-point' : '') + '" data-i="' + i + '">' + pic + '<span>' + esc(t(c[0])) + '</span></button>';
    }).join('') + '</div>';
  }

  function bind(s) {
    var body = dlg.querySelector('.tu-body');
    var q = function (sel) { return body.querySelector(sel); };
    if (s.type === 'input') {
      var inp = q('#tu-input');
      var check = function () {
        var v = inp.value.trim(); if (!v) { dlg.querySelector('#tu-fb').textContent = t('Bitte eine Antwort eingeben!'); return; }
        var ok = fold(v) === 'creeper';
        done(ok, ok ? t('Richtig! Es ist der Creeper. Im Spiel gibt es dafür Punkte.') : t('Nicht ganz: die Antwort ist „Creeper“. Im Spiel hast du mehrere Versuche.'));
      };
      q('#tu-check').addEventListener('click', check);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(); } });
      if (global.MGAc) MGAc.attach(inp, { cat: function () { return 'Mobs'; }, enabled: function () { return true; }, onPick: check });
    } else if (s.type === 'hint') {
      q('#tu-hint').addEventListener('click', function () { done(true, t('Tipp: Er ist grün und zischt, bevor er explodiert.')); });
    } else if (s.type === 'chips') {
      [].forEach.call(body.querySelectorAll('.tu-chip'), function (b) {
        b.addEventListener('click', function () {
          [].forEach.call(body.querySelectorAll('.tu-chip'), function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          done(true, s.id === 'cats' ? t('Gut: Dann kommen die Fragen aus deiner Auswahl.') : t('Gut: Im Team zählen die Punkte gemeinsam.'));
        });
      });
    } else if (s.type === 'share') {
      q('#tu-share').addEventListener('click', function () { done(true, t('So geht es: Wer deinen Link öffnet, bekommt dieselben Fragen. (Hier wird nichts geteilt.)')); });
    } else if (s.type === 'bell') {
      q('#tu-bell').addEventListener('click', function () { try { if (global.MGAudio) MGAudio.play('bell'); } catch (e) {} done(true, t('Du hast zuerst geläutet: Jetzt antwortest du.')); });
    } else if (s.type === 'build') {
      var placed = 0;
      [].forEach.call(body.querySelectorAll('button.tu-cell'), function (c) {
        c.addEventListener('click', function () {
          if (c.firstChild) return;
          try { if (global.MGAudio) MGAudio.play('place'); } catch (e) {}
          c.innerHTML = img('block/oak_planks', 32); c.classList.remove('tu-point'); placed++;
          if (placed === 4) { q('#tu-result').classList.add('on'); done(true, t('Richtig! Vier Bretter ergeben eine Werkbank.')); }
        });
      });
    } else if (s.choice) {
      var btns = body.querySelectorAll('.tu-choice');
      [].forEach.call(btns, function (b) {
        b.addEventListener('click', function () {
          if (answered) return;
          var ok = +b.getAttribute('data-i') === s.right;
          [].forEach.call(btns, function (x) { x.disabled = true; if (+x.getAttribute('data-i') === s.right) x.classList.add('right'); });
          if (!ok) b.classList.add('wrong');
          if (s.heart && !ok) { var h = q('.tu-heart'); if (h) h.classList.add('lost'); }
          done(ok, ok ? t('Richtig!') : t('Falsch. Die richtige Antwort ist markiert.'));
        });
      });
    }
  }

  function render() {
    var s = STEPS[step], body = dlg.querySelector('.tu-body'), next = dlg.querySelector('#tu-next'), back = dlg.querySelector('#tu-back');
    var interactiveStep = !!(s.type || s.choice);
    answered = false;
    var html = (s.art ? '<div class="tu-art2" aria-hidden="true">' + img(s.art, 96) + '</div>' : '') +
      '<h2 id="tu-title">' + esc(t(s.title)) + '</h2><p class="tu-text">' + esc(t(s.text)) + '</p>';
    if (interactiveStep) html += (s.q ? '<p class="tu-q">' + esc(t(s.q)) + '</p>' : '') + interactive(s) + '<p class="tu-fb" id="tu-fb" role="status" aria-live="polite"></p>';
    if (s.id === 'end') html += '<div class="tu-end"><button type="button" class="btn btn-primary tu-big" id="tu-play">' + esc(t('Sofort spielen')) + '</button><button type="button" class="btn btn-ghost tu-big" id="tu-menu">' + esc(t('Zum Menü')) + '</button></div>';
    body.innerHTML = html;
    body.scrollTop = 0;
    var pct = Math.round(step / (STEPS.length - 1) * 100), bar = dlg.querySelector('.tu-progress');
    bar.firstChild.style.width = pct + '%'; bar.setAttribute('aria-valuenow', String(step + 1));
    back.style.visibility = step ? 'visible' : 'hidden';
    next.hidden = s.id === 'end';
    next.textContent = t(s.next || 'Weiter');
    next.disabled = interactiveStep;
    if (interactiveStep) bind(s);
    if (s.id === 'end') {
      body.querySelector('#tu-play').addEventListener('click', function () { finish(); if (global.playNow) global.playNow(); });
      body.querySelector('#tu-menu').addEventListener('click', finish);
    }
    var focusEl = s.id === 'end' ? body.querySelector('#tu-play') : (interactiveStep ? body.querySelector('input, button:not([disabled])') : next);
    if (focusEl) setTimeout(function () { try { focusEl.focus({ preventScroll: true }); } catch (e) {} }, 0);
  }

  function goFullscreen() {
    try {
      var el = document.documentElement;
      if (document.fullscreenElement || !el.requestFullscreen) return;
      var p = el.requestFullscreen();
      usedFs = true;
      if (p && p.catch) p.catch(function () { usedFs = false; });
    } catch (e) { usedFs = false; }
  }
  function leaveFullscreen() {
    if (!usedFs) return; usedFs = false;
    try { if (document.fullscreenElement && document.exitFullscreen) { var p = document.exitFullscreen(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
  }

  function build() {
    dlg = document.createElement('div'); dlg.id = 'mg-tutorial'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'tu-title');
    dlg.innerHTML = '<div class="tu-card">' +
      '<div class="tu-top"><div class="tu-progress" role="progressbar" aria-valuemin="1" aria-valuemax="' + STEPS.length + '" aria-label="' + esc(t('Fortschritt')) + '"><i></i></div>' +
      '<button type="button" class="tu-skip" id="tu-skip">' + esc(t('Überspringen')) + '</button></div>' +
      '<div class="tu-body"></div>' +
      '<div class="tu-nav"><button type="button" class="btn btn-ghost" id="tu-back">' + esc(t('Zurück')) + '</button><button type="button" class="btn btn-primary" id="tu-next"></button></div></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('#tu-next').addEventListener('click', function () {
      if (step === 0) goFullscreen();
      if (step < STEPS.length - 1) { step++; render(); }
    });
    dlg.querySelector('#tu-back').addEventListener('click', function () { if (step) { step--; render(); } });
    dlg.querySelector('#tu-skip').addEventListener('click', finish);
    document.addEventListener('keydown', function (e) {
      if (!dlg.classList.contains('open')) return;
      if (e.key === 'Escape') { e.stopPropagation(); finish(); return; }
      if (e.key === 'Tab') {
        var f = [].filter.call(dlg.querySelectorAll('button, input'), function (n) { return n.offsetParent !== null && !n.disabled && getComputedStyle(n).visibility !== 'hidden'; });
        if (!f.length) return;
        if (!dlg.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); }
        else if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      } else if (!dlg.contains(e.target)) e.stopPropagation();
    }, true);
    dlg.addEventListener('keydown', function (e) { e.stopPropagation(); });   // Spiel-Tasten (1/2, W/M, B, V) nicht durchreichen
  }
  function open() {
    if (!dlg) build();
    last = document.activeElement; step = 0; dlg.classList.add('open'); document.body.classList.add('tu-open'); render();
  }
  function finish() {
    if (!dlg || !dlg.classList.contains('open')) return;
    dlg.classList.remove('open'); document.body.classList.remove('tu-open'); ls(KEY, '1'); ls(OLD, '1'); leaveFullscreen();
    if (last && last.focus) try { last.focus(); } catch (e) {}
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
  global.MGTutorial = { open: open, close: finish, steps: STEPS };
})(window);
