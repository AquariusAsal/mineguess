/**
 * Moderations-Zustand (nur das Noetigste, ueber den Store gespeichert):
 *   qblocked   { <FrageID>: ts }                                    gesperrte Fragen
 *   moderation { bannedKeys:{hash:ts}, hidden:{hash:ts}, renamed:{hash:alterName} }
 *   adminlog   [ { ts, action, target } ]                           hoechstens 500, ohne Namen/Tokens/IPs
 * hash = SHA-256 der Konto-Kennung (keine Klartext-Kennung).
 */
const crypto = require('crypto');
const MAX_BLOCKED = 500;

function create(store) {
  const obj = (k) => { const v = store.get(k); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
  const hash = (key) => crypto.createHash('sha256').update('mg-mod|' + key).digest('hex').slice(0, 32);
  const state = () => { const m = obj('moderation'); m.bannedKeys = m.bannedKeys || {}; m.hidden = m.hidden || {}; m.renamed = m.renamed || {}; return m; };

  let cacheRef = null, cacheSet = new Set();
  function blockedSet() {
    const b = store.get('qblocked');
    if (b !== cacheRef) { cacheRef = b; cacheSet = new Set(b && typeof b === 'object' ? Object.keys(b).map(Number) : []); }
    return cacheSet;
  }
  const isBlocked = (id) => blockedSet().has(id);
  function setBlocked(id, on) {
    const b = Object.assign({}, obj('qblocked'));        // neue Referenz, damit der Cache erneuert wird
    if (on) { if (!b[id] && Object.keys(b).length >= MAX_BLOCKED) return false; b[id] = Date.now(); } else delete b[id];
    store.set('qblocked', b);
    return true;
  }

  function addLog(action, target) {
    const l = Array.isArray(store.get('adminlog')) ? store.get('adminlog') : [];
    l.push({ ts: Date.now(), action, target: String(target).slice(0, 60) });
    while (l.length > 500) l.shift();
    store.set('adminlog', l);
  }
  const logEntries = () => (Array.isArray(store.get('adminlog')) ? store.get('adminlog') : []).slice(-200).reverse();

  const flag = (field, key, value) => { const m = state(); if (value === null) delete m[field][hash(key)]; else m[field][hash(key)] = value; store.set('moderation', m); };
  return {
    isBlocked, blockedIds: () => [...blockedSet()].sort((a, b) => a - b), setBlocked, addLog, logEntries,
    isBannedKey: (key) => !!state().bannedKeys[hash(key)], banKey: (key) => flag('bannedKeys', key, Date.now()), unbanKey: (key) => flag('bannedKeys', key, null),
    isHidden: (key) => !!state().hidden[hash(key)], setHidden: (key, on) => flag('hidden', key, on ? Date.now() : null),
    rename: (key, oldName) => flag('renamed', key, String(oldName)),
    // Anzeigename fuer die Rangliste: zurueckgesetzt, solange noch derselbe gemeldete Name verwendet wird
    shownName: (key, name) => (state().renamed[hash(key)] === name ? 'Spieler' : name),
  };
}

module.exports = { create, MAX_BLOCKED };
