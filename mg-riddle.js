/* MineGuess – Raetsel des Tages (Crafting, 4 Auswahloptionen, 3 Versuche, kein Freitext).
   Daten: GET /api/daily-riddle?lang=, POST /api/daily-riddle/check {date, option | giveUp}. Stand je Tag nur lokal (mg_riddle_<datum>). */
(function (global) {
  'use strict';
  function t(s) { return (global.MGI18n && global.MGI18n.t) ? global.MGI18n.t(s) : s; }
  function lang() { var l = (global.MGI18n && global.MGI18n.lang) || document.documentElement.lang || 'de'; l = String(l).slice(0, 2); return (l === 'en' || l === 'tr') ? l : 'de'; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function load(date) { try { return JSON.parse(localStorage.getItem('mg_riddle_' + date)) || null; } catch (e) { return null; } }
  function save(date, st) { try { localStorage.setItem('mg_riddle_' + date, JSON.stringify(st)); } catch (e) {} }
  function prune(keep) { try { for (var i = localStorage.length - 1; i >= 0; i--) { var k = localStorage.key(i); if (k && k.indexOf('mg_riddle_') === 0 && k !== 'mg_riddle_' + keep) localStorage.removeItem(k); } } catch (e) {} }

  var ov = null, lastFocus = null;
  function close() { if (!ov) return; ov.remove(); ov = null; document.removeEventListener('keydown', onKey, true); if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} } }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }

  function open() {
    if (ov) return;
    lastFocus = document.activeElement;
    ov = el('div', 'rd-ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', t('Rätsel des Tages'));
    var card = el('div', 'rd-card');
    var x = el('button', 'mg-close mg-close-abs'); x.type = 'button'; x.setAttribute('aria-label', t('Schließen')); x.addEventListener('click', close);
    card.appendChild(x);
    card.appendChild(el('h2', 'rd-title', t('Rätsel des Tages')));
    var body = el('div', 'rd-body'); card.appendChild(body);
    ov.appendChild(card);
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.body.appendChild(ov);
    document.addEventListener('keydown', onKey, true);
    x.focus();
    body.appendChild(el('p', 'rd-msg', t('Lädt …')));
    fetch('/api/daily-riddle?lang=' + lang(), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
      .then(function (d) { if (!d || !d.ok) throw new Error('bad'); build(body, d); })
      .catch(function () { body.textContent = ''; body.appendChild(el('p', 'rd-msg', t('Das Rätsel konnte nicht geladen werden. Bitte später erneut versuchen.'))); });
  }

  function build(body, d) {
    prune(d.date);
    var st = load(d.date) || { tries: 0, done: false };
    body.textContent = '';
    body.appendChild(el('p', 'rd-sub', t('Was wird hier gecraftet? Drei Versuche.')));
    var host = el('div', 'rd-craft'); body.appendChild(host);
    if (global.MGCraft) global.MGCraft.render(host, { grid: d.grid, shapeless: d.shapeless, resultCount: d.resultCount });
    var info = el('div', 'rd-info'); info.setAttribute('role', 'status'); info.setAttribute('aria-live', 'polite');
    var opts = el('div', 'rd-opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', t('Antwortmöglichkeiten'));
    body.appendChild(opts); body.appendChild(info);
    var giveBtn = el('button', 'btn rd-give', t('Aufgeben')); giveBtn.type = 'button';
    var foot = el('div', 'rd-foot'); foot.appendChild(giveBtn); body.appendChild(foot);
    var btns = [];
    d.options.forEach(function (o) {
      var b = el('button', 'choice-btn rd-opt', String(o.label || '').slice(0, 60)); b.type = 'button';
      b.addEventListener('click', function () { guess(o.id, b); });
      opts.appendChild(b); btns.push(b);
    });
    function tries() { return Math.max(0, d.maxTries - st.tries); }
    function status() { info.textContent = st.done ? '' : t('Noch {n} Versuche').replace('{n}', tries()); }
    function finish(res, won) {
      st.done = true; st.won = !!won; st.answer = res.answer || ''; st.funFact = res.funFact || ''; st.resultKey = res.resultKey || null; save(d.date, st);
      shown(res);
    }
    function shown(res) {
      btns.forEach(function (b) { b.disabled = true; }); giveBtn.hidden = true;
      if (global.MGCraft) global.MGCraft.reveal(host, { grid: d.grid, answer: res.answer, resultKey: res.resultKey, resultCount: d.resultCount });
      info.textContent = '';
      var h = el('div', 'rd-result ' + (st.won ? 'ok' : 'no'), (st.won ? t('Richtig!') : t('Nicht gelöst')) + ' \u2013 ' + (res.answer || ''));
      info.appendChild(h);
      if (res.funFact) info.appendChild(el('div', 'rd-fact', res.funFact));
      info.appendChild(el('div', 'rd-next', t('Morgen gibt es ein neues Rätsel.')));
    }
    function post(body2) {
      return fetch('/api/daily-riddle/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ date: d.date, lang: lang() }, body2)) })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }); });
    }
    function problem(r) {
      if (r.status === 409) { info.textContent = t('Ein neuer Tag hat begonnen. Das Rätsel wird neu geladen.'); setTimeout(function () { if (ov) { close(); open(); } }, 1500); }
      else if (r.status === 429) info.textContent = t('Zu viele Versuche. Bitte kurz warten.');
      else info.textContent = t('Das hat nicht geklappt. Bitte erneut versuchen.');
    }
    function guess(id, b) {
      if (st.done) return;
      btns.forEach(function (x) { x.disabled = true; });
      post({ option: id }).then(function (r) {
        if (!r.j || !r.j.ok) { btns.forEach(function (x, i) { x.disabled = !!x.dataset.wrong; }); return problem(r); }
        st.tries++;
        if (r.j.correct) { b.classList.add('rd-right'); return finish(r.j, true); }
        b.dataset.wrong = '1'; b.classList.add('rd-wrong'); save(d.date, st);
        if (st.tries >= d.maxTries) { return post({ giveUp: true }).then(function (g) { if (g.j && g.j.ok) finish(g.j, false); else problem(g); }); }
        btns.forEach(function (x) { x.disabled = !!x.dataset.wrong; });
        status();
      }).catch(function () { btns.forEach(function (x) { x.disabled = !!x.dataset.wrong; }); info.textContent = t('Das hat nicht geklappt. Bitte erneut versuchen.'); });
    }
    giveBtn.addEventListener('click', function () {
      if (st.done) return;
      post({ giveUp: true }).then(function (g) { if (g.j && g.j.ok) finish(g.j, false); else problem(g); }).catch(function () { info.textContent = t('Das hat nicht geklappt. Bitte erneut versuchen.'); });
    });
    if (st.done) shown({ answer: st.answer, funFact: st.funFact, resultKey: st.resultKey }); else status();
  }

  global.MGRiddle = { open: open, close: close };
})(window);
