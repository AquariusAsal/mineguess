/* MineGuess Minecraft-Oberflaeche: Optionen-Bausteine (Schieberegler, "Label: Wert"-Buttons, Textfelder) im Stil der Minecraft-Optionen. */
(function (global) {
  'use strict';
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* mk(container, getState, onChange): getState liefert das Zustandsobjekt (Create Room); fuer Einstellungen direkt get/set-Varianten (cyc, sld, tog). */
  function mk(box, getState, onChange) {
    var refreshers = [];
    function add(node, wide) { if (wide) node.classList.add('wide'); box.appendChild(node); return node; }
    function label(b, txt) { b.firstChild.textContent = txt; }
    var W = {
      refresh: function () { refreshers.forEach(function (f) { f(); }); },
      // Button "Label: Wert" mit Durchschalten; options = [[wert, text], ...]
      cyc: function (lbl, options, get, set, wide) {
        var b = el('button', 'mc-btn', '<span></span>'); b.type = 'button';
        function upd() { var cur = get(), t = options[0][1]; options.forEach(function (o) { if (o[0] === cur) t = o[1]; }); label(b, lbl + ': ' + t); }
        b.onclick = function () { var cur = get(), i = 0; options.forEach(function (o, k) { if (o[0] === cur) i = k; }); set(options[(i + 1) % options.length][0]); upd(); };
        b.oncontextmenu = function (e) { e.preventDefault(); var cur = get(), i = 0; options.forEach(function (o, k) { if (o[0] === cur) i = k; }); set(options[(i + options.length - 1) % options.length][0]); upd(); };
        refreshers.push(upd); upd(); return add(b, wide);
      },
      tog: function (lbl, get, set, wide) { return W.cyc(lbl, [[false, 'OFF'], [true, 'ON']], function () { return !!get(); }, set, wide); },
      sld: function (lbl, min, max, step, get, set, fmt, done, wide) {
        var d = el('div', 'mc-sl', '<i></i><span></span>'); d.tabIndex = 0; d.setAttribute('role', 'slider'); d.setAttribute('aria-label', lbl); d.setAttribute('aria-valuemin', min); d.setAttribute('aria-valuemax', max);
        var v = get();
        function upd() { v = Math.max(min, Math.min(max, get())); d.style.setProperty('--p', (v - min) / (max - min)); d.setAttribute('aria-valuenow', v); d.lastChild.textContent = lbl + ': ' + fmt(v); }
        function setV(x, fin) { x = Math.round(x / step) * step; x = Math.max(min, Math.min(max, +x.toFixed(4))); if (x !== get()) set(x); upd(); if (fin && done) done(x); }
        function fromX(e) { var r = d.getBoundingClientRect(), b = parseFloat(getComputedStyle(d).borderLeftWidth) || 1; var p = (e.clientX - r.left - 4 * b) / (r.width - 8 * b); return min + Math.max(0, Math.min(1, p)) * (max - min); }
        d.addEventListener('pointerdown', function (e) { d.setPointerCapture(e.pointerId); d.focus(); setV(fromX(e), false); });
        d.addEventListener('pointermove', function (e) { if (d.hasPointerCapture && d.hasPointerCapture(e.pointerId)) setV(fromX(e), false); });
        d.addEventListener('pointerup', function (e) { if (d.hasPointerCapture && d.hasPointerCapture(e.pointerId)) { d.releasePointerCapture(e.pointerId); setV(fromX(e), true); } });
        d.addEventListener('keydown', function (e) { var k = e.key; if (k === 'ArrowLeft' || k === 'ArrowDown') { e.preventDefault(); setV(get() - step, true); } else if (k === 'ArrowRight' || k === 'ArrowUp') { e.preventDefault(); setV(get() + step, true); } else if (k === 'Home') { e.preventDefault(); setV(min, true); } else if (k === 'End') { e.preventDefault(); setV(max, true); } });
        refreshers.push(upd); upd(); return add(d, wide);
      },
      act: function (lbl, fn, wide, dis) { var b = el('button', 'mc-btn', '<span></span>'); b.type = 'button'; function upd() { label(b, typeof lbl === 'function' ? lbl() : lbl); } b.onclick = function () { fn(b); upd(); }; refreshers.push(upd); upd(); if (dis) b.disabled = true; return add(b, wide); },
      cap: function (t) { return add(el('div', 'cap', esc(t))); },
      note: function (t) { return add(el('div', 'note', esc(t))); },
      gap: function () { return add(el('div', 'cap', '')); },
      // ── Zustands-Varianten (Create Room) ──
      cycle: function (lbl, key, options, fmt) {
        var st = getState; return W.cyc(lbl, options.map(function (o) { return [o, fmt(o)]; }), function () { return st()[key]; }, function (v) { st()[key] = v; if (onChange) onChange(key); });
      },
      slider: function (lbl, key, min, max, step, fmt) { var st = getState; return W.sld(lbl, min, max, step, function () { return st()[key]; }, function (v) { st()[key] = v; if (onChange) onChange(key); }, fmt); },
      action: function (lblFn, fn) { return W.act(lblFn, fn); },
      text: function (lbl, key, max, ph, pw) {
        add(el('div', 'cap', esc(lbl))); var i = el('input', 'mc-field wide'); i.type = pw ? 'password' : 'text'; i.maxLength = max; i.placeholder = ph || ''; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', lbl);
        var st = getState; i.value = st()[key] || ''; i.oninput = function () { st()[key] = i.value; }; return add(i, true);
      },
      toggleIn: function (key, value, lbl) {
        var st = getState; return W.cyc(lbl, [[false, 'OFF'], [true, 'ON']], function () { return st()[key].indexOf(value) >= 0; }, function (on) { var a = st()[key], i = a.indexOf(value); if (on && i < 0) a.push(value); if (!on && i >= 0) a.splice(i, 1); });
      }
    };
    return W;
  }
  global.MCOpt = { mk: mk };
})(window);
