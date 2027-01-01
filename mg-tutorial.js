/* MineGuess "Wie spielt man?" (nur game.html): im Design der Einstellungen (dieselben mgs-Klassen), links alle Modi,
   rechts ein Satz und ein Beispiel mit den Bauteilen des echten Spiels (Frage, Antwortknoepfe, Eingabe, Timer, Werkbank).
   Alle Beispiele sind rein lokal (keine Statistik, kein MMR, keine Server-Runde, keine Presence). Beim ersten Besuch
   automatisch und im Vollbild (Flag mg_tut_done, gesetzt beim Schliessen; das alte Flag mg_tutorial_done zaehlt ebenfalls),
   spaeter ueber "Wie spielt man?" / Einstellungen. Esc/Ueberspringen immer moeglich; Fokus-Falle, aria-live.
   Echte Fullscreen-API nur beim ersten Besuch nach dem Klick auf "Los geht's" (iOS Safari: es bleibt beim Overlay). */
(function (global) {
  'use strict';
  var KEY = 'mg_tut_done', OLD = 'mg_tutorial_done';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fold(s) { return (global.MGAc && MGAc.fold) ? MGAc.fold(s) : String(s || '').toLowerCase().trim(); }
  function img(path, size, cls) { return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="assets/mc/' + path + '.png" alt="" width="' + (size || 32) + '" height="' + (size || 32) + '">'; }
  function sound(name) { try { if (global.MGAudio) MGAudio.play(name); } catch (e) {} }

  // type bestimmt das Beispiel; choice: Antworten wie im Spiel (MGIcon.choiceButtons), right: richtige Antwort
  var STEPS = [
    { id: 'intro', title: 'So geht’s', icon: 'block/grass_block_side', text: 'Du bekommst Fragen zu Minecraft. Vier kurze Schritte, dann geht es los.', next: 'Los geht’s' },
    { id: 'endless', title: 'Endlosmodus', icon: 'item/book', text: 'Fragen ohne Ende. Tippe die Antwort ein, Vorschläge helfen dir.', type: 'input', cat: 'Mobs', q: 'Welcher grüne Mob explodiert, wenn er dir zu nahe kommt?' },
    { id: 'blitz', title: 'Blitz-Modus', icon: 'item/firework_rocket', text: '60 Sekunden, so viele Fragen wie möglich. Schnell sein bringt Bonus.', type: 'number', cat: 'Allgemein', q: 'Wie viele Herzen hat ein Spieler normalerweise?', timer: 60 },
    { id: 'daily', title: 'Tägliche Challenge', icon: 'item/clock_00', text: '5 Fragen pro Tag, für alle gleich. So baust du eine Serie auf.', type: 'choice', cat: 'Mobs', q: 'Welches Tier legt Eier?', choice: ['Huhn', 'Kuh'], right: 'Huhn', bar: ['Frage 1 / 5'] },
    { id: 'joker', title: 'Joker und Tipps', icon: 'item/totem_of_undying', text: 'Du hast 3 Joker: Ein Tipp ist damit kostenlos, danach kostet er Punkte.', type: 'hint', cat: 'Mobs', q: 'Welcher grüne Mob explodiert, wenn er dir zu nahe kommt?' },
    { id: 'cats', title: 'Kategorien', icon: 'item/map', text: 'Vor dem Endlosmodus wählst du aus, worüber du gefragt wirst.', type: 'chips', q: 'Tippe eine Kategorie an.', chips: ['Mobs', 'Blöcke', 'Items'] },
    { id: 'hardcore', title: 'Hardcore', icon: 'gui/heart_hardcore_full', text: 'Ein Leben, steigende Schwierigkeit. Beim ersten Fehler ist Schluss.', type: 'choice', cat: 'Items', q: 'Womit baust du Diamanterz ab?', choice: ['Eisenspitzhacke', 'Holzspitzhacke'], right: 'Eisenspitzhacke', heart: true },
    { id: 'challenge', title: 'Herausforderung', icon: 'item/spyglass', text: '10 Fragen, die für alle mit demselben Link gleich sind. Teile dein Ergebnis ohne Spoiler.', type: 'share', q: 'Tippe auf den Knopf.' },
    { id: 'ranked', title: 'Ranked', icon: 'item/diamond_sword', text: '10 Fragen, 3 Versuche in 15 Sekunden. Mit Konto steigst du von Copper bis Netherite auf.', type: 'choice', cat: 'Blöcke', q: 'Woraus baust du ein Netherportal?', choice: ['Obsidian', 'Bruchstein'], right: 'Obsidian', bar: ['Ranked', 'Frage 1 / 10'], timer: 15 },
    { id: 'hl', title: 'Höher oder Tiefer', icon: 'item/arrow', text: 'Zwei Dinge, ein Wert, drei Herzen: Ist das zweite höher oder tiefer?', type: 'hl', q: 'Creeper: 1,7 Blöcke hoch. Und der Enderman?' },
    { id: 'tf', title: 'Wahr oder Mythos', icon: 'item/emerald', text: 'Stimmt die Aussage? Du hast einen Versuch und bekommst eine Erklärung.', type: 'choice', cat: 'Mobs', q: 'Creeper laufen vor Katzen davon.', choice: ['Wahr', 'Mythos'], right: 'Wahr', tf: true },
    { id: 'guess', title: 'Crafting erraten', icon: 'block/crafting_table_front', text: 'Du siehst das Raster und nennst, was dabei entsteht.', type: 'guess', cat: 'Crafting', q: 'Vier Bretter im Quadrat ergeben ...?', choice: ['Werkbank', 'Stock'], right: 'Werkbank' },
    { id: 'build', title: 'Crafting bauen', icon: 'block/oak_planks', text: 'Du siehst das Ergebnis und legst das Rezept selbst ins Raster.', type: 'build', cat: 'Crafting', q: 'Baue: Werkbank', how: 'Tippe unten auf die Bretter und dann auf vier Felder im Quadrat.' },
    { id: 'mp', title: 'Multiplayer', icon: 'block/bell_side', text: 'Bis zu 8 Spieler in einem Raum. Läute die Glocke, dann bist du dran. Wer am nächsten liegt, gewinnt.', type: 'bell', q: 'Tippe auf die Glocke.' },
    { id: 'teams', title: 'Teams und Klassenraum', icon: 'item/name_tag', text: 'Der Host kann Teams einschalten. Der Klassenraum ist für Schulklassen, ohne Konto und ohne Chat.', type: 'chips', q: 'Tippe ein Team an.', chips: ['Team A', 'Team B'] },
    { id: 'end', title: 'Los geht’s!', icon: 'item/firework_rocket', text: 'Wähle einen Modus im Menü oder starte sofort mit der ersten Frage.' }
  ];

  var dlg = null, step = 0, last = null, answered = false, usedFs = false, auto1 = false, build_ = null, timerIv = 0, tried = {};
  var $ = function (sel) { return dlg.querySelector(sel); };
  var isMobile = function () { return !!(global.matchMedia && matchMedia('(max-width:700px)').matches); };

  function done(ok, msg) {
    answered = true; tried[STEPS[step].id] = 1;
    clearInterval(timerIv);
    var fb = $('#tu-fb'); fb.className = 'tu-fb ' + (ok ? 'ok' : 'bad'); fb.textContent = msg;
    var cat = $('.mgs-cat[data-step="' + step + '"]'); if (cat) cat.classList.add('done');
    sound(ok ? 'correct' : 'wrong');
  }

  /* ---------- Bauteile wie im Spiel ---------- */
  function timerHtml(max) {
    return '<div class="timer-wrap"><div class="timer-ring"><svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true"><circle class="bg" cx="28" cy="28" r="24"/>' +
      '<circle class="fg" cx="28" cy="28" r="24" stroke-dasharray="150.8" stroke-dashoffset="0"/></svg><span class="timer-num">' + max + '</span></div></div>';
  }
  function startTimer(max) {   // laeuft nur zur Anschauung, bei 0 beginnt er von vorn
    var arc = $('.tu-body .timer-ring .fg'), num = $('.tu-body .timer-num'), left = max;
    if (!arc) return;
    timerIv = setInterval(function () {
      left = left <= 0 ? max : left - 1;
      num.textContent = left; arc.style.strokeDashoffset = String(150.8 * (1 - left / max));
    }, 1000);
  }
  function dots(n) { var h = ''; for (var i = 0; i < n; i++) h += '<div class="attempt-dot"></div>'; return '<div class="attempts-bar">' + h + '</div>'; }
  function head(s) {
    var h = '';
    if (s.bar) h += '<div class="hc-bar">' + s.bar.map(function (x, i) { return '<span' + (i === 0 && s.bar.length > 1 ? ' class="hc-label"' : '') + '>' + esc(t(x)) + '</span>'; }).join('') + '</div>';
    if (s.heart) h += '<div class="hc-bar"><span class="hc-label">Hardcore</span><span class="hc-life">' + img('gui/heart_container_hardcore', 27) + img('gui/heart_hardcore_full', 27, 'tu-life') + '</span></div>';
    if (s.cat) h += '<div class="category-pill">' + esc((global.MGQ && MGQ.cat) ? MGQ.cat(s.cat) : t(s.cat)) + '</div>';
    if (s.q && s.type !== 'hl') h += '<div class="question-card">' + esc(t(s.q)) + '</div>';
    return h;
  }
  function inputHtml(num) {
    var field = '<input id="tu-input" class="answer-input' + (num ? ' number-input' : '') + '" type="text"' + (num ? ' inputmode="numeric"' : '') + ' autocomplete="off" spellcheck="false" aria-label="' + esc(t('Deine Antwort')) + '" placeholder="' + esc(t(num ? 'Zahl eingeben…' : 'Mob eingeben…')) + '">';
    return '<div class="tu-input-area">' + (num ? '<div class="number-wrap">' + field + '<span class="number-unit">' + esc(t('Herzen')) + '</span></div>' : field) +
      '<button type="button" class="submit-btn" id="tu-check">Antworten</button></div>';
  }

  function example(s) {
    var x = s.type;
    if (!x) return '';
    var h = '<div class="tu-demo">' + head(s);
    if (x === 'input') h += dots(3) + inputHtml(false);
    else if (x === 'number') h += timerHtml(s.timer) + inputHtml(true);
    else if (x === 'choice') h += (s.timer ? timerHtml(s.timer) : '') + dots(1) + '<div id="tu-choices"></div>';
    else if (x === 'hint') h += '<div class="hint-area"><div class="joker-row"><span class="joker-label">Joker:</span><div class="joker-tokens">' +
      [0, 1, 2].map(function () { return '<span class="joker-token">' + img('item/totem_of_undying', 24, 'mc-icon') + '</span>'; }).join('') +
      '</div></div><button type="button" class="btn-hint" id="tu-hint">' + esc(t('Tipp (Joker)')) + '</button><div class="hint-box" id="tu-hintbox"></div></div>';
    else if (x === 'chips') h += '<div class="tu-chips">' + s.chips.map(function (c) { return '<button type="button" class="chip tu-chip" aria-pressed="false">' + esc(t(c)) + '</button>'; }).join('') + '</div>';
    else if (x === 'share') h += '<div class="hc-bar"><span class="hc-label ch-label">' + esc(t('Herausforderung')) + '</span><span>' + esc(t('Frage 1 / 10')) + '</span><span>Code <b>3-0001</b></span></div><button type="button" class="submit-btn" id="tu-share">' + esc(t('Link teilen')) + '</button>';
    else if (x === 'bell') h += '<button type="button" class="tu-bell" id="tu-bell">' + img('block/bell_side', 56) + '<span>' + esc(t('Läuten')) + '</span></button>';
    else if (x === 'hl') h += '<div class="hl-cards"><article class="hl-card">' + img('item/gunpowder', 56) + '<b>Creeper</b><span>' + esc(t('1,7 Blöcke')) + '</span></article><div class="hl-vs" aria-hidden="true">VS</div>' +
      '<article class="hl-card hl-b" id="tu-hl-b">' + img('item/ender_pearl', 56) + '<b>Enderman</b><span id="tu-hl-val">?</span></article></div>' +
      '<div class="hl-btns"><button type="button" class="btn hl-up" data-up="1">' + img('item/arrow', 28, 'hl-arrow up') + esc(t('Höher')) + '</button><button type="button" class="btn hl-down" data-up="0">' + img('item/arrow', 28, 'hl-arrow down') + esc(t('Tiefer')) + '</button></div>';
    else if (x === 'guess') h += '<div id="tu-craft"></div><div id="tu-choices"></div>';
    else if (x === 'build') h += '<p class="tu-how">' + esc(t(s.how)) + '</p><div id="tu-craft"></div>';
    return h + '<p class="tu-fb" id="tu-fb" role="status" aria-live="polite"></p></div>';
  }

  function choices(s, after) {
    var host = $('#tu-choices'); if (!host || !global.MGIcon) return;
    var btns = MGIcon.choiceButtons(host, s.choice, function (name, b) {
      if (answered) return;
      var ok = name === s.right;
      b.classList.add(ok ? 'right' : 'wrong');
      [].forEach.call(host.querySelectorAll('.choice-btn'), function (x) { if (x.dataset.opt === s.right) x.classList.add('right'); });
      btns.lock('');
      if (s.heart && !ok) { var life = $('.tu-life'); if (life) life.classList.add('lost'); }
      var dot = $('.tu-body .attempt-dot'); if (dot) dot.classList.add(ok ? 'correct' : 'wrong');
      done(ok, ok ? t('Richtig!') : t('Falsch. Die richtige Antwort ist markiert.'));
      if (after) after();
    }, { tf: !!s.tf, label: t });
  }

  function hand(panel) { try { if (global.MGHand && panel) { MGHand.show(panel); MGHand.hold(null); } } catch (e) {} }

  var QUAD = [[0, 1, 3, 4], [1, 2, 4, 5], [3, 4, 6, 7], [4, 5, 7, 8]];   // 2x2 an jeder Stelle des Rasters
  function isTable(grid) {
    var flat = grid[0].concat(grid[1], grid[2]);
    return QUAD.some(function (q) { return flat.every(function (k, i) { return q.indexOf(i) >= 0 ? k === 'oak_planks' : !k; }); });
  }

  function bind(s) {
    var x = s.type;
    if (x === 'input' || x === 'number') {
      var inp = $('#tu-input');
      var check = function () {
        var v = inp.value.trim(); if (!v) { $('#tu-fb').textContent = t('Bitte eine Antwort eingeben!'); return; }
        var ok = x === 'input' ? fold(v) === 'creeper' : v.replace(/\s/g, '') === '10';
        var dot = $('.tu-body .attempt-dot:not(.wrong):not(.correct)'); if (dot) dot.classList.add(ok ? 'correct' : 'wrong');
        if (x === 'input') done(ok, ok ? t('Richtig! Es ist der Creeper. Im Spiel gibt es dafür Punkte.') : t('Nicht ganz: die Antwort ist „Creeper“. Im Spiel hast du mehrere Versuche.'));
        else done(ok, ok ? t('Richtig!') : t('Nicht ganz: Es sind 10 Herzen.'));
      };
      $('#tu-check').addEventListener('click', check);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(); } });
      if (x === 'input' && global.MGAc) MGAc.attach(inp, { cat: function () { return 'Mobs'; }, enabled: function () { return true; }, onPick: check });
    } else if (x === 'choice') choices(s);
    else if (x === 'hint') {
      $('#tu-hint').addEventListener('click', function () {
        var tok = $('.tu-body .joker-token:not(.used)'); if (tok) tok.classList.add('used');
        $('#tu-hintbox').textContent = t('Tipp: Er ist grün und zischt, bevor er explodiert.');
        this.disabled = true; sound('joker');
        done(true, t('Ein Joker ist verbraucht, der Tipp war kostenlos.'));
      });
    } else if (x === 'chips') {
      var chips = dlg.querySelectorAll('.tu-chip');
      [].forEach.call(chips, function (b) {
        b.addEventListener('click', function () {
          [].forEach.call(chips, function (c) { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); });
          done(true, s.id === 'cats' ? t('Gut: Dann kommen die Fragen aus deiner Auswahl.') : t('Gut: Im Team zählen die Punkte gemeinsam.'));
        });
      });
    } else if (x === 'share') {
      $('#tu-share').addEventListener('click', function () { done(true, t('So geht es: Wer deinen Link öffnet, bekommt dieselben Fragen. (Hier wird nichts geteilt.)')); });
    } else if (x === 'bell') {
      $('#tu-bell').addEventListener('click', function () { sound('bell'); done(true, t('Du hast zuerst geläutet: Jetzt antwortest du.')); });
    } else if (x === 'hl') {
      var btns = dlg.querySelectorAll('.hl-btns .btn');
      [].forEach.call(btns, function (b) {
        b.addEventListener('click', function () {
          var ok = b.getAttribute('data-up') === '1', card = $('#tu-hl-b');
          $('#tu-hl-val').textContent = t('2,9 Blöcke');
          card.classList.add(ok ? 'ok' : 'bad'); card.setAttribute('data-res', t(ok ? 'Richtig!' : 'Falsch'));
          [].forEach.call(btns, function (c) { c.disabled = true; });
          done(ok, ok ? t('Richtig!') : t('Nicht ganz: Der Enderman ist höher.'));
        });
      });
    } else if (x === 'guess') {
      var host = $('#tu-craft');
      var q = { type: 'crafting', answer: 'Werkbank', resultKey: 'crafting_table', resultCount: 1, grid: [['oak_planks', 'oak_planks', null], ['oak_planks', 'oak_planks', null], [null, null, null]] };
      if (global.MGCraft) { MGCraft.render(host, q); hand(host.querySelector('.craft-panel')); }
      choices(s, function () { if (global.MGCraft) { MGCraft.reveal(host, q); try { if (global.MGHand) MGHand.reveal(host.querySelector('.craft-slot.out')); } catch (e) {} } });
    } else if (x === 'build') {
      var box = $('#tu-craft'), bq = { type: 'crafting', answer: 'Werkbank', resultKey: 'crafting_table', resultCount: 1 };
      if (!global.MGCraftBuild) return;
      var mount = function () {   // erst mit geladenem Katalog, sonst fragt die Zutatenleiste falsche Bildpfade an
        if (!box.isConnected || build_ || !dlg.classList.contains('open')) return;
        build_ = MGCraftBuild.mount(box, bq, {
          demo: { recent: ['oak_planks', 'stick'] },
          onCheck: function (grid) {
            var ok = isTable(grid);
            if (ok && build_) build_.finish(true, bq);
            done(ok, ok ? t('Richtig! Vier Bretter ergeben eine Werkbank.') : t('Noch nicht: vier Bretter als Quadrat, sonst nichts.'));
          }
        });
        hand(box.querySelector('.craft-panel'));
      };
      MGCraftBuild.loadCatalog(mount);
    }
    if (s.timer) startTimer(s.timer);
  }

  function leaveStep() {
    clearInterval(timerIv);
    if (build_) { try { build_.destroy(); } catch (e) {} build_ = null; }
    try { if (global.MGHand) MGHand.hide(); } catch (e) {}
  }

  function render() {
    var s = STEPS[step], body = $('.tu-body'), next = $('#tu-next'), back = $('#tu-back');
    leaveStep(); answered = false;
    var html = '<p class="tu-text">' + esc(t(s.text)) + '</p>' + example(s);
    if (s.id === 'intro') html = '<div class="tu-art2" aria-hidden="true">' + img(s.icon, 96) + '</div>' + html;
    if (s.id === 'end') html += '<div class="tu-end"><button type="button" class="btn btn-primary" id="tu-play">' + esc(t('Sofort spielen')) + '</button><button type="button" class="btn btn-ghost" id="tu-menu">' + esc(t('Zum Menü')) + '</button></div>';
    $('#tu-title').textContent = t(s.title);
    body.innerHTML = html; body.scrollTop = 0;
    var bar = $('.tu-progress'); bar.firstChild.style.width = Math.round(step / (STEPS.length - 1) * 100) + '%'; bar.setAttribute('aria-valuenow', String(step + 1));
    [].forEach.call(dlg.querySelectorAll('.mgs-cat'), function (c) { var on = +c.getAttribute('data-step') === step; c.classList.toggle('on', on); if (on) { c.setAttribute('aria-current', 'true'); if (c.offsetParent) c.scrollIntoView({ block: 'nearest' }); } else c.removeAttribute('aria-current'); });
    back.style.visibility = step ? 'visible' : 'hidden';
    next.hidden = s.id === 'end';
    next.textContent = t(s.next || 'Weiter');
    if (s.type) bind(s);
    if (s.id === 'end') {
      $('#tu-play').addEventListener('click', quickPlay);
      $('#tu-menu').addEventListener('click', finish);
    }
  }
  function show(i, focusNext) {
    step = i; $('.mgs').setAttribute('data-view', 'cat'); render();
    var el = focusNext ? (STEPS[i].id === 'end' ? $('#tu-play') : $('#tu-next')) : null;
    if (el) setTimeout(function () { try { el.focus({ preventScroll: true }); } catch (e) {} }, 0);
  }
  function quickPlay() { finish(); if (global.playNow) global.playNow(); }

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
    dlg = document.createElement('div'); dlg.id = 'mg-tutorial'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-labelledby', 'tu-dlg-title');
    dlg.innerHTML = '<div class="mgs tu-card" data-view="cat">' +
      '<aside class="mgs-side"><div class="mgs-sidehead"><h2 class="mgs-h" id="tu-dlg-title">' + esc(t('Wie spielt man?')) + '</h2><button type="button" class="mg-close" id="tu-close" aria-label="' + esc(t('Überspringen')) + '"></button></div>' +
        '<nav class="mgs-nav" aria-label="' + esc(t('Modi')) + '">' + STEPS.map(function (s, i) { return '<button type="button" class="mgs-cat" data-step="' + i + '">' + img(s.icon, 22) + '<span>' + esc(t(s.title)) + '</span></button>'; }).join('') + '</nav>' +
        '<button type="button" class="btn btn-primary" id="tu-quick">' + esc(t('Sofort spielen')) + '</button>' +
      '</aside>' +
      '<section class="mgs-main"><div class="mgs-top"><button type="button" class="mgs-back" aria-label="' + esc(t('Zurück zu den Kategorien')) + '">&lsaquo;</button><h3 id="tu-title"></h3>' +
        '<button type="button" class="btn btn-ghost" id="tu-skip">' + esc(t('Überspringen')) + '</button></div>' +
        '<div class="tu-progress" role="progressbar" aria-valuemin="1" aria-valuemax="' + STEPS.length + '" aria-label="' + esc(t('Fortschritt')) + '"><i></i></div>' +
        '<div class="mgs-body tu-body"></div>' +
        '<div class="tu-nav"><button type="button" class="btn btn-ghost" id="tu-back">' + esc(t('Zurück')) + '</button><button type="button" class="btn btn-primary" id="tu-next"></button></div>' +
      '</section></div>';
    document.body.appendChild(dlg);
    $('#tu-next').addEventListener('click', function () {
      if (step === 0 && auto1) goFullscreen();
      if (step < STEPS.length - 1) show(step + 1, true);
    });
    $('#tu-back').addEventListener('click', function () { if (step) show(step - 1); });
    $('#tu-skip').addEventListener('click', finish);
    $('#tu-close').addEventListener('click', finish);
    $('#tu-quick').addEventListener('click', quickPlay);
    $('.mgs-back').addEventListener('click', function () { leaveStep(); $('.mgs').setAttribute('data-view', 'list'); var c = $('.mgs-cat.on'); if (c) c.focus(); });
    $('.mgs-nav').addEventListener('click', function (e) { var c = e.target.closest('.mgs-cat'); if (c) show(+c.getAttribute('data-step')); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg && !auto1) finish(); });
    document.addEventListener('keydown', function (e) {
      if (!dlg.classList.contains('open')) return;
      if (e.key === 'Escape') { if (e.target && e.target.id === 'cb-q' && e.target.value) return; e.stopPropagation(); finish(); return; }
      var a = document.activeElement;
      if (a && a.classList && a.classList.contains('mgs-cat') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault(); var cs = [].slice.call(dlg.querySelectorAll('.mgs-cat')); cs[(cs.indexOf(a) + (e.key === 'ArrowDown' ? 1 : cs.length - 1)) % cs.length].focus(); return;
      }
      if (e.key === 'Tab') {
        var f = [].filter.call(dlg.querySelectorAll('button, input, [tabindex="0"]'), function (n) { return n.offsetParent !== null && !n.disabled && getComputedStyle(n).visibility !== 'hidden'; });
        if (!f.length) return;
        if (!dlg.contains(a)) { e.preventDefault(); f[0].focus(); }
        else if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      } else if (!dlg.contains(e.target)) e.stopPropagation();
    }, true);
    dlg.addEventListener('keydown', function (e) { e.stopPropagation(); });   // Spiel-Tasten (1/2, W/M, B, V) nicht durchreichen
  }
  // first === 'auto': erster Besuch (Vollbild, Einfuehrung zuerst); sonst Fenster wie die Einstellungen
  var FULL = STEPS.slice(), builtShort = null;
  // Erster Besuch: nur 4 kurze Schritte; das vollstaendige Tutorial bleibt ueber "Wie spielt man?" erreichbar
  var SHORT_IDS = ['intro', 'endless', 'joker', 'end'];
  function open(first) {
    var wantShort = first === 'auto';
    if (dlg && builtShort !== wantShort) { try { dlg.remove(); } catch (e) {} dlg = null; }
    STEPS.length = 0;
    FULL.forEach(function (s) { if (!wantShort || SHORT_IDS.indexOf(s.id) >= 0) STEPS.push(s); });
    if (!dlg) { builtShort = wantShort; build(); }
    auto1 = first === 'auto'; last = document.activeElement; tried = {};
    [].forEach.call(dlg.querySelectorAll('.mgs-cat.done'), function (c) { c.classList.remove('done'); });
    dlg.classList.toggle('full', auto1); dlg.classList.add('open'); document.body.classList.add('tu-open');
    var list = !auto1 && isMobile();
    step = 0; render(); $('.mgs').setAttribute('data-view', list ? 'list' : 'cat');
    setTimeout(function () { try { (list ? $('.mgs-cat') : $('#tu-next')).focus({ preventScroll: true }); } catch (e) {} }, 0);
  }
  function finish() {
    if (!dlg || !dlg.classList.contains('open')) return;
    leaveStep();
    dlg.classList.remove('open'); document.body.classList.remove('tu-open'); ls(KEY, '1'); ls(OLD, '1'); leaveFullscreen();
    if (last && last.focus) try { last.focus(); } catch (e) {}
  }
  function watch(ms) {   // Verschwindet das Menue (Spiel startet), darf das Fenster nicht daruebergelegt bleiben
    try { new MutationObserver(function (_, o) { if (ms.classList.contains('hidden') && dlg && dlg.classList.contains('open')) { finish(); o.disconnect(); } }).observe(ms, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  }
  function auto() {
    if (ls(KEY) === '1' || ls(OLD) === '1' || !/game\.html$|\/game$/.test(location.pathname) || /[?&]c=/.test(location.search)) return;
    var tries = 0, iv = setInterval(function () {
      tries++;
      var auth = document.getElementById('auth-modal'), ms = document.getElementById('mode-screen');
      var authOpen = auth && !auth.classList.contains('hidden');
      if (!authOpen && ms && !ms.classList.contains('hidden')) { clearInterval(iv); setTimeout(function () { if (ls(KEY) !== '1' && ms && !ms.classList.contains('hidden')) { open('auto'); watch(ms); } }, 600); }
      else if (tries > 60) clearInterval(iv);
    }, 500);
  }
  document.addEventListener('DOMContentLoaded', function () { if (location.hash === '#tutorial') open(); else auto(); });
  global.MGTutorial = { open: open, close: finish, steps: STEPS };
})(window);
