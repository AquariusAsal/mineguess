// (w) Uebersetzungs-Scan EN + TR: deutsche (bei TR auch englische) Reste in allen Seiten/Dialogen/Modi, 390 und 1280 px, hell/dunkel.
// Prueft sichtbaren Text UND Attribute (placeholder, aria-label, title, alt). Funde: Konsole "SCAN-HIT" + Datei test-results/scan-hits.txt
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const { watch, real, prep, openMenu, startChallenge, waitNewQ, solveQ, resultShown, mpGroup, mpStartRound } = require('./helpers');

const DE_WORDS = '(der|das|und|oder|nicht|ist|sind|ein|eine|einen|mit|für|wähle|wähl|spieler|spielen|raum|runde|frage|fragen|antwort|bereit|zurück|schließen|schliessen|einstellungen|abbrechen|weiter|richtig|falsch|punkte|laden|lade|willkommen|anmelden|speichern|löschen|senden|melden|freunde|abzeichen|ergebnis|sekunden|herzen|leben|zeit|gewonnen|verloren|noch|alle|beste|nächste|nächsten|wer|wie|dein|deine|dich|dir|du|ich|mein|meine)';
const RE_DE = new RegExp('[äÄß]|\\b' + DE_WORDS + '\\b', 'i');
const RE_DE_EN_EXTRA = /[öüÖÜ]/;                                                  // EN darf keine Umlaute haben
const EN_WORDS = '(settings|close|cancel|start|play|back|loading|player|players|room|score|question|answer|ready|save|delete|friends|badges|next|correct|wrong|time|lives|hearts|you|your|the|and|with|please|enter|choose|join|create|leave)';
const RE_EN = new RegExp('\\b' + EN_WORDS + '\\b', 'i');                          // in TR als Rest verdaechtig
const RE_TR_IN_EN = /[ıİşŞğĞçÇ]/;
const ALLOW = /Riddle of the day|A new daily crafting|Impressum|Datenschutz|Mojang|Minecraft|Cuma Asal|Aquarius|MineGuess|Discord|Spotify|Google|Steve|Alex|Creeper|Netherite|Firebase|Render|Ranked|Hardcore|Quiz|OK|Skin|Online|Emerald|Diamond|Copper|Iron|Gold|Wither|Enderman|Blaze|Ghast/;

/** Sichtbare Texte + Attribute der Seite einsammeln. */
async function collect(page) {
  return page.evaluate(() => {
    const out = [];
    const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode, t = (n.nodeValue || '').trim(); if (t.length < 2) continue;
      const el = n.parentElement; if (!el || el.closest('script,style,noscript,[lang="de"],.mg-foot-en,#mg-latest')) continue;
      if (!vis(el)) continue; out.push({ k: 'text', t: t.slice(0, 100) });
    }
    document.querySelectorAll('[placeholder],[aria-label],[title],img[alt]').forEach((el) => {
      if (el.closest('script,style,[lang="de"]')) return;
      ['placeholder', 'aria-label', 'title', 'alt'].forEach((a) => { const v = (el.getAttribute(a) || '').trim(); if (v.length >= 2 && !/^[\w./-]+\.(png|jpg|gif|svg)$/i.test(v)) out.push({ k: a, t: v.slice(0, 100), vis: vis(el) }); });
    });
    return out;
  });
}
const hits = [];
/** Treffer fuer Sprache bewerten. */
function judge(lang, items) {
  const bad = [];
  for (const it of items) {
    const t = it.t; if (lang === 'tr' && /Ranked/.test(t)) { bad.push({ k: it.k, t: 'TERMINOLOGIE (Dereceli): ' + t }); continue; }
    if (ALLOW.test(t) && !RE_DE.test(t.replace(ALLOW, ''))) continue;
    const s = t.replace(ALLOW, '');
    if (RE_DE.test(s)) bad.push(it);
    else if (lang === 'en' && (RE_DE_EN_EXTRA.test(s) || RE_TR_IN_EN.test(s))) bad.push(it);
    else if (lang === 'tr' && it.k === 'text' && RE_EN.test(s) && !/[ıİşŞğĞçÇöÖüÜ]/.test(s) && s.split(/\s+/).length >= 2) bad.push(it);
  }
  return bad;
}
async function scan(page, lang, where) {
  const bad = judge(lang, await collect(page));
  const seen = new Set(); const uniq = bad.filter((b) => { const k = b.k + '|' + b.t; if (seen.has(k)) return false; seen.add(k); return true; });
  if (uniq.length) {
    const line = 'SCAN-HIT ' + lang + ' ' + where + ': ' + JSON.stringify(uniq.map((b) => b.k + ':' + b.t));
    console.log(line); hits.push(line);
    try { fs.mkdirSync('test-results', { recursive: true }); fs.appendFileSync('test-results/scan-hits.txt', line + '\n'); } catch (e) { /* egal */ }
  }
  return uniq;
}
async function clickIf(page, sel) { const l = page.locator(sel).first(); if (await l.isVisible().catch(() => false)) { await l.click({ timeout: 4000 }).catch(() => {}); return true; } return false; }

const CFGS = [
  { vp: { width: 390, height: 844 }, scheme: 'light', name: '390 hell' },
  { vp: { width: 390, height: 844 }, scheme: 'dark', name: '390 dunkel' },
  { vp: { width: 1280, height: 720 }, scheme: 'light', name: '1280 hell', cards: true },
  { vp: { width: 1280, height: 720 }, scheme: 'dark', name: '1280 dunkel' },
];

for (const lang of ['en', 'tr']) {
  for (const cfg of CFGS) {
    test(`Scan ${lang.toUpperCase()} Solo/Dialoge/Seiten (${cfg.name})`, async ({ browser }) => {
      test.setTimeout(240_000);
      const context = await browser.newContext({ viewport: cfg.vp, colorScheme: cfg.scheme, hasTouch: cfg.vp.width < 500, isMobile: cfg.vp.width < 500, serviceWorkers: 'block' });
      await prep(context, { lang });
      const page = await context.newPage(); const errors = watch(page);
      const all = [];
      const S = async (w) => all.push(...(await scan(page, lang, w + ' [' + cfg.name + ']')));
      try {
        // Startseite
        // Startseite ist seit der Minecraft-Oberflaeche nur Englisch (siehe y-index-lang.spec.js), kein Sprach-Scan mehr
        // Menue
        await openMenu(page); await S('menue');
        // Einstellungen: jede Kategorie in der Seitenleiste
        await page.locator('button.mg-gear:visible').first().click().catch(() => {});
        if (await page.locator('#mg-settings').isVisible().catch(() => false)) {
          await S('einstellungen');
          const cats = page.locator('#mg-settings [role="tab"], #mg-settings .mgs-nav button, #mg-settings nav button');
          const n = Math.min(await cats.count(), 12);
          for (let i = 0; i < n; i++) { await cats.nth(i).click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(150); await S('einstellungen-kat' + i); }
          await page.keyboard.press('Escape');
        }
        // Profil
        if (await clickIf(page, '#btn-profile')) { await page.waitForTimeout(500); await S('profil'); await page.keyboard.press('Escape'); await clickIf(page, '.sc-close, [aria-label*="lose" i], [aria-label*="apat" i]'); }
        // Modus-Karten durchgehen: je Karte Startdialog scannen (nur sichtbar machen, nicht spielen)
        const cards = page.locator('.mode-card'); const cn = cfg.cards ? Math.min(await cards.count(), 14) : 0;       // Modus-Karten nur in einer Konfiguration (Dauer)
        for (let i = 0; i < cn; i++) {
          await page.goto('/game.html'); await openMenu(page);
          await page.locator('.mode-card').nth(i).click({ timeout: 4000 }).catch(() => {});
          await page.waitForTimeout(700); await S('modus-karte' + i);
        }
        // Herausforderungs-Frage + Ergebnis + Melden
        await startChallenge(page, '3-e2e00001');
        const q = await waitNewQ(page, ''); await S('frage');
        if (await clickIf(page, '#report-btn')) { await page.waitForTimeout(500); await S('melden'); await page.keyboard.press('Escape'); await clickIf(page, '#mgr-cancel'); }
        await solveQ(page, q.q); await resultShown(page); await S('ergebnis');
        // Rechtliche Seiten (bleiben deutsch erlaubt, aber Navigation/Kopf/Fuss pruefen)
        for (const p of ['/impressum.html', '/datenschutz.html']) { const r = await page.goto(p).catch(() => null); expect.soft(r && r.status(), p).toBe(200); }   // rechtliche Texte bleiben deutsch (Rechtstext), nur Erreichbarkeit
      } finally {
        const seen = new Set(), bad = all.filter((b) => { const k = b.k + '|' + b.t; if (seen.has(k)) return false; seen.add(k); return true; });
        expect.soft(bad.map((b) => b.k + ':' + b.t), `${lang} ${cfg.name}: Uebersetzungsreste`).toEqual([]);
        await context.close();
      }
      expect(real(errors)).toEqual([]);
    });
  }
}

for (const lang of ['en', 'tr']) {
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    test(`Scan ${lang.toUpperCase()} Multiplayer Lobby/Runde/Ergebnis (${vp.width})`, async ({ browser }) => {
      test.setTimeout(240_000);
      const g = await mpGroup(browser, 2, { lang, viewport: vp });
      const [a, b] = g.pages; const all = [];
      try {
        for (const [n, p] of [['host', a], ['gast', b]]) all.push(...(await scan(p, lang, 'mp-lobby ' + n + ' ' + vp.width)));
        await mpStartRound(a, b);
        for (const [n, p] of [['host', a], ['gast', b]]) all.push(...(await scan(p, lang, 'mp-runde ' + n + ' ' + vp.width)));
        await a.locator('#buzzer-btn').click().catch(() => {});
        await a.waitForTimeout(800);
        for (const [n, p] of [['host', a], ['gast', b]]) all.push(...(await scan(p, lang, 'mp-buzzer ' + n + ' ' + vp.width)));
        await expect(a.locator('#result-panel')).toBeVisible({ timeout: 60000 }).catch(() => {});
        for (const [n, p] of [['host', a], ['gast', b]]) all.push(...(await scan(p, lang, 'mp-ergebnis ' + n + ' ' + vp.width)));
        // Klassenraum-Dialog (Host)
        if (await clickIf(a, '#mp2-class-open')) { await a.waitForTimeout(500); all.push(...(await scan(a, lang, 'mp-klassenraum ' + vp.width))); await a.keyboard.press('Escape'); }
        // Host-Einstellungen
        all.push(...(await scan(a, lang, 'mp-hosteinstellungen ' + vp.width)));
        // Emote-Rad
        await a.keyboard.press('b'); await a.waitForTimeout(400); all.push(...(await scan(a, lang, 'mp-emotes ' + vp.width))); await a.keyboard.press('Escape');
      } finally {
        expect.soft(all.map((x) => x.k + ':' + x.t), `${lang} MP ${vp.width}: Uebersetzungsreste`).toEqual([]);
        g.errs.forEach((e) => expect.soft(real(e)).toEqual([]));
        await g.close();
      }
    });
  }
}

// ── Startseite (index.html) in DE/EN/TR bei 390/768/1280/1900 px ──
/** Woerter, die ueber zwei Zeilen verteilt sind (Umbruch mitten im Wort) in Ueberschriften/Buttons/Karten. */
async function brokenWords(page) {
  return page.evaluate(() => {
    const out = [];
    document.querySelectorAll('h1,h2,h3,.btn,.mode-card,button,a,p,li,span').forEach((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const r0 = el.getBoundingClientRect(); if (!r0.width || !r0.height) return;
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const n = w.currentNode; if (n.parentElement !== el) continue;
        const txt = n.nodeValue; const re = /[^\s­-]{4,}/g; let m;
        while ((m = re.exec(txt))) {
          const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
          const rs = [...rg.getClientRects()].filter((r) => r.width > 0);
          const tops = new Set(rs.map((r) => Math.round(r.top / 4)));
          if (tops.size > 1) out.push(m[0] + ' (<' + el.tagName.toLowerCase() + '>)');
        }
      }
    });
    return [...new Set(out)];
  });
}
for (const lang of ['de', 'en', 'tr']) {
  for (const width of [390, 768, 1280, 1900]) {
    test.skip(`Startseite ${lang.toUpperCase()} ${width}px: Sprache, Szenen-Blasen, Wortumbruch, Sonderzeichen (alte Startseite, ersetzt durch Minecraft-Oberflaeche)`, async ({ browser }) => {
      test.setTimeout(90_000);
      const context = await browser.newContext({ viewport: { width, height: width < 800 ? 900 : 800 }, serviceWorkers: 'block', hasTouch: width < 500, isMobile: width < 500 });
      await prep(context, { lang });
      const page = await context.newPage(); const errors = watch(page);
      try {
        await page.goto('/index.html');
        await page.evaluate(() => { window.__bt = []; new MutationObserver(() => { document.querySelectorAll('.mg-bubble, .mg-nametag, .mg-name').forEach((e) => { const t = (e.textContent || '').trim(); if (t && !window.__bt.includes(t)) window.__bt.push(t); }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
        await page.waitForTimeout(13000);                                   // Demo-Szene: 2 Runden mit Blasen (Takt 5,2 s)
        const bubbles = await page.evaluate(() => window.__bt);
        console.log('INDEX-BLASEN ' + lang + ' ' + width + ': ' + JSON.stringify(bubbles));
        const items = await collect(page);
        const bad = lang === 'de' ? [] : judge(lang, items);
        const bb = lang === 'de' ? [] : judge(lang, bubbles.map((t) => ({ k: 'bubble', t })));
        const broken = await brokenWords(page);
        console.log('INDEX-UMBRUCH ' + lang + ' ' + width + ': ' + JSON.stringify(broken));
        if (lang === 'tr') {
          const h = page.locator('h1').first();
          await h.screenshot({ path: 'test-results/index-tr-h1-' + width + '.png' }).catch(() => {});
          const gl = await page.evaluate(() => { const f = getComputedStyle(document.querySelector('h1')).fontFamily; return { f, ok: document.fonts.check('24px ' + f, 'İıŞşĞğ') }; });
          console.log('INDEX-GLYPHEN tr ' + width + ': ' + JSON.stringify(gl));
          await page.screenshot({ path: 'test-results/index-tr-' + width + '.png' });
        }
        expect.soft(bad.map((b) => b.k + ':' + b.t), `index ${lang} ${width}: Sprachreste`).toEqual([]);
        expect.soft(bb.map((b) => b.t), `index ${lang} ${width}: deutsche Blasen/Namensschilder`).toEqual([]);
        expect.soft(broken, `index ${lang} ${width}: Wort mitten im Wort umgebrochen`).toEqual([]);
        expect(real(errors)).toEqual([]);
      } finally { await context.close(); }
    });
  }
}
