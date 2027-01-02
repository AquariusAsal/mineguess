/* MineGuess – "Regeln kurz" (?-Knopf) und Coach Marks (ein Satz + Pfeil, einmal je Modus). Nur Anzeige, keine Nutzerdaten. */
(function (global) {
  'use strict';
  function t(s) { return (global.MGI18n && global.MGI18n.t) ? global.MGI18n.t(s) : s; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  var MODE = function () { try { return typeof gameMode === 'string' ? gameMode : 'endless'; } catch (e) { return 'endless'; } };
  var ONE = { tf: 1, hardcore: 1 };

  var COACH = {
    endless: 'Beantworte die Frage. Bei einem Fehler hast du noch weitere Versuche.',
    blitz: 'Du hast 60 Sekunden: so viele richtige Antworten wie möglich.',
    daily: 'Fünf Fragen, für alle gleich. Jeden Tag eine neue Runde.',
    competition: 'Ranked: 10 Fragen, kein Tipp. Schnell antworten bringt Bonuspunkte.',
    hardcore: 'Hardcore: nur ein Leben. Beim ersten Fehler ist Schluss.',
    tf: 'Stimmt die Aussage? Wähle Wahr oder Mythos, du hast einen Versuch.',
    challenge: 'Alle mit demselben Link bekommen dieselben 10 Fragen.',
    practice: 'Übungsrunde: deine Fehler noch einmal, ohne Wertung.'
  };

  function rules() {
    if (/multiplayer|\/room$/.test(location.pathname)) return [
      ['Timer', 'Nach der Glocke haben alle 10 Sekunden Zeit zum Antworten.'],
      ['Versuche', 'Jeder gibt pro Frage genau eine Antwort ab.'],
      ['Joker', 'Das Totem rettet dich einmal, wenn du nicht antwortest, und gibt manchmal einen Hinweis.'],
      ['Punkte', 'Richtig und schnell bringt die meisten Punkte, die Glocke gibt Bonus.'],
      ['Ranked', 'Multiplayer zählt nicht für den Ranked-Rang.']
    ];
    var m = MODE(), one = !!ONE[m], ranked = m === 'competition';
    var rows = [
      ['Timer', ranked ? 'Jeder Versuch hat 15 Sekunden, zusätzlich sinkt der Tempo-Bonus.' : 'Der Kreis zeigt die Sekunden, die für diesen Versuch übrig sind.'],
      ['Versuche', one ? 'In diesem Modus hast du genau einen Versuch.' : 'Du hast 3 Versuche pro Frage; ein Fehler kostet einen Versuch.'],
      ['Joker', (ranked || m === 'hardcore' || m === 'challenge') ? 'Hier gibt es keine Tipps.' : 'Du hast 3 Joker: Ein Tipp ist damit kostenlos, danach kostet er Punkte.'],
      ['Punkte', ranked ? 'Punkte = Basis + Tempo + Serie.' : 'Mehr Punkte gibt es für schwere Fragen und wenige Versuche.'],
      ['Ranked', 'Ranked zählt für deinen Rang von Copper bis Netherite und braucht ein Konto.']
    ];
    return rows;
  }

  var ov = null, last = null;
  function close() { if (!ov) return; ov.remove(); ov = null; document.removeEventListener('keydown', onKey, true); if (last && last.focus) { try { last.focus(); } catch (e) {} } }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
    if (e.key === 'Tab' && ov) {   /* Fokusfalle wie im Einstellungen-Dialog */
      var f = [].slice.call(ov.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (n) { return !n.disabled && n.getClientRects().length; });
      if (!f.length) { e.preventDefault(); return; }
      var first = f[0], lastEl = f[f.length - 1], act = document.activeElement;
      if (!ov.contains(act)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && act === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && act === lastEl) { e.preventDefault(); first.focus(); }
    }
  }
  function open() {
    if (ov) return;
    last = document.activeElement;
    ov = el('div', 'rd-ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', t('Regeln kurz'));
    var card = el('div', 'rd-card');
    var x = el('button', 'mg-close mg-close-abs'); x.type = 'button'; x.setAttribute('aria-label', t('Schließen')); x.addEventListener('click', close);
    card.appendChild(x); card.appendChild(el('h2', 'rd-title', t('Regeln kurz')));
    var dl = el('dl', 'rules-list');
    rules().forEach(function (r) { dl.appendChild(el('dt', '', t(r[0]))); dl.appendChild(el('dd', '', t(r[1]))); });
    card.appendChild(dl);
    var again = el('button', 'btn btn-ghost rules-again', t('Hinweise erneut zeigen')); again.type = 'button';
    again.addEventListener('click', function () { Object.keys(COACH).forEach(function (k) { ls('mg_coach_' + k, null); }); again.textContent = t('Erledigt'); again.disabled = true; });
    card.appendChild(again);
    ov.appendChild(card); ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov); document.addEventListener('keydown', onKey, true); x.focus();
  }

  var tip = null, tipTimer = 0;
  function hideTip() { if (tip) { tip.remove(); tip = null; } clearTimeout(tipTimer); }
  var coachIv = 0;
  function coach(mode) {
    hideTip(); clearInterval(coachIv);
    if (!COACH[mode] || ls('mg_coach_' + mode) === '1') return;
    var tries = 0;
    coachIv = setInterval(function () {
      tries++;
      var area = document.getElementById('input-area');
      // erst zeigen, wenn die erste Frage samt Eingabe wirklich sichtbar ist; Flag erst dann setzen
      if (area && area.children.length && area.offsetParent !== null && !document.body.classList.contains('menu-hidden') === false) {
        clearInterval(coachIv);
        ls('mg_coach_' + mode, '1');
        tip = el('div', 'coach-tip', t(COACH[mode])); tip.setAttribute('role', 'status');
        tip.addEventListener('click', hideTip);
        area.parentNode.insertBefore(tip, area);
        tipTimer = setTimeout(hideTip, 9000);
      } else if (tries > 60) clearInterval(coachIv);
    }, 300);
  }

  function mountBtn() {
    var tg = document.getElementById('scene-toggle') || document.getElementById('room-status');
    if (!tg || document.getElementById('rules-btn')) return;
    var b = el('button', 'btn btn-ghost rules-btn', '?'); b.type = 'button'; b.id = 'rules-btn';
    b.setAttribute('aria-label', t('Regeln kurz')); b.title = t('Regeln kurz');
    b.addEventListener('click', open);
    tg.parentNode.insertBefore(b, tg);
    var lh = document.querySelector('#lobby-screen .card-title');   // Multiplayer: auch schon in der Lobby sichtbar
    if (lh && !document.getElementById('rules-btn-lobby')) {
      var b2 = el('button', 'btn btn-ghost rules-btn', '?'); b2.type = 'button'; b2.id = 'rules-btn-lobby'; b2.style.marginLeft = '10px';
      b2.setAttribute('aria-label', t('Regeln kurz')); b2.title = t('Regeln kurz'); b2.addEventListener('click', open); lh.appendChild(b2);
    }
  }
  document.addEventListener('DOMContentLoaded', mountBtn);
  global.MGRules = { open: open, close: close, coach: coach };
})(window);
