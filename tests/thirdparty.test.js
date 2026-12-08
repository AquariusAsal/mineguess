// Keine unbekannten Drittanbieter: jede absolute Adresse im ausgelieferten Code muss hier bekannt sein.
// Neue Adresse? Erst Datenschutzerklaerung und CSP pruefen, dann hier eintragen.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
// Dienste, zu denen der Browser oder der Server Verbindungen aufbauen darf (in der Datenschutzerklaerung genannt)
const SERVICES = ['open.spotify.com', 'embed-cdn.spotifycdn.com', 'i.scdn.co', 'spotify.com', 'www.gstatic.com', 'apis.google.com', 'accounts.google.com',
  'googleapis.com', 'firebaseio.com', 'firebaseapp.com', 'googleusercontent.com', 'api.resend.com', 'api.brevo.com'];
// Nur Links zum Anklicken, Kennungen oder Kommentare: kein automatischer Aufruf
const LINKS_ONLY = ['de.minecraft.wiki', 'minecraft.wiki', 'creativecommons.org', 'resend.com', 'brevo.com', 'www.brevo.com', 'console.firebase.google.com', 'schema.org',
  'www.sitemaps.org', 'mineguess-server.railway.app', 'www.dsb.gv.at', 'youtu.be', 'www.youtube.com', 'localhost', '127.0.0.1', 'www.w3.org', 'openfontlicense.org', 'mineguess.onrender.com', 'mineguess.com', 'www.mineguess.com'];

const known = (host) => SERVICES.concat(LINKS_ONLY).some((k) => host === k || (SERVICES.includes(k) && host.endsWith('.' + k)));

function files() {
  const top = fs.readdirSync(root).filter((f) => /\.(html|js|css|webmanifest)$/.test(f) && f !== 'sw.js' && f !== 'playwright.config.js');
  return top.concat(fs.readdirSync(path.join(root, 'lib')).filter((f) => f.endsWith('.js')).map((f) => 'lib/' + f), ['sw.js']);
}
function hosts(text) {
  return [...text.matchAll(/\b(?:https?|wss?):\/\/(\*\.)?([a-zA-Z0-9][a-zA-Z0-9.-]*[a-zA-Z0-9])/g)].map((m) => m[2].toLowerCase());
}

test('Drittanbieter: nur bekannte Adressen in Seiten, Skripten, Styles und Server', () => {
  const bad = [];
  for (const f of files()) for (const h of hosts(fs.readFileSync(path.join(root, f), 'utf8'))) if (!known(h)) bad.push(f + ': ' + h);
  assert.deepStrictEqual([...new Set(bad)], [], 'unbekannte Adressen');
});

test('Drittanbieter: Seiten laden Skripte, Styles, Schriften und Bilder nicht von fremden Servern', () => {
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, f), 'utf8').replace(/<script\b(?![^>]*\bsrc=)[\s\S]*?<\/script>/gi, '');
    const ext = [...html.matchAll(/<(?:script|img|iframe|video|audio|source)\b[^>]*\ssrc=["'](https?:\/\/[^"']+)/gi), ...html.matchAll(/<link\b[^>]*rel=["'](?:stylesheet|preload|preconnect|dns-prefetch)["'][^>]*href=["'](https?:\/\/[^"']+)/gi)];
    assert.deepStrictEqual(ext.map((m) => m[1]), [], f);
  }
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.css'))) assert.ok(!/url\(\s*["']?https?:|@import\s+["']?https?:/i.test(fs.readFileSync(path.join(root, f), 'utf8')), f);
});
