// Spielerhaeuser: kleines Raster (3 Ebenen x 5x5 Zellen), Zellen = Block-ID aus fester Whitelist (housefree.json) oder leer.
// Kein Freitext, keine Bilder. Freischaltung serverseitig ueber requires (siehe lib/social.js meets()).
const fs = require('fs');
const path = require('path');
const DEF = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'housefree.json'), 'utf8'));
const BLOCKS = DEF.blocks;
const IDS = new Set(BLOCKS.map((b) => b.id));
const LAYERS = 3, SIZE = 5;

/** Prueft das Raster streng; Rueckgabe { ok:true, house } oder { error }. meets(requires) entscheidet ueber die Freischaltung. */
function clean(input, meets) {
  if (input === null) return { ok: true, house: null };
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some((k) => k !== 'layers' && k !== 'v') || (input.v !== undefined && input.v !== 1)) return { error: 'house_form' };   // keine Zusatzfelder (kein Freitext)
  const g = input.layers;
  if (!Array.isArray(g) || g.length !== LAYERS) return { error: 'house_form' };
  const out = [];
  for (const layer of g) {
    if (!Array.isArray(layer) || layer.length !== SIZE) return { error: 'house_form' };
    const rows = [];
    for (const row of layer) {
      if (!Array.isArray(row) || row.length !== SIZE) return { error: 'house_form' };
      rows.push(row.map((c) => {
        if (c === null) return null;
        if (typeof c !== 'string' || !IDS.has(c)) throw new Error('house_block');
        const b = BLOCKS.find((x) => x.id === c);
        if (!b.free && !(b.requires && meets(b.requires))) throw new Error('house_gesperrt');
        return c;
      }));
    }
    out.push(rows);
  }
  return { ok: true, house: { v: 1, layers: out } };
}
function safeClean(input, meets) { try { return clean(input, meets); } catch (e) { return { error: e.message }; } }
function catalog(meets) { return BLOCKS.map((b) => ({ id: b.id, de: b.de, en: b.en, free: !!b.free, requires: b.requires || null, unlocked: !!b.free || !!(b.requires && meets(b.requires)) })); }
module.exports = { BLOCKS, IDS, LAYERS, SIZE, clean: safeClean, catalog };
