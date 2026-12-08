// Kuendigt die Daily-Challenge einmal am Tag in Discord an (GitHub Actions, siehe .github/workflows/discord-daily.yml).
// Aufruf: node tools/discord-daily.js [--dry-run]
// ENV DISCORD_DAILY_WEBHOOK_URL (geheim, nie ausgeben; fehlt sie, passiert nichts). Keine Fragen, keine Loesungen.
const SITE = 'https://mineguess.onrender.com';

const LINES = [
  'Five fresh questions are waiting. Can you get all of them?',
  'Same five questions for everyone today. Who scores best?',
  'Keep your streak alive: today’s five are ready.',
  'Quick break? Five questions, one chance to show what you know.',
  'Think you know Minecraft? Prove it with today’s five.',
  'A new day, a new challenge. How far does your streak go?',
  'Five questions today. Post your score below!'
];

function payload(now) {
  const date = new Date(now);
  const day = Math.floor(date.getTime() / 86400000);
  const label = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', day: 'numeric', month: 'long' }).format(date);
  return {
    username: 'MineGuess Daily',
    allowed_mentions: { parse: [] },   // nie jemanden anpingen
    embeds: [{
      title: 'Daily Challenge · ' + label,
      url: SITE + '/game.html',
      description: LINES[day % LINES.length] + '\n\n▶ [Play now](' + SITE + '/game.html) and choose **Daily**.',
      color: 0x6ff05a
    }]
  };
}

async function main() {
  const body = payload(Date.now());
  if (process.argv.includes('--dry-run')) { console.log(JSON.stringify(body, null, 2)); return; }
  const hook = process.env.DISCORD_DAILY_WEBHOOK_URL;
  if (!hook) { console.log('DISCORD_DAILY_WEBHOOK_URL ist nicht gesetzt, nichts gepostet.'); return; }
  let res;
  try { res = await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch (e) { throw new Error('Discord nicht erreichbar oder Webhook-Adresse ungültig.'); }   // die Adresse nie ins Log
  if (!res.ok) throw new Error('Discord antwortet mit Status ' + res.status);
  console.log('Gepostet.');
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { payload, LINES };
