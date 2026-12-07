/* MineGuess Icons: Minecraft-Texturen (assets/mc/) und eigene Pixel-Zeichen als inline-SVG.
   MGIcon.html(key, size, label) liefert sicheres HTML (feste Größe, kein Layout-Sprung). */
(function (global) {
  'use strict';
  var BASE = 'assets/mc/';

  // Schlüssel -> Pfad unter assets/mc/ (ohne .png). Quelle: docs/team/TEXTURE-MAP.json
  var MAP = {
    'cat.Mobs': 'item/creeper_spawn_egg', 'cat.Blöcke': 'block/grass_block_side', 'cat.Items': 'item/iron_sword',
    'cat.Crafting': 'block/crafting_table_front', 'cat.Redstone': 'item/redstone', 'cat.Verzauberungen': 'item/enchanted_book',
    'cat.Tränke': 'item/potion', 'cat.Dimensionen': 'block/obsidian', 'cat.Biome': 'block/oak_sapling',
    'cat.Essen & Nahrung': 'item/apple', 'cat.Erze & Ressourcen': 'item/diamond', 'cat.Strukturen': 'block/stone_bricks',
    'cat.Gameplay': 'item/compass_00', 'cat.Spielmechanik': 'block/repeater', 'cat.Geschichte & Updates': 'item/book',
    'cat.Weltgenerierung': 'item/map', 'cat.Hardcore-Wissen': 'item/bone', 'cat.Dorfbewohner': 'item/emerald',
    'badge.first_correct': 'item/arrow', 'badge.mob_expert': 'item/rotten_flesh', 'badge.nether_lord': 'block/netherrack',
    'badge.craft_master': 'block/crafting_table_front', 'badge.redstone_guru': 'item/redstone', 'badge.potion_master': 'item/potion',
    'badge.blitz_rookie': 'item/firework_rocket', 'badge.daily_3': 'item/clock_00', 'badge.daily_7': 'item/filled_map',
    'badge.100_played': 'item/nether_star',
    'mode.endless': 'block/grass_block_side', 'mode.competition': 'item/golden_sword', 'mode.multiplayer': 'item/ender_eye',
    'mode.blitz': 'item/firework_rocket', 'mode.daily': 'item/clock_00',
    'podium.1': 'item/gold_ingot', 'podium.2': 'item/iron_ingot', 'podium.3': 'item/copper_ingot',
    'ui.clock': 'item/clock_00', 'ui.joker': 'item/totem_of_undying', 'ui.sound': 'block/note_block',
    'ui.hint': 'item/glowstone_dust', 'ui.streak': 'item/blaze_powder', 'ui.report': 'item/writable_book'
  };

  // Eigene Pixel-Zeichen (7x7), Farbe über currentColor
  var BITS = {
    check: ['0000001', '0000011', '1000110', '1101100', '0111000', '0010000', '0000000'],
    cross: ['1000001', '0100010', '0010100', '0001000', '0010100', '0100010', '1000001'],
    up:    ['0001000', '0011100', '0111110', '0001000', '0001000', '0001000', '0000000'],
    down:  ['0000000', '0001000', '0001000', '0001000', '0111110', '0011100', '0001000'],
    ask:   ['0111100', '1000010', '0000010', '0001100', '0001000', '0000000', '0001000'],
    gear:  ['0010100', '0111110', '1101011', '0110110', '1101011', '0111110', '0010100'],
    sun:   ['0001000', '1001001', '0011100', '0111110', '0011100', '1001001', '0001000'],
    moon:  ['0011100', '0111000', '1110000', '1110000', '1110000', '0111000', '0011100']
  };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }


  // Vorhandene Dateien (für Namens-Lookup ohne externe Requests)
  var FILES = {};
  'item/allay_spawn_egg item/apple item/arrow item/axolotl_spawn_egg item/barrier item/bee_spawn_egg item/blaze_powder item/blaze_rod item/blaze_spawn_egg item/bone item/book item/bow item/bread item/cake item/carrot item/cat_spawn_egg item/chicken_spawn_egg item/clock_00 item/clock_01 item/coal item/comparator item/compass_00 item/cooked_beef item/copper_ingot item/cow_spawn_egg item/creeper_spawn_egg item/diamond item/diamond_helmet item/diamond_pickaxe item/diamond_sword item/drowned_spawn_egg item/elytra item/emerald item/enchanted_book item/enderman_spawn_egg item/ender_eye item/ender_pearl item/experience_bottle item/feather item/filled_map item/firework_rocket item/ghast_spawn_egg item/glass_bottle item/glowstone_dust item/golden_apple item/golden_helmet item/golden_sword item/gold_ingot item/gold_nugget item/gunpowder item/iron_helmet item/iron_ingot item/iron_pickaxe item/iron_sword item/lapis_lazuli item/lead item/map item/minecart item/name_tag item/netherite_ingot item/nether_star item/paper item/phantom_spawn_egg item/piglin_spawn_egg item/pig_spawn_egg item/potion item/redstone item/repeater item/rotten_flesh item/saddle item/sheep_spawn_egg item/skeleton_spawn_egg item/slime_ball item/slime_spawn_egg item/spider_eye item/spider_spawn_egg item/splash_potion item/stick item/string item/totem_of_undying item/trident item/villager_spawn_egg item/wandering_trader_spawn_egg item/warden_spawn_egg item/wheat item/witch_spawn_egg item/wolf_spawn_egg item/wooden_pickaxe item/wooden_sword item/writable_book item/zombie_spawn_egg block/barrel_side block/bedrock block/bookshelf block/cobblestone block/crafting_table_front block/crafting_table_top block/deepslate block/diamond_block block/diamond_ore block/dirt block/emerald_block block/enchanting_table_top block/end_stone block/furnace_front block/glowstone block/gold_block block/grass_block_side block/grass_block_top block/gravel block/iron_bars block/iron_block block/lava_still block/lectern_front block/netherrack block/note_block block/oak_leaves block/oak_log block/oak_log_top block/oak_planks block/oak_sapling block/obsidian block/piston_side block/pumpkin_side block/redstone_block block/redstone_lamp block/redstone_torch block/repeater block/sand block/sculk block/slime_block block/soul_sand block/sponge block/stone block/stone_bricks block/tnt_side block/tnt_top block/torch block/water_still'.split(' ').forEach(function (p) { FILES[p] = 1; });

  /** Lokale Textur zu einem Mob-/Item-Namen (de oder en). Gibt Pfad oder '' zurück. */
  function forName(name, enName) {
    var names = [enName, name].filter(Boolean);
    for (var i = 0; i < names.length; i++) {
      var id = String(names[i]).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
        .replace(/[ -]+/g, '_').replace(/[^a-z0-9_]/g, '');
      var c = ['item/' + id + '_spawn_egg', 'item/' + id, 'block/' + id, 'item/' + id.replace(/s$/, ''), 'block/' + id.replace(/s$/, '')];
      for (var j = 0; j < c.length; j++) if (FILES[c[j]]) return c[j];
    }
    return '';
  }

  function pixel(name, size) {
    var rows = BITS[name]; if (!rows) return '';
    var r = '';
    rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) if (row[x] === '1') r += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    });
    return '<svg class="mc-icon mc-pix" width="' + size + '" height="' + size + '" viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true" focusable="false">' + r + '</svg>';
  }

  /** key: Eintrag aus MAP oder 'px.check' u. a. size: 16/24/32. label: aria-label/alt (leer = Deko). */
  function html(key, size, label) {
    size = size || 24;
    if (key.indexOf('px.') === 0) return pixel(key.slice(3), size);
    var p = MAP[key];
    if (!p) return '';
    return '<img class="mc-icon" src="' + BASE + p + '.png" width="' + size + '" height="' + size + '" alt="' + esc(label || '') +
      '" decoding="async" onerror="this.style.visibility=\'hidden\'">';
  }

  /** Direkte Textur ('item/diamond' unter assets/mc, ohne .png) */
  function tex(path, size, label) {
    size = size || 24;
    return '<img class="mc-icon" src="' + BASE + String(path).replace(/[^a-z0-9_/]/g, '') + '.png" width="' + size + '" height="' + size + '" alt="' + esc(label || '') + '" decoding="async" onerror="this.hidden=true">';
  }

  /** Textur anhand von cat-Name (Fallback: leer) */
  function category(name, size) { return html('cat.' + name, size || 16); }

  // assets/mc/icons.json ({ "Anzeigename": "item/ender_pearl.png" }) einmal laden und im Speicher halten
  var NAMES = null;
  var ready = fetch(BASE + 'icons.json').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { NAMES = j || {}; }).catch(function () { NAMES = {}; });
  /** Textur-Pfad (ohne .png) zu einem Anzeigenamen: icons.json, sonst lokale Namenssuche, sonst item/barrier */
  // Im Spiel flache Sprites: Tueren (Item-Sprite statt Oberseite), Glasscheiben (Glastextur), Truhe (eigener Stellvertreter, nicht das Fass)
  var FIX = { 'Eichenholztür': 'item/oak_door', 'Eichentür': 'item/oak_door', 'Eisentür': 'item/iron_door', 'Truhe': 'block/oak_planks' };
  function tr() { return !!(global.MGQ && MGQ.lang === 'tr'); }   // Tuerkisch: Wahr/Mythos-Tasten D (Dogru) / E (Efsane)
  function forLabel(name, enName) {
    if (global.MGQ && MGQ.en) name = MGQ.deName(name);
    var p = NAMES && NAMES[name];
    if (FIX[name]) return FIX[name];
    if (p) { p = String(p).replace(/.png$/, ''); var m = /^block[/](.+)_door_top$/.exec(p); if (m) return 'item/' + m[1] + '_door'; m = /^block[/](.+)_pane_top$/.exec(p); if (m) return 'block/' + m[1]; return p; }
    return forName(name, enName) || 'item/barrier';
  }
  /** Item-Bild als HTML (gleiche 3D-/Flach-Regel wie ueberall: data-iso-label -> mg-iso.js); leer, wenn es keine Textur gibt */
  function imgFor(label, size) {
    label = String(label == null ? '' : label).trim(); if (!label || /^[-d.,s]+$/.test(label)) return '';
    var p = forLabel(label, ''); if (!p || p === 'item/barrier') return '';
    var e = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), z = size || 24;
    return '<img class="mc-icon" width="' + z + '" height="' + z + '" alt="" data-iso-label="' + e + '" src="' + BASE + p + '.png" style="vertical-align:middle;margin-right:4px" onerror="this.hidden=true">';
  }
  /** Zwei gleichwertige Auswahlbuttons (ODER-Fragen). onPick(name). Reihenfolge so, wie sie kommt (Server/Client mischt). */
  function choiceButtons(host, names, onPick, opts) {
    var tf = !!(opts && opts.tf), lab = (opts && typeof opts.label === 'function') ? opts.label : null;
    if (tf) names = names.slice().sort(function (a, b) { return a === 'Wahr' ? -1 : (b === 'Wahr' ? 1 : 0); });   // feste Reihenfolge: Wahr links, Mythos rechts
    host.innerHTML = '';
    host.className = (host.className ? host.className + ' ' : '') + 'choice-grid';
    host.setAttribute('role', 'group'); host.setAttribute('aria-label', (global.MGI18n && MGI18n.t) ? MGI18n.t('Antwort wählen') : 'Antwort wählen');
    var btns = names.map(function (n, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'choice-btn'; b.dataset.opt = n;
      var im = document.createElement('img');
      im.width = 32; im.height = 32; im.alt = ''; im.className = 'mc-icon'; im.loading = 'lazy';
      if (!tf) im.setAttribute('data-iso-label', n);
      im.src = BASE + (tf ? (n === 'Wahr' ? 'item/emerald' : 'block/tnt_side') : forLabel(n, '')) + '.png';
      im.onerror = function () { this.onerror = null; this.src = BASE + 'item/barrier.png'; };
      var sp = document.createElement('span'); sp.className = 'choice-name'; sp.textContent = lab ? lab(n) : n;
      var k = document.createElement('kbd'); k.textContent = tf ? (n === 'Wahr' ? (tr() ? 'D' : ((global.MGQ && MGQ.en) ? 'T' : 'W')) : (tr() ? 'E' : 'M')) : String(i + 1); k.setAttribute('aria-hidden', 'true');
      if (tf) { b.classList.add('tf-btn', n === 'Wahr' ? 'tf-true' : 'tf-myth'); var sy = document.createElement('span'); sy.className = 'tf-sym'; sy.setAttribute('aria-hidden', 'true'); sy.textContent = n === 'Wahr' ? '\u2713' : '\u2715'; b.appendChild(sy); }
      b.appendChild(im); b.appendChild(sp); b.appendChild(k);
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-disabled') === 'true') return;
        btns.forEach(function (x) { x.classList.toggle('picked', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        onPick(n, b);
      });
      host.appendChild(b);
      return b;
    });
    host.addEventListener('keydown', function (e) {
      var i = btns.indexOf(document.activeElement);
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1 + btns.length) % btns.length].focus(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
    });
    if (tf && global.matchMedia && matchMedia('(pointer: coarse)').matches) {   // Wischen: nach links = linke Taste (Wahr), nach rechts = rechte (Mythos)
      var sx = null, sy = 0, swiped = false;
      host.style.touchAction = 'pan-y';
      host.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; swiped = false; });
      host.addEventListener('pointercancel', function () { sx = null; });
      host.addEventListener('pointerup', function (e) {
        if (sx === null) return;
        var dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
        if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
        var b = btns[dx < 0 ? 0 : 1];
        if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') { b.click(); swiped = true; }
      });
      host.addEventListener('click', function (e) { if (swiped && e.isTrusted) { swiped = false; e.stopPropagation(); e.preventDefault(); } }, true);   // kein zweiter Klick nach dem Wischen
      var hint = document.createElement('p'); hint.className = 'tf-swipe-hint'; hint.textContent = 'Oder wischen: links Wahr, rechts Mythos.'; host.appendChild(hint);
    }
    var live = document.createElement('span'); live.className = 'sr-only'; live.setAttribute('aria-live', 'polite'); live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap'; host.appendChild(live);
    // Nach der Antwort: aria-disabled auf allen Buttons (Fokus bleibt), Ansage ueber die Live-Region
    btns.lock = function (msg) { btns.forEach(function (x) { x.setAttribute('aria-disabled', 'true'); x.classList.add('locked'); }); if (msg) live.textContent = msg; };
    var wasIn = false;
    {   // Tastatur: W = Wahr, M = Mythos (nur tf), 1/2 immer (nicht in Eingabefeldern), solange die Buttons im Dokument sind
      var onKey = function (e) {
        if (host.isConnected) wasIn = true; else if (wasIn) { document.removeEventListener('keydown', onKey); return; } else return;
        var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
        var key = String(e.key).toLowerCase(), idx = tr() ? ((tf && key === 'd') ? 0 : ((tf && key === 'e') ? 1 : (key === '1' ? 0 : (key === '2' ? 1 : -1)))) : ((tf && (key === 'w' || key === 't')) ? 0 : ((tf && key === 'm') ? 1 : (key === '1' ? 0 : (key === '2' ? 1 : -1))));
        if (idx >= 0 && btns[idx] && !btns[idx].disabled && btns[idx].getAttribute('aria-disabled') !== 'true') { e.preventDefault(); e.stopImmediatePropagation(); btns[idx].click(); }
      };
      document.addEventListener('keydown', onKey);
    }
    return btns;
  }
  global.MGIcon = { imgFor: imgFor, choiceButtons: choiceButtons, ready: ready, forLabel: forLabel, tex: tex, html: html, category: category, map: MAP, base: BASE, forName: forName };
})(window);
