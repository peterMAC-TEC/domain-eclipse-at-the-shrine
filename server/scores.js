// Leaderboard (server side only). The game posts a finished run's score to /api/scores and reads the top list from it.
// Both go through two Supabase database functions (submit_score, top_scores); the table itself is locked.
// See supabase/leaderboard.sql. Stored: a random player id, a short display name, score, time, difficulty, ending.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAD = /(fuck|shit|cunt|nigg|fag|rape|nazi|hitler|bitch|whore|slut|dick|cock|pussy|asshole)/i;
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Plain letters, digits, spaces and . _ ' - ; 1 to 16 characters; blank or rude names become "Pilgrim". */
export function cleanName(v) {
  const s = (typeof v === 'string' ? v : '').normalize('NFKC').replace(/[^A-Za-z0-9 _.'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim();
  if (!s || BAD.test(s.replace(/[\s_.'-]/g, ''))) return 'Pilgrim';
  return s;
}

/** Accept only the fields a score needs; throws on anything unusable. */
export function parseScore(body) {
  if (!body || typeof body !== 'object') throw new Error('bad body');
  if (!UUID.test(body.player)) throw new Error('bad id');
  const score = Number(body.score);
  if (!Number.isFinite(score) || score < 0 || score > 200000) throw new Error('bad score');
  return {
    player: body.player.toLowerCase(),
    name: cleanName(body.name),
    score: Math.round(score),
    seconds: int(body.seconds, 0, 7200),
    difficulty: ['peace', 'mid', 'lapse'].includes(body.difficulty) ? body.difficulty : 'mid',
    ending: typeof body.ending === 'string' && /^[\w -]{1,24}$/.test(body.ending) ? body.ending : '',
  };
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

const configured = (env) => !!(env.SUPABASE_URL && env.SUPABASE_KEY);

/** POST: submit one score. Returns { status, body }. */
export async function submitScore(body, env, fetchImpl = fetch) {
  if (!configured(env)) return { status: 503, body: { ok: false, error: 'leaderboard offline' } };
  let s;
  try { s = parseScore(body); } catch (e) { return { status: 400, body: { ok: false, error: e.message } }; }
  try {
    const r = await rpc(env, 'submit_score', { p_player: s.player, p_name: s.name, p_score: s.score, p_seconds: s.seconds, p_difficulty: s.difficulty, p_ending: s.ending }, 3000, fetchImpl);
    if (!r.ok) return { status: 502, body: { ok: false, error: `database answered ${r.status}` } };
    const v = r.value || {};
    if (v.ok === false) return { status: v.error === 'slow down' ? 429 : 400, body: { ok: false, error: String(v.error || 'rejected') } };
    return { status: 200, body: { ok: true, rank: int(v.rank, 0, 1e9), best: int(v.best, 0, 200000), name: s.name } };
  } catch { return { status: 504, body: { ok: false, error: 'database timed out' } }; }
}

/** GET: the top list. Never fails the game: offline or errors give an empty list. */
export async function topScores(env, fetchImpl = fetch, limit = 20) {
  if (!configured(env)) return { status: 200, body: { ok: true, online: false, scores: [] } };
  try {
    const r = await rpc(env, 'top_scores', { p_limit: int(limit, 1, 20) }, 3000, fetchImpl);
    if (!r.ok || !Array.isArray(r.value)) return { status: 200, body: { ok: true, online: false, scores: [] } };
    const scores = r.value.slice(0, 20).map((x) => ({
      name: cleanName(x.name), score: int(x.score, 0, 200000), difficulty: ['peace', 'mid', 'lapse'].includes(x.difficulty) ? x.difficulty : 'mid',
      ending: typeof x.ending === 'string' ? x.ending.slice(0, 24) : '', created_at: typeof x.created_at === 'string' ? x.created_at : '',
    }));
    return { status: 200, body: { ok: true, online: true, scores } };
  } catch { return { status: 200, body: { ok: true, online: false, scores: [] } }; }
}

// ---- abuse guard, per instance, best effort: 12 submits per minute per IP
const hits = new Map();
export function allowScore(ip, now = Date.now()) {
  const w = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (w.length >= 12) { hits.set(ip, w); return false; }
  w.push(now); hits.set(ip, w);
  if (hits.size > 5000) hits.clear();
  return true;
}
