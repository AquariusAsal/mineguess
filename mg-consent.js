/* MineGuess Speicher-Hinweis. Wahl in localStorage 'mg_consent': 'all' | 'necessary' (ohne Wahl gilt 'necessary').
   Nicht notwendig sind Drittanbieter: Google Firebase beim Seitenaufruf und der Spotify-Player. Firebase wird sonst nur geladen,
   wenn die Person die Google-Anmeldung selbst benutzt (Merker 'mg_fb'). Aenderbar in den Einstellungen unter Datenschutz. */
(function (global) {
  'use strict';
  var KEY = 'mg_consent', FB = 'mg_fb', VER = 'mg_consent_v', VERSION = '2';   // 2: anonyme Fehlerberichte und Zaehler
  var SDK = ['app', 'auth', 'firestore'].map(function (n) { return 'https://www.gstatic.com/firebasejs/10.7.1/firebase-' + n + '-compat.js'; });
  var mem = null, box = null, loading = null;
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {}
    return null;
  }
  function get() { var v = ls(KEY) || mem; return v === 'all' || v === 'necessary' ? v : null; }
  function allowed() { return get() === 'all'; }
  // Fehlerberichte/Zaehler nur, wenn die Zustimmung zum Text mit diesen Zwecken gegeben wurde (alte Zustimmungen zaehlen nicht)
  function statsAllowed() { return allowed() && ls(VER) === VERSION; }
  function wantsFirebase() { return allowed() || ls(FB) === '1'; }
  // Beim Parsen (vor den Spiel-Skripten) synchron einbinden, wie vorher die festen <script>-Zeilen
  function writeFirebase() {
    if (!wantsFirebase()) return;
    SDK.forEach(function (src) { document.write('<script src="' + src + '"><\/script>'); });
  }
  function loadFirebase() {   // spaeter nachladen (Zustimmung oder Klick auf "Mit Google anmelden")
    if (global.firebase && global.firebase.auth && global.firebase.firestore) return Promise.resolve();
    if (loading) return loading;
    loading = SDK.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      });
    }, Promise.resolve()).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function login(on) { ls(FB, on ? '1' : null); }

  function t(s) { return (global.MGI18n && MGI18n.t) ? MGI18n.t(s) : s; }
  function size() { if (box && !box.hidden) document.documentElement.style.setProperty('--mg-consent-h', box.offsetHeight + 'px'); }
  function close() { if (box) box.hidden = true; document.body.classList.remove('mg-consent-open'); }
  function set(v) {
    var before = get();
    mem = v; ls(KEY, v); ls(VER, VERSION); close();
    try { document.dispatchEvent(new CustomEvent('mg-consent', { detail: { value: v, before: before } })); } catch (e) {}
  }
  function open(focus) {
    if (!box) {
      box = document.createElement('section'); box.id = 'mg-consent'; box.setAttribute('role', 'region'); box.setAttribute('aria-labelledby', 'mg-consent-title');
      box.innerHTML = '<div class="mgc-in"><div class="mgc-text"><details class="mgc-det"><summary id="mg-consent-title">' + t('Speicher und Dienste von Dritten') + ' <span class="mgc-more">' + t('Details') + '</span></summary>' +
        '<p>' + t('Einstellungen und Spielstände speichert dein Browser, das ist nötig. Nur mit „Alle akzeptieren“ werden Google Firebase beim Seitenaufruf und der Spotify-Player geladen, und es dürfen anonyme Fehlerberichte und anonyme Nutzungszähler an unseren Server gehen. Die Google-Anmeldung kannst du auch ohne das selbst starten.') +
        ' <a href="datenschutz.html">' + t('Datenschutz') + '</a></p></details></div>' +
        '<div class="mgc-btns"><button type="button" class="btn mgc-btn" id="mgc-necessary">' + t('Nur notwendige') + '</button>' +
        '<button type="button" class="btn mgc-btn" id="mgc-all">' + t('Alle akzeptieren') + '</button></div></div>';
      document.body.appendChild(box);
      box.querySelector('#mgc-necessary').addEventListener('click', function () { set('necessary'); });
      box.querySelector('#mgc-all').addEventListener('click', function () { set('all'); });
      global.addEventListener('resize', size);
    }
    box.hidden = false; document.body.classList.add('mg-consent-open'); size(); setTimeout(size, 600);
    if (focus) box.querySelector('#mgc-necessary').focus();
  }
  document.addEventListener('DOMContentLoaded', function () { if (!get() || (allowed() && ls(VER) !== VERSION)) open(false); });
  global.MGConsent = { get: get, set: set, allowed: allowed, statsAllowed: statsAllowed, open: function () { open(true); }, writeFirebase: writeFirebase, loadFirebase: loadFirebase, wantsFirebase: wantsFirebase, login: login };
})(window);
