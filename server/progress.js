// Player progress tracking in Supabase (server side only). The game posts small gameplay events to /api/track;
// this module checks them and passes them to two database functions (track_event, player_profile).
// The database tables are locked: those two functions are the only way in, and they only accept known fields.
// What is stored: a random player id made by the browser, chapter ids, deaths/wins, technique counts and how boss
// attacks ended. Never names, emails, IP addresses or camera frames.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TYPES = ['session', 'run', 'chapter', 'death', 'boss_win', 'fight', 'finished', 'heartbeat'];
const TECHS = ['red', 'blue', 'slash', 'guard'];
const OUTCOMES = ['hit', 'blocked', 'perfect', 'evaded'];
// boss move names (src/data/content.js ATTACKS): only these are stored, so nothing free-form reaches the model prompt
const MOVES = new Set(['cleave', 'descent', 'rapture', 'ward', 'sweep', 'toll', 'dash', 'mirage', 'splitter', 'stormfall', 'roar']);
const word = (v, max = 24) => (typeof v === 'string' && /^[\w/ -]{1,40}$/.test(v) ? v.slice(0, max) : undefined);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Accept only the fields each event type needs; everything else is dropped. */
export function parseEvent(body) {
  if (!body || typeof body !== 'object') throw new Error('bad body');
  const { player, session, type } = body;
  if (!UUID.test(player) || !UUID.test(session)) throw new Error('bad id');
  if (!TYPES.includes(type)) throw new Error('unknown type');
  const d = body.data && typeof body.data === 'object' ? body.data : {};
  const data = {};
  if (type === 'session') {
    data.device = ['phone/tablet', 'computer'].includes(d.device) ? d.device : undefined;
    data.input = ['camera', 'touch/keys'].includes(d.input) ? d.input : undefined;
    data.difficulty = ['peace', 'mid', 'lapse'].includes(d.difficulty) ? d.difficulty : undefined;
  } else if (type === 'run') {
    data.from = word(d.from); data.input = ['camera', 'touch/keys'].includes(d.input) ? d.input : undefined;
  } else if (type === 'chapter') {
    data.index = int(d.index, 0, 99);
  } else if (type === 'death' || type === 'boss_win' || type === 'finished') {
    data.seconds = int(d.seconds, 0, 7200);
    if (type === 'boss_win') data.executed = !!d.executed;
  } else if (type === 'heartbeat') {
    data.seconds = int(d.seconds, 0, 900);
  } else if (type === 'fight') {
    const h = d.habits && typeof d.habits === 'object' ? d.habits : {};
    const boss = word(d.boss, 12);
    const uses = Object.fromEntries(TECHS.map((k) => [k, int(h.uses?.[k], 0, 999)]));
    const moves = {};
    for (const [m, o] of Object.entries(h.outcomes || {}).slice(0, 8)) {
      if (MOVES.has(m) && o && typeof o === 'object') moves[m] = Object.fromEntries(OUTCOMES.map((k) => [k, int(o[k], 0, 99)]));
    }
    data.boss = boss; data.result = ['won', 'lost'].includes(d.result) ? d.result : 'lost';
    data.habits = { uses, perfects: int(h.perfects, 0, 999), dodges: int(h.dodges, 0, 999), chargedShots: int(h.chargedShots, 0, 999), fights: 1 };
    if (boss) data.habits.bosses = { [boss]: { ...moves, [data.result]: 1 } };
  }
  for (const k of Object.keys(data)) if (data[k] === undefined) delete data[k];
  return { player: player.toLowerCase(), session: session.toLowerCase(), type, chapter: word(body.chapter) || null, data };
}

async function rpc(env, fn, args, ms, fetchImpl = fetch) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', signal: ctrl.signal,
      headers: { apikey: env.SUPABASE_KEY, Authorization: `Bearer ${env.SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!r.ok) return { ok: false, status: r.status };
    const text = await r.text();
    return { ok: true, value: text ? JSON.parse(text) : null };
  } finally { clearTimeout(timer); }
}

/** Record one event. Returns { status, body } for both the Vercel function and the dev server. */
export async function track(body, env, fetchImpl = fetch) {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return { status: 503, body: { ok: false, error: 'tracking offline' } };
  let ev;
  try { ev = parseEvent(body); } catch (e) { return { status: 400, body: { ok: false, error: e.message } }; }
  try {
    const r = await rpc(env, 'track_event', { p_player: ev.player, p_session: ev.session, p_type: ev.type, p_chapter: ev.chapter, p_data: ev.data }, 3000, fetchImpl);
    return r.ok ? { status: 200, body: { ok: true } } : { status: 502, body: { ok: false, error: `database answered ${r.status}` } };
  } catch { return { status: 504, body: { ok: false, error: 'database timed out' } }; }
}

/** A returning player's summary for the boss AI, or null (never slows the boss down by more than ~0.7 s). */
export async function profile(player, env, fetchImpl = fetch) {
  if (!env.SUPABASE_URL || !env.SUPABASE_KEY || !UUID.test(player || '')) return null;
  try {
    const r = await rpc(env, 'player_profile', { p_player: player.toLowerCase() }, 700, fetchImpl);
    return r.ok && r.value && typeof r.value === 'object' ? r.value : null;
  } catch { return null; }
}

/** One short line describing a player's history, for the tactician prompt. */
export function historyLine(p, boss) {
  if (!p || !(p.runs > 0 || p.habits?.fights > 0)) return '';
  const h = p.habits || {};
  const uses = h.uses || {};
  const total = TECHS.reduce((s, k) => s + (uses[k] || 0), 0);
  const fav = total ? TECHS.slice().sort((a, b) => (uses[b] || 0) - (uses[a] || 0))[0] : 'none';
  const vs = h.bosses?.[boss] || {};
  const moves = Object.fromEntries(Object.entries(vs).filter(([k, v]) => v && typeof v === 'object'));
  return `Across this player's earlier sessions: ${p.runs} runs, ${p.deaths} deaths, ${p.bosses_beaten} bosses beaten, furthest chapter ${p.furthest || 'none'}. ` +
    `Favourite technique overall: ${fav} (${total ? Math.round(((uses[fav] || 0) / total) * 100) : 0}% of casts), perfect blocks ${h.perfects || 0}, dodges ${h.dodges || 0}. ` +
    `Against you before: won ${vs.won || 0}, lost ${vs.lost || 0}; how your moves ended in those fights: ${JSON.stringify(moves)}.`;
}

// ---- abuse guard, per instance, best effort
const hits = new Map();
export function allowTrack(ip, now = Date.now()) {
  const w = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (w.length >= 60) { hits.set(ip, w); return false; }
  w.push(now); hits.set(ip, w);
  if (hits.size > 5000) hits.clear();
  return true;
}
