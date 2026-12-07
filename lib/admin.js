/**
 * Admin-Routen der Runde 54 (Fragen, Spieler, Raeume, Protokoll). Jede Route laeuft zuerst durch guard() aus server.js
 * (ohne ADMIN_TOKEN 404, zeitkonstanter Vergleich, Rate-Limit, Sperre). Schnittstelle: docs/team/API-NOTES.md.
 */
const MIN_STATS = 20;
const NOTICES = ['restart_10', 'restart_5', 'restart_1', 'maintenance', 'cancelled'];   // feste Auswahl, Texte im Client

function mount(o) {
  const { app, express, guard, mod, store, getQuestions, rankedStore, keyHash, getProfiles, getRooms, closeRoom, log } = o;
  const json = express.json({ limit: '1kb' });
  const bad = (res, status, error) => res.status(status).json({ ok: false, error });
  // veraendernde Aktionen: ausdrueckliche Bestaetigung
  const mutate = (path, fn) => app.post(path, json, (req, res) => {
    if (!guard(req, res)) return;
    const b = req.body || {};
    if (b.confirm !== true) return bad(res, 400, 'confirm_required');
    try { fn(b, res); } catch (e) { log('error', 'admin_action_failed', { path, error: String(e.message).slice(0, 80) }); bad(res, 400, 'ungueltig'); }
  });
  const read = (path, fn) => app.get(path, (req, res) => { if (guard(req, res)) fn(req, res); });

  read('/api/admin/questions', (req, res) => {
    if (o.purgeReports) o.purgeReports();
    const text = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
    const filter = ['all', 'hard', 'easy', 'reported', 'blocked'].includes(req.query.filter) ? req.query.filter : 'all';
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
    const stats = store.get('qstats') || {};
    const reports = {};
    (Array.isArray(store.get('reports')) ? store.get('reports') : []).forEach((r) => { if (r.questionId != null) reports[r.questionId] = (reports[r.questionId] || 0) + (r.count || 1); });
    let items = getQuestions().map((q) => {
      const s = stats[q.id], n = s ? s.n : 0;
      return { id: q.id, question: String(q.question).slice(0, 160), category: q.category, type: q.type, answer: String(q.answer).slice(0, 60), n, pct: n >= MIN_STATS ? Math.round(s.correct / n * 100) : null,
        reports: reports[q.id] || 0, blocked: mod.isBlocked(q.id) };
    });
    if (text) items = /^\d+$/.test(text) ? items.filter((x) => String(x.id) === text) : items.filter((x) => x.question.toLowerCase().includes(text) || x.answer.toLowerCase().includes(text));
    if (filter === 'hard') items = items.filter((x) => x.pct !== null && x.pct <= 25).sort((a, b) => a.pct - b.pct);
    if (filter === 'easy') items = items.filter((x) => x.pct !== null && x.pct >= 90).sort((a, b) => b.pct - a.pct);
    if (filter === 'reported') items = items.filter((x) => x.reports > 0).sort((a, b) => b.reports - a.reports);
    if (filter === 'blocked') items = items.filter((x) => x.blocked);
    res.json({ ok: true, total: items.length, items: items.slice(0, limit) });
  });

  mutate('/api/admin/question-block', (b, res) => {
    if (!Number.isInteger(b.questionId) || !getQuestions().some((q) => q.id === b.questionId) || typeof b.blocked !== 'boolean') return bad(res, 400, 'ungueltig');
    if (!mod.setBlocked(b.questionId, b.blocked)) return bad(res, 409, 'limit');
    mod.addLog(b.blocked ? 'frage_gesperrt' : 'frage_entsperrt', b.questionId);
    res.json({ ok: true, blocked: mod.blockedIds().length });
  });

  const day = (t) => (t ? new Date(t).toISOString().slice(0, 10) : null);
  const rankedId = (e) => 'r:' + keyHash(e.key);
  const profileRow = (p) => ({ id: p.pid, kind: 'profile', name: p.name, banned: !!p.banned, createdDay: day(p.createdAt), lastDay: p.lastDay || null });
  const rankedRow = (e) => ({ id: rankedId(e), kind: 'ranked', name: mod.shownName(e.key, e.name), banned: mod.isHidden(e.key), createdDay: null, lastDay: e.lastPlayedDay || null });

  read('/api/admin/players', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase().slice(0, 30);
    if (q.length < 2) return bad(res, 400, 'zu_kurz');
    const api = getProfiles();
    const profiles = api ? Object.values(api.profiles()) : [];
    const keys = new Set(profiles.map((p) => p.key));
    const out = profiles.filter((p) => p.name.includes(q) || p.pid === q).map(profileRow)
      .concat([...rankedStore.values()].filter((e) => !keys.has(e.key) && String(e.name).toLowerCase().includes(q)).map(rankedRow));
    res.json({ ok: true, players: out.slice(0, 30) });
  });

  mutate('/api/admin/player-action', (b, res) => {
    const id = typeof b.id === 'string' ? b.id : '';
    if (!['reset_name', 'ban', 'unban'].includes(b.action)) return bad(res, 400, 'ungueltig');
    let row = null;
    const api = getProfiles();
    if (id.startsWith('r:')) {
      const e = [...rankedStore.values()].find((x) => rankedId(x) === id);
      if (!e) return bad(res, 404, 'nicht_gefunden');
      if (b.action === 'reset_name') mod.rename(e.key, e.name); else mod.setHidden(e.key, b.action === 'ban');
      row = rankedRow(e);
    } else {
      const p = api && api.moderate(id, b.action);
      if (!p) return bad(res, 404, 'nicht_gefunden');
      row = profileRow(p);
    }
    mod.addLog('spieler_' + b.action, id);
    res.json({ ok: true, name: row.name, banned: row.banned });
  });

  read('/api/admin/rooms', (req, res) => {
    res.json({ ok: true, rooms: Object.values(getRooms()).filter((r) => !r.dead).map((r) => ({ id: r.id, name: String(r.displayName).slice(0, 60), isPublic: !!r.isPublic, hasPassword: !!r.password, permanent: !!r.permanent,
      isClass: !!r.isClass, phase: r.phase, players: Object.values(r.players).filter((p) => p.connected).length, max: r.maxPlayers })) });
  });

  mutate('/api/admin/room-close', (b, res) => {
    const rooms = getRooms();
    const room = typeof b.roomId === 'string' && Object.prototype.hasOwnProperty.call(rooms, b.roomId) ? rooms[b.roomId] : null;
    if (!room || room.dead) return bad(res, 404, 'nicht_gefunden');
    closeRoom(room);
    mod.addLog('raum_geschlossen', room.isClass ? 'klassenraum' : room.id);
    res.json({ ok: true });
  });

  mutate('/api/admin/announce', (b, res) => {
    if (!NOTICES.includes(b.code)) return bad(res, 400, 'ungueltig');
    const reached = o.announce(b.code);
    mod.addLog('ankuendigung', b.code);
    res.json({ ok: true, reached });
  });

  read('/api/admin/errors', (req, res) => res.json(Object.assign({ ok: true }, o.telemetry.errorList())));
  read('/api/admin/funnel', (req, res) => res.json(Object.assign({ ok: true }, o.telemetry.funnelList())));
  mutate('/api/admin/errors-clear', (b, res) => { o.telemetry.clearErrors(); mod.addLog('fehlerberichte_geleert', '-'); res.json({ ok: true }); });

  read('/api/admin/log', (req, res) => res.json({ ok: true, entries: mod.logEntries() }));
}

module.exports = { mount, MIN_STATS };
