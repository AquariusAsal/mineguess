/* MineGuess Minecraft-Oberflaeche: GUI-Skalierung (ganzzahlig, "Auto"), Klickton, Bildschirm-Verwaltung, Hilfsfunktionen.
   Zeiteinheit/Masse in "GUI-Pixeln" wie im Spiel; 1 GUI-Pixel = --gs CSS-Pixel. */
(function (global) {
  'use strict';
  var root = document.documentElement, host = null, listeners = [];
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function calc() {
    var w = global.innerWidth, h = global.innerHeight, user = parseInt(ls('mg_gui_scale'), 10);
    var s = Math.max(1, Math.min(4, Math.floor(w / 320), Math.floor(h / 300)));   // "Auto": groesster ganzzahliger Faktor (Breite >= 320, Hoehe >= 300 GUI-Pixel)
    if (user >= 1 && user <= 4) s = user;
    if (s < 2 && (w < 900 || (global.matchMedia && matchMedia('(pointer:coarse)').matches))) s = 2;   // Handy: mindestens 2
    return s;
  }
  function apply() {
    if (!host) return;
    var s = calc(), W = Math.floor(global.innerWidth / s), H = Math.floor(global.innerHeight / s);
    host.style.setProperty('--gs', s); host.style.setProperty('--W', W); host.style.setProperty('--H', H);
    host.style.setProperty('--bh', s * 20 >= 44 ? 20 : 22);   // Touch: Button mindestens 44 px hoch
    host.classList.toggle('narrow', W < 330); host.classList.toggle('compact', W < 424); host.classList.toggle('low', H < 236 && W >= 330); host.style.setProperty('--lg', s >= 3 ? s - 1 : s === 2 ? 1.5 : 1.25);   // compact: links neben der Buttonspalte ist kein Platz fuer die Figur
    listeners.forEach(function (f) { try { f(s, W, H); } catch (e) {} });
  }
  function init(el) { host = el; if (!global.MCUI.inGame) root.classList.add('mcui-on'); apply(); global.addEventListener('resize', apply); global.addEventListener('orientationchange', apply); return host; }
  var clickAudio = null, lastClick = 0;
  function click() {
    try {
      var A = global.MGAudio, now = Date.now();
      if (A && A.isOn && !A.isOn()) return;
      if (now - lastClick < 60) return; lastClick = now;   // ein Druck = ein Ton
      if (!clickAudio) clickAudio = new Audio('assets/mcui/minecraft/sounds/random/click.ogg');
      var a = clickAudio.cloneNode(); a.volume = Math.max(0, Math.min(1, 0.5 * (A && A.getVolume ? A.getVolume() * A.getVolume('ui') : 1))); a.play().catch(function () {});
    } catch (e) {}
  }
  // Button-Klickton und Pfeiltasten-Fokus (oben/unten) fuer Spalten von Buttons
  function wire(scope) {
    scope.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.mc-btn:not(:disabled)'); if (b) click(); });
    scope.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var a = document.activeElement; if (!a || !a.classList || !a.classList.contains('mc-btn')) return;
      var col = a.closest('[data-col]'); if (!col) return;
      var bs = [].slice.call(col.querySelectorAll('.mc-btn:not(:disabled)')), i = bs.indexOf(a); if (i < 0) return;
      e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus();
    });
  }
  // Bildschirm-Verzeichnis: reg(name,{el,parent,onShow,onHide}), show(name), back()
  var screens = {}, cur = 'title';
  function reg(name, o) { o.name = name; screens[name] = o; if (!o.el.id) o.el.id = 'scr-' + name; o.el.classList.add('mc-screen'); o.el.hidden = true; (host.querySelector('main') || host).appendChild(o.el); return o; }
  function show(name, noHash) {
    if (!screens[name]) name = 'title';
    var prev = cur, ps = screens[prev]; cur = name;
    Object.keys(screens).forEach(function (k) { screens[k].el.hidden = k !== name; });
    host.classList.toggle('blur', name !== 'title');
    if (global.MCUI.inGame) noHash = true;   // im Pausenmenue keine Adressen aendern
    if (!noHash) { try { history.pushState({ mc: 1 }, '', name === 'title' ? location.pathname + location.search : '#' + name); } catch (e) {} }
    if (ps && prev !== name && ps.onHide) { try { ps.onHide(name); } catch (e) {} }
    var o = screens[name]; if (o.onShow) { try { o.onShow(prev, noHash); } catch (e) { if (global.console) console.error(e); } }
  }
  function back() { var o = screens[cur]; if (global.MCUI.inGame) show(o && o.parent || 'title', true); else if (history.state && history.state.mc) history.back(); else { var p = o && o.parent || 'title'; try { history.replaceState(null, '', p === 'title' ? location.pathname + location.search : '#' + p); } catch (e) {} show(p, true); } }
  function start() { var n = routeFromHash(); if (n !== 'title') show(n, true); }   // Direktaufruf (#cl): erst wenn alle Bildschirme angemeldet sind
  function routeFromHash() { var n = (location.hash || '').slice(1); return screens[n] && screens[n].route !== false ? n : 'title'; }
  global.addEventListener('popstate', function () { if (!global.MCUI.inGame) show(routeFromHash(), true); });
  // Bestaetigungsfenster (wie Minecraft "Confirm"): opts {title,text,yes,no,onYes,onNo}
  function confirmBox(o) {
    var ov = document.createElement('div'); ov.className = 'mc-modal'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    ov.innerHTML = '<div class="bx"><h2>' + esc(o.title) + '</h2><p>' + esc(o.text) + '</p><div class="r"><button class="mc-btn w150" data-y><span>' + esc(o.yes || 'Yes') + '</span></button>' + (o.no ? '<button class="mc-btn w150" data-n><span>' + esc(o.no) + '</span></button>' : '') + '</div></div>';
    host.appendChild(ov);
    function done(y) { ov.remove(); if (y && o.onYes) o.onYes(); if (!y && o.onNo) o.onNo(); }
    ov.querySelector('[data-y]').onclick = function () { done(true); };
    var n = ov.querySelector('[data-n]'); if (n) n.onclick = function () { done(false); };
    ov.querySelector('[data-y]').focus();
    return ov;
  }
  // Scrollbalken fuer eine Liste (list, scroll-Element mit <i>)
  function scrollbar(list, sc) { var th = sc.firstChild, vis = list.clientHeight, tot = list.scrollHeight; if (tot <= vis + 1) { sc.classList.remove('on'); return; } sc.classList.add('on'); var h = Math.max(32, vis * vis / tot), top = (list.scrollTop / (tot - vis)) * (vis - h); th.style.height = h + 'px'; th.style.top = top + 'px'; }
  function bindScroll(list, sc) { var f = function () { scrollbar(list, sc); }; list.addEventListener('scroll', f); global.addEventListener('resize', function () { requestAnimationFrame(f); }); return f; }
  global.MCUI = { reg: reg, show: show, back: back, route: routeFromHash, start: start, confirm: confirmBox, scrollbar: scrollbar, bindScroll: bindScroll, screens: screens, cur: function () { return cur; }, host: function () { return host; }, init: init, apply: apply, click: click, wire: wire, onScale: function (f) { listeners.push(f); }, scale: function () { return calc(); } };
})(window);
