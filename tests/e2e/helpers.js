// Gemeinsame Hilfen fuer die E2E-Tests (Fehler sammeln, Tutorial/Sprache vorbelegen, als Gast starten, Fragen beantworten)
const { expect } = require('@playwright/test');

/** Sammelt Konsolenfehler, Seitenfehler und fehlgeschlagene Anfragen (404/5xx) einer Seite. */
function watch(page) {
  const errors = [];
  // Die Anmeldung kann nach 'Als Gast spielen' verspaetet wieder aufgehen (Firebase-Rueckmeldung, siehe E2E-FUNDE F2): automatisch als Gast schliessen
  if (page.addLocatorHandler) page.addLocatorHandler(page.locator('#auth-modal:not(.hidden) #btn-guest-play'), async (l) => { await l.click({ noWaitAfter: true }).catch(() => {}); }, { times: 20 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('crash', () => errors.push('pageerror: BROWSER-ABSTURZ (crash) auf ' + page.url()));
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e.message).slice(0, 200)));
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon|\/api\/(admin|csp)/.test(r.url())) errors.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
  page.on('requestfailed', (r) => { if (!/favicon|.mp4|.webm|spotify|gstatic|googleapis|google|firebase|youtube/.test(r.url())) errors.push('requestfailed ' + r.url().slice(0, 120) + ' ' + ((r.failure() || {}).errorText || '')); });
  return errors;
}
/** Bekannte, harmlose Fehler ausfiltern (externe Dienste sind in Tests nicht erreichbar/erwuenscht). */
const harmless = (e) => /firebase|gstatic|googleapis|spotify|accounts\.google|apis\.google|ERR_BLOCKED|favicon|ERR_ABORTED|ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED/i.test(e);
const real = (errors) => errors.filter((e) => !harmless(e));

/** Vor dem Laden: Tutorial als erledigt, Sprache setzen, optional weitere localStorage-Werte. */
async function prep(context, { lang = 'de', extra = {}, keepMore = false, tutorial = false, devMenu = true } = {}) {
  await context.addInitScript(([l, ex]) => {
    try { if (ex.__dev) localStorage.setItem('mg_dev_menu', '1'); localStorage.setItem('mg_tutorial_done', '1'); if (!localStorage.getItem('mg_consent')) localStorage.setItem('mg_consent', 'necessary'); if (!ex.__tutorial) { localStorage.setItem('mg_tut_done', '1'); } if (!localStorage.getItem('mg_lang')) localStorage.setItem('mg_lang', l); Object.keys(ex).filter((k) => !/^__/.test(k)).forEach((k) => localStorage.setItem(k, ex[k])); } catch (e) { /* egal */ }
    // Runde 51: Ranked/Daily/Hoeher-Tiefer/Challenge/Wahr-Mythos/Hardcore liegen im zugeklappten <details id=mode-more>: fuer Tests automatisch aufklappen
    if (!ex.__keepMore) { const open = () => { const d = document.getElementById('mode-more'); if (d && !d.open) d.open = true; }; new MutationObserver(open).observe(document, { childList: true, subtree: true }); document.addEventListener('DOMContentLoaded', open); }
  }, [lang, { ...extra, __keepMore: keepMore, __tutorial: tutorial, __dev: devMenu }]);
}
/** game.html oeffnen und als Gast ins Menue (auch nach einem Neuladen aufrufbar). */
async function openMenu(page) {
  if (!/game\.html/.test(page.url())) await page.goto('/game.html');
  const guest = page.locator('#btn-guest-play');
  await guest.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {});
  if (await guest.isVisible().catch(() => false)) await guest.click();
  await expect(page.locator('.mode-card').first()).toBeVisible({ timeout: 15000 });
}
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Fragen-Datenbank (Text -> Frage), nur zum Bestimmen der richtigen Antwort. */
async function loadQuestions(request) {
  const qs = await (await request.get('/questions.json')).json();
  const by = new Map(); qs.forEach((q) => { if (!by.has(q.question)) by.set(q.question, q); });
  return by;
}
/** Wartet, bis eine Solo-Frage da ist, und gibt ihren Text zurueck. */
async function soloQuestion(page, prev) {
  await page.waitForFunction((p) => { const t = document.getElementById('question-text'); return t && t.innerText && !/Lade Frage/.test(t.innerText) && t.innerText.trim() !== p; }, prev || '', { timeout: 20000 });
  await page.waitForTimeout(900);
  return (await page.locator('#question-text').innerText()).trim();
}
/** Beantwortet die aktuelle Solo-Frage ueber die echten UI-Elemente. Gibt das Format zurueck (number|entity|choice|tf|craft). */
async function answerSolo(page, q, { wrong = false } = {}) {
  if (!q) throw new Error('Frage nicht in der Datenbank');
  if (q.type === 'number') { await page.fill('#answer-input', wrong ? '123456' : String(q.answer)); await page.locator('#btn-submit-guess').click(); return 'number'; }
  if (q.choices) {
    const opt = wrong ? q.choices.find((c) => c !== q.answer) : q.answer;
    await page.locator('#input-area .choice-btn[data-opt="' + opt.replace(/"/g, '\\"') + '"]').first().click();
    return q.fmt === 'tf' ? 'tf' : 'choice';
  }
  if (q.type === 'entity') {
    await page.fill('#answer-input', wrong ? 'Voellig Falsch' : q.answer);
    const re = new RegExp('^\\s*' + esc(q.answer) + '\\s*$');
    const item = page.locator('.ac-item', { hasText: re }).first();
    if (!wrong && await item.isVisible({ timeout: 1500 }).catch(() => false)) await item.click(); else await page.press('#answer-input', 'Enter');
    return 'entity';
  }
  return 'craft';
}

// ---------- Erweiterte Hilfen (Runde 2): Frage direkt aus dem Spielzustand lesen, Challenge-Links, Bau-Raster ----------
/** Aktuelle Frage als Kopie (die Seite haelt sie in der globalen Variable `question`). */
async function curQ(page) { return page.evaluate(() => (typeof question !== 'undefined' && question) ? JSON.parse(JSON.stringify(question)) : null); }
/** Eindeutiger Schluessel der aktuellen Frage (id + Anzahl gespielter Fragen). */
const qKey = (page) => page.evaluate(() => (typeof question !== 'undefined' && question) ? question.id + ':' + sessTotal : '');
/** Wartet auf eine neue, bedienbare Frage (nicht beendet, Eingabebereich oder Bau-Raster da). Gibt { q, key } zurueck. */
async function waitNewQ(page, prevKey = '', timeout = 25000) {
  await page.waitForFunction((p) => {
    if (typeof question === 'undefined' || !question || typeof finished === 'undefined' || finished) return false;
    if (question.id + ':' + sessTotal === p) return false;
    const t = document.getElementById('question-text'); if (!t || /Lade Frage/.test(t.innerText)) return false;
    return !!(document.querySelector('#input-area > *') || document.querySelector('#craft-host .cb-wrap'));
  }, prevKey, { timeout });
  await page.waitForTimeout(500);
  return { q: await curQ(page), key: await qKey(page) };
}
const modeCard = (page, mode) => page.locator('.mode-card[onclick*="\'' + mode + '\'"]');
/** Challenge-Link oeffnen, als Gast ins Spiel (Challenge startet automatisch). */
async function startChallenge(page, seed) {
  await page.goto('/game.html?c=' + seed);
  const guest = page.locator('#btn-guest-play');
  await Promise.race([guest, page.locator('#ch-bar')].map((l) => l.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {})));   // den Gast-Knopf gibt es nur noch im alten Menue
  if (await guest.isVisible().catch(() => false)) await guest.click();
  await expect(page.locator('#ch-bar')).toBeVisible({ timeout: 25000 });
}
let CATALOG = null;
async function craftCatalog(request) {
  if (!CATALOG) { const arr = await (await request.get('/assets/mc/craft-items.json')).json(); CATALOG = new Map(arr.map((i) => [i.key, i])); }
  return CATALOG;
}
/** Gesuchte Schluessel einer Bau-Loesung (alle Zellen, erste Alternative). */
function solutionCells(q) {
  const s = q.solution || {};
  if (s.grid) { const out = []; s.grid.forEach((row, r) => row.forEach((alt, c) => { if (alt && alt[0]) out.push({ r, c, key: alt[0] }); })); return out; }
  const out = []; (s.items || []).forEach((alt, i) => { if (alt && alt[0]) out.push({ r: Math.floor(i / 3), c: i % 3, key: alt[0] }); }); return out;
}
/** Bau-Raster: Zutat ueber die Suche in die Hand nehmen, dann Zellen anklicken. */
async function buildPlace(page, request, key, cells) {
  const cat = await craftCatalog(request);
  const it = cat.get(key);
  const name = (it && (it.de || it.en)) || key.replace(/_/g, ' ');
  const qEl = page.locator('#cb-q');
  await qEl.fill(name);
  const opt = page.locator('#cb-results .cb-opt[data-k="' + key + '"]').first();
  await expect(opt).toBeVisible({ timeout: 8000 });
  await opt.click();
  for (const c of cells) await page.locator('.cb-slot[data-r="' + c.r + '"][data-c="' + c.c + '"]').click();
}
async function buildSolution(page, request, q) {
  const cells = solutionCells(q); const by = new Map();
  cells.forEach((c) => { if (!by.has(c.key)) by.set(c.key, []); by.get(c.key).push(c); });
  for (const [k, cs] of by) await buildPlace(page, request, k, cs);
}
const isBuild = (page) => page.locator('#craft-host .cb-wrap').isVisible().catch(() => false);
/** Beantwortet die aktuelle Frage (Zahl, Entity, ODER, Wahr/Mythos, Crafting erraten). Bau: siehe buildSolution. Gibt das Format zurueck. */
async function solveQ(page, q, { wrong = false } = {}) {
  if (q.type === 'number') { await page.fill('#answer-input', wrong ? '123456' : String(q.answer)); await page.locator('#btn-submit-guess').click(); return 'number'; }
  if (q.choices) {
    const opt = wrong ? q.choices.find((c) => c !== q.answer) : q.answer;
    await page.locator('#input-area .choice-btn[data-opt="' + opt.replace(/"/g, '\\"') + '"]').first().click();
    return q.fmt === 'tf' ? 'tf' : 'or';
  }
  await page.fill('#answer-input', wrong ? 'Voellig Falsch' : q.answer);
  await page.press('#answer-input', 'Enter');
  return q.type === 'crafting' ? 'craft' : 'entity';
}
const resultShown = (page, t = 15000) => expect(page.locator('#result-panel')).toBeVisible({ timeout: t });
const hintCanShow = (q) => q.type === 'number' || (q.type === 'entity' && !q.choices);
module.exports = { watch, real, prep, openMenu, harmless, esc, loadQuestions, soloQuestion, answerSolo, curQ, qKey, waitNewQ, modeCard, startChallenge, craftCatalog, solutionCells, buildPlace, buildSolution, isBuild, solveQ, resultShown, hintCanShow };

// ---------- Multiplayer-Hilfen ----------
async function mpEnter(page, name) {
  await page.goto('/multiplayer.html');
  await page.waitForTimeout(1500);
  if (await page.locator('#mg-profile-close').isVisible().catch(() => false)) await page.locator('#mg-profile-close').click();
  await page.fill('#input-name', name);
}
/** Zwei Spieler in einem Raum (a = Host "Alice", b = "Bob"). opts: viewport, colorScheme, lang. Rueckgabe { a, b, ea, eb, close }. */
async function mpPair(browser, opts = {}) {
  const o = { serviceWorkers: 'block', locale: 'de-DE' };
  if (opts.viewport) o.viewport = opts.viewport;
  if (opts.colorScheme) o.colorScheme = opts.colorScheme;
  const c1 = await browser.newContext(o), c2 = await browser.newContext(o);
  await prep(c1, { lang: opts.lang || 'de' }); await prep(c2, { lang: opts.lang || 'de' });
  const a = await c1.newPage(), b = await c2.newPage();
  const ea = watch(a), eb = watch(b);
  ea.frames = []; eb.frames = [];
  for (const [pg, arr, n] of [[a, ea.frames, 'a'], [b, eb.frames, 'b']]) pg.on('websocket', (ws) => { ws.on('framereceived', (f) => { const t = String(f.payload).slice(0, 4000); if (/host_changed|"fpv_state|fpv_offer|fpv_denied/.test(t)) arr.push(n + ' ' + t.slice(0, 160)); }); ws.on('close', () => arr.push(n + ' WS-CLOSE')); });
  const rnd = Math.random().toString(36).slice(2, 6), aName = opts.aName || 'Al' + rnd, bName = opts.bName || 'Bo' + rnd;   // eindeutig, damit Raeume frueherer Tests nicht stoeren
  await mpEnter(a, aName);
  await a.locator('button[onclick="createRoom()"]').click();
  await mpEnter(b, bName);
  await b.locator('#tabbtn-public').click();
  const row = b.locator('.room-row').filter({ hasText: aName });
  await expect(row).toBeVisible({ timeout: 15000 });
  await row.click();
  await expect(a.locator('#btn-ready')).toBeVisible({ timeout: 15000 });
  await expect(b.locator('#btn-ready')).toBeVisible({ timeout: 15000 });
  await mpOpenHostFold(a);
  return { a, b, ea, eb, close: async () => { await c1.close().catch(() => {}); await c2.close().catch(() => {}); } };
}
/** Neue Lobby (Runde 50/51): Host-Einstellungen liegen in einem eingeklappten <details id="mp-host-fold">; fuer Tests aufklappen. */
async function mpOpenHostFold(p) { await p.evaluate(() => { const d = document.getElementById("mp-host-fold"); if (d) d.open = true; }).catch(() => {}); }
module.exports.mpOpenHostFold = mpOpenHostFold;
/** Beide bereit, bis die Glocke beim Spieler `a` erscheint. */
async function mpStartRound(a, b) {
  await a.locator('#btn-ready').click(); await b.locator('#btn-ready').click();
  await expect(a.locator('#buzzer-btn')).toBeVisible({ timeout: 45000 });
  await a.waitForTimeout(1000);
}
/** Antwort im Multiplayer abgeben (bewusst falsch: Zahl 7 / "Zombie" / erste Auswahl). */
async function mpAnswerWrong(p) {
  const num = p.locator('#num-input'), ent = p.locator('#entity-input');
  await expect(num.or(ent).or(p.locator('#answer-input-inner .choice-btn').first())).toBeVisible({ timeout: 15000 });
  if (await num.isVisible().catch(() => false)) { await num.fill('7'); await p.locator('.btn-ok').first().click(); }
  else if (await ent.isVisible().catch(() => false)) { await ent.fill('Zombie'); await ent.press('Enter'); }
  else await p.locator('#answer-input-inner .choice-btn').first().click();
}
module.exports.mpEnter = mpEnter; module.exports.mpPair = mpPair; module.exports.mpStartRound = mpStartRound; module.exports.mpAnswerWrong = mpAnswerWrong;
/** Erklaerung (Fun Fact) nach der Antwort: true, wenn der Text sichtbar und nicht leer ist. Nur Protokoll (Annotation), kein Testfehler. */
async function noteExplanation(page, label) {
  const t = ((await page.locator('#funfact-text').innerText().catch(() => '')) || '').trim();
  const ok = t.length > 0 && await page.locator('#funfact-text').isVisible().catch(() => false);
  console.log('ERKLAERUNG ' + label + ': ' + (ok ? 'vorhanden' : 'FEHLT'));
  require('@playwright/test').test.info().annotations.push({ type: 'erklaerung-' + label, description: ok ? 'vorhanden' : 'FEHLT' });
  return ok;
}
module.exports.noteExplanation = noteExplanation;

/** n Spieler in einem Raum. opts: viewport, lang. Rueckgabe { pages:[...], errs:[...], names:[...], close }. Spieler 0 ist Host. */
async function mpGroup(browser, n, opts = {}) {
  const o = { serviceWorkers: 'block', locale: 'de-DE' };
  if (opts.viewport) o.viewport = opts.viewport;
  const rnd = Math.random().toString(36).slice(2, 6);
  const ctxs = [], pages = [], errs = [], names = [];
  for (let i = 0; i < n; i++) {
    const c = await browser.newContext(o); await prep(c, { lang: opts.lang || 'de' }); ctxs.push(c);
    const p = await c.newPage(); pages.push(p); errs.push(watch(p)); names.push('P' + i + rnd);
  }
  const close = async () => { for (const c of ctxs) await c.close().catch(() => {}); };
  try {
    await mpEnter(pages[0], names[0]);
    await pages[0].locator('button[onclick="createRoom()"]').click();
    for (let i = 1; i < n; i++) {
      await mpEnter(pages[i], names[i]);
      await pages[i].locator('#tabbtn-public').click();
      const row = pages[i].locator('.room-row').filter({ hasText: names[0] });
      await expect(row).toBeVisible({ timeout: 15000 });
      await row.click();
    }
    for (const p of pages) await expect(p.locator('#btn-ready')).toBeVisible({ timeout: 15000 });
    await mpOpenHostFold(pages[0]);
  } catch (e) { await close(); throw e; }
  return { pages, errs, names, close };
}
module.exports.mpGroup = mpGroup;
