/* MineGuess Minecraft-Oberflaeche: Einstellungen ("Options"-Stil) mit Unterbildschirmen. Bildet alle Funktionen aus mg-settings.js nach
   (gleiche localStorage-Schluessel), damit Spiel und Multiplayer die Werte weiter lesen. */
(function () {
  'use strict';
  if (!window.MCUI || !window.MCOpt || !MCUI.mk) return;
  var O = window.MCOpt;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function flag(k, def) { var v = ls(k); return v == null ? def : v === '1'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function btn(id, label, cls) { return '<button class="mc-btn ' + (cls || 'w150') + '" id="' + id + '"><span>' + esc(label) + '</span></button>'; }
  var html = document.documentElement;
  function applyA11y() {
    if (ls('mg_contrast') === '1') html.setAttribute('data-contrast', 'high'); else html.removeAttribute('data-contrast');
    if (ls('mg_font') === '1') html.setAttribute('data-font', 'read'); else html.removeAttribute('data-font');
    var t = ls('mg_text'); if (t === 'l' || t === 'xl') html.setAttribute('data-text', t); else html.removeAttribute('data-text');
  }
  function audio() { return window.MGAudio || null; }
  function vol(group) { var a = audio(); return Math.round((a && a.getVolume ? a.getVolume(group) : 1) * 100); }
  function setVol(group, v, probe) { var a = audio(); if (a) { a.setVolume(v / 100, group); } }
  function sceneDo() {}

  // Bildschirm mit Optionsraster: build(W, screen) wird bei jedem Anzeigen neu aufgebaut
  function optScreen(name, title, parent, build) {
    var c = MCUI.mk(name, { title: title, cls: 'f1', parent: parent, route: name === 'set', foot: '<button class="mc-btn w308" id="' + name + '-done"><span>Done</span></button>',
      show: function (c) { c.inner.innerHTML = ''; var g = document.createElement('div'); g.className = 'mc-opts'; c.inner.appendChild(g); build(O.mk(g, function () { return {}; }), c); c.list.scrollTop = 0; } });
    c.q('#' + name + '-done').onclick = function () { MCUI.back(); };
    return c;
  }
  function go(n) { return function () { MCUI.show(n); }; }

  /* ── Hauptbildschirm ── */
  optScreen('set', 'Settings', 'title', function (W) {
    W.tog('Sound', function () { return !audio() || audio().isOn(); }, function (v) { if (audio()) audio().setOn(v); });
    W.sld('Master Volume', 0, 100, 5, function () { return vol(); }, function (v) { setVol(undefined, v); }, function (v) { return v + '%'; }, function () { if (audio()) audio().play('correct'); });
    W.act('Music & Sounds\u2026', go('set-snd'));
    W.act('Accessibility Settings\u2026', go('set-acc'));
    W.act('First-Person View\u2026', go('set-fpv'));
    W.act('Emotes\u2026', go('set-emo'));
    W.cyc('GUI Scale', [['0', 'Auto'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], function () { var v = parseInt(ls('mg_gui_scale'), 10); return v >= 1 && v <= 4 ? String(v) : '0'; }, function (v) { ls('mg_gui_scale', v === '0' ? null : v); MCUI.apply(); });
    W.act('Language\u2026', go('lng'));
    if (!MCUI.inGame) W.act('Account & Profile\u2026', go('me'));
    W.act('Privacy\u2026', go('set-priv'));
    W.act('Credits & Attribution\u2026', go('cred'));
    W.act('Report a Problem\u2026', go('rep'));
    W.act('How to Play\u2026', go('how'));
  });

  /* ── Musik & Toene ── */
  optScreen('set-snd', 'Music & Sounds', 'set', function (W) {
    W.tog('Sound', function () { return !audio() || audio().isOn(); }, function (v) { if (audio()) audio().setOn(v); }, true);
    W.sld('Master Volume', 0, 100, 5, function () { return vol(); }, function (v) { setVol(undefined, v); }, function (v) { return v + '%'; }, function () { if (audio()) audio().play('correct'); });
    W.sld('Answer Sounds', 0, 100, 5, function () { return vol('answers'); }, function (v) { setVol('answers', v); }, function (v) { return v + '%'; }, function () { if (audio()) audio().play('correct'); });
    W.sld('Bell & Signals', 0, 100, 5, function () { return vol('signals'); }, function (v) { setVol('signals', v); }, function (v) { return v + '%'; }, function () { if (audio()) audio().play('bell'); });
    W.sld('Menu Sounds', 0, 100, 5, function () { return vol('ui'); }, function (v) { setVol('ui', v); }, function (v) { return v + '%'; }, function () { if (audio()) audio().play('place'); });
    if (navigator.vibrate && window.matchMedia && matchMedia('(pointer: coarse)').matches) W.tog('Vibration', function () { return ls('mg_vibrate') !== '0'; }, function (v) { ls('mg_vibrate', v ? '1' : '0'); if (v) navigator.vibrate(35); });
    if (window.MGSpotify) W.act('Music Player\u2026', go('music'));
  });

  /* ── Barrierefreiheit ── */
  optScreen('set-acc', 'Accessibility Settings', 'set', function (W) {
    W.tog('High Contrast', function () { return ls('mg_contrast') === '1'; }, function (v) { ls('mg_contrast', v ? '1' : '0'); applyA11y(); });
    W.tog('Readable Font', function () { return ls('mg_font') === '1'; }, function (v) { ls('mg_font', v ? '1' : '0'); applyA11y(); });
    W.cyc('Text Size', [['m', 'Normal'], ['l', 'Large'], ['xl', 'Extra Large']], function () { var t = ls('mg_text'); return t === 'l' || t === 'xl' ? t : 'm'; }, function (v) { ls('mg_text', v); applyA11y(); });
    W.tog('Reduce Motion', function () { return html.getAttribute('data-motion') === 'reduce'; }, function (on) { if (on) html.setAttribute('data-motion', 'reduce'); else html.removeAttribute('data-motion'); ls('mg_reduce_motion', on ? '1' : '0'); });
    W.cyc('More Time', [['0', 'Off'], ['50', '+50%'], ['100', '+100%']], function () { return ls('mg_more_time') || '0'; }, function (v) { ls('mg_more_time', v); });
    W.tog('Number Range Help', function () { return ls('mg_num_help') === '1'; }, function (v) { ls('mg_num_help', v ? '1' : '0'); });
    W.tog('Reduce View Bobbing', function () { return ls('mg_nobob') === '1'; }, function (v) { ls('mg_nobob', v ? '1' : '0'); if (v) html.setAttribute('data-nobob', ''); else html.removeAttribute('data-nobob'); });
    W.act('Accessibility Statement\u2026', go('acc'));
    W.note('Text size, contrast and font apply to the game pages. This menu keeps its Minecraft look.');
  });

  /* ── Ich-Ansicht und Umgebung ── */
  optScreen('set-fpv', 'First-Person View', 'set', function (W) {
    W.cyc('View', [['normal', 'Normal'], ['fpv', 'First-Person']], function () { return ls('mg_view') === 'fpv' ? 'fpv' : 'normal'; }, function (v) { ls('mg_view', v); });
    W.cyc('Graphics', [['auto', 'Auto'], ['high', 'High'], ['mid', 'Medium'], ['low', 'Low']], function () { return ls('mg_fpv_gfx') || 'auto'; }, function (v) { ls('mg_fpv_gfx', v); });
    W.cyc('Biome', [['auto', 'Auto'], ['plains', 'Plains'], ['forest', 'Forest'], ['cherry', 'Cherry Grove'], ['desert', 'Desert'], ['snow', 'Snow']], function () { return ls('mg_fpv_biome') || 'auto'; }, function (v) { ls('mg_fpv_biome', v); });
    W.sld('Field of View', 60, 100, 1, function () { return parseInt(ls('mg_fpv_fov') || '70', 10); }, function (v) { ls('mg_fpv_fov', String(v)); }, function (v) { return String(v); });
    W.sld('Sensitivity', 0.5, 2, 0.1, function () { return parseFloat(ls('mg_fpv_sens') || '1'); }, function (v) { ls('mg_fpv_sens', String(v)); }, function (v) { return Math.round(v * 100) + '%'; });
    W.tog('Lock Mouse', function () { return ls('mg_fpv_lock') === '1'; }, function (v) { ls('mg_fpv_lock', v ? '1' : '0'); });
    W.tog('Wind', function () { return ls('mg_fpv_wind') !== '0'; }, function (v) { ls('mg_fpv_wind', v ? '1' : '0'); });
    W.tog('Clouds', function () { return ls('mg_fpv_clouds') !== '0'; }, function (v) { ls('mg_fpv_clouds', v ? '1' : '0'); });
    W.tog('Night', function () { return ls('mg_night') === '1'; }, function (v) { ls('mg_night', v ? '1' : '0'); });
    W.tog('Fullscreen', function () { return ls('mg_fpv_fs') !== '0'; }, function (v) { ls('mg_fpv_fs', v ? '1' : '0'); });
  });

  /* ── Emotes ── */
  var RES = { v: 'V (first-person view)', t: 'T (True)', m: 'M (Myth)', w: 'W (True)', s: 'S', '/': '/ (search)' };
  optScreen('set-emo', 'Emotes', 'set', function (W) {
    W.tog('Show Emotes', function () { return ls('mg_emotes_show') !== '0'; }, function (v) { ls('mg_emotes_show', v ? '1' : '0'); if (window.MGEmote && MGEmote.setShown) MGEmote.setShown(v); });
    var msg = null;
    W.act(function () { return 'Emote Key: ' + String(ls('mg_emote_key') || 'b').toUpperCase(); }, function (b) {
      b.firstChild.textContent = 'Emote Key: > _ <'; if (msg) msg.textContent = 'Press a letter key (Esc cancels).';
      function on(e) {
        e.preventDefault(); e.stopPropagation(); document.removeEventListener('keydown', on, true);
        var k = String(e.key).toLowerCase(), cur = String(ls('mg_emote_key') || 'b').toUpperCase();
        if (e.key !== 'Escape') { if (!/^[a-z]$/.test(k)) { if (msg) msg.textContent = 'Only letters work.'; } else if (RES[k]) { if (msg) msg.textContent = 'Key in use: ' + RES[k]; } else { ls('mg_emote_key', k); cur = k.toUpperCase(); if (msg) msg.textContent = 'Saved.'; } } else if (msg) msg.textContent = '';
        b.firstChild.textContent = 'Emote Key: ' + cur;
      }
      document.addEventListener('keydown', on, true);
    });
    msg = W.note('Open the emote wheel with this key during a game.');
  });

  /* ── Datenschutz ── */
  optScreen('set-priv', 'Privacy', 'set', function (W) {
    if (!MCUI.inGame) W.act('Storage & Reports\u2026', function () { MCUI.askStorage(true); });
    if (!MCUI.inGame) W.act('Profile & Data\u2026', function () { MCUI.openView('profile'); });
    W.act('Privacy Policy\u2026', go('pri'));
    W.act('Imprint\u2026', go('imp'));
    W.act('Report a Problem\u2026', go('rep'));
    W.note('Your settings, profile and progress stay on this device unless you use online features.');
  });

  if (MCUI.inGame) return;   // Pausenmenue: kein Direktaufruf, kein Speicher-Hinweis
  MCUI.start();
  if (MCUI.askStorage) setTimeout(MCUI.askStorage, 900);
})();
