/**
 * MineGuess – Advancements (Daten + Pruef-/Speicherlogik). Browser: window.MGBadges (interner Name).
 * Speicher (localStorage, gleiche Origin fuer game.html und multiplayer.html):
 *   mg_adv       = ["id", ...]      freigeschaltete Advancements
 *   mg_adv_stats = { ... }          Zaehler NUR fuer Advancements, beginnen bei null und wachsen nur durch Ereignisse
 *   mg_bstats    = { ... }          Spielstatistik (beste Serie usw.), siehe COUNTERS
 * Advancements lesen nie alte Statistiken, Rekorde oder MMR. Die Statistik fuer das Profil kommt weiter aus
 * mg_stats, mg_cat_stats, mg_blitz_games, mg_blitz_best, mg_ranked, mg_daily_*, mg_bstats.
 * Ereignisse: MGBadges.record(name, data) -> prueft danach alle Advancements und ruft MGBadges.onUnlock(eintrag).
 */
(function (root) {
  'use strict';

  function ls() { try { return root.localStorage; } catch (e) { return null; } }
  function readJSON(key, def) {
    var s = ls(); if (!s) return def;
    try { var v = JSON.parse(s.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
  }
  function writeJSON(key, val) { var s = ls(); if (!s) return; try { s.setItem(key, JSON.stringify(val)); } catch (e) {} }

  var COUNTERS = { streak: 0, bestStreak: 0, hardCorrect: 0, rankUpStreak: 0, bestRankUpStreak: 0,
                   perfectRuns: 0, mpRoundWins: 0, mpGameWins: 0, mpExactFirst: 0, mpClosestWins: 0, totems: 0 };

  function bstats() {
    var o = readJSON('mg_bstats', {});
    var r = {};
    Object.keys(COUNTERS).forEach(function (k) { r[k] = Math.max(0, Number(o[k]) || 0); });
    return r;
  }

  function dailyStreak() {
    var streak = 0, now = new Date();
    for (var i = 0; i < 365; i++) {
      var d = new Date(now); d.setDate(d.getDate() - i);
      var key = 'mg_daily_' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
      var v = readJSON(key, null);
      if (v && v.done) { streak++; continue; }
      if (i > 0) break;
    }
    return streak;
  }

  // Gesamtsicht auf alle Datenquellen
  function stats() {
    var cs = readJSON('mg_cat_stats', {});
    var cats = {}, totalCorrect = 0, answered = 0, catsPlayed = 0;
    Object.keys(cs).forEach(function (k) {
      cats[k] = cs[k].c || 0; totalCorrect += cs[k].c || 0; answered += cs[k].t || 0;
      if ((cs[k].t || 0) > 0) catsPlayed++;
    });
    var gs = readJSON('mg_stats', { streak: 0, best: 0, played: 0 });
    var rk = readJSON('mg_ranked', {});
    var s = bstats();
    s.played = gs.played || 0;
    s.cats = cats; s.totalCorrect = totalCorrect; s.answered = answered; s.catsPlayed = catsPlayed;
    s.blitzGames = parseInt((ls() && ls().getItem('mg_blitz_games')) || '0', 10) || 0;
    s.blitzBest = parseInt((ls() && ls().getItem('mg_blitz_best')) || '0', 10) || 0;
    s.hcBest = parseInt((ls() && ls().getItem('mg_hc_best')) || '0', 10) || 0;
    s.hlBest = parseInt((ls() && ls().getItem('mg_hl_best')) || '0', 10) || 0;
    s.dailyStreak = dailyStreak();
    s.rankedGames = Number(rk.games) || 0;
    s.peakMmr = Number(rk.peak) || Number(rk.mmr) || 0;
    return s;

  }

  var ALL_CATEGORY_COUNT = 18;

  // rarity: common | uncommon | rare | epic | legendary
  var LIST = [
    // aeltere Eintraege
    { id: 'first_correct',  name: 'Erster Treffer',   desc: 'Erste richtige Antwort',          texture: 'item/arrow',                 rarity: 'common',    check: function (s) { return s.totalCorrect >= 1; } },
    { id: 'mob_expert',     name: 'Mob-Experte',      desc: '20x Mobs korrekt beantwortet',    texture: 'item/rotten_flesh',          rarity: 'uncommon',  check: function (s) { return (s.cats['Mobs'] || 0) >= 20; } },
    { id: 'nether_lord',    name: 'Nether-Herr',      desc: '10x Dimensionen richtig',         texture: 'block/netherrack',           rarity: 'uncommon',  check: function (s) { return (s.cats['Dimensionen'] || 0) >= 10; } },
    { id: 'craft_master',   name: 'Handwerksmeister', desc: '15x Crafting richtig',            texture: 'block/crafting_table_front', rarity: 'uncommon',  check: function (s) { return (s.cats['Crafting'] || 0) >= 15; } },
    { id: 'redstone_guru',  name: 'Redstone-Guru',    desc: '10x Redstone richtig',            texture: 'item/redstone',              rarity: 'uncommon',  check: function (s) { return (s.cats['Redstone'] || 0) >= 10; } },
    { id: 'potion_master',  name: 'Trank-Meister',    desc: '10x Tränke richtig',              texture: 'item/potion',                rarity: 'uncommon',  check: function (s) { return (s.cats['Tränke'] || 0) >= 10; } },
    { id: 'blitz_rookie',   name: 'Blitz-Neuling',    desc: 'Blitz-Modus gespielt',            texture: 'item/firework_rocket',       rarity: 'common',    check: function (s) { return s.blitzGames >= 1; } },
    { id: 'daily_3',        name: '3er Streak',       desc: '3 Tage tägl. Challenge',          texture: 'item/clock_00',              rarity: 'common',    check: function (s) { return s.dailyStreak >= 3; } },
    { id: 'daily_7',        name: '7er Streak',       desc: '7 Tage tägl. Challenge',          texture: 'item/filled_map',            rarity: 'rare',      check: function (s) { return s.dailyStreak >= 7; } },
    { id: '100_played',     name: 'Centurio',         desc: '100 Fragen richtig beantwortet',  texture: 'item/nether_star',           rarity: 'rare',      check: function (s) { return s.totalCorrect >= 100; } },
    // neu: Serien und Menge
    { id: 'streak_5',       name: 'Heiße Phase',      desc: '5 richtige Antworten in Folge',   texture: 'item/bread',                 rarity: 'common',    check: function (s) { return s.bestStreak >= 5; } },
    { id: 'streak_10',      name: 'Lauf',             desc: '10 richtige Antworten in Folge',  texture: 'item/cooked_beef',           rarity: 'uncommon',  check: function (s) { return s.bestStreak >= 10; } },
    { id: 'streak_20',      name: 'Unaufhaltsam',     desc: '20 richtige Antworten in Folge',  texture: 'item/cake',                  rarity: 'epic',      check: function (s) { return s.bestStreak >= 20; } },
    { id: 'daily_30',       name: 'Monatsserie',      desc: '30 Tage tägl. Challenge in Folge', texture: 'item/clock_01',             rarity: 'legendary', check: function (s) { return s.dailyStreak >= 30; } },
    { id: 'answered_100',   name: 'Wissbegierig',     desc: '100 Fragen beantwortet',          texture: 'item/book',                  rarity: 'common',    check: function (s) { return s.answered >= 100; } },
    { id: 'answered_500',   name: 'Bibliothekar',     desc: '500 Fragen beantwortet',          texture: 'item/enchanted_book',        rarity: 'rare',      check: function (s) { return s.answered >= 500; } },
    { id: 'answered_1000',  name: 'Archivar',         desc: '1000 Fragen beantwortet',         texture: 'block/bookshelf',            rarity: 'epic',      check: function (s) { return s.answered >= 1000; } },
    { id: 'hard_correct',   name: 'Knifflig',         desc: 'Eine sehr schwere Frage (Stufe 4) richtig',  texture: 'item/diamond_sword',   rarity: 'uncommon',  check: function (s) { return s.hardCorrect >= 1; } },
    { id: 'hard_10',        name: 'Meisterdenker',    desc: '10 sehr schwere Fragen (Stufe 4) richtig',   texture: 'item/diamond_pickaxe', rarity: 'epic',      check: function (s) { return s.hardCorrect >= 10; } },
    { id: 'all_categories', name: 'Allrounder',       desc: 'In allen Kategorien gespielt',    texture: 'item/map',                   rarity: 'rare',      check: function (s) { return s.catsPlayed >= ALL_CATEGORY_COUNT; } },
    { id: 'blitz_5000',     name: 'Blitzschnell',     desc: 'Blitz-Rekord von 5000 Punkten',   texture: 'item/blaze_powder',          rarity: 'uncommon',  check: function (s) { return s.blitzBest >= 5000; } },
    { id: 'blitz_10000',    name: 'Gewitter',         desc: 'Blitz-Rekord von 10000 Punkten',  texture: 'item/blaze_rod',             rarity: 'epic',      check: function (s) { return s.blitzBest >= 10000; } },
    // neu: Ranked
    { id: 'ranked_first',   name: 'Erste Ranked-Partie', desc: 'Eine Ranked-Partie (10 Fragen) beendet', texture: 'item/writable_book', rarity: 'common',  check: function (s) { return s.rankedGames >= 1; } },
    { id: 'rank_iron',      name: 'Eisenrang',        desc: 'In Ranked auf Iron aufsteigen (1000 MMR)',   texture: 'item/iron_ingot',            rarity: 'uncommon',  check: function (s) { return !!s.ranks[1000]; } },
    { id: 'rank_gold',      name: 'Goldrang',         desc: 'In Ranked auf Gold aufsteigen (2000 MMR)',   texture: 'item/gold_ingot',            rarity: 'rare',      check: function (s) { return !!s.ranks[2000]; } },
    { id: 'rank_diamond',   name: 'Diamantrang',      desc: 'In Ranked auf Diamond aufsteigen (3000 MMR)', texture: 'item/diamond',              rarity: 'epic',      check: function (s) { return !!s.ranks[3000]; } },
    { id: 'rank_netherite', name: 'Netherit-Rang',    desc: 'In Ranked auf Netherite aufsteigen (4000 MMR)', texture: 'item/netherite_ingot',    rarity: 'legendary', check: function (s) { return !!s.ranks[4000]; } },
    { id: 'rankup_3',       name: 'Aufstiegsserie',   desc: '3 Rangaufstiege ohne Abstieg dazwischen', texture: 'item/experience_bottle', rarity: 'epic', check: function (s) { return s.bestRankUpStreak >= 3; } },
    { id: 'perfect_run',    name: 'Perfekte Runde',   desc: 'Ranked-Partie mit 10 von 10 richtig', texture: 'item/golden_apple',      rarity: 'rare',      check: function (s) { return s.perfectRuns >= 1; } },
    // neu: Multiplayer
    { id: 'mp_round_win',   name: 'Rundensieg',       desc: 'Eine Multiplayer-Runde gewonnen', texture: 'item/gold_nugget',           rarity: 'common',    check: function (s) { return s.mpRoundWins >= 1; } },
    { id: 'mp_game_win',    name: 'Tischkönig',       desc: 'Ein Multiplayer-Spiel gewonnen',  texture: 'block/gold_block',           rarity: 'rare',      check: function (s) { return s.mpGameWins >= 1; } },
    { id: 'mp_first_exact', name: 'Erster und exakt', desc: 'Als erster Läutender exakt richtig', texture: 'item/bow',                rarity: 'uncommon',  check: function (s) { return s.mpExactFirst >= 1; } },
    { id: 'mp_closest_win', name: 'Am nächsten dran', desc: 'Eine Runde durch die kleinste Abweichung gewonnen', texture: 'item/compass_00', rarity: 'uncommon', check: function (s) { return s.mpClosestWins >= 1; } },
    { id: 'totem_used',     name: 'Unsterblich',      desc: 'Ein Totem im Multiplayer eingesetzt', texture: 'item/totem_of_undying',  rarity: 'common',    check: function (s) { return s.totems >= 1; } },
    { id: 'hardcore_hero', name: 'Hardcore-Held', desc: '10 richtig in Folge im Hardcore-Modus', texture: 'item/netherite_ingot', rarity: 'epic', check: function (s) { return s.hcBest >= 10; } },
    { id: 'hl_streak_10', name: 'Höher-Tiefer-Profi', desc: '10er Serie bei Höher oder Tiefer', texture: 'item/spyglass', rarity: 'rare', check: function (s) { return s.hlBest >= 10; } },
    // Wiese auf dem Titelbildschirm (secret: Name und Aufgabe bleiben bis zur Freischaltung verborgen)
    { id: 'meadow_alive', name: 'Es lebt!', desc: 'Auf dem Titelbildschirm ein Tier, einen Baum oder eine Figur angeklickt', texture: 'item/bone', rarity: 'common', check: function (s) { return s.meadow >= 1; } },
    { id: 'meadow_watcher', name: 'Wer war das?', desc: 'Auf dem Titelbildschirm den stillen Beobachter gestört', texture: 'item/ender_eye', rarity: 'rare', secret: true, check: function (s) { return s.watcher >= 1; } }
  ];

  function earned() {
    var a = readJSON('mg_adv', []);
    return new Set(Array.isArray(a) ? a : []);
  }
  function saveEarned(set) { writeJSON('mg_adv', Array.from(set)); }

  // ── Zaehler der Advancements (alle beginnen bei null) ──
  var ADV_NUM = ['answered', 'correct', 'streak', 'bestStreak', 'hardCorrect', 'rankUpStreak', 'bestRankUpStreak', 'perfectRuns', 'mpRoundWins',
                 'mpGameWins', 'mpExactFirst', 'mpClosestWins', 'totems', 'blitzGames', 'blitzBest', 'hcBest', 'hlBest', 'rankedGames', 'meadow', 'watcher'];
  var RANK_STEPS = [1000, 2000, 3000, 4000];
  function advState() {
    var o = readJSON('mg_adv_stats', {}), r = {};
    ADV_NUM.forEach(function (k) { r[k] = Math.max(0, Number(o[k]) || 0); });
    r.cats = o.cats && typeof o.cats === 'object' ? o.cats : {};
    r.ranks = o.ranks && typeof o.ranks === 'object' ? o.ranks : {};
    r.days = Array.isArray(o.days) ? o.days.filter(function (d) { return typeof d === 'string'; }) : [];
    return r;
  }
  function dayRun(days) {   // Tage in Folge bis heute (oder bis gestern, solange heute noch offen ist)
    var run = 0, now = new Date();
    for (var i = 0; i < 366; i++) {
      var d = new Date(now); d.setDate(d.getDate() - i);
      if (days.indexOf(dayStr(d)) >= 0) { run++; continue; }
      if (i > 0) break;
    }
    return run;
  }
  function progressStats() {
    var a = advState();
    var cats = {}, played = 0;
    Object.keys(a.cats).forEach(function (k) { cats[k] = Number(a.cats[k].c) || 0; if ((Number(a.cats[k].t) || 0) > 0) played++; });
    a.catCount = cats; a.catsPlayed = played; a.totalCorrect = a.correct; a.dailyStreak = dayRun(a.days);
    var s = {}; Object.keys(a).forEach(function (k) { s[k] = a[k]; }); s.cats = cats;
    return s;
  }

  // Spielstatistik (unabhaengig von den Advancements)
  function bump(fn) {
    var b = bstats(); fn(b); writeJSON('mg_bstats', b);
  }
  function count(b, name, d) {
    if (name === 'answer') {
      if (d.correct) { b.streak++; b.bestStreak = Math.max(b.bestStreak, b.streak); if ((Number(d.rating) || 0) >= 3200) b.hardCorrect++; }
      else b.streak = 0;
    } else if (name === 'ranked_game') {
      if (d.total > 0 && d.correct >= d.total) b.perfectRuns++;
    } else if (name === 'rank') {
      if (d.promoted) { b.rankUpStreak++; b.bestRankUpStreak = Math.max(b.bestRankUpStreak, b.rankUpStreak); }
      else if (d.demoted) b.rankUpStreak = 0;
    } else if (name === 'mp_round') {
      if (d.won) b.mpRoundWins++;
      if (d.exactFirst) b.mpExactFirst++;
      if (d.closest) b.mpClosestWins++;
    } else if (name === 'mp_game') {
      if (d.won) b.mpGameWins++;
    } else if (name === 'totem') {
      b.totems++;
    }
  }

  // Ereignisse
  //  answer      {correct, rating, category}     Solo-Antwort (Endergebnis der Frage)
  //  ranked_game {correct, total}                Ranked-Lauf beendet
  //  rank        {promoted, demoted, before, after}  nach jeder Ranked-Frage (before/after = MMR)
  //  blitz       {score}                         Blitz-Runde beendet (score 0 = ohne Bestwert, z. B. "Mehr Zeit")
  //  hardcore    {streak}   hl {streak}          Serie im Hardcore- bzw. Hoeher/Tiefer-Lauf
  //  daily       {}                              Tagesaufgabe heute neu abgeschlossen
  //  mp_round    {won, exactFirst, closest}      Multiplayer-Rundenauswertung (fuer diesen Spieler)
  //  mp_game     {won}                           Multiplayer-Spiel beendet (Platz 1 bei >= 2 Spielern)
  //  totem       {}                              Totem eingesetzt
  //  meadow      {hero}                          Tier, Baum oder Figur auf dem Titelbildschirm angeklickt
  function record(name, d) {
    d = d || {};
    bump(function (b) { count(b, name, d); });
    var a = advState();
    count(a, name, d);
    if (name === 'answer') {
      a.answered++; if (d.correct) a.correct++;
      if (d.category) { var c = a.cats[d.category] || { c: 0, t: 0 }; a.cats[d.category] = { c: (Number(c.c) || 0) + (d.correct ? 1 : 0), t: (Number(c.t) || 0) + 1 }; }
    } else if (name === 'ranked_game') a.rankedGames++;
    else if (name === 'rank') RANK_STEPS.forEach(function (t) { if (Number(d.before) < t && Number(d.after) >= t) a.ranks[t] = true; });
    else if (name === 'blitz') { a.blitzGames++; a.blitzBest = Math.max(a.blitzBest, Number(d.score) || 0); }
    else if (name === 'hardcore') a.hcBest = Math.max(a.hcBest, Number(d.streak) || 0);
    else if (name === 'hl') a.hlBest = Math.max(a.hlBest, Number(d.streak) || 0);
    else if (name === 'meadow') { a.meadow = 1; if (d.hero) a.watcher = 1; }
    else if (name === 'daily') { var t = dayStr(); if (a.days.indexOf(t) < 0) a.days = a.days.concat(t).slice(-60); }
    writeJSON('mg_adv_stats', a);
    return check();
  }

  // Alle Advancements pruefen, neue speichern und melden. Rueckgabe: Liste neuer Abzeichen.
  function check() {
    var have = earned(), s = progressStats(), fresh = [];
    LIST.forEach(function (a) {
      if (!have.has(a.id) && a.check(s)) { have.add(a.id); fresh.push(a); }
    });
    if (fresh.length) {
      saveEarned(have);
      stampDates(fresh.map(function (a) { return a.id; }));
      fresh.forEach(function (a) { if (typeof api.onUnlock === 'function') api.onUnlock(a); });
    }
    return fresh;
  }

  // Cloud-Abgleich (Vereinigung): ids aus der Cloud uebernehmen
  function merge(ids) {
    if (!Array.isArray(ids)) return;
    var have = earned(), known = {};
    LIST.forEach(function (a) { known[a.id] = true; });
    var changed = false;
    ids.forEach(function (id) { if (known[id] && !have.has(id)) { have.add(id); changed = true; } });
    if (changed) saveEarned(have);
  }
  // (Datum bei Cloud-Uebernahme: MGBadges.mergeDates; fehlt es dort, bleibt das Datum leer)

  // Fortschritt je Advancement fuer die Anzeige (0..1 fuer zaehlbare Bedingungen, sonst 0/1)
  var PROGRESS = {
    hardcore_hero: ['hcBest', 10], hl_streak_10: ['hlBest', 10],
    streak_5: ['bestStreak', 5], streak_10: ['bestStreak', 10], streak_20: ['bestStreak', 20],
    daily_3: ['dailyStreak', 3], daily_7: ['dailyStreak', 7], daily_30: ['dailyStreak', 30],
    answered_100: ['answered', 100], answered_500: ['answered', 500], answered_1000: ['answered', 1000],
    '100_played': ['totalCorrect', 100], hard_10: ['hardCorrect', 10], hard_correct: ['hardCorrect', 1],
    all_categories: ['catsPlayed', ALL_CATEGORY_COUNT], blitz_5000: ['blitzBest', 5000], blitz_10000: ['blitzBest', 10000],
    rankup_3: ['bestRankUpStreak', 3]
  };
  function progress(id) {
    var p = PROGRESS[id], s = progressStats();
    if (!p) return earned().has(id) ? { value: 1, target: 1 } : { value: 0, target: 1 };
    return { value: Math.min(p[1], s[p[0]] || 0), target: p[1] };
  }

  // Freischalt-Daten: mg_badge_dates = { id: 'YYYY-MM-DD' } (ohne Datum -> null)
  function dayStr(d) { d = d || new Date(); var m = d.getMonth() + 1, x = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (x < 10 ? '0' : '') + x; }
  function dates() {
    var o = readJSON('mg_adv_dates', {}), r = {};
    if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o[k])) r[k] = o[k]; });
    return r;
  }
  function stampDates(ids) {
    var d = dates(), t = dayStr(), changed = false;
    ids.forEach(function (id) { if (!d[id]) { d[id] = t; changed = true; } });
    if (changed) writeJSON('mg_adv_dates', d);
  }
  // Cloud: Daten uebernehmen (frueheres Datum gewinnt)
  function mergeDates(o) {
    if (!o || typeof o !== 'object') return;
    var d = dates(), changed = false;
    Object.keys(o).forEach(function (id) {
      var v = o[id];
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
      if (!d[id] || v < d[id]) { d[id] = v; changed = true; }
    });
    if (changed) writeJSON('mg_adv_dates', d);
  }

  var RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  var RARITY_LABEL = { common: 'Gewöhnlich', uncommon: 'Ungewöhnlich', rare: 'Selten', epic: 'Episch', legendary: 'Legendär' };
  /** Listendaten: alle Advancements mit Stufe, Status, Datum, Fortschritt */
  function album() {
    var have = earned(), dd = dates();
    return LIST.map(function (a) {
      var p = progress(a.id), got = have.has(a.id);
      var hid = a.secret && !got;
      return { id: a.id, name: hid ? '???' : a.name, desc: hid ? 'Geheimes Advancement' : a.desc, texture: a.texture, frame: a.frame, rarity: a.rarity, rarityLabel: RARITY_LABEL[a.rarity] || a.rarity,
               rarityRank: RARITY_ORDER.indexOf(a.rarity), unlocked: got, date: got ? (dd[a.id] || null) : null,
               progress: got ? { value: p.target, target: p.target } : p, countable: p.target > 1 };
    });
  }
  /** Trefferquote je Kategorie aus mg_cat_stats: [{category, correct, total, rate 0..1}], meistgespielt zuerst */
  function categoryStats() {
    var cs = readJSON('mg_cat_stats', {});
    return Object.keys(cs).map(function (k) {
      var c = Number(cs[k].c) || 0, t = Number(cs[k].t) || 0;
      return { category: k, correct: c, total: t, rate: t ? c / t : 0 };
    }).filter(function (e) { return e.total > 0; }).sort(function (a, b) { return b.total - a.total; });
  }
  /** Kennzahlen fuer die Profilseite (ohne Spielinhalt, teilbar) */
  function summary() {
    var s = stats(), have = earned();
    return { played: s.played, answered: s.answered, correct: s.totalCorrect, rate: s.answered ? s.totalCorrect / s.answered : 0,
             bestStreak: s.bestStreak, dailyStreak: s.dailyStreak, blitzBest: s.blitzBest, rankedGames: s.rankedGames, peakMmr: s.peakMmr,
             badgesEarned: LIST.filter(function (a) { return have.has(a.id); }).length, badgesTotal: LIST.length };
  }

  // Frueherer Fortschritt zaehlt nicht mehr: alte Freischaltungen entfernen (Statistiken, Rekorde und MMR bleiben)
  (function () { var s = ls(); if (!s || !s.removeItem) return; try { s.removeItem('mg_badges'); s.removeItem('mg_badge_dates'); } catch (e) {} })();
  LIST.forEach(function (a) { a.frame = a.rarity === 'epic' || a.rarity === 'legendary' ? 'challenge' : a.rarity === 'rare' ? 'goal' : 'task'; });

  var api = { list: LIST, stats: stats, earned: earned, record: record, check: check, merge: merge, progress: progress, onUnlock: null,
              dates: dates, mergeDates: mergeDates, album: album, categoryStats: categoryStats, summary: summary, rarityOrder: RARITY_ORDER, rarityLabel: RARITY_LABEL };
  root.MGBadges = api;
})(typeof window !== 'undefined' ? window : this);
