/* Advancements: Meldungen oben rechts (wie im Spiel), seltene richtige Antworten und die Liste im Profil.
   MGAdv.show({frame, texture, heading, title, sub}) · unlocked(eintrag) · rare(frage) · level(tier, prozent) · list(eintraege)
   Zaehlung und Speicher liegen in mg-badges.js. */
(function (root) {
  'use strict';
  var HEAD = { task: 'Advancement erzielt!', goal: 'Ziel erreicht!', challenge: 'Challenge geschafft!', rare: 'Selten!', epic: 'Episch!', mythic: 'Mythisch!' };
  var FRAME_LABEL = { task: 'Aufgabe', goal: 'Ziel', challenge: 'Challenge' };
  var RARE_ICON = { rare: 'item/diamond', epic: 'item/enchanted_book', mythic: 'item/nether_star' };
  var EPIC_MAX = 25, MYTHIC_MAX = 10;   // Anteil richtiger Antworten in Prozent (nur mit genug Antworten, siehe /api/question-stats)
  var MAX_ON_SCREEN = 3, SHOW_MS = 5000;
  var queue = [], shown = 0, box = null;

  function t(s) { return root.MGI18n && root.MGI18n.t ? root.MGI18n.t(s) : s; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(tex, size) { return root.MGIcon ? root.MGIcon.tex(tex, size, '') : ''; }

  // Welche Seltenheits-Meldung eine richtige Antwort verdient. pct = null, wenn es keine belastbare Quote gibt.
  function level(tier, pct) {
    if (typeof pct === 'number' && isFinite(pct)) {
      if (pct <= MYTHIC_MAX) return 'mythic';
      if (pct <= EPIC_MAX) return 'epic';
    }
    return Number(tier) === 4 ? 'rare' : null;
  }

  function place() {   // unter Kopfzeile und Serien-Anzeige, damit nichts Festes verdeckt wird
    var top = 8;
    [root.document.querySelector('header'), root.document.getElementById('comp-streak-badge')].forEach(function (el) {
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (r.height && r.top < 120 && r.bottom > 0 && r.bottom < 200) top = Math.max(top, Math.round(r.bottom) + 8);
    });
    box.style.top = top + 'px';
  }
  function next() {
    if (shown >= MAX_ON_SCREEN || !queue.length) return;
    var d = root.document;
    if (!box) { box = d.createElement('div'); box.id = 'mg-adv'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); d.body.appendChild(box); }
    var o = queue.shift(), el = d.createElement('div');
    el.className = 'mgadv f-' + o.frame;
    el.innerHTML = '<span class="mgadv-i">' + icon(o.texture, 32) + '</span><span class="mgadv-t"><b class="mgadv-h">' + esc(o.heading) + '</b><span class="mgadv-n">' + esc(o.title) + '</span>' +
      (o.sub ? '<span class="mgadv-s">' + esc(o.sub) + '</span>' : '') + '</span>';
    shown++; place(); box.appendChild(el);
    if ((o.frame === 'challenge' || o.frame === 'mythic') && root.MGAudio) root.MGAudio.play('rankup');   // MGAudio beachtet die Toneinstellung
    root.setTimeout(function () { el.remove(); shown--; next(); }, SHOW_MS);
  }
  function show(o) {
    queue.push({ frame: o.frame || 'task', texture: o.texture, heading: o.heading || t(HEAD[o.frame || 'task']), title: o.title, sub: o.sub || '' });
    next();
  }
  function unlocked(a) { show({ frame: a.frame, texture: a.texture, title: t(a.name) }); }

  function stats(id) {   // echte Quote oder null (zu wenige Antworten, offline, Fehler)
    if (!id || !root.fetch) return Promise.resolve(null);
    var ask = root.fetch('api/question-stats?id=' + Number(id)).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.enough && typeof j.pct === 'number' ? j.pct : null; }).catch(function () { return null; });
    return Promise.race([ask, new Promise(function (res) { root.setTimeout(function () { res(null); }, 2500); })]);
  }
  // Nur NACH einer richtigen Antwort aufrufen
  function rare(q) {
    if (!q) return Promise.resolve(null);
    return stats(q.id).then(function (pct) {
      var lv = level(q.tier, pct);
      if (!lv) return null;
      var low = lv !== 'rare';
      show({ frame: lv, texture: RARE_ICON[lv], title: t('Schwere Frage richtig'), sub: low ? t('Nur ' + Math.round(pct) + ' % wussten das') : '' });
      return lv;
    });
  }

  function date(d) { var x = String(d || '').split('-'); return x.length === 3 ? x[2] + '.' + x[1] + '.' + x[0] : ''; }
  // Einfache Liste (kein Baum). items = MGBadges.album()
  function list(items) {
    return '<ul class="adv-list">' + items.map(function (a) {
      var pr = a.progress || {}, pc = pr.target ? Math.min(100, Math.round(pr.value / pr.target * 100)) : 0;
      return '<li class="adv-row f-' + a.frame + (a.unlocked ? ' got' : ' lock') + '"><span class="adv-i">' + icon(a.texture, 32) + '</span><span class="adv-t">' +
        '<b class="adv-n">' + esc(a.name) + '</b><span class="adv-d">' + esc(a.desc) + '</span>' +
        '<span class="adv-m"><span class="adv-f">' + FRAME_LABEL[a.frame] + '</span>' +
        (a.unlocked ? '<span>' + (a.date ? 'Seit ' + date(a.date) : 'Freigeschaltet') + '</span>'
          : (a.countable ? '<span class="adv-bar" role="img" aria-label="Fortschritt ' + pr.value + ' von ' + pr.target + '"><i style="width:' + pc + '%"></i></span><span>' + Math.min(pr.value, pr.target) + ' / ' + pr.target + '</span>' : '<span>Gesperrt</span>')) +
        '</span></span></li>';
    }).join('') + '</ul>';
  }

  var api = { show: show, unlocked: unlocked, rare: rare, level: level, list: list, EPIC_MAX: EPIC_MAX, MYTHIC_MAX: MYTHIC_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.MGAdv = api; if (root.MGBadges) root.MGBadges.onUnlock = unlocked; }
})(typeof window !== 'undefined' ? window : this);
