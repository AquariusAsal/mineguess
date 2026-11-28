/**
 * "Wer wuerde eher": reine Logik (ohne Socket): Aussagen laden, zufaellig ohne Wiederholung waehlen, Stimmen zaehlen, Spass-Titel.
 * Aussagen: wwe.json im Root: { statements:[{ id, de, en, tag:'familie'|'freunde'|'alle', kategorie }] }  (Quelle: docs/team/wwe-fragen.json)
 * Keine Punkte, keine Verlierer, keine Einzelstimmen nach aussen (nur Zaehlungen).
 */
const fs = require('fs');
const path = require('path');

const ROUND_CHOICES = [10, 15, 20];
const TIME_CHOICES = [15, 20, 30];
const TAG_CHOICES = ['all', 'familie', 'freunde'];
const MIN_PLAYERS = 2;
const MODE_CHOICES = ['off', 'mix', 'only'];
const SHARE_CHOICES = [3, 4, 5];

/** Feste Titel je Kategorie (nie Verlierer-Titel). Reihenfolge = Tie-Break. */
const TITLES = {
  bauen:      { de: 'Baumeister des Chaos', en: 'Chaos Builder' },
  abbauen:    { de: 'Höhlen-Maulwurf', en: 'Cave Mole' },
  kampf:      { de: 'Creeper-Magnet', en: 'Creeper Magnet' },
  redstone:   { de: 'Redstone-Zauberer', en: 'Redstone Wizard' },
  farmen:     { de: 'Weizenfeld-Boss', en: 'Wheat Field Boss' },
  erkunden:   { de: 'Entdecker-Herz', en: 'Explorer at Heart' },
  tiere:      { de: 'Tierflüsterer', en: 'Animal Whisperer' },
  netherende: { de: 'Portal-Reisender', en: 'Portal Traveler' },
  chaos:      { de: 'Meister der Streiche', en: 'Prank Master' },
};
const DEFAULT_TITLE = { de: 'Alleskönner', en: 'All-Rounder' };
const QUIET_TITLE = { de: 'Stiller Beobachter', en: 'Quiet Observer' };

/** Kategorie normalisieren (Kleinbuchstaben, ae/oe/ue, nur a-z) und auf Titelschluessel abbilden. */
function catKey(k) {
  let s = String(k || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]/g, '');
  if (s === 'kaempfen' || s === 'kampf' || s === 'kaempfer') s = 'kampf';
  if (s === 'bauen' || s === 'bau') s = 'bauen';
  return TITLES[s] ? s : (s || 'sonstiges');
}

function load(file) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file || path.join(__dirname, '..', 'wwe.json'), 'utf8')); } catch (e) { return []; }
  const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.statements) ? raw.statements : [];
  const seen = new Set(), out = [];
  for (const s of arr) {
    if (!s || (typeof s.id !== 'string' && !Number.isInteger(s.id))) continue;
    const id = String(s.id).slice(0, 40); if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || seen.has(id)) continue;
    const de = typeof s.de === 'string' ? s.de.trim().slice(0, 200) : '', en = typeof s.en === 'string' ? s.en.trim().slice(0, 200) : '';
    if (!de) continue;
    seen.add(id);
    out.push({ id, de, en: en || de, tag: s.tag === 'familie' || s.tag === 'freunde' ? s.tag : 'alle', kategorie: catKey(s.kategorie) });
  }
  return out;
}

/** Waehlt eine Aussage ohne Wiederholung (used = Set der IDs); ist der Pool (nach Tag-Filter) erschoepft, beginnt used neu. */
function pick(statements, used, tag, rnd) {
  rnd = rnd || Math.random;
  const ok = (s) => tag === 'familie' || tag === 'freunde' ? s.tag === tag || s.tag === 'alle' : true;
  let pool = statements.filter((s) => ok(s) && !used.has(s.id));
  if (!pool.length) { statements.forEach((s) => used.delete(s.id)); pool = statements.filter(ok); }
  if (!pool.length) return null;
  const s = pool[Math.floor(rnd() * pool.length)];
  used.add(s.id);
  return s;
}

/** Zaehlung: votes = Map(voterId -> pid); options = [pid]. Nur Zahlen nach aussen. */
function tally(votes, optionIds) {
  const counts = {}; optionIds.forEach((id) => { counts[id] = 0; });
  votes.forEach((pid) => { if (Object.prototype.hasOwnProperty.call(counts, pid)) counts[pid]++; });
  const max = Math.max(0, ...Object.values(counts));
  return { counts, winners: max > 0 ? optionIds.filter((id) => counts[id] === max) : [] };
}

/**
 * Zeige-Anweisungen fuer die Figuren (fertig berechnet, der Client animiert nur).
 * Standard (consent = null): alle Figuren zeigen als Gruppe auf die Gewinner: [{from:'all', to}] (keine Einzelstimmen).
 * Offene Abstimmung: nur Spieler in consent (Set) zeigen einzeln auf ihre Wahl; 'all' = alle uebrigen Figuren zeigen auf die Gewinner.
 */
/** Mix-Modus: ist die naechste Runde (1-basiert) eine WWE-Runde? Jede share-te Runde, nie zwei hintereinander. */
function isMixRound(next, share, prevWwe) { return !prevWwe && SHARE_CHOICES.includes(share) && next % share === 0; }

function pointing(votes, winners, consent) {
  const out = [];
  if (consent) votes.forEach((to, from) => { if (consent.has(from)) out.push({ from, to }); });
  winners.forEach((to) => out.push({ from: 'all', to }));
  return out;
}

/** catVotes: { pid: { kategorie: n } } -> [{ pid, title:{de,en} }]; jeder Spieler genau ein Titel, kein Verlierer-Titel. */
function titles(playerIds, catVotes) {
  const order = Object.keys(TITLES);
  return playerIds.map((pid) => {
    const c = (catVotes && catVotes[pid]) || {};
    const keys = Object.keys(c).filter((k) => c[k] > 0).sort((x, y) => (c[y] - c[x]) || ((order.indexOf(x) + 1 || 99) - (order.indexOf(y) + 1 || 99)) || (x < y ? -1 : 1));
    const best = keys[0], bestN = best ? c[best] : 0;
    return { pid, title: bestN === 0 ? QUIET_TITLE : (TITLES[best] || DEFAULT_TITLE) };
  });
}

module.exports = { isMixRound, MODE_CHOICES, SHARE_CHOICES, pointing, ROUND_CHOICES, TIME_CHOICES, TAG_CHOICES, MIN_PLAYERS, TITLES, load, pick, tally, titles, catKey };
