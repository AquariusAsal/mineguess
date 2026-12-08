// Postet neue Eintraege aus news.html per Webhook in Discord.
// Aufruf: node tools/discord-news.js [--dry-run] [--all]
// Beim ersten Lauf (alter Commit kennt dieses Skript noch nicht) und mit --all: alle Eintraege, aelteste zuerst.
// ENV: DISCORD_WEBHOOK_URL (geheim, nie ausgeben), BEFORE (Commit vor dem Push; leer = nur den neuesten posten).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://mineguess.onrender.com';
const LIMIT = 4000;   // Discord erlaubt 4096 Zeichen je Embed-Beschreibung

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', ndash: '–', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };
const text = (html) => html.replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] || m)
  .replace(/\s+/g, ' ').trim();

// alle Eintraege, neueste zuerst
function entries(html) {
  return [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<article\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map((m) => {
    const body = m[2];
    const title = body.match(/<h2[^>]*>([\s\S]*?)<\/h2>/);
    const date = body.match(/<time[^>]*>([\s\S]*?)<\/time>/);
    const summary = body.match(/<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/);
    const sections = [...body.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>\s*<ul[^>]*>([\s\S]*?)<\/ul>/g)]
      .map((s) => ({ name: text(s[1]), items: [...s[2].matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((l) => text(l[1])) }));
    return { id: m[1], title: title ? text(title[1]) : '', date: date ? text(date[1]) : '', summary: summary ? text(summary[1]) : '', sections };
  }).filter((e) => e.title);
}
const latest = (html) => entries(html)[0] || null;

function payload(entry) {
  const url = `${SITE}/news.html#${entry.id}`;
  const parts = [entry.summary, ...entry.sections.map((s) => `**${s.name}**\n${s.items.map((i) => '• ' + i).join('\n')}`)];
  let description = parts.filter(Boolean).join('\n\n');
  if (description.length > LIMIT) {
    const more = `\n…\n[Read the full list](${url})`;
    description = description.slice(0, description.lastIndexOf('\n', LIMIT - more.length)) + more;
  }
  return {
    username: 'MineGuess News',
    allowed_mentions: { parse: [] },   // nie jemanden anpingen
    embeds: [{ title: entry.title.slice(0, 256), url, description, color: 0x6ff05a, footer: { text: [entry.date, 'Posted by Cuma Asal'].filter(Boolean).join(' · ') } }]
  };
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// welche Eintraege gepostet werden, in Posting-Reihenfolge (aelteste zuerst)
function pick(all, before) {
  if (!before) return all.slice(0, 1);
  let old;
  // Alter Stand nicht lesbar (z. B. Force-Push): lieber nichts posten als doppelt
  try { old = entries(git('show', before + ':news.html')); } catch (e) { console.log('Alter Stand nicht lesbar, nichts gepostet.'); return []; }
  try { git('cat-file', '-e', before + ':tools/discord-news.js'); } catch (e) { return all.slice().reverse(); }   // erster Lauf: Nachholen
  const known = new Set(old.map((e) => e.id));
  return all.filter((e) => !known.has(e.id)).reverse();
}

async function send(hook, body) {
  for (let attempt = 0; attempt < 5; attempt++) {
    let res;
    try { res = await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('Discord nicht erreichbar oder Webhook-Adresse ungültig.'); }   // die Adresse nie ins Log
    if (res.ok) return;
    if (res.status !== 429) throw new Error('Discord antwortet mit Status ' + res.status);
    const limit = await res.json().catch(() => ({}));
    await wait((Number(limit.retry_after) || 5) * 1000 + 500);
  }
  throw new Error('Discord drosselt dauerhaft (429).');
}

async function main() {
  const all = entries(fs.readFileSync(path.join(ROOT, 'news.html'), 'utf8'));
  if (!all.length) throw new Error('Kein News-Eintrag in news.html gefunden.');
  const list = process.argv.includes('--all') ? all.slice().reverse() : pick(all, (process.env.BEFORE || '').trim());
  if (!list.length) { console.log('Kein neuer Eintrag, nichts gepostet.'); return; }
  if (process.argv.includes('--dry-run')) { console.log(JSON.stringify(list.map(payload), null, 2)); return; }
  const hook = process.env.DISCORD_WEBHOOK_URL;
  if (!hook) throw new Error('DISCORD_WEBHOOK_URL ist nicht gesetzt.');
  for (const [i, entry] of list.entries()) {
    if (i) await wait(2500);
    await send(hook, payload(entry));
    console.log('Gepostet: ' + entry.id);
  }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { entries, latest, payload };
