/**
 * Meldungen aus dem Spiel an einen PRIVATEN Discord-Kanal (Webhook), ohne neue Abhaengigkeit.
 * ENV DISCORD_REPORT_WEBHOOK_URL (geheim; fehlt sie, passiert nichts). Nicht der News-Webhook: der Kanal darf nur dem Betreiber gehoeren.
 * Nie weitergegeben: Rueckfrage-E-Mail, Profil-Kennung, IP. Links im Meldungstext werden entfernt, niemand wird angepingt.
 * Die Meldung ist ohnehin gespeichert; schlaegt Discord fehl, wird sie hier verworfen.
 */
const { LABEL } = require('./mailer.js');

const GAP_MS = 2500;        // Abstand zwischen zwei Nachrichten
const PER_HOUR = 40;        // Schutz vor Ansturm
const MAX_QUEUE = 100;
const HOUR = 3600 * 1000;

// Nutzertext entschaerfen: keine Links, keine Markdown-Formatierung
function safe(s, max) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .replace(/(https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/discord\.gg\/\S+/gi, '[link]')
    .replace(/[\\`*_~|>\[\]()#@<]/g, (c) => (c === '@' ? '(at)' : '\\' + c))
    .slice(0, max || 300);
}

function payload(r) {
  const fields = [];
  const add = (name, value) => { if (value) fields.push({ name, value: String(value).slice(0, 1000) }); };
  if (r.mode) add('Modus', [r.mode, r.format, r.round != null ? 'Runde ' + r.round : null].filter(Boolean).join(', '));
  if (r.questionId != null) add('Frage', '#' + r.questionId + (r.questionText ? ': ' + safe(r.questionText, 200) : ''));
  if (r.text) add('Text', safe(r.text, 600));
  if (r.player) add('Gemeldeter Spielername', safe(r.player, 40));
  if (r.room) add('Raum', safe(r.room, 40));
  const c = r.ctx || {};
  add('Technik', [c.app && 'App ' + c.app, c.browser, c.os, c.device].filter(Boolean).join(', '));
  if (r.errors && r.errors.length) add('Konsolenfehler', r.errors.map((e) => '• ' + safe(e, 160)).join('\n'));
  return {
    username: 'MineGuess Meldungen',
    allowed_mentions: { parse: [] },
    embeds: [{ title: ((LABEL[r.category] || r.category) + (r.reason ? ' (' + r.reason + ')' : '')).slice(0, 256), color: 0xe8a33d, fields, timestamp: new Date(r.ts || Date.now()).toISOString() }]
  };
}

function create(opts) {
  opts = opts || {};
  const env = opts.env || process.env;
  const doFetch = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  const log = opts.log || function () {};
  const gap = opts.gapMs != null ? opts.gapMs : GAP_MS;
  const hook = String(env.DISCORD_REPORT_WEBHOOK_URL || '').trim();
  const on = /^https:\/\//.test(hook) && !!doFetch;
  const queue = [];
  let sentAt = [], busy = false, skipped = 0;
  const stats = { sent: 0, failed: 0 };

  const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref && ms > 1000) t.unref(); });
  async function post(body) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await doFetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
      if (res.ok) return;
      if (res.status !== 429) throw new Error('http ' + res.status);
      const limit = await res.json().catch(() => ({}));
      await wait(Math.min(30, Number(limit.retry_after) || 5) * 1000);
    }
    throw new Error('http 429');
  }
  async function run() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const body = queue.shift();
      try { await post(body); stats.sent++; }
      catch (e) { stats.failed++; log('warn', 'discord_failed', { error: /^http \d+$/.test(e && e.message) ? e.message : 'netz' }); }   // nie die Adresse loggen
      if (queue.length && gap) await wait(gap);
    }
    busy = false;
  }

  function enqueue(report) {
    if (!on) return false;
    const now = Date.now();
    sentAt = sentAt.filter((t) => now - t < HOUR);
    if (sentAt.length >= PER_HOUR || queue.length >= MAX_QUEUE) { skipped++; return false; }
    sentAt.push(now);
    if (skipped) { queue.push({ username: 'MineGuess Meldungen', allowed_mentions: { parse: [] }, content: skipped + ' weitere Meldungen wurden wegen Ansturms nicht weitergeleitet. Sie stehen im Admin-Panel.' }); skipped = 0; }
    queue.push(payload(report));
    run();
    return true;
  }

  return { enqueue, configured: () => on, stats: () => Object.assign({}, stats) };
}

module.exports = { create, payload, PER_HOUR };
