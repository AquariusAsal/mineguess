/**
 * Anonyme Fehlerberichte (30 Tage) und Abbruch-Zaehler als Tagessummen (90 Tage).
 * Keine IP, keine IDs, keine Namen/Eingaben. Gesammelt in den Store geschrieben (sparsame Schreibzugriffe).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { redactText } = require('./privacy.js');

const STEPS = ['start_open', 'from_youtube', 'open', 'mode_selected', 'first_answer', 'round_finished', 'multiplayer_open', 'room_created', 'room_joined'];
const ERROR_DAYS = 30, FUNNEL_DAYS = 90, MAX_ERRORS = 200, MAX_MSG = 160;

/** Alles entfernen, was Eingaben, Namen, Codes oder Adressen enthalten koennte. */
function cleanMessage(raw) {
  let s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 600);
  s = s.replace(/\b(?:https?|wss?|file|blob|data|chrome-extension|moz-extension):\S*/gi, '[url]').replace(/\?\S*=\S*/g, '');
  s = redactText(s);
  // Eigenschaftsnamen aus "(reading 'x')" behalten, sonst jeden Text in Anfuehrungszeichen entfernen
  const keep = [];
  s = s.replace(/\((reading|setting) '([A-Za-z_$][A-Za-z0-9_$]{0,30})'\)/g, (m) => { keep.push(m); return '\u0001'; });
  s = s.replace(/"[^"]*"?|'[^']*'?|`[^`]*`?|„[^“”]*[“”]?|“[^”]*”?/g, '…');
  s = s.replace(/\S*\d\S*[A-Za-z]\S*|\S*[A-Za-z]\S*\d\S*|\S{25,}/g, '[x]').replace(/\d+/g, '#');
  s = s.replace(/\u0001/g, () => keep.shift());
  return s.replace(/\s+/g, ' ').trim().slice(0, MAX_MSG);
}

function create(opts) {
  const { store, root } = opts;
  const now = opts.now || Date.now;
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' });
  const day = (t) => dayFmt.format(new Date(t));
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  let errors = null, funnel = null, dirtyE = false, dirtyF = false, dropped = 0;
  const load = () => { if (!errors) { errors = Object.assign({}, obj(store.get('errlog'))); funnel = Object.assign({}, obj(store.get('funnel'))); } };

  // nur Dateien, die es im Projekt wirklich gibt (kein Pfad, keine Query, nichts Fremdes)
  const known = new Map();
  function ownFile(v, ext) {
    const name = String(typeof v === 'string' ? v : '').split(/[?#]/)[0].split('/').pop();
    if (!/^[A-Za-z0-9_-]{1,40}\.(js|html)$/.test(name) || !ext.test(name)) return '';
    if (!known.has(name)) { if (known.size > 500) known.clear(); known.set(name, fs.existsSync(path.join(root, name))); }
    return known.get(name) ? name : '';
  }

  function purge() {
    load();
    const eMin = day(now() - ERROR_DAYS * 86400000), fMin = day(now() - FUNNEL_DAYS * 86400000);
    for (const k of Object.keys(errors)) if (!errors[k] || errors[k].last < eMin) { delete errors[k]; dirtyE = true; }
    for (const d of Object.keys(funnel)) if (d < fMin) { delete funnel[d]; dirtyF = true; }
  }
  function flush() {
    if (!errors) return;
    if (dirtyE) { store.set('errlog', errors); dirtyE = false; }
    if (dirtyF) { store.set('funnel', funnel); dirtyF = false; }
  }

  function addError(b) {
    load();
    const type = typeof b.type === 'string' && /^[A-Za-z]{1,30}$/.test(b.type) ? b.type : 'Error';
    const message = cleanMessage(b.message);
    if (!message) return false;
    const e = { type, message, file: ownFile(b.file, /\.(js|html)$/), line: Number.isInteger(b.line) && b.line >= 0 && b.line < 100000 ? b.line : 0,
      page: ownFile(b.page, /\.html$/), version: typeof b.version === 'string' && /^[A-Za-z0-9._-]{1,20}$/.test(b.version) ? b.version : '' };
    const key = crypto.createHash('sha1').update([e.type, e.message, e.file, e.line, e.page, e.version].join('|')).digest('hex').slice(0, 16);
    const today = day(now());
    if (errors[key]) { errors[key].count = Math.min(1e6, errors[key].count + 1); errors[key].last = today; }
    else {
      if (Object.keys(errors).length >= MAX_ERRORS) purge();
      if (Object.keys(errors).length >= MAX_ERRORS) { dropped++; return true; }
      errors[key] = Object.assign(e, { count: 1, first: today, last: today });
    }
    dirtyE = true;
    return true;
  }

  function addStep(step) {
    if (!STEPS.includes(step)) return false;
    load();
    const today = day(now());
    const row = funnel[today] || (funnel[today] = {});
    row[step] = Math.min(1e7, (row[step] || 0) + 1);
    dirtyF = true;
    return true;
  }

  const errorList = () => { purge(); return { retentionDays: ERROR_DAYS, dropped, items: Object.values(errors).sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : b.count - a.count)) }; };
  const funnelList = () => { purge(); return { retentionDays: FUNNEL_DAYS, steps: STEPS, days: Object.keys(funnel).sort().reverse().map((d) => ({ day: d, counts: funnel[d] })) }; };
  const clearErrors = () => { load(); errors = {}; dropped = 0; dirtyE = true; flush(); };

  return { addError, addStep, errorList, funnelList, clearErrors, purge, flush };
}

module.exports = { create, cleanMessage, STEPS, ERROR_DAYS, FUNNEL_DAYS, MAX_ERRORS };
