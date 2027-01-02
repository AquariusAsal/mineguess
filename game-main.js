
// ── Entity list for autocomplete ─────────────────────────────────────────────
const ENTITIES = [
  "Mooshroom","Pilzkuh","Blaze","Lohe","Creeper","Zombie","Skelett","Spinne","Enderman",
  "Slime","Schleimblock","Witch","Hexe","Silverfish","Silberfischchen","Guardian","Wächter",
  "Elder Guardian","Älterer Wächter","Shulker","Hüllenträger","Wither","Witherskelett",
  "Blaze","Ghast","Magma Cube","Magmawürfel","Zombie Piglin","Zombifiziertes Schweinfelin",
  "Piglin","Hoglin","Zoglin","Strider","Lurchstrider","Ravager","Verwüster","Pillager",
  "Evoker","Beschwörer","Vindicator","Bestraferer","Illusioner","Witch","Bat","Fledermaus",
  "Cat","Katze","Chicken","Huhn","Cow","Kuh","Donkey","Esel","Fox","Fuchs",
  "Horse","Pferd","Llama","Lama","Mule","Maulesel","Ocelot","Ozelot","Panda","Parrot",
  "Papagei","Pig","Schwein","Polar Bear","Eisbär","Rabbit","Kaninchen","Sheep","Schaf",
  "Squid","Tintenfisch","Glow Squid","Leuchtender Tintenfisch","Turtle","Schildkröte",
  "Wolf","Bee","Biene","Dolphin","Delfin","Drowned","Ertrunkener","Phantom","Ender-Drache",
  "Endermite","Iron Golem","Eisengolem","Snow Golem","Schneegolem","Villager","Dorfbewohner",
  "Wandering Trader","Wandernder Händler","Warden","Froschlicht","Frog","Frosch","Allay",
  "Vex","Axolotl","Glow Squid",
  // Items & Blocks
  "Obsidian","Diamant","Netherit","Netherite","Goldener Apfel","Golden Apple",
  "Unsichtbarkeitstrank","Trank der Unsichtbarkeit","Schleimblock","Slime Block",
  "Glowstone","Leuchtstein","Prismarin","Prismarinblock","Seegurke","Sea Lantern",
  "Schuldkisten","Schulkiste","Totem der Unsterblichkeit","Elytra","Trident","Dreizack",
  "Fishing Rod","Angelrute","Bow","Bogen","Crossbow","Armbrust"
];

// ── Minecraft Wiki icon helper ─────────────────────────────────────────────────
// Known mob names (prefer sprite sheet images over Invicon)

function getMinecraftIcon(name) {
  const en = (typeof getEnglishName === 'function') ? getEnglishName(name.trim()) : '';
  const p = MGIcon.forLabel(name.trim(), en);
  return MGIcon.base + p + '.png';
}

// Lokale Texturen (assets/mc), keine externen Requests. Ohne passende Textur bleibt das Bild ausgeblendet.
function setIconWithFallback(imgEl, name) {
  imgEl.loading = 'lazy';
  try { imgEl.setAttribute('data-iso-label', String(name).trim()); } catch (e) {}
  imgEl.src = getMinecraftIcon(name);
  imgEl.onerror = function () { this.onerror = null; this.src = MGIcon.base + 'item/barrier.png'; };
}

// ── Config ───────────────────────────────────────────────────────────────────
let MAX_ATTEMPTS = 3;   // 3 Versuche pro Frage (Runde 7)
const TIMER_SECONDS_NUMBER = 15;  // 15 s pro Versuch
const TIMER_SECONDS_ENTITY = 15;
let   TIMER_SECONDS        = 40; // set dynamically per question type
const CIRCUMFERENCE = 2 * Math.PI * 24; // r=24 → ~150.8

// ── State ────────────────────────────────────────────────────────────────────
let allQuestions = [];
// Vom Admin gesperrte Fragen (nur IDs). Nicht erreichbar = nichts gesperrt.
let blockedIds = new Set();
const isBlocked = q => !!q && blockedIds.has(q.id);
function loadBlocked() {
  const load = fetch('api/blocked-questions').then(r => r.ok ? r.json() : null)
    .then(j => { if (j && Array.isArray(j.ids)) blockedIds = new Set(j.ids); }).catch(() => {});
  return Promise.race([load, new Promise(r => setTimeout(r, 2500))]);
}
let questionOrder = [];
let currentIndex = 0;
let question = null;
let attempts = 0;
let finished = false;
let timerInterval = null;
let timerLeft = TIMER_SECONDS;
let nextTimeout = null;

// Session score
let sessCorrect = 0;
let sessTotal   = 0;

// ── Storage helpers ──────────────────────────────────────────────────────────
function getStats() {
  return JSON.parse(localStorage.getItem('mg_stats') || '{"streak":0,"best":0,"played":0}');
}
function saveStats(s) {
  localStorage.setItem('mg_stats', JSON.stringify(s));
}
function getTodayState() {
  return JSON.parse(localStorage.getItem('mg_today_' + todayKey) || 'null');
}
function saveTodayState(state) {
  localStorage.setItem('mg_today_' + todayKey, JSON.stringify(state));
}

// ── Date helpers ─────────────────────────────────────────────────────────────
function getDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
}



function getYesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
}


// ── Countdown to next question ───────────────────────────────────────────────

function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ── UI helpers ───────────────────────────────────────────────────────────────
function showToast(msg, duration = 2500) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), duration);
}

function updateAttemptLabel() {
  // Anzeige "Versuch n/3" (Logik und Limit kommen aus MAX_ATTEMPTS/attempts)
  let l = document.getElementById('attempt-label');
  const bar = document.getElementById('attempts-bar');
  if (!l && bar) { l = document.createElement('span'); l.id = 'attempt-label'; l.className = 'attempt-label'; l.setAttribute('role', 'status'); bar.parentNode.insertBefore(l, bar.nextSibling); }
  if (!l) return;
  const used = (typeof attempts === 'number') ? attempts : 0;
  l.textContent = 'Versuch ' + (typeof finished !== "undefined" && finished ? Math.max(1, Math.min(used, MAX_ATTEMPTS)) : Math.min(used + 1, MAX_ATTEMPTS)) + '/' + MAX_ATTEMPTS;
}
function renderAttemptBar() {
  const bar = document.getElementById('attempts-bar');
  bar.innerHTML = '';
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const dot = document.createElement('div');
    dot.className = 'attempt-dot';
    dot.id = `dot-${i}`;
    bar.appendChild(dot);
  }
  updateAttemptLabel();
}

function markDot(index, type) {
  const dot = document.getElementById(`dot-${index}`);
  if (dot) dot.classList.add(type);
  setTimeout(updateAttemptLabel, 0);
}

function updateStatsDisplay() {
  const s = getStats();
  document.getElementById('streak-val').textContent = s.streak;
  document.getElementById('best-val').textContent   = s.best;
  document.getElementById('played-val').textContent = s.played;
}

// ── Feedback logic ───────────────────────────────────────────────────────────
// Antwortsprachen: DE und TR akzeptieren auch englische Namen, EN nur englische (Auswahlfragen und Zahlen unveraendert)
function checkByLang(q, userAnswer) {
  const lang = (window.MGQ && MGQ.lang) || 'de';
  if (q.type === 'number' || Array.isArray(q.choices)) return MGAnswer.check(q, userAnswer);
  if (lang === 'en' && q.en && q.en.answer) return MGAnswer.check({ type: q.type, answer: q.en.answer, acceptedAnswers: q.en.acceptedAnswers }, userAnswer);
  // TR: nur tuerkische und englische Namen
  const r = (lang === 'tr' && q.tr && q.tr.answer) ? MGAnswer.check({ type: q.type, answer: q.tr.answer, tr: q.tr }, userAnswer) : MGAnswer.check(q, userAnswer);
  const de = (!r.correct && lang !== 'en' && window.MGAc) ? MGAc.native(userAnswer) : null;
  if (de) { const r2 = MGAnswer.check(q, de); if (r2.correct) return r2; }
  return r;
}
function getFeedback(q, userAnswer) {
  const r = checkByLang(q, userAnswer);
  if (!r.valid) {
    return { correct: false, invalid: true, arrow: MGIcon.html('px.ask', 16), cls: 'fb-wrong',
             text: q.type === 'number' ? 'Bitte eine Zahl eingeben' : 'Bitte eine Antwort eingeben' };
  }
  if (r.correct) return { correct: true, text: 'Richtig!', arrow: MGIcon.html('px.check', 16), cls: 'fb-correct' };

  if (q.type === 'number') {
    const higher = r.dir === 'high';
    if (r.close) {
      return {
        correct: false,
        text: higher ? 'Zu hoch – aber nah dran!' : 'Zu niedrig – aber nah dran!',
        arrow: MGIcon.html(higher ? 'px.down' : 'px.up', 16),
        cls: 'fb-close'
      };
    }
    return {
      correct: false,
      text: higher ? 'Zu hoch' : 'Zu niedrig',
      arrow: MGIcon.html(higher ? 'px.down' : 'px.up', 16),
      cls: higher ? 'fb-high' : 'fb-low'
    };
  }
  return { correct: false, text: 'Falsch – versuch nochmal!', arrow: MGIcon.html('px.cross', 16), cls: 'fb-wrong' };
}

// ── Add guess row ─────────────────────────────────────────────────────────────
function addGuessRow(value, unit, fb) {
  // Anzeige in der Sprache der Seite (der gepruefte Wert bleibt deutsch)
  if (value !== 'Raster' && !unit && window.MGQ && MGQ.loc) value = MGQ.loc(value);
  try { (window.__roundGuesses = window.__roundGuesses || []).push(String(unit ? value + ' ' + unit : value) + (value === 'Raster' && fb && fb.text ? ' (' + fb.text + ')' : '')); } catch (e) {}
  const list = document.getElementById('guesses-list');
  const row = document.createElement('div');
  const clsMap = {'fb-correct':'correct','fb-wrong':'wrong','fb-close':'close','fb-high':'wrong','fb-low':'wrong'};
  row.className = 'guess-item ' + (clsMap[fb.cls] || 'wrong');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label = esc(unit ? `${value} ${unit}` : value);
  row.innerHTML = `<span style="font-size:1rem">${fb.arrow}</span><span style="flex:1;font-weight:500">${label}</span><span style="font-size:0.8rem;opacity:0.8">${fb.correct ? "" : fb.text}</span>`;   // "Richtig!" steht schon im Ergebnis-Titel (nicht doppelt)
  list.appendChild(row);
}

// ── Show result panel ─────────────────────────────────────────────────────────
let chState = null, _buildSrvDiff = null, _buildSubmit = false, _srvHint = null;
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
// Barrierefreiheit (nur Solo): "Mehr Zeit" (+50 % / +100 %), nie in Ranked, Herausforderung/Duell oder Multiplayer
function moreTimeFactor() {
  if (typeof gameMode !== 'undefined' && (gameMode === 'competition' || gameMode === 'challenge')) return 1;
  const v = lsGet('mg_more_time'); return v === '100' ? 2 : (v === '50' ? 1.5 : 1);
}
function numHelpAllowed() { return lsGet('mg_num_help') === '1' && typeof gameMode !== 'undefined' && gameMode !== 'competition' && gameMode !== 'challenge'; }
function niceNum(x) { if (!(x > 0)) return 0; const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; }
// Wertebereich-Hilfe: grobe Bereiche statt Loesung; der gesuchte Wert liegt in einem davon (Lage zufaellig verschoben)
function addNumHelp(area, inp) {
  if (!numHelpAllowed() || !question || !(Number(question.answer) > 0)) return;
  const a = Number(question.answer), f = 0.55 + Math.random() * 1.4, base = niceNum(a) * f;
  const edges = [0, niceNum(base * 0.3), niceNum(base * 0.7), niceNum(base * 1.5), niceNum(base * 3.5)].filter((v, i, arr) => i === 0 || v > arr[i - 1]);
  const lab = (v) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  const chips = edges.map((lo, i) => { const hi = edges[i + 1]; return { text: hi == null ? 'über ' + lab(lo) : (i === 0 ? 'bis ' + lab(hi) : lab(lo) + ' bis ' + lab(hi)), mid: hi == null ? lo * 1.5 : (i === 0 ? hi / 2 : Math.sqrt(lo * hi)) }; });
  const box = document.createElement('div'); box.className = 'num-help'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Wertebereich-Hilfe');
  box.innerHTML = '<span class="num-help-l">Wertebereich (kostet 50 Pkt.):</span>' + chips.map((c, i) => '<button type="button" class="chip" data-i="' + i + '">' + c.text + '</button>').join('');
  let used = false;
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]'); if (!b || finished) return;
    if (!used) { used = true; addPoints(-50); showToast('Wertebereich-Hilfe: -50 Pkt.', 1800); }
    const mid = chips[+b.dataset.i].mid; inp.value = mid >= 100 ? Math.round(mid) : (Math.round(mid * 10) / 10); inp.focus();
  });
  area.appendChild(box);
}
let _buildActive = false, _buildFb = null, hcState = null, hcVariant = 'guess', hcLast = null;
function matrixModeName() { return gameMode === 'competition' ? 'ranked' : (gameMode === 'endless' && typeof soloSelectedCats !== 'undefined' && soloSelectedCats.size > 0 ? 'categories' : (gameMode === 'practice' ? 'endless' : gameMode)); }
function decideBuild(pm) {
  if (gameMode === 'hardcore') return hcVariant === 'build';
  if (gameMode === 'competition') return !!(question && question.mode === 'build');   // Ranked: nur wenn der Server eine Bau-Aufgabe liefert
  if (gameMode === 'blitz') return false;                                              // Blitz baut nie
  if (gameMode === 'practice') return practiceBuild.has(Number(question.id));          // Uebung: so wie beim Fehler gestellt
  try { return window.MGModes ? MGModes.craftVariant(question, matrixModeName(), pm, Math.random) === 'build' : false; } catch (e) { return false; }
}
async function submitBuild(grid) {
  if (finished || _srvBusy || !window._build) return;
  if (rankedSrv && rankedSrv.active && gameMode === 'competition') {
    const ctl0 = window._build; _buildSrvDiff = null; _buildFb = null; _buildSubmit = true;
    await submitGuess();
    _buildSubmit = false;
    if (!finished && ctl0 && _buildSrvDiff) ctl0.setMarks({ ok: false, correct: _buildSrvDiff.correct, total: _buildSrvDiff.total, cells: _buildSrvDiff.cells });
    return;
  }
  const d = CraftCheck.diff(question, grid);
  _buildFb = d.ok ? { correct: true, text: 'Richtig!', arrow: MGIcon.html('px.check', 16), cls: 'fb-correct' }
    : { correct: false, text: d.correct + ' von ' + d.total + ' Slots richtig', arrow: MGIcon.html('px.cross', 16), cls: 'fb-wrong' };
  const ctl = window._build;
  await submitGuess();
  if (!finished && ctl) { ctl.setMarks(d); }
}
function showResult(won, ptsThisQuestion, speedBonus) {
  sessTotal++;
  try {
    const _c = (window.MGReportContext && MGReportContext()) || {};
    const _ans = question.type === 'number' ? (question.answer + (MGQ.unit(question) ? ' ' + MGQ.unit(question) : '')) : String(MGQ.ans(question));
    MGRounds.add({ n: sessTotal, id: Number(question.id) || 0, q: MGQ.q(question), format: _c.format || '', mode: _c.mode || 'other', answer: _ans, guesses: (window.__roundGuesses || []).slice(), correct: !!won,
      pts: Math.round(ptsThisQuestion || 0), mmr: (gameMode === 'competition' && window.lastRanked && typeof lastRanked.delta === 'number') ? lastRanked.delta : undefined });
  } catch (e) {}
  if (won) sessCorrect++;
  if (won && gameMode !== 'practice' && window.MGAdv) MGAdv.rare(question);   // erst nach der (bei Ranked serverseitigen) Auswertung
  document.getElementById('sess-correct').textContent = sessCorrect;
  document.getElementById('sess-total').textContent   = sessTotal;
  document.getElementById('sess-num').textContent     = '#' + (sessTotal + 1);

  const panel = document.getElementById('result-panel');
  const title = document.getElementById('result-title');
  title.textContent = won ? 'Richtig!' : 'Falsch!';
  title.className   = won ? 'result-title correct-title' : 'result-title wrong-title';
  panel.classList.add('show');
  if (gameMode !== 'blitz') setTimeout(() => {   /* K1: Fokus nach dem Absenden auf Weiter bzw. Teilen statt auf body */
    try { const _nb = document.getElementById('btn-continue-now'), _na = document.getElementById('next-actions'); const _t = (_nb && _na && !_na.hidden) ? _nb : document.getElementById('btn-share'); if (_t && !document.querySelector('#hc-end, #ch-end, #pr-end, #comp-end:not(.hidden)')) _t.focus({ preventScroll: true }); } catch (e) {}
  }, 200);
  setTimeout(() => { try { panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }, 120);

  // Points display
  const ptsEl = document.getElementById('pts-earned');
  const pts = ptsThisQuestion || 0;
  if (won) {
    const boostLabel = '';
    const _spd = (speedBonus && speedBonus > 0 && gameMode === 'competition') ? ' <span style="font-size:.75rem;color:var(--yellow)">+' + speedBonus + ' Speed</span>' : '';
    ptsEl.innerHTML = '+' + numFmt(Math.max(0, pts)) + ' Pkt.' + boostLabel + _spd;
    { const _pw = document.createElement('span'); _pw.className = 'pts-why'; _pw.textContent = ' ' + ((window.MGI18n && MGI18n.t) ? MGI18n.t(gameMode === 'competition' ? '(Basis + Tempo + Serie)' : '(nach Schwierigkeit und Versuchen)') : ''); ptsEl.appendChild(_pw); }
    ptsEl.className = 'pts-earned';ptsEl.style.color='var(--green)';
  } else {
    ptsEl.textContent = pts + ' Pkt. diese Frage';
    ptsEl.className = 'pts-earned';ptsEl.style.color=pts < 0 ? 'var(--red)' : 'var(--muted)';
  }

  let answerStr;
  if (question.type === 'number') {
    answerStr = `${question.answer}${MGQ.unit(question) ? ' ' + MGQ.unit(question) : ''}`;
  } else {
    const enName = MGQ.en ? null : getEnglishName(question.answer);
    answerStr = MGQ.ans(question) + (enName ? ` <span style="opacity:.65;font-size:.88em">(${enName})</span>` : '');
  }

  // Show answer icon in result for entity/block questions
  let resultIconHtml = '';
  if (question.type === 'entity' || question.type === 'crafting') {
    const img = new Image();
    img.width = 28; img.height = 28;
    img.style.cssText = 'image-rendering:pixelated;vertical-align:middle;margin-right:6px;border-radius:4px';
    setIconWithFallback(img, question.answer);
    const iconWrap = document.createElement('span');
    iconWrap.appendChild(img);
    // We use a placeholder span and replace later
    resultIconHtml = `<span id="_res_icon"></span>`;
    setTimeout(() => {
      const slot = document.getElementById('_res_icon');
      if (slot) slot.replaceWith(img);
    }, 0);
  }

  const raEl = document.getElementById('result-answer');
  raEl.innerHTML = (won ? 'Antwort: ' : 'Richtige Antwort: ') + resultIconHtml + '<strong>' + (question.type === 'number' ? answerStr : MGQ.ans(question)) + (question.type !== 'number' && !MGQ.en && getEnglishName(question.answer) ? ' <span style="opacity:.65;font-size:.88em">(' + getEnglishName(question.answer) + ')</span>' : '') + '</strong>';

  try {
    const nh = document.getElementById('numline-host');
    if (nh && window.MGNumLine) {
      if (question.type === 'number') MGNumLine.render(nh, { solution: question.answer, unit: MGQ.unit(question), guesses: (window.__roundGuesses || []).map(function (g, i) { return { label: String(i + 1), value: g, mine: true }; }), best: true });
      else { nh.textContent = ''; nh.hidden = true; }
    }
  } catch (e) {}
  if (window._build) window._build.finish(won, question);
  else if (window.MGCraft && question && question.type === 'crafting') { MGCraft.reveal(document.getElementById('craft-host'), question); if (window.MGHand) MGHand.reveal(document.querySelector('#craft-host .craft-slot.out')); }
  document.getElementById('funfact-text').textContent = MGQ.ff(question) || '';
  if (window.MGShare) MGShare.knew(raEl, question.id);
  { const fb = document.getElementById('funfact-text').closest('.funfact-box'); if (fb) fb.style.display = (MGQ.ff(question) && String(MGQ.ff(question)).trim()) ? '' : 'none'; }
  document.getElementById('input-area').style.visibility = 'hidden'; // Höhe behalten, kein Layout-Sprung
  document.getElementById('hint-btn').disabled = true;

  // Competition mode: check if done
  if (gameMode === 'blitz') {
    // In blitz mode, auto-advance after 1.2 seconds
    if (blitzIv) {
      nextTimeout = setTimeout(() => {
        document.getElementById('result-panel').classList.remove('show');
        questionPoints = 0; questionHints = 0;
        loadNextQuestion();
      }, 1200);
    }
    return;
  }
  if (gameMode === 'daily') {
    { /* B5: Weiter-Knopf auch im Daily, per Tastatur erreichbar */
      const na = document.getElementById('next-actions'), nb = document.getElementById('btn-continue-now'), pb = document.getElementById('btn-pause-next');
      if (na && nb) { na.hidden = false; if (pb) pb.hidden = true; nb.onclick = () => { clearTimeout(nextTimeout); document.getElementById('result-panel').classList.remove('show'); questionPoints = 0; questionHints = 0; loadNextQuestion(); }; }
    }
    nextTimeout = setTimeout(() => {
      document.getElementById('result-panel').classList.remove('show');
      questionPoints = 0; questionHints = 0;
      loadNextQuestion();
    }, 2000);
    if (dailyIndex >= DAILY_TOTAL && won) setTimeout(showDailyEnd, 2200);
    return;
  }
  if (gameMode === 'competition') {
    if (compIndex >= COMP_TOTAL) {
      rankedSaveCloud(true);
      setTimeout(() => showCompEnd(compScore, compCorrect, COMP_TOTAL), 3500);
      document.getElementById('next-countdown').textContent = 'Ranked-Lauf abgeschlossen!';
      return;
    }
  }

  if (gameMode === 'practice' && currentIndex >= questionOrder.length) { document.getElementById('next-countdown').textContent = ''; nextTimeout = setTimeout(showPracticeEnd, 2400); return; }
  if (gameMode === 'challenge' && chState) {
    chState.results.push({ correct: !!won, attempts: attempts, ms: Date.now() - (chState.qStart || Date.now()) });
    if (chState.i >= chState.qs.length) { document.getElementById('next-countdown').textContent = 'Herausforderung geschafft!'; setTimeout(showChallengeEnd, 2400); return; }
  }
  if (gameMode === 'hardcore') {
    MGModes.hardcore.record(hcState, question, won, hcVariant);
    updateHcBar();
    if (!won) { document.getElementById('next-countdown').textContent = ''; setTimeout(showHardcoreEnd, 2200); return; }
  }
  // Auto-advance
  let secs = 8;   // genug Zeit zum Lesen; "Weiter" geht sofort, "Pause" haelt an
  const cd = document.getElementById('next-countdown');
  const na = document.getElementById('next-actions'), nb = document.getElementById('btn-continue-now'), pb = document.getElementById('btn-pause-next');
  if (na) { na.hidden = false; pb.hidden = false; pb.textContent = (window.MGI18n && MGI18n.t) ? MGI18n.t('Pause') : 'Pause'; nb.onclick = () => { clearInterval(nextIv); cd.innerHTML = ''; loadNextQuestion(); }; pb.onclick = () => { clearInterval(nextIv); cd.textContent = ''; pb.hidden = true; }; }
  cd.innerHTML = `Nächste Frage in <strong>${secs}</strong>…`;
  clearTimeout(nextTimeout);
  clearInterval(nextIv);
  const cdInterval = nextIv = setInterval(() => {
    secs--;
    if (secs <= 0) { clearInterval(cdInterval); cd.innerHTML = ''; loadNextQuestion(); }
    else cd.innerHTML = `Nächste Frage in <strong>${secs}</strong>…`;
  }, 1000);
}

// ── Uebungsrunde (nur die Fehler der Runde, ohne Wertung) und Rundenende ──────
let practiceBuild = new Set(), nextIv = null;
function practiceList() { return window.MGRounds ? MGAfter.mistakes(MGRounds.wrong(), allQuestions) : []; }
function syncPracticeBtns() { const n = practiceList().length; document.querySelectorAll('.mg-practice-btn').forEach(b => { b.hidden = !n; }); }
function closeEndScreens() {
  clearTimeout(nextTimeout); clearInterval(nextIv); clearInterval(timerInterval);
  finished = true;
  document.getElementById('comp-end').classList.add('hidden');
  ['blitz-end', 'daily-end'].forEach(id => document.getElementById(id).classList.remove('show'));
  ['hc-end', 'ch-end', 'pr-end'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); });
  document.getElementById('result-panel').classList.remove('show');
  document.getElementById('next-countdown').textContent = '';
}
function startPractice() {
  const list = practiceList();
  if (!list.length) return;
  closeEndScreens();
  questionOrder = list.map(x => x.index); currentIndex = 0;
  practiceBuild = new Set(list.filter(x => x.build).map(x => x.id));
  actualStartMode('practice');
}
function keepPlaying() { closeEndScreens(); playNow(); }
// Nur dort in der Rundenuebersicht anbieten, wo es keinen eigenen Endbildschirm gibt
window.MGPractice = { inDialog: () => ['endless', 'crafting', 'tf'].includes(gameMode) && practiceList().length > 0, start: () => startPractice() };
function showPracticeEnd() {
  if (gameMode !== 'practice' || document.getElementById('pr-end')) return;
  const total = MGRounds.count(), right = total - MGRounds.wrong().length;
  const d = document.createElement('div'); d.id = 'pr-end'; d.className = 'hc-end'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'pr-end-t');
  d.innerHTML = '<div class="hc-end-card"><h2 id="pr-end-t">Übungsrunde beendet</h2><div class="hc-end-n">' + right + '/' + total + '</div><p>richtig, ohne Wertung</p>' +
    '<div class="hc-end-btns"><button type="button" class="btn btn-primary" id="pr-play">Weiter spielen</button><button type="button" class="btn mg-practice-btn" id="pr-again">Nur meine Fehler nochmal</button><button type="button" class="btn" id="pr-rounds">Rundenübersicht</button><button type="button" class="btn btn-ghost" id="pr-menu">Zum Menü</button></div></div>';
  document.body.appendChild(d);
  document.getElementById('pr-play').addEventListener('click', keepPlaying);
  document.getElementById('pr-again').addEventListener('click', startPractice);
  document.getElementById('pr-rounds').addEventListener('click', () => MGRounds.open());
  document.getElementById('pr-menu').addEventListener('click', toMenu);
  syncPracticeBtns();
  document.getElementById('pr-play').focus();
}

// ── Share result ──────────────────────────────────────────────────────────────

// ── Timer ─────────────────────────────────────────────────────────────────────
function startTimer() {
  if (finished) return;
  clearInterval(timerInterval);
  TIMER_SECONDS = Math.round(moreTimeFactor() * (_buildActive ? ((window.MGModes && MGModes.BUILD && MGModes.BUILD.seconds) || 75) : (question?.type === 'entity' ? TIMER_SECONDS_ENTITY : TIMER_SECONDS_NUMBER)));
  timerLeft = TIMER_SECONDS;

  const wrap = document.getElementById('timer-wrap');
  const ring = document.getElementById('timer-ring');
  const arc  = document.getElementById('timer-arc');
  const num  = document.getElementById('timer-num');

  wrap.style.display = 'flex';
  num.textContent = timerLeft;
  arc.style.strokeDashoffset = '0';
  ring.className = 'timer-ring';

  timerInterval = setInterval(async () => {
    timerLeft--;
    num.textContent = timerLeft;

    const progress = timerLeft / TIMER_SECONDS;
    arc.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);

    ring.className = 'timer-ring' +
      (timerLeft <= 3 ? ' danger' : timerLeft <= 5 ? ' warn' : '');

    if (timerLeft <= 0) {
      clearInterval(timerInterval);
      if (!finished) {
        if (rankedSrv && rankedSrv.active && gameMode === 'competition') {
          _srvBusy = true;
          const tr = await rankedSrvAnswer(null, true);
          _srvBusy = false;
          if (!tr) { showToast('Verbindung zum Ranked-Server verloren. Lauf wird beendet.', 3000); setTimeout(() => location.reload(), 2500); return; }
        }
        // Time's up – count as wrong guess
        addGuessRow('–', '', { arrow: MGIcon.html('ui.clock', 16), text: 'Zeit abgelaufen!', cls: 'fb-wrong', correct: false });
        markDot(attempts, 'used');
        attempts++;

        const state = getTodayState() || { guesses: [], done: false, won: false };
        state.guesses.push({ val: 'Zeit', fb: { arrow: MGIcon.html('ui.clock', 16), text: 'Zeit abgelaufen!', cls: 'fb-wrong', correct: false } });

        if (attempts >= MAX_ATTEMPTS || srvDone()) {
          markDot(attempts - 1, 'failed');
          finished = true;
          state.done = true; state.won = false;
          if (gameMode !== 'practice') saveTodayState(state);
          if (gameMode === 'competition') { stopCompSpeedTimer(); compStreak = 0; updateStreakBadge(); }
          if (!isGuest && gameMode !== 'practice') { const stats = getStats(); stats.played++; stats.streak = 0; saveStats(stats); saveCloudStats(); updateStatsDisplay(); }
          recordCatStat(question ? question.category : null, false);
          playSound('wrong');
          if (gameMode === 'competition') await rankedAnswered(false);
    showResult(false, questionPoints);
    rankedNote();
        } else {
          if (gameMode !== 'practice') saveTodayState(state);
          if (innerWidth > 700) showToast('Nächster Versuch…');   // am Handy verdeckte die Meldung Herzen und Uhr; die Zeile "Zeit abgelaufen" sagt dasselbe
          startTimer(); // restart for next attempt
        }
      }
    }
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  document.getElementById('timer-wrap').style.display = 'none';
}

// ── Build input area ──────────────────────────────────────────────────────────
function buildInput() {
  const area = document.getElementById('input-area');
  area.innerHTML = '';
  // Crafting-Raetsel: Werkbank-Raster ueber der Eingabe (Antwort wie bei Entity-Fragen per Dropdown)
  if (window._build) { try { window._build.destroy(); } catch (e) {} window._build = null; }
  _buildActive = false;
  if (question && question.type === 'crafting' && ((question.buildable && question.solution) || question.mode === 'build') && window.MGCraftBuild && window.CraftCheck) {
    const pm = craftModePref();
    if (question.__bm === undefined) question.__bm = decideBuild(pm);
    _buildActive = !!question.__bm;
  }
  if (_buildActive) {
    const ch = document.getElementById('craft-host');
    document.getElementById('question-text').textContent = 'Baue dieses Rezept: ' + MGQ.ans(question);
    window._build = MGCraftBuild.mount(ch, question, { onCheck: submitBuild, onHint: () => useHint() });
    if (window.MGHand) MGHand.show(ch.querySelector('.craft-panel'));
    // Raster (und Ergebnis) vollstaendig ins Bild holen, falls es unter dem Falz liegt
    setTimeout(() => { const p = ch.querySelector('.craft-panel'); if (!p) return; const r = p.getBoundingClientRect(); if (r.bottom > innerHeight - 12 || r.top < 8) p.scrollIntoView({ block: 'center', behavior: 'auto' }); }, 60);
    return;
  }
  if (window.MGCraft) { const ch = document.getElementById('craft-host'); if (question && question.type === 'crafting') MGCraft.render(ch, question); else MGCraft.clear(ch); }
  if (window.MGHand) { if (question && question.type === 'crafting') { MGHand.show(document.querySelector('#craft-host .craft-panel')); MGHand.hold(null); } else MGHand.hide(); }

  { // Kurzzeile je Fragetyp: sagt vorher, wie geantwortet wird
    const T_ = (s) => (window.MGI18n && MGI18n.t) ? MGI18n.t(s) : s;
    const hintTxt = (Array.isArray(question.choices) && question.choices.length === 2) ? (question.fmt === 'tf' ? 'Wahr oder Mythos?' : 'Wähle eine der zwei Antworten') : question.type === 'number' ? 'Gib eine Zahl ein' : 'Nenne den Namen';
    const th = document.createElement('div'); th.className = 'type-hint'; th.textContent = T_(hintTxt); area.appendChild(th);
  }
  if (Array.isArray(question.choices) && question.choices.length === 2 && window.MGIcon && MGIcon.choiceButtons) {
    // ODER-Frage: nur diese zwei Buttons (zufaellige Reihenfolge je Frage), Versuche/Timer/Ranked unveraendert
    const hid = document.createElement('input');
    hid.type = 'hidden'; hid.id = 'answer-input';
    area.appendChild(hid);
    const host = document.createElement('div');
    area.appendChild(host);
    const names = question.choices.slice(0, 2);
    if (question.fmt !== 'tf' && Math.random() < 0.5) names.reverse();
    const btns = MGIcon.choiceButtons(host, names, (n, b) => {
      hid.value = n;
      submitGuess();
      if (!finished) { b.disabled = true; b.classList.add('tried'); }   // falsche Wahl: nur die andere Option bleibt waehlbar
      else if (btns && btns.lock) btns.lock((window.MGI18n && MGI18n.t) ? MGI18n.t('Antwort abgegeben: ' + n) : 'Antwort abgegeben: ' + n);
    }, { tf: question.fmt === 'tf', label: (n) => MGQ.opt(question, n) });
    area.onkeydown = null;   // Tasten (W/M, 1/2) belegt MGIcon.choiceButtons
  } else if (question.type === 'number') {
    const inp = document.createElement('input');
    inp.type        = 'number';
    inp.step        = 'any';
    inp.inputMode   = 'decimal';
    inp.id          = 'answer-input';
    inp.className   = 'answer-input number-input';
    inp.placeholder = 'Zahl eingeben…';   // Einheit steht neben dem Feld
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitGuess(); });
    if (MGQ.unit(question)) {
      const wrap = document.createElement('div');
      wrap.className = 'number-wrap';
      wrap.appendChild(inp);
      const unit = document.createElement('span');
      unit.className = 'number-unit';
      unit.textContent = MGQ.unit(question);
      wrap.appendChild(unit);
      area.appendChild(wrap);
    } else {
      area.appendChild(inp);
    }
    addNumHelp(area, inp);
  } else {
    // Freitext-Antwort: Vorschlaege und "Do you mean" (mg-ac.js) in allen Modi; die Liste enthaelt immer alle Namen und verraet nichts
    const inp = document.createElement('input');
    inp.type         = 'text';
    inp.id           = 'answer-input';
    inp.className    = 'answer-input';
    inp.placeholder  = MGI18n.t('Antwort eingeben…');
    inp.autocomplete = 'off';
    inp.spellcheck   = false;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitGuess(); });
    area.appendChild(inp);
    if (window.MGAc) MGAc.attach(inp, {
      onPick: () => submitGuess()
    });
  }

  const btn = document.createElement('button');
  btn.className   = 'submit-btn';
  btn.id          = 'btn-submit-guess';
  btn.textContent = 'Antworten';
  btn.addEventListener('click', submitGuess);
  area.appendChild(btn);
  if (document.body.classList.contains('mg-consent-open')) { const fit = () => { try { const bar = document.getElementById('mg-consent'); if (!bar || bar.hidden) return; const lim = bar.getBoundingClientRect().top - 10; const last = btn.getBoundingClientRect().bottom; if (last > lim) window.scrollBy(0, Math.ceil(last - lim)); } catch (e) {} }; setTimeout(fit, 80); setTimeout(fit, 500); }
}


function srvDone() { return !!(gameMode === 'competition' && rankedSrv && rankedSrv.active && rankedSrv.final); }

async function submitGuess(asIs) {
  if (finished || _srvBusy) return;

  const inp = document.getElementById('answer-input') || { value: '' };
  const val = (_buildFb || _buildSubmit) ? 'Raster' : inp.value.trim();
  // Leere/ungueltige Eingabe: nur Hinweis, Timer laeuft unveraendert weiter (kein Zeitgewinn)
  if (!val) { showToast('Bitte eine Antwort eingeben!'); return; }

  // Unbekannter Name, aber etwas Aehnliches in der Liste: erst fragen, kein Versuch verbraucht (asIs === true: trotzdem so absenden)
  if (asIs !== true && window.MGAc && !_buildFb && !_buildSubmit && question.type !== 'number') {
    const srv = rankedSrv && rankedSrv.active && gameMode === 'competition';
    if ((srv || !getFeedback(question, val).correct) && MGAc.guard(inp, val, v => { if (finished) return; inp.value = v; submitGuess(true); })) return;
  }

  let fb;
  if (rankedSrv && rankedSrv.active && gameMode === 'competition') {
    _srvBusy = true;
    const sr = (_buildActive && window._build) ? await rankedSrvAnswer(null, false, window._build.getGrid()) : await rankedSrvAnswer(val, false);
    _srvBusy = false;
    if (!sr) { showToast('Verbindung zum Ranked-Server verloren. Lauf wird beendet.', 3000); setTimeout(() => location.reload(), 2500); return; }
    fb = (_buildActive && window._build) ? srvBuildFeedback(sr) : srvFeedback(sr);
  } else fb = _buildFb || getFeedback(question, val);
  _buildFb = null;
  if (fb.invalid) { showToast(fb.text); return; }
  clearInterval(timerInterval);
  addGuessRow(val, question.type === 'number' ? MGQ.unit(question) : '', fb);
  markDot(attempts, fb.correct ? 'correct' : 'used');
  attempts++;
  inp.value = ''; if (inp.dispatchEvent) inp.dispatchEvent(new Event('input'));   // schliesst eine offene Vorschlagsliste

  if (fb.correct) {
    let base = Math.max(0, POINTS_CORRECT + questionPoints);
    let speedBonus = 0;
    if (gameMode === 'competition') {
      stopCompSpeedTimer();
      speedBonus = calcSpeedBonus();
      compStreak++;
      base = Math.round((base + speedBonus) * getStreakMult());
      compSpeedBonus += speedBonus;
      updateStreakBadge();
    } else if (gameMode === 'blitz') {
      const bonus = Math.round(blitzTimeLeft / blitzTotal * 200);
      base += bonus; speedBonus = bonus;
      blitzCorrect++;
      blitzScore += base;
    } else if (gameMode === 'daily') {
      dailyCorrect++;
      dailyScore += base;
    }
    const earned = base;
    addPoints(earned - questionPoints);
    animateCard('correct');
    playSound('correct');
    if (gameMode === 'blitz') triggerFlash();
    finished = true;
    stopTimer();
    if (gameMode === 'competition') compCorrect++;
    if (!isGuest && gameMode !== 'practice') { const s=getStats(); s.played++; const yd=localStorage.getItem('mg_today_'+getYesterdayKey()); const ydS=yd?JSON.parse(yd):null; s.streak=(ydS&&ydS.done)?s.streak+1:1; s.best=Math.max(s.best,s.streak); saveStats(s); saveCloudStats(); updateStatsDisplay(); }
    recordCatStat(question.category, true);
    if (gameMode === 'competition') await rankedAnswered(true);
    showResult(true, Math.max(0, questionPoints), speedBonus);
    rankedNote();
    return;
  }

  animateCard('wrong');
  addPoints(POINTS_WRONG);

  if (attempts >= MAX_ATTEMPTS || srvDone()) {
    markDot(attempts - 1, 'failed');
    finished = true;
    stopTimer();
    if (gameMode === 'competition') { stopCompSpeedTimer(); compStreak = 0; updateStreakBadge(); }
    if (!isGuest && gameMode !== 'practice') { const s=getStats(); s.played++; s.streak=0; saveStats(s); saveCloudStats(); updateStatsDisplay(); }
    recordCatStat(question ? question.category : null, false);
    playSound('wrong');
    if (gameMode === 'competition') await rankedAnswered(false);
    showResult(false, questionPoints);
    rankedNote();
  } else {
    playSound('tick');
    startTimer();
  }
}

// ── Restore today's session ───────────────────────────────────────────────────

// ── Init ──────────────────────────────────────────────────────────────────────
let todayKey = '';

function showLoadError() {   /* S2: dauerhafter Fehlerzustand mit Erneut-versuchen-Knopf */
  if (document.getElementById('mg-loaderr')) return;
  const T = (s) => (window.MGI18n && MGI18n.t) ? MGI18n.t(s) : s;
  const b = document.createElement('div'); b.id = 'mg-loaderr'; b.className = 'mg-offline mg-err'; b.setAttribute('role', 'alert');
  const sp = document.createElement('span'); sp.textContent = T('Die Fragen konnten nicht geladen werden. Prüfe deine Verbindung.');
  const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn btn-primary'; bt.textContent = T('Erneut versuchen');
  bt.addEventListener('click', () => location.reload());
  b.appendChild(sp); b.appendChild(bt); document.body.appendChild(b);
  const q = document.getElementById('question-text'); if (q) q.textContent = T('Die Fragen konnten nicht geladen werden. Prüfe deine Verbindung.');
  try { bt.focus(); } catch (e) {}
}
async function init() {
  todayKey = getDateKey();
  updateStatsDisplay();

  // Fragen: einzige Quelle ist /questions.json (gleiche Datei nutzt der Multiplayer-Server)
  const blockedReady = loadBlocked();
  let questions = [];
  const _slowT = setTimeout(() => { const _q = document.getElementById('question-text'); if (_q && !allQuestions.length && /Lade Frage|Loading question|Soru/.test(_q.textContent)) { _q.textContent = (window.MGI18n && MGI18n.t) ? MGI18n.t('Verbindung langsam… Die Fragen werden noch geladen.') : 'Verbindung langsam… Die Fragen werden noch geladen.'; } }, 6000);
  try {
    const res = await (window.__mgQ || fetch('questions.json', { cache: 'no-cache' }));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    questions = await res.json();
    if (!Array.isArray(questions) || !questions.length) throw new Error('leer');
  } catch (e) {
    console.error('questions.json konnte nicht geladen werden:', e);
    clearTimeout(_slowT);
    showLoadError();
    return;
  }
  clearTimeout(_slowT);
  await blockedReady;
  // Shuffle questions for this session
  try { MGQ.attach(questions); MGQ.ready.then(() => MGQ.attach(allQuestions)); } catch (e) {}   // EN-Fassungen: nie warten; bis sie da sind (oder bei null) wird Deutsch gezeigt
  allQuestions = questions;
  questionOrder = freshOrder([...Array(questions.length).keys()]);
  currentIndex = 0;

  // Build dynamic ENTITIES and separate crafting answers
  const entitySet = new Set();
  const craftingSet = new Set();

  allQuestions.forEach(q => {
    if (q.category === 'Crafting') {
      // Crafting answers (recipe strings) go into separate set
      (q.acceptedAnswers || [q.answer]).forEach(a => craftingSet.add(a));
    } else if (q.type === 'entity') {
      (q.acceptedAnswers || [q.answer]).forEach(a => entitySet.add(a));
      entitySet.add(q.answer);
    }
  });
  // Add base ENTITIES
  ENTITIES.forEach(e => entitySet.add(e));
  ENTITIES.length = 0;
  [...entitySet].sort().forEach(e => ENTITIES.push(e));

  // Build DE→EN map from question data
  window.DE_EN_MAP = {};
  allQuestions.forEach(q => {
    if (q.type === 'number') return;
    const ans = q.acceptedAnswers || [];
    // acceptedAnswers pattern: [DE, de_lower, EN, en_lower]  (or just DE/de)
    if (ans.length >= 3) {
      const de = ans[0], en = ans[2];
      if (de && en && de.toLowerCase() !== en.toLowerCase() && !/\d/.test(de)) {
        window.DE_EN_MAP[de.toLowerCase()] = en;
      }
    }
    // Also map answer directly if it has a different English form
    if (q.answer) {
      const de = q.answer;
      const found = ans.find(a => a && a.toLowerCase() !== de.toLowerCase() && /^[A-Z]/.test(a) && !/[äöüÄÖÜ]/.test(a));
      if (found && !/\d/.test(de)) window.DE_EN_MAP[de.toLowerCase()] = found;
    }
  });

  // Build CRAFTING_ENTITIES (separate from main entities)
  window.CRAFTING_ENTITIES = [...craftingSet].sort();

  // Bereinigte Antwortliste (ein deutscher Name je Objekt, Aliase nur zum Suchen); Fallback = obige Mischliste
  try {
    const ar = await fetch('assets/mc/answers.json');
    if (ar.ok) {
      const aj = await ar.json();
      if (aj && Array.isArray(aj.names) && aj.names.length) {
        const isRecipe = n => /\+|^\d/.test(n);
        ENTITIES.length = 0;
        aj.names.filter(n => !isRecipe(n)).forEach(n => ENTITIES.push(n));
        window.CRAFTING_ENTITIES = aj.names.filter(isRecipe);
        window.ANSWER_ALIASES = aj.aliases || {};
        if (MGQ.names()) { ENTITIES.length = 0; MGQ.names().filter(n => !isRecipe(n)).forEach(n => ENTITIES.push(n)); window.ANSWER_ALIASES = Object.assign({}, window.ANSWER_ALIASES, MGQ.aliases() || {}); }   // EN: englische Namen im Dropdown
      }
    }
  } catch (e) { console.warn('answers.json:', e); }

  // Game starts when user selects a mode via selectMode()
}

function getEnglishName(name) {
  if (!name || !window.DE_EN_MAP) return null;
  const en = window.DE_EN_MAP[name.toLowerCase()];
  return (en && en !== name) ? en : null;
}

// ── Load next question ────────────────────────────────────────────────────────
async function loadNextQuestion() {
  { const na = document.getElementById('next-actions'); if (na) na.hidden = true; }
  document.getElementById('result-panel').classList.remove('show');
  document.getElementById('next-countdown').innerHTML = '';
  document.getElementById('guesses-list').innerHTML   = '';
  document.getElementById('input-area').style.visibility = '';
  document.getElementById('input-area').style.display = '';

  resetHints();
  questionPoints = 0;
  window.lastRanked = null;
  const _rn = document.getElementById('ranked-note'); if (_rn) _rn.remove();

  if (gameMode === 'competition') {
    if (compIndex >= COMP_TOTAL) return; // handled by showResult
    // Ranked: Frage kommt vom Server (ohne Loesung); ohne Server-Verbindung zu Beginn lokaler Modus
    let _srvQ = null;
    if (compIndex === 0 && !rankedSrv) await rankedSrvStart();
    if (rankedSrv && rankedSrv.active) {
      _srvQ = await rankedSrvNext();
      if (!_srvQ) { showToast('Verbindung zum Ranked-Server verloren. Lauf wird beendet.', 3000); setTimeout(() => location.reload(), 2500); return; }
      if (gameMode !== 'competition') return;
    }
    if (_srvQ) {
      question = _srvQ;
    } else {
      // Ranked lokal: Frage passend zur aktuellen MMR-Zone (adaptiv), keine Wiederholung im Lauf
      const _ri = MGRanked.pickIndex(allQuestions, rankedEnsure().mmr, new Set([...compUsed, ...allQuestions.map((q, i) => isBlocked(q) ? i : -1).filter(i => i >= 0)]), Math.random, { seen: seenLoad(), picked: compPicked });
      compUsed.add(_ri);
      compPicked.push(allQuestions[_ri]);
      question = allQuestions[_ri];
    }
    compIndex++;
    updateCompBar();
    if (compIndex === COMP_TOTAL) setTimeout(() => showToast('Letzte Frage! Alles geben!', 2500), 300);
    startCompSpeedTimer();
  } else if (gameMode === 'challenge') {
    if (chState.i >= chState.qs.length) { showChallengeEnd(); return; }
    question = chState.qs[chState.i]; chState.i++; chState.qStart = Date.now();
    { const e = document.getElementById('ch-n'); if (e) e.textContent = chState.i; }
  } else if (gameMode === 'hardcore') {
    const hn = MGModes.hardcore.next(allQuestions.filter(q => !isBlocked(q)), hcState, Math.random, seenLoad(), { craftPref: craftModePref() });
    question = hn.question; hcVariant = hn.variant; hcLast = hn;
    MAX_ATTEMPTS = hn.variant === 'build' ? ((MGModes.BUILD && MGModes.BUILD.checks) || 3) : 1;
    updateHcBar();
  } else if (gameMode === 'blitz') {
    if (!blitzIv) return; // timer ended
    question = allQuestions[questionOrder[currentIndex % questionOrder.length]];
    currentIndex++;
    blitzAnswered = currentIndex;
  } else if (gameMode === 'practice') {
    if (currentIndex >= questionOrder.length) { showPracticeEnd(); return; }
    question = allQuestions[questionOrder[currentIndex]];
    currentIndex++;
    document.getElementById('pr-n').textContent = currentIndex;
  } else if (gameMode === 'daily') {
    if (dailyIndex >= DAILY_TOTAL) { showDailyEnd(); return; }
    question = allQuestions[dailyOrder[dailyIndex]];
    dailyIndex++;
    { const _dn = document.getElementById('dy-n'); if (_dn) _dn.textContent = dailyIndex; }
  } else {
    if (currentIndex >= questionOrder.length) {
      const _cmb = (typeof craftModePref === 'function') ? craftModePref() : 'guess';
      const _pool = gameMode === 'tf'
        ? allQuestions.map((q, i) => q.fmt === 'tf' ? i : -1).filter(i => i !== -1)
        : gameMode === 'crafting'
        ? allQuestions.map((q, i) => q.type === 'crafting' && (_cmb !== 'build' || (q.buildable && q.solution)) ? i : -1).filter(i => i !== -1)
        : [...Array(allQuestions.length).keys()];
      questionOrder = freshOrder(_pool);
      currentIndex  = 0;
      showToast('Alle Fragen durch! Neue Runde…');
    }
    question = allQuestions[questionOrder[currentIndex]];
    currentIndex++;
  }

  attempts = 0;
  finished = false;
  question.__bm = undefined;
  // Wahr oder Mythos immer, in Ranked jede Zweierwahl: ein Versuch (sonst waere die zweite Option immer richtig; der Server wertet genauso)
  if (question.fmt === 'tf' || ((gameMode === 'competition' || gameMode === 'practice') && Array.isArray(question.choices) && question.choices.length === 2)) MAX_ATTEMPTS = 1;
  else if (gameMode !== 'hardcore') MAX_ATTEMPTS = 3;
  window.__roundGuesses = [];
  seenAdd(question.id);

  document.getElementById('sess-num').textContent      = '#' + (sessTotal + 1);
  document.getElementById('category-pill').textContent = MGQ.cat(question.category);
  applyHintUi();

  // Animate question in
  const qEl = document.getElementById('question-text');
  qEl.style.opacity = '0';
  qEl.style.transform = 'translateY(8px)';

  // For entity questions: hide icon (would spoil answer)
  // For block/item questions that show category texture: could show, but keep hidden for now
  const iconEl = document.getElementById('question-icon');
  iconEl.style.display = 'none';
  iconEl.innerHTML = '';
  // Show category emoji as small decoration
    const catPill = document.getElementById('category-pill');
  if (catPill && question.category) {
    catPill.innerHTML = '<span class="pill-lbl">' + ((window.MGI18n && MGI18n.t) ? MGI18n.t('Kategorie:') : 'Kategorie:') + '</span> ' + MGIcon.category(question.category, 16) + ' ' + escHtml(MGQ.cat(question.category));
  }

  qEl.textContent = MGQ.q(question);
  qEl.style.opacity = '';
  qEl.style.transform = '';
  qEl.classList.remove('anim-in');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => { qEl.classList.add('anim-in'); });
  });

  renderAttemptBar();
  buildInput();
  try { document.dispatchEvent(new CustomEvent('mg:question', { detail: question })); } catch (e) {}
  startTimer();
  // Tastatur-Spieler: Eingabe fokussieren (am Handy nicht, sonst springt die Tastatur auf)
  if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const f = document.getElementById('answer-input') || document.querySelector('.number-input');
    if (f) f.focus({ preventScroll: true });
  }
}

// ── Share button ──────────────────────────────────────────────────────────────
const SHARE_MODE = { endless: 'Endlosmodus', blitz: 'Blitz-Modus', crafting: 'Crafting-Rätsel', daily: 'Tägliche Challenge', competition: 'Ranked', tf: 'Wahr oder Mythos', hardcore: 'Hardcore', practice: 'Übungsrunde' };
document.getElementById('btn-share').addEventListener('click', () => {
  const squares = [...document.querySelectorAll('.attempt-dot')].map(d => d.classList.contains('correct') ? '■' : d.classList.contains('failed') || d.classList.contains('used') ? '□' : '·').join('');
  const won = document.getElementById('result-title').classList.contains('correct-title');
  MGShare.result(SHARE_MODE[gameMode] || 'Endlosmodus', [(won ? attempts + '/' + MAX_ATTEMPTS : 'X/' + MAX_ATTEMPTS) + '  ' + squares, sessCorrect + '/' + sessTotal]);
});
function shareDaily() { MGShare.result('Tägliche Challenge', [document.getElementById('daily-correct-num').textContent + '/5', MGI18n.t('Tage in Folge') + ': ' + document.getElementById('daily-streak-num').textContent]); }
function shareBlitz() { MGShare.result('Blitz-Modus', [MGI18n.t('Punkte') + ': ' + document.getElementById('blitz-score').textContent]); }

// ── Firebase & Auth ──────────────────────────────────────────────────────────
let fbAuth = null, fbDb = null, currentUser = null, isGuest = true;

function initFirebase() {
  if (typeof FIREBASE_ENABLED === 'undefined' || !FIREBASE_ENABLED || !FIREBASE_CONFIG) return false;
  if (typeof firebase === 'undefined') return false;   // ohne Zustimmung nicht geladen
  try {
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    fbAuth = firebase.auth();
    fbDb   = firebase.firestore();
    return true;
  } catch(e) { console.warn('Firebase init:', e); return false; }
}

function firebaseConfigured() { return typeof FIREBASE_ENABLED !== 'undefined' && !!FIREBASE_ENABLED && !!FIREBASE_CONFIG; }
// Nach "Alle akzeptieren": Firebase nachladen und eine vorhandene Anmeldung wiederherstellen (nie mitten in einer Runde)
function lateFirebase() {
  if (fbAuth || !firebaseConfigured() || !window.MGConsent) return;
  MGConsent.loadFirebase().then(function () {
    if (!initFirebase()) return;
    var un = fbAuth.onAuthStateChanged(function (user) {
      un();
      var menu = document.getElementById('mode-screen'), auth = document.getElementById('auth-modal');
      if (!user || currentUser || (menu.classList.contains('hidden') && auth.classList.contains('hidden'))) return;
      currentUser = user; isGuest = false; MGConsent.login(true);
      loadCloudStats().then(function () { _authDone = false; finishAuth(); });
    });
  }).catch(function () {});
}
document.addEventListener('mg-consent', function (e) { if (e.detail.value === 'all') lateFirebase(); });

async function signInGoogle() {
  if (!fbAuth && firebaseConfigured() && window.MGConsent) {
    try { await MGConsent.loadFirebase(); initFirebase(); } catch (e) { console.warn(e); }
  }
  if (!fbAuth) { showToast('Firebase nicht konfiguriert'); return; }
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const result   = await fbAuth.signInWithPopup(provider);
    currentUser = result.user; isGuest = false;
    if (window.MGConsent) MGConsent.login(true);
    await loadCloudStats();
    finishAuth();
  } catch(e) { showToast('Anmeldung fehlgeschlagen'); console.error(e); }
}


let _authDone = false;
function finishAuth() {
  if (_authDone) return; // prevent double-call from onAuthStateChanged + signInGoogle
  _authDone = true;
  setTimeout(function () { if (window.renderMenuStatus) window.renderMenuStatus(); }, 300);
  setTimeout(rankedSyncOnce, 600);   // vorhandenes Ranked-Profil einmal an Server/Cloud melden (auch als Gast)
  document.getElementById('auth-modal').classList.add('hidden');
  // Show mode screen
  const modeScreen = document.getElementById('mode-screen');
  modeScreen.classList.remove('hidden');
  if (currentUser) {
    const name = currentUser.displayName || currentUser.email || 'Spieler';
    const premBadge = '';
    document.getElementById('mode-welcome').innerHTML = `Willkommen zurück, <strong>${escHtml(name)}</strong>${premBadge}! Wähle einen Modus:`;
    // Show user chip in header
    const chip = document.getElementById('user-chip');
    chip.style.display = 'flex';
    document.getElementById('user-name').textContent = name.split(' ')[0];
    if (currentUser.photoURL) document.getElementById('user-avatar').src = currentUser.photoURL;
    // Unlock competition mode tag
    document.getElementById('comp-mode-tag').textContent = 'Ranked';
    document.getElementById('btn-leaderboard').style.display = '';
    setTimeout(function () { if (window.MGSkin) MGSkin.ensureCharacter(); }, 600);
    // Show sign-out button on mode screen
    document.getElementById('btn-mode-signout').style.display = '';
  } else {
    document.getElementById('mode-welcome').innerHTML = 'Du spielst als <strong>Gast</strong> – keine Statistiken gespeichert.';
    document.getElementById('comp-mode-tag').textContent = 'Gast: Rang nur hier';
  }
}

async function doSignOut() {
  if (fbAuth) await fbAuth.signOut();
  if (window.MGConsent) MGConsent.login(false);
  currentUser = null; isGuest = true;
  localStorage.removeItem('mg_user_mode');
  location.reload();
}

async function loadCloudStats() {
  if (!currentUser || !fbDb) return;
  try {
    const snap = await fbDb.collection('users').doc(currentUser.uid).get();
    if (snap.exists) {
      const d = snap.data();
      localStorage.setItem('mg_stats', JSON.stringify({ streak: d.streak||0, best: d.best||0, played: d.played||0 }));
      MGBadges.merge(d.adv);
      MGBadges.mergeDates(d.advDates);
    }
    updateStatsDisplay();
    await loadRankedCloud();
  } catch(e) { console.warn('loadCloudStats:', e); }
}

async function saveCloudStats() {
  if (!currentUser || !fbDb || isGuest) return;
  try {
    const s = getStats();
    await fbDb.collection('users').doc(currentUser.uid).set({
      displayName: currentUser.displayName || 'Spieler',
      photoURL: currentUser.photoURL || null,
      streak: s.streak, best: s.best, played: s.played, adv: [...MGBadges.earned()], advDates: MGBadges.dates(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch(e) { console.warn('saveCloudStats:', e); }
}

async function submitLeaderboard(score, correct, total) {
  if (!currentUser || !fbDb) return;
  try {
    const ref = fbDb.collection('leaderboard').doc(currentUser.uid);
    const existing = await ref.get();
    if (existing.exists) {
      const prev = existing.data();
      // Only overwrite if new score is higher
      if ((prev.score || 0) >= score) {
        showToast('Vorheriges Ergebnis war besser.');
        return;
      }
    }
    await ref.set({
      uid: currentUser.uid,
      displayName: currentUser.displayName || 'Spieler',
      photoURL: currentUser.photoURL || null,
      score, correct, total,
      date: getDateKey(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    showToast('Neues Bestresultat gespeichert.');
  } catch(e) {
    console.warn('submitLeaderboard:', e);
    // Fehlermeldung bewusst nicht angezeigt; der Eintrag bleibt lokal
  }
}

// ── Leaderboard: lokaler Fallback (nur auf diesem Geraet) ────────────────────


let currentLbFilter = 'today';

async function showLeaderboard() {
  document.getElementById('lb-modal').classList.remove('hidden');
  loadLeaderboard(currentLbFilter);
}

async function loadLeaderboard(filter) {
  currentLbFilter = filter;
  document.getElementById('lb-tab-today').classList.toggle('active', filter === 'today');
  document.getElementById('lb-tab-all').classList.toggle('active', filter === 'all');

  const list = document.getElementById('lb-list');
  list.innerHTML = '<div class="lb-empty">Lade…</div>';

  let globalHtml = '';
  let note = '';
  // Quellen zusammenfuehren: Firestore (falls lesbar) und Server-Fallback /api/ranked; Fehler nur in der Konsole
  const rows = new Map();
  const addRow = (r) => {
    if (!r || !Number.isFinite(Number(r.mmr))) return;
    r.mmr = Number(r.mmr);
    const k = r.uid ? 'u:' + r.uid : (r.key ? 'k:' + r.key : 'n:' + r.name);
    const old = rows.get(k);
    if (!old || r.mmr > old.mmr) rows.set(k, r);
  };
  const tasks = [];
  if (typeof fbDb !== 'undefined' && fbDb) {
    tasks.push(fbDb.collection('ranked').orderBy('mmr', 'desc').limit(100).get()
      .then(snap => snap.docs.forEach(d => {
        const e = d.data();
        addRow({ uid: e.uid || d.id, name: e.displayName || 'Spieler', mmr: e.mmr, lastPlayedDay: e.lastPlayedDay || '', mmrToday: e.mmrToday });
      }))
      .catch(e => console.warn('loadLeaderboard (Firestore):', e)));
  }
  tasks.push(fetch('api/ranked', { cache: 'no-store' })
    .then(r => r.ok ? r.json() : [])
    .then(arr => { if (Array.isArray(arr)) arr.forEach(e => addRow({ uid: e.uid || null, key: e.key, name: e.name, mmr: e.mmr, lastPlayedDay: e.lastPlayedDay || '', mmrToday: e.mmrToday })); })
    .catch(e => console.warn('loadLeaderboard (Server):', e)));
  await Promise.all(tasks);

  let myKey = '';
  try { myKey = localStorage.getItem('mg_ranked_key') || ''; } catch (e) {}
  let all = [...rows.values()].sort((x, y) => y.mmr - x.mmr);
  if (filter === 'today') all = all.filter(r => (r.lastPlayedDay || '') === MGRanked.dayKey());
  all = all.slice(0, 50);
  if (all.length) {
    globalHtml = all.map((e, i) => {
      const isMe = (currentUser && e.uid && e.uid === currentUser.uid) || (myKey && e.key === myKey);
      const ri = MGRanked.rankInfo(e.mmr);
      const prog = ri.next ? Math.round(ri.progress * 100) + '% bis ' + ri.nextName : 'Höchster Rang';
      const meta = (filter === 'today' && typeof e.mmrToday === 'number') ? (e.mmrToday >= 0 ? '+' : '') + e.mmrToday + ' heute' : prog;
      return '<div class="lb-row' + (isMe ? ' me' : '') + '"><span class="lb-rank">#' + (i + 1) + '</span>' +
        rankIngots(ri, 18) + '<span class="lb-name">' + escHtml(e.name) + (isMe ? ' (Du)' : '') + '</span>' +
        '<span class="lb-meta">' + escHtml(meta) + '</span>' +
        '<span class="lb-score">' + numFmt(ri.mmr) + ' MMR</span></div>';
    }).join('');
  }

  const mine = MGRanked.rankInfo(rankedEnsure().mmr);
  const mineHtml = '<div class="lb-row me"><span class="lb-rank">Du</span>' +
    rankIngots(mine, 18) + '<span class="lb-name">Du</span>' +
    '<span class="lb-meta">' + (mine.next ? Math.round(mine.progress * 100) + '% bis ' + escHtml(mine.nextName) : 'Höchster Rang') + '</span>' +
    '<span class="lb-score">' + numFmt(mine.mmr) + ' MMR</span></div>' +
    ((filter === 'today' && (rankedEnsure().lastPlayedDay || '') !== MGRanked.dayKey()) ? '<div class="lb-empty">Heute noch kein Ranked-Spiel.</div>' : '');
  list.innerHTML = (note ? '<div class="lb-empty" role="status">' + escHtml(note) + '</div>' : '') +
    mineHtml + globalHtml +
    (!globalHtml ? '<div class="lb-empty">Noch keine Einträge.</div>' : '');
}

// ── Points system ─────────────────────────────────────────────────────────────
const POINTS_CORRECT = 1000;
const POINTS_WRONG   = -100;
const POINTS_HINT    = -200;

let sessionPoints  = 0;
let questionPoints = 0; // points delta for current question
let questionHints  = 0; // hints on current question

// ── Joker tokens ───────────────────────────────────────────────────────────
const MAX_JOKERS = 3;
let jokersLeft = MAX_JOKERS;

function renderJokerTokens() {
  const wrap = document.getElementById('joker-tokens');
  if (!wrap) return;
  wrap.innerHTML = '';
  for (let i = 0; i < MAX_JOKERS; i++) {
    const s = document.createElement('span');
    s.className = 'joker-token' + (i >= jokersLeft ? ' used' : '');
    s.innerHTML = MGIcon.html('ui.joker', 24, 'Joker');
    wrap.appendChild(s);
  }
  const costEl = document.getElementById('hint-cost-label');
  if (costEl) costEl.textContent = jokersLeft > 0 ? '(Joker!)' : '(-200 Pkt.)';
}

function addPoints(delta) {
  sessionPoints = Math.max(0, sessionPoints + delta);
  questionPoints += delta;
  document.getElementById('sess-points').textContent = numFmt(sessionPoints);
  if (gameMode === 'competition') {
    compScore = Math.max(0, compScore + delta);
    document.getElementById('comp-pts').textContent = numFmt(compScore);
  }
}

// ── Hint system ────────────────────────────────────────────────────────────────
const MAX_HINTS = 2;

function getHintText(q, level) {
  if (q.type === 'number') {
    const ans = q.answer, margin = Math.max(Math.round(Math.abs(ans||1) * (level===1?0.3:0.12)), 3);
    return `Tipp ${level}: Die Antwort liegt zwischen <strong>${ans - margin}</strong> und <strong>${ans + margin}</strong>${MGQ.unit(q)?' '+MGQ.unit(q):''}.`;
  } else {
    const ans = String(MGQ.ans(q));   // Buchstaben aus der Antwort in der angezeigten Sprache
    if (level === 1) return `Tipp 1: Die Antwort beginnt mit <strong>"${ans[0].toUpperCase()}"</strong>.`;
    return `Tipp 2: Die Antwort hat <strong>${ans.length} Buchstaben</strong> und enthält in der Mitte ein <strong>"${ans[Math.floor(ans.length/2)].toUpperCase()}"</strong>.`;
  }
}

// Tipp-Button und Joker nur bei Zahl/Entity-Eingabe ausserhalb von Hardcore, Challenge, Ranked (fpv-rules.js hintAllowed)
function hintUiAllowed() { try { return !!(window.MGFpvRules && question && MGFpvRules.hintAllowed(gameMode, question)); } catch (e) { return true; } }
function applyHintUi() {
  const ok = hintUiAllowed(), ha = document.querySelector('.hint-area');
  if (!ha) return;
  [ha.querySelector('.joker-row'), document.getElementById('hint-btn'), document.getElementById('hint-box')].forEach(e => { if (e) e.style.display = ok ? '' : 'none'; });
}
function resetHints() {
  questionHints = 0;
  const btn = document.getElementById('hint-btn');
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = 'Tipp 1 <span class="hint-cost" id="hint-cost-label">' + (jokersLeft > 0 ? '(Joker!)' : '(-200 Pkt.)') + '</span>';
  }
  const box = document.getElementById('hint-box');
  if (box) box.innerHTML = '';
  renderJokerTokens();
}

async function useHint() {
  if (!question || questionHints >= MAX_HINTS || _srvBusy) return;
  if (!hintUiAllowed() && !(window._build && _buildActive)) return;   // kein Tipp bei ODER, Wahr/Mythos, Hardcore, Challenge, Ranked
  let srvText = null;
  if (rankedSrv && rankedSrv.active && gameMode === 'competition') {
    _srvBusy = true;
    const j = await srvPost('hint', (_buildActive && window._build) ? { runId: rankedSrv.runId, grid: window._build.getGrid() } : { runId: rankedSrv.runId });
    _srvBusy = false;
    if (!j || !j.ok) { showToast('Tipp nicht verfügbar'); return; }
    srvText = j.text; _srvHint = j.hint || null;
  }
  questionHints++;
  if (jokersLeft > 0) {
    jokersLeft--;
    playSound('joker');
    renderJokerTokens();
    showToast('Joker eingesetzt – kein Punktabzug!', 1800);
  } else {
    addPoints(POINTS_HINT);
    playSound('wrong');
  }
  if (_buildActive && window._build) {
    const h = (rankedSrv && rankedSrv.active && gameMode === 'competition') ? _srvHint : CraftCheck.hint(question, window._build.getGrid());
    document.getElementById('hint-box').textContent = h ? 'Tipp: ein Item wurde in Reihe ' + (h.r + 1) + ', Spalte ' + (h.c + 1) + ' gelegt.' : 'Das Raster ist schon vollständig richtig.';
    if (h) window._build.applyHint(h);
  } else {
  const text = srvText || getHintText(question, questionHints);
  document.getElementById('hint-box').innerHTML = text;
  }
  const btn = document.getElementById('hint-btn');
  if (questionHints >= MAX_HINTS) {
    btn.disabled = true;
  } else {
    btn.innerHTML = 'Tipp 2 <span class="hint-cost" id="hint-cost-label">' + (jokersLeft > 0 ? '(Joker!)' : '(-200 Pkt.)') + '</span>';
  }
}

// ── Blitz mode ───────────────────────────────────────────────────────────────
const BLITZ_DURATION = 60;
let blitzTotal = BLITZ_DURATION;
let blitzTimeLeft = BLITZ_DURATION;
let blitzIv       = null;
let blitzCorrect  = 0;
let blitzAnswered = 0;
let blitzScore    = 0;

function startBlitzTimer() {
  const wrap = document.getElementById('blitz-timer-wrap');
  const fill = document.getElementById('blitz-timer-fill');
  const disp = document.getElementById('blitz-secs-display');
  if (wrap) wrap.style.display = 'block';
  blitzTotal = Math.round(BLITZ_DURATION * moreTimeFactor());
  blitzTimeLeft = blitzTotal;
  if (fill) { fill.style.transition='none'; fill.style.width='100%'; fill.style.background='var(--green)'; }
  if (disp) { disp.textContent = blitzTotal; disp.className = ''; }
  clearInterval(blitzIv);
  blitzIv = setInterval(() => {
    blitzTimeLeft--;
    const pct = blitzTimeLeft / blitzTotal * 100;
    if (fill) {
      fill.style.transition = 'width 1s linear';
      fill.style.width = pct + '%';
      fill.style.background = blitzTimeLeft <= 10 ? '#f87171' : blitzTimeLeft <= 20 ? '#fbbf24' : 'var(--green)';
    }
    if (disp) {
      disp.textContent = blitzTimeLeft;
      disp.className = blitzTimeLeft <= 10 ? 'danger' : blitzTimeLeft <= 20 ? 'warn' : '';
    }
    if (blitzTimeLeft <= 0) {
      clearInterval(blitzIv); blitzIv = null;
      playSound('end');
      showBlitzEnd();
    }
  }, 1000);
}

function stopBlitzTimer() {
  clearInterval(blitzIv); blitzIv = null;
  const wrap = document.getElementById('blitz-timer-wrap');
  if (wrap) wrap.style.display = 'none';
}

function showBlitzEnd() {
  stopBlitzTimer();
  document.getElementById('game-wrapper').style.display = 'none';
  const pct = blitzAnswered > 0 ? Math.round(blitzCorrect / blitzAnswered * 100) : 0;
  document.getElementById('blitz-score').textContent   = numFmt(blitzScore);
  document.getElementById('blitz-correct').textContent = blitzCorrect;
  document.getElementById('blitz-answered').textContent = blitzAnswered;
  document.getElementById('blitz-pct').textContent     = pct + '%';
  const prev = parseInt(localStorage.getItem('mg_blitz_best') || '0');
  if (blitzScore > prev && blitzTotal === BLITZ_DURATION) {   // mit "Mehr Zeit" keine Bestwerte
    localStorage.setItem('mg_blitz_best', blitzScore);
    const pb = document.getElementById('blitz-pb');
    if (pb) pb.style.display = 'block';
    playSound('pb');
  }
  const toGo = blitzTotal === BLITZ_DURATION ? MGAfter.toBeat(prev, blitzScore) : 0;
  document.getElementById('blitz-goal').textContent = toGo ? 'Noch ' + toGo + ' Punkte bis zu einer neuen Bestmarke' : '';
  syncPracticeBtns();
  _trackBlitzGame();
  MGBadges.record('blitz', { score: blitzTotal === BLITZ_DURATION ? blitzScore : 0 });
  document.getElementById('blitz-end').classList.add('show');
  checkAchievements();
}

// ── Daily mode ────────────────────────────────────────────────────────────────
const DAILY_TOTAL = 5;
let dailyIndex   = 0;
let dailyOrder   = [];
let dailyCorrect = 0;
let dailyScore   = 0;

function getDailyKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
}

function numFmt(n) { return Number(n || 0).toLocaleString({ en: 'en-US', tr: 'tr-TR' }[window.MGI18n && MGI18n.lang] || 'de-DE'); }   // Zahlen in der Seitensprache
function getDailyData() {
  try { return JSON.parse(localStorage.getItem('mg_daily_' + getDailyKey()) || 'null'); } catch(e) { return null; }
}

function saveDailyData(data) {
  localStorage.setItem('mg_daily_' + getDailyKey(), JSON.stringify(data));
}

// Serie: ein verpasster Tag pro Kalendermonat bricht die Serie nicht (Serien-Pause, automatisch).
// Zwei verpasste Tage hintereinander oder eine zweite Luecke im selben Monat beenden sie. Eine Pause zaehlt nicht als Tag.
function getDailyStreakInfo() {
  let streak = 0, pauses = 0;
  const usedMonths = {};
  const now = new Date();
  const doneAt = (d) => { const v = localStorage.getItem(`mg_daily_${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`); if (!v) return false; try { return !!JSON.parse(v).done; } catch (e) { return false; } };
  for (let i = 0; i < 400; i++) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    if (doneAt(d)) { streak++; continue; }
    if (i === 0) continue;   // heute noch offen
    const prev = new Date(d); prev.setDate(prev.getDate() - 1);
    const mk = d.getFullYear() + '-' + d.getMonth();
    if (!usedMonths[mk] && doneAt(prev)) { usedMonths[mk] = 1; pauses++; continue; }
    break;
  }
  return { streak: streak, pauses: pauses };
}
function getDailyStreak() { return getDailyStreakInfo().streak; }

function buildDailyCalendar() {
  const cal = document.getElementById('daily-calendar');
  if (!cal) return;
  cal.innerHTML = '';
  const now = new Date();
  const DAYS = [5, 6, 7, 8, 9, 10, 11].map(n => new Date(2026, 0, n).toLocaleDateString(document.documentElement.lang || 'en', { weekday: 'short' }));   // Montag bis Sonntag in der Seitensprache
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const key = `mg_daily_${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
    const v = localStorage.getItem(key);
    let cls = 'dcal-cell';
    let lbl = DAYS[(d.getDay()+6)%7];
    if (i === 0) { cls += ' today'; }
    else if (v) { try { if (JSON.parse(v).done) cls += ' done'; else cls += ' missed'; } catch(e) { cls += ' missed'; } }
    const cell = document.createElement('div');
    cell.className = cls; cell.textContent = lbl;
    cal.appendChild(cell);
  }
}

function startDailyCountdown() {
  const el = document.getElementById('daily-countdown-txt');
  if (!el) return;
  function tick() {
    const now = new Date();
    const midnight = new Date(now); midnight.setHours(24,0,0,0);
    const diff = Math.max(0, midnight - now);
    const h = Math.floor(diff/3600000), m = Math.floor((diff%3600000)/60000), s = Math.floor((diff%60000)/1000);
    el.textContent = String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
  }
  tick(); setInterval(tick, 1000);
}

window.startDuel = function (d) { if (d && d.seed) playChallenge(d.seed, { duelId: d.id }); };
async function playChallenge(seedText, opts) {
  if (!allQuestions.length) { (window.questionsReady || Promise.resolve()).then(() => { if (allQuestions.length) playChallenge(seedText, opts); }); return; }
  try { const j = await fetch('challenge-pool.json').then(x => x.json()); MGChallenge.setSnapshot(j); } catch (e) {}
  const p = seedText ? MGChallenge.parse(seedText) : { ok: true, seed: MGChallenge.newSeed() };
  await loadBlocked();
  const s = p.ok ? MGChallenge.select(allQuestions, p.seed, undefined, [...blockedIds]) : { ok: false };
  if (!s.ok) { showToast('Dieser Herausforderungs-Link ist ungültig oder abgelaufen. Du kannst im Menü eine neue Herausforderung starten.', 6000); try { history.replaceState(null, '', location.pathname); } catch (e) {} return; }
  chState = { seed: s.seed, qs: s.questions, i: 0, results: [], qStart: 0, duelId: (opts && opts.duelId) || null };
  try { if (window.MGSocial) MGSocial.close(); } catch (e) {}
  document.getElementById('mode-screen').classList.add('hidden');
  { const e = document.getElementById('ch-seed'); if (e) e.textContent = s.seed; }
  actualStartMode('challenge');
}
function showChallengeEnd() {
  if (document.getElementById('ch-end') || !chState) return;
  let rank; try { const ri = MGRanked.rankInfo(rankedEnsure().mmr); rank = { label: ri.label, mmr: ri.mmr }; } catch (e) {}
  const sum = MGChallenge.summary({ seed: chState.seed, results: chState.results, points: sessionPoints, rank });
  const url = MGChallenge.shareUrl(location.origin + location.pathname, chState.seed), text = MGChallenge.toText(sum, url);
  const d = document.createElement('div'); d.id = 'ch-end'; d.className = 'hc-end'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'ch-end-t');
  d.innerHTML = '<div class="hc-end-card"><h2 id="ch-end-t">Herausforderung</h2><div class="ch-squares" role="img" aria-label="' + sum.correct + ' von ' + sum.n + ' richtig">' + sum.squares + '</div>' +
    '<div class="hc-end-n">' + sum.correct + '/' + sum.n + '</div><p class="hc-end-meta"><span>' + sum.points.toLocaleString({ en: 'en-US', tr: 'tr-TR' }[window.MGI18n && MGI18n.lang] || 'de-DE') + ' Punkte · beste Serie ' + sum.bestStreak + '</span>' + (sum.seconds ? ' · ' + sum.seconds + ' s' : '') + (sum.rank ? ' · ' + sum.rank.label : '') + '</p>' +
    '<p class="hc-end-meta">Code ' + sum.seed + '. Geteilt werden nur Zahlen und Quadrate, keine Fragen oder Antworten.</p>' +
    '<div class="hc-end-btns"><button type="button" class="btn btn-primary" id="ch-share">Teilen</button><button type="button" class="btn" id="ch-copy">Text kopieren</button><button type="button" class="btn" id="ch-link">Link kopieren</button></div>' +
    '<div class="hc-end-btns"><button type="button" class="btn mg-practice-btn" id="ch-practice">Nur meine Fehler nochmal</button><button type="button" class="btn" id="ch-rounds">Rundenübersicht</button><button type="button" class="btn" id="ch-new">Neue Herausforderung</button><button type="button" class="btn btn-ghost" id="ch-menu">Zum Menü</button></div><p class="hc-end-meta" id="ch-msg" role="status" aria-live="polite"></p></div>';
  document.body.appendChild(d);
  const say = t => { document.getElementById('ch-msg').textContent = t; };
  if (chState.duelId) {
    const tk = (() => { try { return localStorage.getItem('mg_pt'); } catch (e) { return null; } })();
    const rs = chState.results.map(x => ({ correct: !!x.correct, attempts: Math.min(3, Math.max(1, x.attempts || 1)), ms: Math.max(450, Math.min(600000, x.ms || 450)) }));
    fetch('api/duels/result', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ id: chState.duelId, results: rs, points: sessionPoints }) })
      .then(x => x.json()).then(j => say(j && j.ok !== false ? 'Duell-Ergebnis gesendet. Den Vergleich siehst du im Profil unter Duelle, sobald beide fertig sind.' : 'Duell-Ergebnis konnte nicht gesendet werden.')).catch(() => say('Duell-Ergebnis konnte nicht gesendet werden.'));
    const dn = document.createElement('button'); dn.type = 'button'; dn.className = 'btn btn-primary'; dn.textContent = 'Zu den Duellen'; dn.addEventListener('click', () => { location.href = location.pathname + '#duelle'; location.reload(); });
    d.querySelector('.hc-end-btns').prepend(dn);
  }
  const copy = (t, ok) => { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => say(ok), () => say('Kopieren nicht möglich. Bitte den Text markieren.')); };
  const sh = document.getElementById('ch-share');
  if (!navigator.share) sh.hidden = true; else sh.addEventListener('click', () => { navigator.share({ text }).catch(() => {}); });
  document.getElementById('ch-copy').addEventListener('click', () => copy(text, 'Text kopiert.'));
  document.getElementById('ch-link').addEventListener('click', () => copy(url, 'Link kopiert.'));
  document.getElementById('ch-new').addEventListener('click', () => { d.remove(); document.getElementById('result-panel').classList.remove('show'); playChallenge(); });
  document.getElementById('ch-rounds').addEventListener('click', () => MGRounds.open());
  document.getElementById('ch-practice').addEventListener('click', startPractice);
  syncPracticeBtns();
  document.getElementById('ch-menu').addEventListener('click', toMenu);
  (navigator.share ? sh : document.getElementById('ch-copy')).focus();
}
function toMenu() { if (window.MCGame && document.documentElement.classList.contains('mcg')) MCGame.home('#sp'); else location.href = location.pathname; }   // zurueck zur Modusauswahl
// Challenge-Link beim Laden: ?c=<seed> startet nach Anmeldung/Gast direkt die Herausforderung
(function () {
  const m = /[?&]c=([^&#]+)/.exec(location.search); if (!m) return;
  const seed = decodeURIComponent(m[1]); let tries = 0;
  const iv = setInterval(() => {
    tries++;
    const auth = document.getElementById('auth-modal'), ms = document.getElementById('mode-screen');
    if ((!auth || auth.classList.contains('hidden')) && ms && !ms.classList.contains('hidden') && allQuestions.length) { clearInterval(iv); playChallenge(seed); }
    else if (tries > 80) clearInterval(iv);
  }, 400);
})();
// Start von der Titelseite: Themen (Endlos) und Crafting-Variante wurden dort schon gewaehlt
function startFromTitle(mode) {
  let it = null; try { it = JSON.parse(sessionStorage.getItem('mg_mcui_solo') || 'null'); } catch (e) {}
  if (!document.documentElement.classList.contains('mcg')) return selectMode(mode);
  if (mode === 'endless') {
    soloSelectedCats = new Set(it && it.mode === 'endless' && Array.isArray(it.cats) ? it.cats.filter(c => SOLO_ALL_CATEGORIES.includes(c)) : []);
    document.getElementById('mode-screen').classList.add('hidden'); pendingMode = 'endless'; actualStartMode('endless'); return;
  }
  selectMode(mode, true);
}
// App-Verknuepfung: ?mode=daily (Tagesaufgabe) oder ?mode=riddle (Raetsel des Tages) nach Anmeldung/Gast
(function () {
  const m = /[?&]mode=(daily|riddle|endless|blitz|crafting|hl|tf|hardcore|competition|challenge)(?:&|#|$)/.exec(location.search); if (!m) return;
  let tries = 0;
  const iv = setInterval(() => {
    tries++;
    const auth = document.getElementById('auth-modal'), ms = document.getElementById('mode-screen');
    if ((!auth || auth.classList.contains('hidden')) && ms && !ms.classList.contains('hidden') && (m[1] === 'riddle' || allQuestions.length)) { clearInterval(iv); if (m[1] === 'riddle') { if (window.MGRiddle) MGRiddle.open(); } else if (m[1] === 'hl') { if (window.MGHL) MGHL.open(); } else if (m[1] === 'challenge') playChallenge(); else startFromTitle(m[1]); }
    else if (tries > 640) clearInterval(iv);
  }, 50);
})();
function hcBest() { try { return parseInt(localStorage.getItem('mg_hc_best'), 10) || 0; } catch (e) { return 0; } }
function updateHcBar() {
  if (!hcState) return;
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set('hc-streak', hcState.streak); set('hc-tier', (hcLast && hcLast.tier) || 1); set('hc-best', Math.max(hcBest(), hcState.streak));
  const h = document.getElementById('hc-heart'); if (h) h.hidden = !hcState.alive;
}
function showHardcoreEnd() {
  if (document.getElementById('hc-end')) return;
  const sm = MGModes.hardcore.summary(hcState), prev = hcBest(), nb = sm.streak > prev;
  if (nb) { try { localStorage.setItem('mg_hc_best', String(sm.streak)); } catch (e) {} }
  try { MGBadges.record('hardcore', { streak: sm.streak }); } catch (e) {}
  const fm = {}; Object.keys(sm.formats || {}).forEach(k => { fm[k] = sm.formats[k]; });
  const names = { number: 'Zahl', entity: 'Auswahl', choice: 'ODER', 'craft-guess': 'Crafting erraten', 'craft-build': 'Crafting bauen' };
  const fmt = Object.keys(fm).map(k => (names[k] || k) + ' ' + fm[k]).join(' · ');
  const d = document.createElement('div'); d.id = 'hc-end'; d.className = 'hc-end'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'hc-end-t');
  d.innerHTML = '<div class="hc-end-card"><img class="hc-end-heart" src="assets/mc/gui/heart_container_hardcore.png" alt="" width="72" height="72">' +
    '<h2 id="hc-end-t">Das war dein Lauf</h2><div class="hc-end-n">' + sm.streak + '</div><p>richtig in Folge</p>' +
    '<p class="hc-end-best">' + (nb ? 'Neue Bestmarke!' : 'Bestmarke: ' + Math.max(prev, sm.streak)) + '</p>' +
    '<p class="mg-goal">' + (MGAfter.toBeat(prev, sm.streak) ? 'Noch ' + MGAfter.toBeat(prev, sm.streak) + ' bis zu einer neuen Bestmarke' : '') + '</p>' +
    '<p class="hc-end-meta">' + sm.answered + ' Fragen gespielt' + (fmt ? ' · ' + fmt : '') + '</p>' +
    '<div class="hc-end-btns"><button type="button" class="btn" id="hc-share">Ergebnis teilen</button><button type="button" class="btn mg-practice-btn" id="hc-practice">Nur meine Fehler nochmal</button><button type="button" class="btn" id="hc-rounds">Rundenübersicht</button><button type="button" class="btn btn-primary" id="hc-again">Nochmal</button><button type="button" class="btn" id="hc-menu">Zum Menü</button></div></div>';
  document.body.appendChild(d);
  document.getElementById('hc-again').addEventListener('click', () => { d.remove(); document.getElementById('result-panel').classList.remove('show'); actualStartMode('hardcore'); });
  document.getElementById('hc-menu').addEventListener('click', toMenu);
  document.getElementById('hc-rounds').addEventListener('click', () => MGRounds.open());
  document.getElementById('hc-share').addEventListener('click', () => MGShare.result('Hardcore', [MGI18n.t('Serie') + ': ' + sm.streak]));
  document.getElementById('hc-practice').addEventListener('click', startPractice);
  syncPracticeBtns();
  document.getElementById('hc-again').focus();
}
function showDailyEnd() {
  const _de = document.getElementById('daily-end');
  if (_de && _de.classList.contains('show')) return;
  document.getElementById('game-wrapper').style.display = 'none';
  const pct = Math.round(dailyCorrect / DAILY_TOTAL * 100);
  const firstToday = !(getDailyData() || {}).done;
  saveDailyData({ done: true, score: dailyScore, correct: dailyCorrect, pct });
  if (firstToday) MGBadges.record('daily');
  const streak = getDailyStreak();
  document.getElementById('daily-streak-num').textContent = streak;
  try { const pn = document.getElementById('daily-pause-note'); const pz = getDailyStreakInfo().pauses; if (pn) { pn.hidden = !pz; pn.textContent = pz ? ((window.MGI18n && MGI18n.t) ? MGI18n.t('Serien-Pause: ein verpasster Tag pro Monat zählt nicht als Unterbrechung.') : 'Serien-Pause: ein verpasster Tag pro Monat zählt nicht als Unterbrechung.') : ''; } } catch (e) {}
  document.getElementById('daily-correct-num').textContent = dailyCorrect;
  document.getElementById('daily-pct-num').textContent = pct + '%';
  buildDailyCalendar();
  startDailyCountdown();
  syncPracticeBtns();
  document.getElementById('daily-end').classList.add('show');
  checkAchievements();
  if (streak >= 7) playSound('pb');
}

// ── Competition mode ──────────────────────────────────────────────────────────
const COMP_TOTAL     = 10;
const COMP_SPEED_MAX = 20;   // seconds per question in competition
const COMP_SPEED_PTS = 400;  // max speed bonus

let gameMode       = 'endless';
let compScore      = 0;
let compCorrect    = 0;
let compIndex      = 0;
let compStreak     = 0;
let compSpeedBonus = 0;
let compSpeedIv    = null;
let compSpeedLeft  = COMP_SPEED_MAX;
let compQStart     = 0;

// Seeded shuffle (LCG) so competition questions are the same for everyone today
function lcgShuffle(arr, seed) {
  const a = [...arr];
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function updateCompBar() {
  document.getElementById('comp-q-num').textContent = compIndex;
  document.getElementById('comp-pts').textContent   = numFmt(compScore);
}

function startCompSpeedTimer() {
  if (gameMode !== 'competition') return;
  const wrap = document.getElementById('comp-speed-wrap');
  const fill = document.getElementById('comp-speed-fill');
  const secs = document.getElementById('comp-speed-secs');
  if (!wrap) return;
  wrap.classList.add('active');
  compSpeedLeft = COMP_SPEED_MAX;
  compQStart    = Date.now();
  fill.style.transition = 'none'; fill.style.width = '100%'; fill.style.background = 'var(--green)';
  secs.textContent = COMP_SPEED_MAX + 's'; secs.className = '';
  clearInterval(compSpeedIv);
  compSpeedIv = setInterval(() => {
    compSpeedLeft = Math.max(0, COMP_SPEED_MAX - Math.floor((Date.now() - compQStart) / 1000));
    const pct = compSpeedLeft / COMP_SPEED_MAX * 100;
    fill.style.transition = 'width 1s linear';
    fill.style.width = pct + '%';
    fill.style.background = compSpeedLeft <= 5 ? '#f87171' : compSpeedLeft <= 10 ? '#fbbf24' : 'var(--green)';
    secs.textContent = compSpeedLeft + 's';
    secs.className = compSpeedLeft <= 5 ? 'danger' : compSpeedLeft <= 10 ? 'warn' : '';
    if (compSpeedLeft <= 0) stopCompSpeedTimer();
  }, 1000);
}
function stopCompSpeedTimer() {
  clearInterval(compSpeedIv); compSpeedIv = null;
  const wrap = document.getElementById('comp-speed-wrap');
  if (wrap) wrap.classList.remove('active');
}
function calcSpeedBonus() {
  if (gameMode !== 'competition') return 0;
  const elapsed = (Date.now() - compQStart) / 1000;
  return Math.round(COMP_SPEED_PTS * Math.max(0, COMP_SPEED_MAX - elapsed) / COMP_SPEED_MAX);
}
function getStreakMult() {
  if (compStreak >= 6) return 2.0;
  if (compStreak >= 5) return 1.8;
  if (compStreak >= 4) return 1.5;
  if (compStreak >= 3) return 1.25;
  return 1.0;
}
function updateStreakBadge() {
  const badge = document.getElementById('comp-streak-badge');
  if (!badge) return;
  if (compStreak >= 3) {
    const mult = getStreakMult();
    badge.textContent = '' + compStreak + 'er Streak! x' + mult.toFixed(2).replace('.00','');
    badge.classList.add('show');
  } else {
    badge.classList.remove('show');
  }
}
function getCompGrade(pct) {
  if (pct >= 95) return { g:'S', lbl:'PERFEKT!',        css:'grade-s' };
  if (pct >= 80) return { g:'A', lbl:'AUSGEZEICHNET',   css:'grade-a' };
  if (pct >= 60) return { g:'B', lbl:'GUT GEMACHT',     css:'grade-b' };
  if (pct >= 40) return { g:'C', lbl:'SOLIDE',          css:'grade-c' };
  return             { g:'D', lbl:'MEHR ÜBEN!',      css:'grade-d' };
}

// ── Verlauf gesehener Fragen (sitzungsuebergreifend, letzte 300 IDs) ──────────
const SEEN_KEY = 'mg_seen', SEEN_MAX = 300;
function seenLoad() {
  try { const a = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function seenAdd(id) {
  if (id == null) return;
  let a = seenLoad().filter(x => x !== id);
  a.push(id);
  if (a.length > SEEN_MAX) a = a.slice(-SEEN_MAX);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(a)); } catch (e) {}
}
// Reihenfolge ohne Zuruecklegen: ungesehene zuerst (gemischt), danach gesehene, aelteste zuerst
function freshOrder(indices) {
  const open = indices.filter(ix => !isBlocked(allQuestions[ix]));
  if (open.length) indices = open;
  const age = new Map(seenLoad().map((id, i) => [id, i]));
  const fresh = [], old = [];
  indices.forEach(ix => { (age.has(allQuestions[ix].id) ? old : fresh).push(ix); });
  fresh.sort(() => Math.random() - 0.5);
  old.sort((a, b) => age.get(allQuestions[a].id) - age.get(allQuestions[b].id));
  return diversify(fresh.concat(old));
}
// Reihenfolge so umstellen, dass nie mehr als 2 Fragen derselben Vorlage direkt aufeinander folgen (Verlauf bleibt erhalten)
function diversify(order) {
  const tpl = ix => MGRanked.templateKey(allQuestions[ix]);
  const res = [], rest = order.slice();
  while (rest.length) {
    const t1 = res.length ? tpl(res[res.length - 1]) : null, t2 = res.length > 1 ? tpl(res[res.length - 2]) : null;
    let k = 0;
    if (t1 && t1 === t2) { k = rest.findIndex(ix => tpl(ix) !== t1); if (k < 0) k = 0; }
    res.push(rest.splice(k, 1)[0]);
  }
  return res;
}

// ── Ranked: Profil, MMR-Update, Persistenz ───────────────────────────────────
const RANKED_LOCAL_KEY = 'mg_ranked';
let rankedProfile = null;
let rankedRun = { start: 0, delta: 0, answered: 0, correct: 0 };
let compUsed = new Set();
let compPicked = [];   // bisher gezogene Fragen des Ranked-Laufs (Diversitaetsregeln)
let _rankedCloudAt = 0;

function rankedEnsure() {
  if (!rankedProfile) {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(RANKED_LOCAL_KEY) || 'null'); } catch (e) {}
    rankedProfile = MGRanked.normalizeProfile(o);
  }
  return rankedProfile;
}
function rankedSaveLocal() {
  try { localStorage.setItem(RANKED_LOCAL_KEY, JSON.stringify(rankedProfile)); } catch (e) {}
}
// Cloud: pro Account Dokument ranked/{uid}; gedrosselt (force = sofort)
let _rankedApiAt = 0;
function rankedGid() {
  try {
    let g = localStorage.getItem('mg_gid');
    if (!g) {
      g = Array.from(crypto.getRandomValues(new Uint8Array(12))).map(b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('mg_gid', g);
    }
    return g;
  } catch (e) { return null; }
}
// Server-Fallback der Rankliste (funktioniert ohne Firestore-Regeln, auch fuer Gaeste)
async function rankedPostApi(force) {
  if (rankedSrv && rankedSrv.active) return;   // Rangliste fuehrt der Server
  if (!rankedProfile || rankedProfile.answered < 1) return;
  const now = Date.now();
  if (!force && now - _rankedApiAt < 6000) return;
  _rankedApiAt = now;
  let name = '';
  try { name = localStorage.getItem('mg_player_name') || ''; } catch (e) {}
  if (currentUser && currentUser.displayName) name = currentUser.displayName;
  const body = { name: name || 'Gast', gid: rankedGid(), mmr: rankedProfile.mmr,
                 lastPlayedDay: rankedProfile.lastPlayedDay || '', mmrToday: rankedProfile.mmrToday || 0 };
  if (currentUser && currentUser.uid && !isGuest) { body.uid = currentUser.uid; try { body.idToken = await currentUser.getIdToken(); } catch (e) {} }
  fetch('api/ranked', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => r.ok ? r.json() : null)
    .then(j => { if (j && j.key) { try { localStorage.setItem('mg_ranked_key', j.key); } catch (e) {} } })
    .catch(() => {});
}

// Beim Laden des Menues: vorhandenes lokales Profil einmal melden (Server-Fallback und, falls angemeldet, Cloud)
let _rankedSynced = false;
function rankedSyncOnce() {
  if (_rankedSynced) return;
  try {
    const p = rankedEnsure();
    if (!p || p.answered < 1) return;
    _rankedSynced = true;
    rankedSaveCloud(true);
  } catch (e) { console.warn('rankedSyncOnce:', e); }
}

async function rankedSaveCloud(force) {
  rankedPostApi(force);
  if (!currentUser || !fbDb || isGuest || !rankedProfile) return;
  const now = Date.now();
  if (!force && now - _rankedCloudAt < 4000) return;
  _rankedCloudAt = now;
  try {
    const info = MGRanked.rankInfo(rankedProfile.mmr);
    await fbDb.collection('ranked').doc(currentUser.uid).set({
      uid: currentUser.uid,
      displayName: (currentUser.displayName || 'Spieler').slice(0, 40),
      photoURL: currentUser.photoURL || null,
      mmr: rankedProfile.mmr, peak: rankedProfile.peak,
      games: rankedProfile.games, answered: rankedProfile.answered, correct: rankedProfile.correct,
      rank: info.rankId, tier: info.rankId, division: info.tier,
      lastPlayedDay: rankedProfile.lastPlayedDay || '', mmrToday: rankedProfile.mmrToday || 0,
      history: MGRanked.normalizeHistory(rankedProfile.history),
      lastDate: getDateKey(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) { console.warn('rankedSaveCloud:', e); }
}
async function loadRankedCloud() {
  if (!currentUser || !fbDb) return;
  try {
    const snap = await fbDb.collection('ranked').doc(currentUser.uid).get();
    const local = rankedEnsure();
    if (snap.exists) {
      const cloud = MGRanked.normalizeProfile(snap.data());
      // Cloud ist massgeblich; lokal nur uebernehmen, wenn dort mehr gespielt wurde (z. B. als Gast gestartet)
      if (cloud.answered >= local.answered) { rankedProfile = cloud; rankedSaveLocal(); }
      else rankedSaveCloud(true);
    } else if (local.answered > 0) {
      rankedSaveCloud(true);
    }
  } catch (e) { console.warn('loadRankedCloud:', e); }
}

// Ergebnis einer Frage -> MMR. Ergebnisfaktor: Erstversuch 1.0, -0.15 je Fehlversuch, -0.1 je Tipp (min 0.4)
// ── Server-validierter Ranked-Lauf (Anti-Cheat) ─────────────────────────────────
// Fragen ohne Loesung (/api/ranked/next), Pruefung, Tipps und MMR-Berechnung laufen auf dem Server; das Profil kommt signiert zurueck.
let rankedSrv = null;      // { runId, active, final }
let _srvBusy = false;
async function srvPost(path, body) {
  // 429 (zu schnell) wurde nicht verarbeitet: bis zu 4 Wiederholungen, damit keine gueltige Antwort verloren geht
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch('api/ranked/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.status === 429 && i < 4) { await new Promise(res => setTimeout(res, 700 * (i + 1))); continue; }
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  }
  return null;
}
async function rankedSrvStart() {
  const p = rankedEnsure();
  let name = '', token = '';
  try { name = localStorage.getItem('mg_player_name') || ''; token = localStorage.getItem('mg_ranked_token') || ''; } catch (e) {}
  if (currentUser && currentUser.displayName) name = currentUser.displayName;
  const body = { name: name || 'Gast', gid: rankedGid(), profile: p, history: p.history, token: token, seen: seenLoad().slice(-1500) };
  if (currentUser && currentUser.uid && !isGuest) { body.uid = currentUser.uid; try { body.idToken = await currentUser.getIdToken(); } catch (e) {} }
  if (window.MGCraftBuild && window.CraftCheck && typeof craftModePref === 'function' && craftModePref() !== 'guess') body.build = true;   // Server darf Bau-Aufgaben liefern (ohne Loesung im Payload)
  let j = await srvPost('start', body);
  if ((!j || !j.ok) && body.uid && currentUser) { try { body.idToken = await currentUser.getIdToken(true); j = await srvPost('start', body); } catch (e) {} }
  if (!j || !j.ok || !j.runId) return false;
  rankedSrv = { runId: j.runId, active: true, final: null };
  rankedProfile = MGRanked.normalizeProfile(j.profile);       // Server ist massgeblich
  try { localStorage.setItem('mg_ranked_token', j.token || ''); if (j.key) localStorage.setItem('mg_ranked_key', j.key); } catch (e) {}
  rankedSaveLocal();
  return true;
}
async function rankedSrvNext() {
  const j = await srvPost('next', { runId: rankedSrv.runId });
  return j && j.ok && j.question ? j.question : null;
}
// Antwort (oder Zeitablauf) melden. Rueckgabe: Server-Antwort oder null bei Verbindungsfehler.
async function rankedSrvAnswer(val, timeout, grid) {
  const j = await srvPost('answer', timeout ? { runId: rankedSrv.runId, timeout: true } : (grid ? { runId: rankedSrv.runId, grid: grid } : { runId: rankedSrv.runId, answer: val }));
  if (!j || !j.ok) return null;
  if (j.final) {
    rankedSrv.final = j;
    question.answer = j.answer;
    question.funFact = j.funFact || '';
    if (j.en) question.en = Object.assign({}, question.en || {}, j.en);   // englische Aufloesung (Ranked)
    if (j.tr) question.tr = Object.assign({}, question.tr || {}, j.tr);   // tuerkische Aufloesung (Ranked)
    question.acceptedAnswers = j.acceptedAnswers || [];
    if (j.solutionGrid) question.solution = { shapeless: false, grid: j.solutionGrid.map(row => row.map(k => k ? [k] : null)) };   // fuer die Aufloesungsanzeige
  }
  return j;
}
function srvBuildFeedback(r) {
  if (r.valid === false) return { correct: false, invalid: true, arrow: MGIcon.html('px.ask', 16), cls: 'fb-wrong', text: 'Lege zuerst Zutaten ins Raster' };
  _buildSrvDiff = r.diff || null;
  if (r.final ? r.correct : false) return { correct: true, text: 'Richtig!', arrow: MGIcon.html('px.check', 16), cls: 'fb-correct' };
  return { correct: false, text: r.diff ? r.diff.correct + ' von ' + r.diff.total + ' Slots richtig' : 'Falsch', arrow: MGIcon.html('px.cross', 16), cls: 'fb-wrong' };
}
function srvFeedback(r) {
  if (!r.valid) return { correct: false, invalid: true, arrow: MGIcon.html('px.ask', 16), cls: 'fb-wrong', text: question.type === 'number' ? 'Bitte eine Zahl eingeben' : 'Bitte eine Antwort eingeben' };
  if (r.correct) return { correct: true, text: 'Richtig!', arrow: MGIcon.html('px.check', 16), cls: 'fb-correct' };
  if (question.type === 'number' && r.dir) {
    const higher = r.dir === 'high';
    return { correct: false, text: (higher ? 'Zu hoch' : 'Zu niedrig') + (r.close ? ' – aber nah dran!' : ''), arrow: MGIcon.html(higher ? 'px.down' : 'px.up', 16), cls: r.close ? 'fb-close' : (higher ? 'fb-high' : 'fb-low') };
  }
  return { correct: false, text: 'Falsch – versuch nochmal!', arrow: MGIcon.html('px.cross', 16), cls: 'fb-wrong' };
}
function rankedSrvApply() {
  const f = rankedSrv.final; rankedSrv.final = null;
  if (f.notCounted && !rankedSrv.warned) { rankedSrv.warned = true; showToast('Lauf wird nicht gewertet: Antworten kamen unnatürlich schnell.', 4000); }
  const r = Object.assign({}, f.result, { profile: MGRanked.normalizeProfile(f.profile) });
  rankedProfile = r.profile;
  try { localStorage.setItem('mg_ranked_token', f.token || ''); } catch (e) {}
  return r;
}

async function rankedAnswered(correct) {
  if (rankedSrv && rankedSrv.active && rankedSrv.final) {
    const r = rankedSrvApply();
    MGBadges.record('rank', { promoted: r.promoted, demoted: r.demoted, before: r.before && r.before.mmr, after: r.after && r.after.mmr });
    rankedProfile.lastDate = getDateKey();
    rankedRun.delta += r.delta; rankedRun.answered++; if (correct) rankedRun.correct++;
    rankedSaveLocal();
    if (rankedRun.answered === COMP_TOTAL) MGBadges.record('ranked_game', { correct: rankedRun.correct, total: COMP_TOTAL });
    rankedSaveCloud(false);
    window.lastRanked = r;
    try { document.dispatchEvent(new CustomEvent('mg:ranked', { detail: r })); } catch (e) {}
    return;
  }
  const p = rankedEnsure();
  const q = question || {};
  const wrong = Math.max(0, attempts - (correct ? 1 : 0));
  const result = correct ? Math.max(0.4, 1 - 0.15 * wrong - 0.1 * (questionHints || 0)) : 0;
  const speedFrac = correct ? Math.max(0, Math.min(1, calcSpeedBonus() / COMP_SPEED_PTS)) : 0;
  const r = MGRanked.applyAnswer(p, q.rating, result, { speedFrac: speedFrac, streak: compStreak });
  rankedProfile = r.profile;
  MGBadges.record('rank', { promoted: r.promoted, demoted: r.demoted, before: r.before && r.before.mmr, after: r.after && r.after.mmr });
  rankedProfile.lastDate = getDateKey();
  rankedRun.delta += r.delta; rankedRun.answered++; if (correct) rankedRun.correct++;
  if (rankedRun.answered === COMP_TOTAL) {
    rankedProfile.games += 1;
    rankedProfile = MGRanked.recordRun(rankedProfile, { delta: rankedRun.delta, correct: rankedRun.correct, total: COMP_TOTAL });
  }
  rankedSaveLocal();
  if (rankedRun.answered === COMP_TOTAL) MGBadges.record('ranked_game', { correct: rankedRun.correct, total: COMP_TOTAL });
  rankedSaveCloud(false);
  window.lastRanked = r;
  try { document.dispatchEvent(new CustomEvent('mg:ranked', { detail: r })); } catch (e) {}
}
// Textfallback fuer die Anzeige (Frontend kann das Event 'mg:ranked' / window.lastRanked eigenstaendig darstellen)
function rankIngots(info, size) {
  // Division I/II/III = 1/2/3 kleine Barren (Diamond = Diamant, Netherite = Netherite-Barren); aria-label z. B. "Copper 3"
  const n = Math.max(1, Math.min(3, info.tier || 1));
  let h = '';
  for (let i = 0; i < n; i++) h += rankBadge(info, size || 18);
  return '<span class="rk-ingots" role="img" aria-label="' + escHtml(info.name + ' ' + n) + '">' + h + '</span>';
}
function rankBadge(info, size) {
  // Rang-Badge: Barren-/Diamant-Textur (Netherite: netherite_ingot, Diamond: diamond)
  const tex = info.texture === 'diamond' ? 'item/diamond' : 'item/' + info.texture;
  return '<img class="mc-icon" src="assets/mc/' + tex + '.png" width="' + (size || 24) + '" height="' + (size || 24) + '" alt="" onerror="this.hidden=true">';
}
function showRankUp(info, promoted) {
  const old = document.getElementById('rankup'); if (old) old.remove();
  const o = document.createElement('div');
  o.id = 'rankup'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Rang ' + info.label);
  const roman = ['', 'I', 'II', 'III'][info.tier] || '';
  o.innerHTML = '<button type="button" class="mg-close mg-close-abs" aria-label="Schließen"></button><div class="ru-flash"></div><div class="ru-ring"></div>' +
    '<div class="ru-badge">' + rankBadge(info, 128) + '</div>' +
    '<div class="ru-title">' + (promoted ? 'RANG AUFGESTIEGEN' : 'NEUER RANG') + '</div>' +
    '<div class="ru-name">' + escHtml(info.name) + ' <span>' + roman + '</span></div>' +
    '<div class="rk-bar ru-bar"><i style="width:0%"></i></div>' +
    '<div class="ru-hint">Klicken oder Taste zum Überspringen</div>';
  document.body.appendChild(o);
  MGAudio.play('rankup');
  const bar = o.querySelector('.ru-bar i'), pct = Math.round((info.progress || 0) * 100);
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = pct + '%'; }));
  let done = false;
  function close() { if (done) return; done = true; document.removeEventListener('keydown', close); o.classList.add('out'); setTimeout(() => o.remove(), 250); }
  o.addEventListener('click', close); document.addEventListener('keydown', close);
  setTimeout(close, 2800);
}
document.addEventListener('mg:ranked', function (e) {
  const d = e.detail;
  if (d && d.promoted && d.after) setTimeout(() => showRankUp(d.after, true), 400);
});

function rankedNote() {
  if (gameMode !== 'competition' || !window.lastRanked) return;
  const r = window.lastRanked;
  const el = document.getElementById('pts-earned');
  if (!el || document.getElementById('ranked-note')) return;
  const a = r.after, d = r.delta;
  const s = document.createElement('div');
  s.id = 'ranked-note';
  s.setAttribute('role', 'status');
  const sign = d > 0 ? '+' : d < 0 ? '−' : '±';
  const prog = a.next ? Math.round(a.progress * 100) : 100;
  s.innerHTML = '<div class="rk-row">' + rankIngots(a, 22) +
    '<span class="rk-label">' + escHtml(a.name) + '</span>' +
    '<span class="rk-delta ' + (d >= 0 ? 'plus' : 'minus') + '">' + sign + Math.abs(d) + ' MMR</span>' +
    '<span class="rk-mmr">' + a.mmr + '</span></div>' +
    '<div class="rk-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + prog + '"><i style="width:' + prog + '%"></i></div>' +
    '<div class="rk-sub">' + (a.next ? 'Noch ' + a.toNext + ' MMR bis ' + escHtml(a.nextName) : 'Höchster Rang erreicht') +
    (r.promoted ? ' · Aufstieg zu ' + escHtml(a.label) : r.demoted ? ' · Abstieg zu ' + escHtml(a.label) : '') + '</div>';
  el.parentNode.insertBefore(s, el.nextSibling);
}

function showCompEnd(score, correct, total) {
  stopCompSpeedTimer();
  compStreak = 0; updateStreakBadge();

  const pct = Math.round(correct / total * 100);
  document.getElementById('ce-score').textContent   = numFmt(score);
  document.getElementById('ce-correct').textContent = correct;
  document.getElementById('ce-total').textContent   = total;
  document.getElementById('ce-pct').textContent     = pct + '%';

  // Grade
  const gr = getCompGrade(pct);
  const grEl = document.getElementById('ce-grade');
  const grLb = document.getElementById('ce-grade-label');
  if (grEl) { grEl.textContent = gr.g; grEl.className = 'ce-grade ' + gr.css; }
  if (grLb) grLb.textContent = gr.lbl;

  // Speed bonus
  const spEl = document.getElementById('ce-speed-bonus');
  if (spEl) spEl.textContent = compSpeedBonus > 0 ? 'Speed-Bonus gesamt: +' + numFmt(compSpeedBonus) + ' Pkt.' : '';

  // Rekord nur gegenueber der bisherigen Bestmarke dieses Geraets
  const prevBest = parseInt(localStorage.getItem('mg_ranked_best'), 10) || 0;
  const pbEl = document.getElementById('ce-pb-banner');
  if (pbEl) pbEl.style.display = MGAfter.isRecord(prevBest, score) ? '' : 'none';
  if (score > prevBest) { try { localStorage.setItem('mg_ranked_best', String(score)); } catch (e) {} }
  const rank = MGRanked.rankInfo(rankedEnsure().mmr);
  document.getElementById('ce-goal').textContent = MGAfter.rankGoal(rank);
  document.getElementById('ce-share').onclick = () => MGShare.result('Ranked', [correct + '/' + total, MGI18n.t('Punkte') + ': ' + score, rank.label]);
  syncPracticeBtns();

  document.getElementById('comp-end').classList.remove('hidden');

  const ceNote = document.getElementById('ce-lb-note');
  if (ceNote) ceNote.textContent = 'Ranked-Lauf abgeschlossen: ' + (rankedRun.delta >= 0 ? '+' : '') + rankedRun.delta + ' MMR';

  rankedSaveCloud(true);
}

// ── Category filter state (solo) ──────────────────────────────────────────────
let soloSelectedCats = new Set();
let pendingMode = null;

const SOLO_ALL_CATEGORIES = [
  'Mobs','Blöcke','Items','Crafting','Redstone','Verzauberungen',
  'Tränke','Dimensionen','Biome','Essen & Nahrung','Erze & Ressourcen',
  'Strukturen','Gameplay','Spielmechanik','Geschichte & Updates',
  'Weltgenerierung','Hardcore-Wissen','Dorfbewohner'
];

function buildSoloCatChips() {
  const wrap = document.getElementById('cat-chips-solo');
  if (!wrap) return;
  wrap.innerHTML = '';
  SOLO_ALL_CATEGORIES.forEach(cat => {
    const chip = document.createElement('div');
    chip.className = 'cat-chip' + (soloSelectedCats.has(cat) ? ' selected' : '');
    chip.textContent = MGQ.cat(cat);
    chip.addEventListener('click', () => {
      if (soloSelectedCats.has(cat)) { soloSelectedCats.delete(cat); chip.classList.remove('selected'); }
      else { soloSelectedCats.add(cat); chip.classList.add('selected'); }
      updateCatHint();
    });
    wrap.appendChild(chip);
  });
  updateCatHint();
}

function updateCatHint() {
  const hint = document.getElementById('cat-count-hint');
  if (!hint) return;
  if (soloSelectedCats.size === 0) {
    hint.textContent = 'Alle ' + allQuestions.length + ' Fragen aktiv (keine Filterung)';
  } else {
    const count = allQuestions.filter(q => soloSelectedCats.has(q.category)).length;
    hint.textContent = count + ' Fragen in ' + soloSelectedCats.size + ' Kategorie(n)';
  }
}

function closeCatScreen() {
  document.getElementById('cat-screen').classList.add('hidden');
  document.getElementById('mode-screen').classList.remove('hidden');
  pendingMode = null;
}

function playNow() {   // 1 Klick: Endlos mit allen Kategorien
  if (!allQuestions.length) { (window.questionsReady || Promise.resolve()).then(() => { if (allQuestions.length) playNow(); }); return; }
  document.getElementById('mode-screen').classList.add('hidden');
  soloSelectedCats.clear(); pendingMode = 'endless';
  actualStartMode('endless');
}
function startSoloWithCategories() {
  document.getElementById('cat-screen').classList.add('hidden');
  actualStartMode(pendingMode);
}

// ── Countdown ──────────────────────────────────────────────────────────────────
function showCountdown(callback) {
  const overlay = document.getElementById('countdown-overlay');
  const numEl   = document.getElementById('countdown-num');
  const lblEl   = document.getElementById('countdown-label');
  if (!overlay) { callback(); return; }
  overlay.classList.add('active');
  const steps  = ['3','2','1','GO!'];
  const labels = ['Bereit machen…','Gleich los…','Jetzt!','Viel Erfolg!'];
  let i = 0, cdT = 0, cdDone = false;
  function finishCd() { if (cdDone) return; cdDone = true; clearTimeout(cdT); overlay.removeEventListener('click', finishCd); overlay.classList.remove('active'); callback(); }
  overlay.addEventListener('click', finishCd);   // Tippen ueberspringt den Countdown
  function tick() {
    numEl.className = '';
    void numEl.offsetWidth;
    numEl.textContent = steps[i];
    lblEl.textContent  = labels[i];
    if (window.MGAudio) MGAudio.countdown(i);
    numEl.className   = (i < 3) ? 'cd-pop' : 'cd-go';
    if (i < 3) { i++; cdT = setTimeout(tick, 330); }
    else {
      cdT = setTimeout(() => {
        numEl.className = 'cd-out';
        cdT = setTimeout(finishCd, 150);
      }, 250);
    }
  }
  tick();
}

function craftModePref() { try { var v = localStorage.getItem('mg_craft_mode'); return (v === 'build' || v === 'mix') ? v : 'guess'; } catch (e) { return 'guess'; } }
function openCraftMode() {
  const d = document.getElementById('craft-mode-dialog'), cur = craftModePref();
  d.querySelectorAll('.cm-opt').forEach(b => { const on = b.dataset.m === cur; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
  d.classList.add('show');
  const f = d.querySelector('.cm-opt[aria-checked="true"]'); if (f) f.focus();
}
function closeCraftMode() { document.getElementById('craft-mode-dialog').classList.remove('show'); }
(function () {
  const d = document.getElementById('craft-mode-dialog'); if (!d) return;
  d.addEventListener('click', e => {
    const b = e.target.closest('.cm-opt');
    if (b) { d.querySelectorAll('.cm-opt').forEach(x => { const on = x === b; x.setAttribute('aria-checked', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; }); try { localStorage.setItem('mg_craft_mode', b.dataset.m); } catch (er) {} }
    else if (e.target === d) closeCraftMode();
  });
  d.addEventListener('keydown', e => {
    const opts = [...d.querySelectorAll('.cm-opt')], i = opts.indexOf(document.activeElement);
    if (e.key === 'Escape') { closeCraftMode(); e.stopPropagation(); }
    else if (i >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft')) { e.preventDefault(); const n = opts[(i + (/Down|Right/.test(e.key) ? 1 : opts.length - 1)) % opts.length]; n.focus(); n.click(); }
  });
  document.getElementById('cm-go').addEventListener('click', () => { closeCraftMode(); selectMode('crafting', true); });
})();
function selectMode(mode, craftChosen) {
  if (mode === 'crafting' && !craftChosen) { openCraftMode(); return; }
  if (!allQuestions.length) {
    const _T = (s) => (window.MGI18n && MGI18n.t) ? MGI18n.t(s) : s;   /* S3: sichtbarer Lade-Hinweis direkt nach dem Klick */
    let _h = document.getElementById('mg-slowhint');
    if (!_h) { _h = document.createElement('div'); _h.id = 'mg-slowhint'; _h.setAttribute('role', 'status'); const sp = document.createElement('span'); sp.className = 'sp'; const tx = document.createElement('span'); tx.id = 'mg-slowhint-t'; tx.textContent = _T('Fragen werden geladen…'); _h.appendChild(sp); _h.appendChild(tx); document.body.appendChild(_h); setTimeout(() => { const t = document.getElementById('mg-slowhint-t'); if (t) t.textContent = _T('Verbindung langsam… Die Fragen werden noch geladen.'); }, 6000); }
    (window.questionsReady || Promise.resolve()).then(() => { const h = document.getElementById('mg-slowhint'); if (h) h.remove(); if (allQuestions.length) selectMode(mode); });
    return;
  }
  document.getElementById('mode-screen').classList.add('hidden');
  pendingMode = mode;
  // Kategorie-Auswahl vor dem Endlosmodus (fuer alle)
  if (mode === 'endless') {
    buildSoloCatChips();
    document.getElementById('cat-screen').classList.remove('hidden');
  } else {
    actualStartMode(mode);
  }
}

function actualStartMode(mode) {
  loadBlocked();   // fuer die naechste Runde auffrischen
  if (mode === 'tf') {
    const tp = allQuestions.map((q, i) => q.fmt === 'tf' ? i : -1).filter(i => i !== -1);
    if (!tp.length) { showToast('Wahr-oder-Mythos-Fragen sind noch nicht geladen.', 3500); document.getElementById('mode-screen').classList.remove('hidden'); return; }
    questionOrder = freshOrder(tp); currentIndex = 0;
  }
  // Crafting-Modus: nur Fragen vom Typ crafting
  if (mode === 'crafting') {
    // Untermodus 'Selber bauen': nur baubare Raetsel (Loesung vorhanden und eindeutig); 'Mix'/'Erraten': alle
    const _cm = (typeof craftModePref === 'function') ? craftModePref() : 'guess';
    let cr = allQuestions.map((q, i) => q.type === 'crafting' && (_cm !== 'build' || (q.buildable && q.solution)) ? i : -1).filter(i => i !== -1);
    if (!cr.length) cr = allQuestions.map((q, i) => q.type === 'crafting' ? i : -1).filter(i => i !== -1);
    questionOrder = freshOrder(cr);
    currentIndex = 0;
  }
  // Apply category filter for endless mode
  if (mode === 'endless' && soloSelectedCats.size > 0) {
    const filtered = allQuestions
      .map((q,i) => soloSelectedCats.has(q.category) ? i : -1)
      .filter(i => i !== -1);
    questionOrder = filtered.length > 0
      ? freshOrder(filtered)
      : freshOrder([...Array(allQuestions.length).keys()]);
    currentIndex = 0;
  }

  gameMode       = mode;
  if (window.MGRounds) MGRounds.reset();
  MAX_ATTEMPTS   = 3;
  try { if (window.MGRules) MGRules.coach(mode); } catch (e) {}
  { const _dy = document.getElementById('dy-bar'); if (_dy) _dy.hidden = (mode !== 'daily'); }
  { document.getElementById('pr-bar').hidden = (mode !== 'practice'); if (mode === 'practice') { document.getElementById('pr-n').textContent = '1'; document.getElementById('pr-total').textContent = questionOrder.length; } const _hb = document.getElementById('hc-bar'); if (_hb) _hb.hidden = (mode !== 'hardcore'); const _cb = document.getElementById('ch-bar'); if (_cb) _cb.hidden = (mode !== 'challenge'); }
  if (mode === 'hardcore') { hcState = MGModes.hardcore.newState(); hcVariant = 'guess'; }
  sessionPoints  = 0;
  questionPoints = 0;
  compStreak     = 0;
  compSpeedBonus = 0;
  jokersLeft     = MAX_JOKERS;
  stopCompSpeedTimer();
  stopBlitzTimer();
  updateStreakBadge();
  renderJokerTokens();
  const _pb = document.getElementById('ce-pb-banner');
  if (_pb) _pb.style.display = 'none';
  document.getElementById('sess-points').textContent = '0';

  if (mode === 'competition') {
    // Ranked: kein Versuchslimit, Fortschritt ueber MMR (siehe ranked.js / MGRanked)
    const rinfo = MGRanked.rankInfo(rankedEnsure().mmr);
    const tagEl = document.getElementById('comp-mode-tag');
    if (tagEl) tagEl.textContent = rinfo.label + ' · ' + rinfo.mmr + ' MMR';
    const dtag = document.getElementById('daily-mode-tag');
    if (dtag) {
      const dd = getDailyData();
      dtag.textContent = dd && dd.done ? 'Erledigt' : 'Täglich';
    }
    compUsed = new Set();
    compPicked = [];
    rankedSrv = null;
    rankedRun = { start: rankedEnsure().mmr, delta: 0, answered: 0, correct: 0 };
    compIndex   = 0; compScore = 0; compCorrect = 0;
    document.getElementById('comp-bar').classList.add('show');
    updateCompBar();
  } else if (mode === 'blitz') {
    document.getElementById('comp-bar').classList.remove('show');
    blitzCorrect = 0; blitzAnswered = 0; blitzScore = 0;
    questionOrder = freshOrder([...Array(allQuestions.length).keys()]);
    currentIndex = 0;
  } else if (mode === 'daily') {
    document.getElementById('comp-bar').classList.remove('show');
    const dd = getDailyData();
    if (dd && dd.done) {
      // Already done today — show result directly
      dailyCorrect = dd.correct || 0;
      dailyScore   = dd.score || 0;
      showCountdown(() => { showDailyEnd(); }); return;
    }
    dailyIndex = 0; dailyCorrect = 0; dailyScore = 0;
    const dailySeed = parseInt(getDailyKey().replace(/[^0-9]/g,''), 10);
    const pool = [...Array(allQuestions.length).keys()];
    // Erst mischen, dann nur gesperrte Plaetze durch die naechsten aus derselben Liste ersetzen (alle anderen bleiben gleich)
    const shuffled = lcgShuffle(pool, dailySeed);
    let spare = DAILY_TOTAL;
    dailyOrder = shuffled.slice(0, DAILY_TOTAL).map(ix => {
      if (!isBlocked(allQuestions[ix])) return ix;
      while (spare < shuffled.length && isBlocked(allQuestions[shuffled[spare]])) spare++;
      return spare < shuffled.length ? shuffled[spare++] : ix;
    });
  } else if (mode === 'challenge') {
    document.getElementById('comp-bar').classList.remove('show');
    questionOrder = freshOrder([...Array(allQuestions.length).keys()]);
    currentIndex = 0;
  } else {
    document.getElementById('comp-bar').classList.remove('show');
  }

  // Show 3-2-1 countdown, then start game
  showCountdown(() => {
    document.getElementById('game-wrapper').style.display = 'block';
    if (mode === 'blitz') startBlitzTimer();
    loadNextQuestion();
  });
}



// ── User menu toggle ─────────────────────────────────────────────────────────
function toggleUserMenu() {
  const menu = document.getElementById('user-menu');
  menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
}
document.addEventListener('click', function(e) {
  const chip = document.getElementById('user-chip');
  const menu = document.getElementById('user-menu');
  if (menu && chip && !chip.contains(e.target) && !menu.contains(e.target)) {
    menu.style.display = 'none';
  }
});

// ── Auth button listeners (v2) ────────────────────────────────────────────────
document.getElementById('btn-google-signin').addEventListener('click', signInGoogle);
function guestChosen() { try { return sessionStorage.getItem('mg_guest_chosen') === '1'; } catch (e) { return false; } }
document.getElementById('btn-guest-play').addEventListener('click', function() {
  isGuest = true; try { sessionStorage.setItem('mg_guest_chosen', '1'); } catch (e) {}   // spaete Firebase-Antwort darf das Anmeldefenster nicht wieder oeffnen
  finishAuth();
});


// ── animateCard ──────────────────────────────────────────────────────────────
function animateCard(type) {
  const card = document.getElementById('question-text');
  if (type === 'correct') {
    card.classList.remove('shake');
    card.classList.add('flash-correct');
    setTimeout(() => card.classList.remove('flash-correct'), 700);
  } else {
    card.classList.remove('shake');
    void card.offsetWidth;
    card.classList.add('shake');
    setTimeout(() => card.classList.remove('shake'), 500);
  }
}

// ── Theme toggle ──────────────────────────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('mg_theme') || 'dark';
  if (saved === 'light') document.documentElement.setAttribute('data-theme', 'light');
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.innerHTML = MGIcon.html(saved === 'light' ? 'px.moon' : 'px.sun', 20);
  btn.addEventListener('click', () => {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    if (isLight) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('mg_theme', 'dark');
      btn.innerHTML = MGIcon.html('px.sun', 20);
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('mg_theme', 'light');
      btn.innerHTML = MGIcon.html('px.moon', 20);
    }
  });
}

// ── Background canvas ─────────────────────────────────────────────────────────
function initBgCanvas() {
  return; // Hintergrund-Animation entfernt (Design-Brief)
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const EMOJI = [];
  let W, H, blocks = [];
  function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; }
  function spawn() {
    return { x: Math.random()*W, y: -40, size: 14+Math.random()*18,
      speed: 0.4+Math.random()*0.7, drift: (Math.random()-0.5)*0.3,
      rot: Math.random()*Math.PI*2, rotSpeed: (Math.random()-0.5)*0.015,
      char: EMOJI[Math.floor(Math.random()*EMOJI.length)], opacity: 0.3+Math.random()*0.7 };
  }
  function tick() {
    ctx.clearRect(0,0,W,H);
    if (blocks.length < 22) blocks.push(spawn());
    blocks = blocks.filter(b => b.y < H+60);
    for (const b of blocks) {
      b.y += b.speed; b.x += b.drift; b.rot += b.rotSpeed;
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(b.rot);
      ctx.globalAlpha = b.opacity; ctx.font = b.size+'px serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(b.char, 0, 0); ctx.restore();
    }
    requestAnimationFrame(tick);
  }
  resize(); window.addEventListener('resize', resize);
  for (let i=0; i<15; i++) { const b=spawn(); b.y=Math.random()*H; blocks.push(b); }
  tick();
}


// ── Auth button listeners ─────────────────────────────────────────────────────
document.getElementById('btn-google-signin').addEventListener('click', signInGoogle);
document.getElementById('btn-guest-play').addEventListener('click', function() {
  isGuest = true; finishAuth();
});

// ── Sound: ein Modul (mg-audio.js) ──────────────────────────────────────
let _soundOn = MGAudio.isOn();
function playSound(type) {
  // Zuordnung: richtig -> orb, falsch -> anvil, Joker -> totem. Andere Ereignisse sind still.
  if (type === 'correct' || type === 'wrong' || type === 'joker') MGAudio.play(type);
  if ((type === 'correct' || type === 'wrong') && window.MGDevice) MGDevice.buzz(type === 'correct');
}
function toggleSound() {
  _soundOn = !_soundOn;
  MGAudio.setOn(_soundOn);
  const btn = document.getElementById('sound-toggle');
  if (btn) { btn.innerHTML = MGIcon.html('ui.sound', 24, 'Ton'); btn.className = 'sound-btn' + (_soundOn ? ' on' : ''); }
  if (_soundOn) MGAudio.play('correct');
}

// ── Flash effect (blitz correct) ──────────────────────────────────────────────
function triggerFlash() {
  const card = document.getElementById('question-text');
  if (!card) return;
  card.style.boxShadow = '0 0 0 3px var(--green)';
  setTimeout(() => card.style.boxShadow = '', 300);
}

// ── Category stats (local) ────────────────────────────────────────────────────
function getCatStats() {
  try { return JSON.parse(localStorage.getItem('mg_cat_stats') || '{}'); } catch(e) { return {}; }
}
function saveCatStats(s) { localStorage.setItem('mg_cat_stats', JSON.stringify(s)); }

function recordCatStat(cat, correct) {
  if (!cat || gameMode === 'practice') return;
  const s = getCatStats();
  if (!s[cat]) s[cat] = { c: 0, t: 0 };
  s[cat].t++;
  if (correct) s[cat].c++;
  saveCatStats(s);
  MGLearn.record(cat, correct);
  MGBadges.record('answer', { correct: !!correct, category: cat, rating: (typeof question !== 'undefined' && question) ? question.rating : 0 });
  // Anonyme Trefferquote (nur Zaehler, keine Nutzer-ID), fire-and-forget
  try {
    if (typeof question !== 'undefined' && question && question.id) {
      fetch('/api/stats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ questionId: Number(question.id), correct: !!correct, attempts: Math.max(1, Math.min(10, (typeof attempts === 'number' ? attempts : 0) + 0 || 1)) }) }).catch(function () {});
    }
  } catch (e) {}
}

function showCatStats() {
  const list = document.getElementById('cat-stat-list');
  if (!list) return;
  MGLearn.render(list, practiceCategory);
  document.getElementById('stats-modal').classList.add('show');
}
function practiceCategory(cat) {   // Endlos nur mit dieser Kategorie
  if (!allQuestions.length) { (window.questionsReady || Promise.resolve()).then(() => { if (allQuestions.length) practiceCategory(cat); }); return; }
  document.getElementById('stats-modal').classList.remove('show');
  document.getElementById('mode-screen').classList.add('hidden');
  soloSelectedCats.clear(); soloSelectedCats.add(cat); pendingMode = 'endless';
  startSoloWithCategories();
}

// ── Report system ─────────────────────────────────────────────────────────────
let _reportedQs = new Set(JSON.parse(localStorage.getItem('mg_reported') || '[]'));

function reportFormat() {
  const q = question; if (!q) return '';
  if (q.type === 'crafting') return (typeof _buildActive !== 'undefined' && _buildActive) ? 'craft-build' : 'craft-guess';
  if (q.fmt === 'tf') return 'tf';
  if (Array.isArray(q.choices)) return 'choice';
  return q.type === 'number' ? 'number' : 'entity';
}
window.MGReportContext = function () {
  const m = (typeof gameMode === 'string') ? (gameMode === 'competition' ? 'ranked' : (gameMode === 'endless' && typeof soloSelectedCats !== 'undefined' && soloSelectedCats.size > 0 ? 'categories' : (gameMode === 'practice' ? 'endless' : gameMode))) : 'other';
  const gs = document.getElementById('game-wrapper'), inGame = gs && gs.offsetParent !== null && question && !document.getElementById('mode-screen').offsetParent;
  return inGame ? { mode: m, format: reportFormat(), questionId: Number(question.id) || 0, round: sessTotal + 1 } : { mode: 'menu' };
};
function openReport() {
  if (!question) return;
  MGReport.open();
}

let _reportReason = '';
function submitReport(reason) {
  const text = (document.getElementById('report-text').value || '').trim().slice(0, 300);
  document.getElementById('report-modal').classList.remove('show');
  if (!question) return;
  const qid = question.id || question.question.slice(0, 30);
  if (_reportedQs.has(qid)) { showToast('Bereits gemeldet.', 1500); return; }
  _reportedQs.add(qid);
  try { localStorage.setItem('mg_reported', JSON.stringify([..._reportedQs])); } catch (e) {}
  // Meldung an den eigenen Server (anonym, nicht oeffentlich)
  fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId: Number(question.id) || 0, reason: reason, text: text }) })
    .then(r => { showToast(r.status === 429 ? 'Bitte kurz warten, bevor du erneut meldest.' : 'Danke für dein Feedback!', 2200); })
    .catch(() => showToast('Danke für dein Feedback!', 2000));
}
document.addEventListener('click', function (e) {
  const b = e.target.closest && e.target.closest('#report-reasons .report-opt');
  if (b) {
    _reportReason = b.getAttribute('data-reason');
    document.querySelectorAll('#report-reasons .report-opt').forEach(x => { const on = x === b; x.setAttribute('aria-checked', on ? 'true' : 'false'); x.classList.toggle('picked', on); });
    document.getElementById('report-send').disabled = false;
  } else if (e.target.id === 'report-send' && _reportReason) {
    submitReport(_reportReason);
  }
});
// ── Achievement system (Daten und Logik: mg-badges.js) ────────────────────────
const ACHIEVEMENTS = MGBadges.list;
function getEarnedBadges() { return MGBadges.earned(); }
function getAchievementStats() { return MGBadges.stats(); }
function checkAchievements() { MGBadges.check(); }

function showBadges() {
  const grid = document.getElementById('badge-grid');
  if (!grid) return;
  const items = MGBadges.album();
  const head = document.querySelector('#badge-modal h2');
  if (head) head.textContent = 'Deine Advancements (' + items.filter(a => a.unlocked).length + '/' + items.length + ')';
  grid.innerHTML = MGAdv.list(items);
  document.getElementById('badge-modal').classList.add('show');
}

// Track blitz games played
function _trackBlitzGame() {
  const n = parseInt(localStorage.getItem('mg_blitz_games') || '0') + 1;
  localStorage.setItem('mg_blitz_games', n);
}

// Init theme + canvas on load
initTheme();
initBgCanvas();

// Init sound button state
(function() {
  const btn = document.getElementById('sound-toggle');
  if (btn) { btn.innerHTML = MGIcon.html('ui.sound', 24, 'Ton'); btn.className = 'sound-btn' + (_soundOn ? ' on' : ''); }
})();

// ── Auto-start auth (no splash on game.html) ─────────────────────────────────
(function() {
  window.questionsReady = init(); // load questions.json first
  if (!initFirebase()) {
    // Firebase vorhanden, aber ohne Zustimmung nicht geladen: Anmeldefenster trotzdem anbieten
    if (firebaseConfigured() && typeof firebase === 'undefined' && !guestChosen()) document.getElementById('btn-guest-play').click();   // erster Besuch: direkt als Gast, Anmeldung spaeter im Profil
    else finishAuth();
    return;
  }
  var unsub = fbAuth.onAuthStateChanged(function(user) {
    unsub();
    if (user) {
      currentUser = user;
      isGuest = false;
      if (window.MGConsent) MGConsent.login(true);
      loadCloudStats().then(finishAuth);
    } else if (!_authDone && guestChosen()) {
      isGuest = true; finishAuth();   // in dieser Browser-Sitzung schon als Gast gewaehlt: Fenster nicht erneut oeffnen
    } else if (!_authDone) {
      // Nicht erneut öffnen, wenn der Nutzer schon "Als Gast spielen" gewählt hat (Race)
      document.getElementById('btn-guest-play').click();   // direkt als Gast, Google-Anmeldung steht im Profil
    }
  });
})();

// ── Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

