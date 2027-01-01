// (z4) Multiplayer inkl. Ich-Ansicht mit 2 Clients: Uebersetzungs-Scan aller Bildschirme in EN, TR (und kurz DE).
// Sucht deutsche Reste (EN/TR), englische Reste (TR), rohe Schluessel, undefined/NaN/{..}. Gesamter sichtbarer Text je Bildschirm -> test-results/mp-i18n-<lang>.txt
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const { real, prep, mpPair, mpEnter, mpStartRound, mpAnswerWrong } = require('./helpers');

const DE = /[äÄß]|\b(der|das|und|oder|nicht|ist|sind|ein|eine|mit|für|wähle|spieler|raum|runde|frage|antwort|bereit|zurück|schließen|einstellungen|abbrechen|weiter|richtig|falsch|punkte|laden|willkommen|anmelden|speichern|senden|melden|freunde|ergebnis|sekunden|zeit|gewonnen|verloren|noch|alle|beste|nächste|wer|wie|dein|deine|du|ich|mein|meine|gast|ansicht|serie|spiele|revanche)\b/i;
const EN = /\b(settings|close|cancel|start|play|back|loading|player|players|room|score|question|answer|ready|save|delete|friends|next|correct|wrong|time|you|your|the|and|with|please|enter|choose|join|create|leave|rematch|round|view|team)\b/i;
const RAW = /\b[a-z]{2,8}\.[a-z_]{3,}\b(?!\w*\.(png|jpg|js|json|html))|undefined|\{[0-9a-z]*\}|\[object/i;
const OK_DE = /de\.minecraft\.wiki|Impressum|Datenschutz|Barrierefreiheit|Mojang|Minecraft|MineGuess|Cuma Asal|Aquarius|Steve|Alex/;

async function collect(page) {
  return page.evaluate(() => {
    const out = [];
    const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode, t = (n.nodeValue || '').trim(); if (t.length < 2) continue; const el = n.parentElement; if (!el || el.closest('script,style,noscript,.mg-foot-en,.mg-bubble')) continue; if (vis(el)) out.push({ k: 'text', t: t.slice(0, 120), clip: !el.closest('.sr-only') && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible' && getComputedStyle(el).textOverflow !== 'ellipsis' }); }
    document.querySelectorAll('[placeholder],[aria-label],[title],img[alt]').forEach((el) => { if (!vis(el) && !el.closest('dialog,[role=dialog]')) return; ['placeholder', 'aria-label', 'title', 'alt'].forEach((a) => { const v = (el.getAttribute(a) || '').trim(); if (v.length >= 2 && !/\.(png|jpg|gif|svg)$/i.test(v)) out.push({ k: a, t: v.slice(0, 120) }); }); });
    return out;
  });
}
const found = [];
async function scan(page, lang, screen, who, dump) {
  const items = await collect(page);
  dump.push('### ' + screen + ' [' + who + ']\n' + [...new Set(items.map((i) => i.k + ': ' + i.t))].join('\n'));
  const seen = new Set();
  for (const it of items) {
    const t = it.t.replace(OK_DE, ''); let why = '';
    if (lang !== 'de' && DE.test(t)) why = 'deutsch';
    else if (lang === 'en' && /[ıİşŞğĞçÇ]/.test(t)) why = 'tuerkisch';
    else if (lang === 'tr' && it.k === 'text' && t.split(/\s+/).length >= 2 && EN.test(t) && !/[ıİşŞğĞçÇöÖüÜ]/.test(t)) why = 'englisch';
    if (!why && (RAW.test(t) || /\bNaN\b/.test(t))) why = 'roher Schluessel/undefined/Platzhalter';
    if (!why && it.clip) why = 'abgeschnitten';
    if (why) { const k = screen + '|' + it.k + '|' + it.t; if (seen.has(k)) continue; seen.add(k); const line = 'MPI18N-HIT ' + lang + ' [' + screen + ' ' + who + '] ' + why + ' ' + it.k + ': "' + it.t + '"'; console.log(line); found.push(line); }
  }
}

for (const lang of ['en', 'tr', 'de']) {
  test(`MP Ich-Ansicht Uebersetzungs-Scan ${lang.toUpperCase()} (2 Clients, 1280)`, async ({ browser }) => {
    test.setTimeout(300_000);
    const dump = [];
    // Raumliste "Raum #n" (Dauerraeume) vor dem Beitritt
    {
      const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } }); await prep(c, { lang });
      const p = await c.newPage(); await mpEnter(p, 'Lx' + Math.random().toString(36).slice(2, 5));
      await p.locator('#tabbtn-public').click().catch(() => {}); await p.waitForTimeout(1200);
      await scan(p, lang, 'raumliste', 'gast', dump); await c.close();
    }
    const { a, b, ea, eb, close } = await mpPair(browser, { viewport: { width: 1280, height: 720 }, lang });
    try {
      await scan(a, lang, 'lobby+host-einstellungen', 'host', dump); await scan(b, lang, 'lobby', 'gast', dump);
      // Emote-Rad
      await a.locator('body').click({ position: { x: 3, y: 3 } }).catch(() => {}); await a.keyboard.press('b'); await a.waitForTimeout(500);
      await scan(a, lang, 'emote-rad', 'host', dump); await a.keyboard.press('Escape');
      // Einstellungen
      await b.locator('button.mg-gear:visible').first().click().catch(() => {}); await b.waitForTimeout(500);
      await scan(b, lang, 'einstellungen', 'gast', dump); await b.keyboard.press('Escape');
      // Ich-Ansicht: Host "fuer alle" -> Angebot bei Bob
      const fpvRow = a.locator('#mp2-buildrow [data-g="fpv"]'); await fpvRow.locator('[data-v="all"]').click();
      await expect(b.locator('#fpv-offer')).toBeVisible({ timeout: 10000 });
      await scan(b, lang, 'ich-ansicht-angebot', 'gast', dump); await scan(a, lang, 'ich-ansicht-host-einstellung', 'host', dump);
      await b.locator('#fpv-offer [data-a="1"]').click();
      await mpStartRound(a, b);
      await expect(b.locator('body')).toHaveClass(/fpv-on/, { timeout: 15000 });
      await b.waitForTimeout(800);
      await scan(b, lang, 'frage-ich-ansicht', 'gast', dump); await scan(a, lang, 'frage-normal', 'host', dump);
      await a.locator('#buzzer-btn').click(); await mpAnswerWrong(a);
      await expect(b.locator('#result-panel')).toBeVisible({ timeout: 40000 });
      await a.waitForTimeout(800);
      await a.screenshot({ path: 'test-results/mp-i18n-' + lang + '-ergebnis.png' }); await scan(a, lang, 'ergebnis', 'host', dump); await scan(b, lang, 'ergebnis-ich-ansicht', 'gast', dump);
      // Meldedialog + Rundenuebersicht, falls erreichbar
      for (const [sel, name] of [['#report-btn', 'melden'], ['#rounds-btn', 'rundenuebersicht']]) {
        if (await a.locator(sel).first().isVisible().catch(() => false)) { await a.locator(sel).first().click().catch(() => {}); await a.waitForTimeout(600); await scan(a, lang, name, 'host', dump); await a.keyboard.press('Escape'); }
      }
      await b.keyboard.press('v'); await b.waitForTimeout(600);
      await scan(b, lang, 'zurueck-normalansicht', 'gast', dump);
      fs.mkdirSync('test-results', { recursive: true }); fs.writeFileSync('test-results/mp-i18n-' + lang + '.txt', dump.join('\n\n'));
      if (lang !== 'de') expect.soft(found.filter((l) => l.includes(' ' + lang + ' ')), 'Uebersetzungsfunde ' + lang).toEqual([]);
      expect(real(ea)).toEqual([]); expect(real(eb)).toEqual([]);
    } finally { try { fs.mkdirSync('test-results', { recursive: true }); fs.writeFileSync('test-results/mp-i18n-' + lang + '.txt', dump.join('\n\n')); } catch (e) {} await close(); }
  });
}
