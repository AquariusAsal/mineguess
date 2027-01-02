/* MineGuess Sound: EIN Modul, WebAudio-Buffer vorgeladen, Autoplay-Freischaltung beim ersten Klick/Taste.
   Mute über localStorage 'mg_sound' (gemeinsam mit dem Sound-Button). Gleicher Sound überlappt nie. */
(function (global) {
  'use strict';
  var FILES = {
    correct: { src: 'sounds/orb.mp3', vol: 0.5 },
    wrong:   { src: 'sounds/anvil-drop.mp3', vol: 0.45 },
    joker:   { src: 'sounds/totem.mp3', vol: 0.6 },
    rankup:  { src: 'sounds/rare-achievement.mp3', vol: 0.6 },
    bell:    { src: 'sounds/bell.mp3', vol: 0.8 },
    click:   { src: 'sounds/button_click.mp3', vol: 0.45 },
    bee:     { src: 'sounds/mob-bee.mp3', vol: 0.5 },   // Blumenwiese der Startseite: nur beim Anklicken
    chicken: { src: 'sounds/mob-chicken.mp3', vol: 0.5 },
    dog:     { src: 'sounds/mob-dog.mp3', vol: 0.45 },
    villager: { src: 'sounds/mob-villager.mp3', vol: 0.5 },
    villagerYes: { src: 'sounds/mob-villager-yes.mp3', vol: 0.5 },
    rabbit:  { src: 'sounds/mob-rabbit.mp3', vol: 0.7 },
    thunder: { src: 'sounds/thunder.mp3', vol: 0.6 },
    leaves:  { src: 'sounds/mob-leaves.mp3', vol: 0.5 },
    lang:    { src: 'sounds/language_change.mp3', vol: 0.6 },
    place:   { src: 'sounds/craftung_place.mp3', vol: 0.55 },
    count:   { src: 'sounds/New%20countdown...3times.mp3', vol: 0.6 }   // Dateiname vom Auftraggeber
  };
  // Gruppen fuer getrennte Lautstaerken (zusaetzlich zum Gesamtregler 'mg_volume')
  var GROUP = { correct: 'answers', wrong: 'answers', joker: 'answers', rankup: 'answers', bell: 'signals', count: 'signals', click: 'ui', lang: 'ui', place: 'ui', bee: 'signals', chicken: 'signals', dog: 'signals', villager: 'signals', villagerYes: 'signals', leaves: 'signals', thunder: 'signals', rabbit: 'signals' };
  var ctx = null, started = false, buffers = {}, current = {}, playing = {};
  function volKey(group) { return group ? 'mg_vol_' + group : 'mg_volume'; }
  function getVolume(group) { try { var v = parseFloat(localStorage.getItem(volKey(group))); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; } catch (e) { return 1; } }
  function setVolume(v, group) { try { localStorage.setItem(volKey(group), String(Math.max(0, Math.min(1, v)))); } catch (e) {} }
  function gainOf(name) { return getVolume() * getVolume(GROUP[name]); }

  function AC() { return global.AudioContext || global.webkitAudioContext; }
  function isOn() { try { return JSON.parse(localStorage.getItem('mg_sound') || 'true'); } catch (e) { return true; } }
  function setOn(v) {
    try { localStorage.setItem('mg_sound', JSON.stringify(!!v)); } catch (e) {}
    if (!v) Object.keys(current).forEach(function (k) { try { current[k].stop(); } catch (e) {} });
  }
  var loading = {};
  function ensureCtx() {
    if (ctx) return true;
    if (!AC()) return false;
    try { ctx = new (AC())(); started = true; return true; } catch (e) { ctx = null; return false; }
  }
  // Ein Sound wird erst bei erster Nutzung geladen und dekodiert (keine Sound-Requests beim Seitenaufruf)
  function loadOne(k) {
    if (buffers[k] || loading[k] || !FILES[k] || !ensureCtx()) return loading[k] || Promise.resolve();
    loading[k] = fetch(FILES[k].src).then(function (r) { if (!r.ok) throw new Error('sound'); return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(function () {}); }); })
      .then(function (b) { buffers[k] = b; }).catch(function () {});
    return loading[k];
  }
  function load() { ensureCtx(); }
  function unlock() { load(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); }
  var plays = 0;                                   // zaehlt Spiel-Toene, damit der Klick-Ton nie zusaetzlich kommt
  function play(name, rate) {
    if (!isOn()) return;
    if (name !== 'click') plays++;
    unlock();
    var f = FILES[name], b = buffers[name];
    if (f && !b) { loadOne(name).then(function () { if (buffers[name] && !playing[name]) { playing[name] = 1; play(name, rate); delete playing[name]; } }); return; }
    if (!f || !b || !ctx) return;
    try {
      if (current[name]) { try { current[name].stop(); } catch (e) {} }
      var src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b; g.gain.value = f.vol * gainOf(name);
      src.playbackRate.value = rate || 1;       // aendert bewusst auch die Tonhoehe
      src.connect(g); g.connect(ctx.destination);
      src.onended = function () { if (current[name] === src) delete current[name]; };
      current[name] = src; src.start(0);
    } catch (e) {}
  }
  // Countdown 3-2-1-Los: notenblock-aehnlicher Ton. Liegt sounds/note-harp.mp3 (ein einzelner Notenblock-Ton,
  // Grundton NOTE_BASE_HZ) im Projekt, wird er per playbackRate auf die Tonhoehe verschoben, sonst synthetisiert.
  var NOTE_BASE_HZ = 369.99;                       // F#4: Tonhoehe der Datei sounds/note-harp.mp3
  var STEPS = [369.99, 440, 554.37, 739.99];       // 3 = F#4, 2 = A4, 1 = C#5, Los = F#5
  var harp = null, harpTried = false, lastNote = null;
  function loadHarp() {
    if (harpTried || !ctx || !global.MG_NOTE_HARP) return;
    harpTried = true;
    fetch('sounds/note-harp.mp3').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(function () {}); }); })
      .then(function (b) { harp = b; }).catch(function () {});
  }
  var RATES = [1, 1.12, 1.26];                    // 3, 2, 1: dieselbe Datei, jedes Mal hoeher; "Los" bleibt der Notenton
  function countdown(i) {
    if (!isOn()) return;
    if (i < 3) { play('count', RATES[Math.max(0, i)]); return; }
    plays++;
    if (current.count) { try { current.count.stop(); } catch (e) {} }
    unlock(); loadHarp();
    if (!ctx) return;
    var f = STEPS[Math.max(0, Math.min(3, i))], go = i >= 3, t = ctx.currentTime;
    try {
      if (lastNote) { try { lastNote.stop(); } catch (e) {} }   // kein Ueberlappen
      var g = ctx.createGain(), dur = go ? 0.4 : 0.22, vol = gainOf('count');
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (go ? 0.55 : 0.45) * vol), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (harp) {
        var s = ctx.createBufferSource(); s.buffer = harp; s.playbackRate.value = f / NOTE_BASE_HZ;
        s.connect(g); s.start(t); s.stop(t + dur + 0.05); lastNote = s;
      } else {
        // Harp-Charakter: kurzer Anschlag, Dreieck + Sinus-Oberton (2x), schnelles Ausklingen
        var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
        o1.type = 'triangle'; o1.frequency.value = f;
        o2.type = 'sine'; o2.frequency.value = f * 2; g2.gain.value = 0.35;
        o1.connect(g); o2.connect(g2); g2.connect(g);
        o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
        lastNote = o1;
      }
    } catch (e) {}
  }
  // Spielt einen Ton und meldet sich nach hoechstens maxMs (z. B. vor dem Neuladen beim Sprachwechsel)
  function playThen(name, maxMs) {
    return new Promise(function (res) {
      if (!isOn()) { res(); return; }
      var done = false, end = function () { if (!done) { done = true; res(); } };
      setTimeout(end, maxMs);
      unlock(); plays++;
      loadOne(name).then(function () { if (done) return; play(name); if (buffers[name]) setTimeout(end, Math.min(maxMs, buffers[name].duration * 1000)); });
    });
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    global.addEventListener(ev, function () { unlock(); if (isOn()) { loadOne('click'); loadOne('count'); } }, { once: true, passive: true });
  });
  // Klick-Ton fuer Menue- und Bedienknoepfe. Antwort- und Spielflaechen bleiben stumm (dort kommen die Spiel-Toene).
  var CLICKABLE = 'button, summary, a.btn, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"]';
  var SILENT = '#game-wrapper main, #game-screen, #mg-hl, .tu-body, #mg-emote, #craft-host, .mcui, [data-nosound]'   /* .mcui: eigener Minecraft-Klickton (mg-mcui.js) */;
  if (global.document) global.document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest(CLICKABLE) : null;
    if (!el || el.disabled || el.closest(SILENT)) return;
    var before = plays;
    setTimeout(function () { if (plays === before) play('click'); }, 0);
  }, true);
  global.MGAudio = { setVolume: setVolume, getVolume: getVolume, play: play, playThen: playThen, isOn: isOn, setOn: setOn, unlock: unlock, countdown: countdown };
})(window);
