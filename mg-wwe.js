/* MineGuess "Wer würde eher" (Multiplayer-UI). Server: wwe_round / wwe_vote / wwe_result / wwe_final (docs/team/API-NOTES.md, Runde 48).
   Geheime Stimme, Auflösung nur mit Zahlen ("Die Mehrheit sagt: <Name>"), niemand wird als Verlierer bezeichnet. Kein Freitext. */
(function (global) {
  'use strict';
  var api = null, panel = null, cur = null, myVote = null, timer = null, left = 0, voting = false, pointTimer = null, resultShown = false;
  var reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) || (function () { try { return localStorage.getItem('mg_reduce_motion') === '1'; } catch (e) { return false; } })();
  function en() { try { return localStorage.getItem('mg_lang') === 'en'; } catch (e) { return false; } }
  function T(de, e) { return en() ? e : de; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(id) { return document.getElementById(id); }
  function toast(t) { if (api && api.toast) api.toast(t); }

  var CSS = '#game-screen.wwe-on .mg-scene{aspect-ratio:16/7;min-height:170px;max-height:230px}#game-screen.wwe-on #mp-scene{margin:0 auto 4px}@media (max-width:520px){#game-screen.wwe-on .mg-scene{aspect-ratio:16/9;min-height:150px;max-height:190px}}#wwe-panel{margin-top:14px}.wwe-q{font-size:1.35rem;font-weight:700;margin:6px 0 10px;line-height:1.3}.wwe-meta{display:flex;justify-content:space-between;gap:8px;color:var(--muted);font-size:.9rem;flex-wrap:wrap}' +
    '.wwe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:12px 0}.wwe-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px;min-height:96px;border:2px solid var(--border,#555);border-radius:12px;background:var(--card,rgba(127,127,127,.1));color:inherit;font:inherit;font-weight:600;cursor:pointer}' +
    '.wwe-card:focus-visible{outline:3px solid var(--gold,#fc3);outline-offset:2px}.wwe-card[aria-pressed=true]{border-color:var(--green,#6c3);box-shadow:0 0 0 3px var(--green,#6c3) inset}.wwe-card[disabled]{cursor:default;opacity:.95}' +
    '.wwe-card .wwe-key{position:absolute;top:4px;left:8px;font-size:.75rem;color:var(--muted)}.wwe-card .wwe-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.wwe-bar{width:100%;height:12px;border-radius:6px;background:rgba(127,127,127,.25);overflow:hidden}.wwe-bar i{display:block;height:100%;background:var(--green,#6c3);width:0;transition:width .6s}' +
    '.wwe-card.win{border-color:var(--gold,#fc3);box-shadow:0 0 0 3px var(--gold,#fc3) inset}.wwe-msg{font-size:1.1rem;font-weight:700;margin:6px 0;min-height:1.6em}.wwe-note{color:var(--muted);font-size:.85rem}' +
    '.wwe-final li{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.25);list-style:none}.wwe-final ul{padding:0;margin:8px 0}' +
    '.wwe-conf{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:60}.wwe-conf i{position:absolute;top:-12px;width:8px;height:12px;animation:wweFall 2.4s linear forwards}@keyframes wweFall{to{transform:translateY(110vh) rotate(540deg)}}' +
    '@media (max-width:520px){.wwe-grid{grid-template-columns:repeat(2,1fr)}.wwe-card{min-height:110px;font-size:1.05rem}}';

  function ensure() {
    if (panel) return panel;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    panel = document.createElement('div'); panel.id = 'wwe-panel'; panel.className = 'card'; panel.style.display = 'none';
    panel.setAttribute('aria-label', 'Wer würde eher');
    var gs = el('game-screen'), ls = el('live-scores');
    gs.insertBefore(panel, ls ? ls.nextSibling : gs.firstChild);
    panel.addEventListener('click', function (e) { var b = e.target.closest('.wwe-card'); if (b && !b.disabled) vote(b.getAttribute('data-pid')); });
    return panel;
  }
  function cards() { return [].slice.call(panel.querySelectorAll('.wwe-card')); }
  function realCards(on) { // normale Quiz-Karten aus-/einblenden
    var gs = el('game-screen'); if (!gs) return;
    [].forEach.call(gs.children, function (c) {
      if (c === panel || c.id === 'live-scores' || !c.classList.contains('card')) return;
      if (c.id === 'result-panel') { c.style.display = on ? '' : 'none'; return; }
      // Fragekarte: nur die Szene bleibt sichtbar (Figuren zeigen bei der Aufloesung auf das Ziel)
      [].forEach.call(c.children, function (k) { if (k.id === 'mp-scene' || k.id === 'scene-live') return; if (!on) { if (k.getAttribute('data-wwe-d') == null) k.setAttribute('data-wwe-d', k.style.display); k.style.display = 'none'; } else if (k.getAttribute('data-wwe-d') != null) { k.style.display = k.getAttribute('data-wwe-d'); k.removeAttribute('data-wwe-d'); } });
    });
  }
  function enter() {
    ensure(); try { api.hide('lobby-screen'); api.hide('join-screen'); api.show('game-screen'); } catch (e) {}
    realCards(false); panel.style.display = '';
    var gs = el('game-screen'), qc = el('mp-scene') && el('mp-scene').closest('.card'); gs.classList.add('wwe-on'); if (qc && qc.nextSibling !== panel) gs.insertBefore(qc, panel);   // Szene oben (klein), Auswahlkarten darunter
  }
  function leave() { if (!panel || panel.style.display === 'none') return; el('game-screen').classList.remove('wwe-on'); panel.style.display = 'none'; realCards(true); clearInterval(timer); clearTimeout(pointTimer); cur = null; }

  function opts() { return (cur && cur.options) || []; }
  function name(pid) { var o = opts().filter(function (x) { return x.pid === pid; })[0]; return o ? o.name : ''; }
  function cardHtml(o, i) {
    var p = { id: o.pid, skin: o.skin }, hd = '';
    try { hd = api.head(p, 'md') || ''; } catch (e) {}
    return '<button type="button" class="wwe-card" data-pid="' + esc(o.pid) + '" aria-pressed="false"><span class="wwe-key" aria-hidden="true">' + (i + 1) + '</span>' + hd + '<span class="wwe-name">' + esc(o.name) + (o.pid === api.myId() ? ' (' + T('du', 'you') + ')' : '') + '</span><span class="wwe-bar" hidden><i></i></span><span class="wwe-cnt sr-only"></span></button>';
  }
  function round(d) {
    enter(); cur = d; myVote = null; voting = true; resultShown = false; clearTimeout(pointTimer);
    var txt = (d.text && (en() ? d.text.en : d.text.de)) || (d.text && (d.text.de || d.text.en)) || '';
    panel.innerHTML = '<div class="wwe-meta"><span class="category-pill">' + T('Wer würde eher', 'Who would rather') + (d.mix ? ' · ' + T('Zwischenrunde', 'bonus round') : '') + '</span>' +
      '<span>' + (d.mix ? '' : T('Runde ', 'Round ') + esc(d.n) + '/' + esc(d.of)) + '</span><span role="timer" id="wwe-left" aria-label="' + T('Verbleibende Sekunden', 'Seconds left') + '"></span></div>' +
      '<div class="wwe-q" id="wwe-q" tabindex="-1">' + esc(txt) + '</div>' +
      '<div class="wwe-grid" role="group" aria-labelledby="wwe-q">' + opts().map(cardHtml).join('') + '</div>' +
      '<div class="wwe-msg" id="wwe-msg" role="status" aria-live="polite">' + T('Wähle eine Person. Deine Stimme ist geheim.', 'Pick a person. Your vote is secret.') + '</div><div class="wwe-note" id="wwe-state"></div>' +
      '<div class="wwe-note">' + T('Tastatur: Zifferntasten 1–8. ', 'Keyboard: number keys 1-8. ') + '<button type="button" class="btn btn-ghost" id="wwe-report">' + T('Aussage melden', 'Report statement') + '</button></div>';
    el('wwe-report').addEventListener('click', function () { if (global.MGReport && cur) MGReport.open({ mode: 'wwe', statementId: cur.id, category: 'aussage' }); });
    left = d.endsIn || d.time || 20; tick(); clearInterval(timer); timer = setInterval(tick, 1000);
    try { var f = cards()[0]; if (f) f.focus({ preventScroll: true }); } catch (e) {}
  }
  function tick() { var t = el('wwe-left'); if (t) t.textContent = Math.max(0, left) + ' s'; left--; if (left < -1) clearInterval(timer); }
  function vote(pid) {
    if (!voting || !cur) return;
    myVote = pid; api.socket.emit('wwe_vote', { id: cur.id, pid: pid });
    cards().forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-pid') === pid ? 'true' : 'false'); });
    var m = el('wwe-msg'); if (m) m.textContent = T('Stimme abgegeben (geheim). Du kannst sie bis zum Ablauf ändern.', 'Vote cast (secret). You can change it until time is up.');
  }
  function result(d) {
    if (!cur) return; voting = false; resultShown = true; clearInterval(timer);
    var counts = d.counts || {}, max = 0, total = 0; Object.keys(counts).forEach(function (k) { max = Math.max(max, counts[k]); total += counts[k]; });
    cards().forEach(function (c) {
      var pid = c.getAttribute('data-pid'), n = counts[pid] || 0, bar = c.querySelector('.wwe-bar');
      c.disabled = true; bar.hidden = false; bar.firstElementChild.style.width = (max ? Math.round(n / max * 100) : 0) + '%';
      c.querySelector('.wwe-cnt').textContent = n + ' ' + T('Stimmen', 'votes');
      var tag = document.createElement('span'); tag.className = 'wwe-note'; tag.textContent = n + ' ' + T(n === 1 ? 'Stimme' : 'Stimmen', n === 1 ? 'vote' : 'votes'); c.appendChild(tag);
      c.classList.toggle('win', (d.winners || []).indexOf(pid) >= 0);
    });
    var w = (d.winners || []).map(name).filter(Boolean), m = el('wwe-msg');
    if (m) m.textContent = !total ? T('Keine Stimmen in dieser Runde.', 'No votes this round.') : w.length > 1 ? T('Gleichstand: ', 'Tie: ') + w.join(', ') : T('Die Mehrheit sagt: ', 'The majority says: ') + (w[0] || '');
    var s = el('wwe-state'); if (s && d.voted != null) s.textContent = d.voted + ' ' + T('haben abgestimmt', 'voted');
    if (!reduced && w.length) confetti(14);
    pointSeq(d.point || [], 0);
  }
  function pointSeq(list, i) {
    var sc = api.scene && api.scene(); if (!sc || !sc.pointAt || i >= list.length) return;
    var p = list[i]; try { sc.pointAt(p.from, p.to, 1800); } catch (e) {}
    pointTimer = setTimeout(function () { pointSeq(list, i + 1); }, 2000);
  }
  function confetti(n) {
    var c = document.createElement('div'); c.className = 'wwe-conf'; c.setAttribute('aria-hidden', 'true'); var col = ['#fc3', '#6c3', '#39f', '#e55', '#c6f'];
    for (var i = 0; i < n * 2; i++) { var p = document.createElement('i'); p.style.left = Math.random() * 100 + '%'; p.style.background = col[i % col.length]; p.style.animationDelay = (Math.random() * 0.6) + 's'; c.appendChild(p); }
    document.body.appendChild(c); setTimeout(function () { c.remove(); }, 3500);
  }
  function final(d) {
    enter(); cur = null; clearInterval(timer); voting = false;
    var rost = api.roster() || {};
    panel.innerHTML = '<div class="wwe-final"><h2 class="hs-title">' + T('Das war „Wer würde eher“', 'That was “Who would rather”') + '</h2><p class="wwe-note">' + T('Spaß-Titel für alle. Es gibt keine Verlierer und keine Punkte.', 'Fun titles for everyone. No losers, no points.') + '</p><ul>' +
      (d.titles || []).map(function (t) { var p = rost[t.pid] || { id: t.pid }, hd = ''; try { hd = api.head(p, 'sm') || ''; } catch (e) {} return '<li>' + hd + '<b>' + esc(p.name || '') + '</b><span>' + esc(t.title && (en() ? t.title.en : t.title.de) || '') + '</span></li>'; }).join('') + '</ul></div>';
    if (!reduced) confetti(24);
  }
  function offer(d) {
    var old = el('wwe-offer'); if (old) old.remove();
    var o = document.createElement('div'); o.id = 'wwe-offer'; o.setAttribute('role', 'alertdialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', T('Offene Abstimmung', 'Open voting'));
    o.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);z-index:70;padding:16px';
    o.innerHTML = '<div class="card" style="max-width:420px;padding:18px"><b>' + T('Offene Abstimmung?', 'Open voting?') + '</b><p>' + esc(d.by) + ' ' + T('möchte zeigen, wer wen gewählt hat. Nur wer zustimmt, wird einzeln gezeigt. Ohne Antwort bleibt deine Stimme geheim.', 'wants to show who voted for whom. Only people who agree are shown individually. Without an answer your vote stays secret.') + '</p><div class="sc-btns"><button type="button" class="btn btn-primary" id="wwe-yes">' + T('Ja, zeigen', 'Yes, show') + '</button><button type="button" class="btn" id="wwe-no">' + T('Nein, geheim', 'No, keep secret') + '</button></div></div>';
    document.body.appendChild(o);
    function done(a) { api.socket.emit('wwe_open_respond', { accept: a }); o.remove(); }
    el('wwe-yes').addEventListener('click', function () { done(true); }); el('wwe-no').addEventListener('click', function () { done(false); });
    o.addEventListener('keydown', function (e) { if (e.key === 'Escape') done(false); if (e.key === 'Tab') { var b = [el('wwe-yes'), el('wwe-no')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? 1 : 1)) % 2].focus(); } });
    el('wwe-yes').focus(); setTimeout(function () { if (o.isConnected) done(false); }, (d.timeout || 20) * 1000);
  }

  function init(a) {
    if (api) return; api = a; var s = a.socket;
    s.on('wwe_round', round); s.on('wwe_result', result); s.on('wwe_final', final); s.on('wwe_open_offer', offer);
    s.on('wwe_vote_state', function (d) { var t = el('wwe-state'); if (t && cur && d.id === cur.id) t.textContent = d.voted + '/' + d.total + ' ' + T('abgestimmt', 'voted'); });
    s.on('wwe_open_state', function (d) { if (d && d.open) toast(T('Offene Abstimmung ist an.', 'Open voting is on.')); });
    s.on('wwe_denied', function (d) { var r = d && d.reason; toast(r === 'players' ? T('Wer würde eher braucht mindestens 2 Spieler.', 'Who would rather needs at least 2 players.') : r === 'empty' ? T('Keine Aussagen verfügbar.', 'No statements available.') : r === 'rate' ? T('Nicht so schnell.', 'Not so fast.') : T('Abstimmung nicht möglich.', 'Voting not possible.')); });
    s.on('question', leave);
    document.addEventListener('keydown', function (e) {
      if (!voting || !panel || panel.style.display === 'none' || e.ctrlKey || e.metaKey || e.altKey) return;
      var n = parseInt(e.key, 10); if (n >= 1 && n <= 8 && opts()[n - 1]) { e.preventDefault(); vote(opts()[n - 1].pid); }
    });
  }
  global.MGWwe = { init: init };
})(window);
