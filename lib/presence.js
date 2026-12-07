/**
 * Aktive Spieler je Modus, nur im Arbeitsspeicher (kein Firestore, keine Datei, keine Namen, keine IP).
 * Fuer die Begrenzung wird nur ein fluechtiger, gesalzener Hash der IP gehalten (Salz je Serverstart).
 */
const crypto = require('crypto');

const MODES = ['endless', 'blitz', 'crafting', 'multiplayer', 'ranked', 'daily', 'higherlower', 'challenge', 'tf', 'hardcore'];
const ALIAS = { competition: 'ranked', hl: 'higherlower' };
const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

function createPresence(opts) {
  const o = Object.assign({ ttlMs: 50000, intervalS: 20, maxEntries: 5000, maxIdsPerSource: 60, maxPostsPerMin: 240, now: Date.now }, opts || {});
  const salt = crypto.randomBytes(16);
  const entries = new Map();   // id -> { mode, ts, src }
  const sources = new Map();   // src -> { start, posts, ids }
  const hashSrc = (ip) => crypto.createHash('sha256').update(salt).update(String(ip || '')).digest('base64').slice(0, 16);

  function drop(id) {
    const e = entries.get(id); if (!e) return;
    entries.delete(id);
    const s = sources.get(e.src); if (s) s.ids.delete(id);
  }
  function sweep() {
    const now = o.now();
    for (const [id, e] of entries) if (now - e.ts > o.ttlMs) drop(id);
    for (const [k, s] of sources) if (!s.ids.size && now - s.start > 60000) sources.delete(k);
  }
  // Rueckgabe: null (ok) oder Fehlercode
  function beat(id, mode, ip) {
    if (typeof id !== 'string' || !ID_RE.test(id) || typeof mode !== 'string') return 'bad_request';
    const m = ALIAS[mode] || mode;
    if (m !== 'menu' && (m === 'multiplayer' || !MODES.includes(m))) return 'bad_request';
    const now = o.now(), src = hashSrc(ip);
    let s = sources.get(src);
    if (!s) {
      if (sources.size >= o.maxEntries) { sweep(); if (sources.size >= o.maxEntries) return 'too_many'; }
      s = { start: now, posts: 0, ids: new Set() }; sources.set(src, s);
    }
    if (now - s.start > 60000) { s.start = now; s.posts = 0; }
    if (++s.posts > o.maxPostsPerMin) return 'rate_limited';
    const old = entries.get(id);
    if (old && old.src !== src) drop(id);          // Netzwechsel desselben Tabs
    if (m === 'menu') { drop(id); return null; }
    if (!entries.has(id)) {
      if (s.ids.size >= o.maxIdsPerSource || entries.size >= o.maxEntries) {
        sweep();
        if (s.ids.size >= o.maxIdsPerSource || entries.size >= o.maxEntries) return 'too_many';
      }
      s.ids.add(id); sources.set(src, s);
    }
    entries.set(id, { mode: m, ts: now, src });
    return null;
  }
  function counts(multiplayer) {
    sweep();
    const c = {}; MODES.forEach((m) => { c[m] = 0; });
    for (const e of entries.values()) c[e.mode]++;
    c.multiplayer = multiplayer || 0;
    return c;
  }
  return { beat, counts, sweep, size: () => entries.size, intervalS: o.intervalS, ttlS: Math.round(o.ttlMs / 1000) };
}

module.exports = { createPresence, MODES };
