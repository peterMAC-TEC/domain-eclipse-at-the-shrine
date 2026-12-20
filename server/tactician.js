// The boss tactician: a language model (via OpenRouter) that plans each boss phase from a summary of how the
// player fights. It runs server-side only: the API key never reaches the browser.
//
// Efficiency by design:
//   - called rarely: boss intro, each phase change, after you lose a life (about 3-5 calls per fight)
//   - tiny prompt (a few hundred tokens of numbers), tiny strict-JSON answer (max 220 tokens), no reasoning tokens
//   - hard 4 s timeout; the game never waits on it: the local boss brain plays on and adopts the plan when it lands
//   - input and output are both validated: the model can only weight moves the boss already has

const BOSSES = {
  rival: { name: 'Kagero, the Shadow Heir', voice: 'a proud, cold young swordsman of lightning who respects skill', moves: ['dash', 'splitter', 'stormfall', 'mirage'] },
  beast: { name: 'the Fourfold Beast', voice: 'a hungry fire spirit with four souls, speaks in short growled lines', moves: ['rapture', 'descent', 'roar', 'cleave', 'ward'] },
  warden: { name: 'the Lantern Warden', voice: 'an ancient, patient guardian of the stair, formal and grim', moves: ['cleave', 'sweep', 'rapture', 'descent', 'toll', 'ward'] },
  abbot: { name: 'the Hollow Abbot', voice: 'a corrupted monk who wants the eclipse to last forever, calm and cruel', moves: ['cleave', 'descent', 'rapture', 'sweep', 'toll', 'ward'] },
};
// What each move is, so the model can reason about counters (mirrors src/data/content.js)
const MOVE_INFO = {
  cleave: 'medium hit, Shield blocks it', descent: 'heavy slow hit, Shield blocks it', rapture: 'two quick hits, Shield must cover both',
  ward: 'raises a ward that resists the player\'s favourite technique', sweep: 'fast hit, little warning', toll: 'two bells, the second hits hardest',
  dash: 'very fast lunge, Shield early or dodge late', mirage: 'clone attack, only Sever (V sign) cuts through it', splitter: 'huge slow slash, Shield late or dodge',
  stormfall: 'lightning on two of three lanes, cannot be blocked, must dodge', roar: 'only a perfect-timed Shield holds it',
};
export const FOCI = ['pressure', 'bait-shield', 'break-guard', 'punish-charge', 'patience'];
const TECHS = ['red', 'blue', 'slash', 'guard'];
const OUTCOMES = ['hit', 'blocked', 'perfect', 'evaded'];
import { profile, historyLine } from './progress.js';
export const DEFAULT_MODEL = 'openrouter/free';
// Only the free router or explicitly free model variants are permitted.
export const FALLBACK_MODELS = [DEFAULT_MODEL];

const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Accept only the shape we expect: every field is bounded, unknown fields are dropped. */
export function parseRequest(body) {
  if (!body || typeof body !== 'object') throw new Error('bad body');
  const boss = String(body.boss);
  if (!Object.hasOwn(BOSSES, boss)) throw new Error('unknown boss');
  const outcomes = {};
  for (const m of BOSSES[boss].moves) {
    const o = body.outcomes?.[m];
    if (o && typeof o === 'object') outcomes[m] = Object.fromEntries(OUTCOMES.map((k) => [k, int(o[k], 0, 99)]));
  }
  return {
    boss,
    event: ['intro', 'phase', 'retry'].includes(body.event) ? body.event : 'intro',
    phase: int(body.phase, 1, 3),
    difficulty: ['peace', 'mid', 'lapse'].includes(body.difficulty) ? body.difficulty : 'mid',
    playerHealth: int(body.playerHealth, 0, 140),
    bossHealth: int(body.bossHealth, 0, 100),
    livesLeft: int(body.livesLeft, 0, 9),
    uses: Object.fromEntries(TECHS.map((k) => [k, int(body.uses?.[k], 0, 999)])),
    recent: (Array.isArray(body.recent) ? body.recent : []).filter((k) => TECHS.includes(k)).slice(-8),
    perfects: int(body.perfects, 0, 999), dodges: int(body.dodges, 0, 999), chargedShots: int(body.chargedShots, 0, 999),
    outcomes,
    player: typeof body.player === 'string' ? body.player.slice(0, 36) : '',
  };
}

function schemaFor(moves) {
  return {
    type: 'object', additionalProperties: false,
    required: ['weights', 'focus', 'insight', 'taunt'],
    properties: {
      weights: { type: 'object', additionalProperties: false, required: moves, properties: Object.fromEntries(moves.map((m) => [m, { type: 'number', description: '-1 avoid … +1 favour' }])) },
      focus: { type: 'string', enum: FOCI },
      insight: { type: 'string', description: 'the player habit you are exploiting, second person, under 60 characters, e.g. "you guard on rhythm"' },
      taunt: { type: 'string', description: 'one in-character line to the player, under 90 characters' },
    },
  };
}

export function buildMessages(req, history = '') {
  const b = BOSSES[req.boss];
  const moves = b.moves.map((m) => `- ${m}: ${MOVE_INFO[m]}`).join('\n');
  const system = `You are the battle tactician for ${b.name}, a boss in a fair hand-sign combat game. Voice: ${b.voice}.
Plan the next phase to beat THIS player. Favour moves that the outcome log shows they fail to stop; avoid moves they perfect-block or dodge reliably.
Difficulty "${req.difficulty}": peace = go easy and mostly taunt, mid = play smart, lapse = play to win.
Focus options: pressure (relentless tempo), bait-shield (strike while their Shield recharges), break-guard (unblockable or perfect-only moves), punish-charge (interrupt charged Fireballs), patience (slower, heavier).
The player's techniques: red = Fireball, blue = Singularity, slash = Sever, guard = Shield.
Every move is always telegraphed to the player; you only choose which ones and in what mix. Taunts: no slurs, no profanity, no real-world references.`;
  const user = `Event: ${req.event}. Boss phase ${req.phase}. Boss health ${req.bossHealth}%. Player health ${req.playerHealth}, lives left ${req.livesLeft}.
Technique uses: ${JSON.stringify(req.uses)}. Last techniques: ${req.recent.join(', ') || 'none'}.
Perfect blocks ${req.perfects}, dodges ${req.dodges}, charged Fireballs ${req.chargedShots}.
How each of your moves has ended so far: ${JSON.stringify(req.outcomes)}.${history ? `\n${history}` : ''}
Your moves:
${moves}`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** Keep only what the game can use, within bounds. */
export function parsePlan(raw, boss) {
  const moves = BOSSES[boss].moves;
  const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const weights = {};
  for (const m of moves) { const w = Number(p?.weights?.[m]); if (Number.isFinite(w)) weights[m] = Math.max(-1, Math.min(1, w)); }
  if (!Object.keys(weights).length) throw new Error('empty plan');
  return {
    weights,
    focus: FOCI.includes(p.focus) ? p.focus : 'pressure',
    insight: clean(p.insight, 70),
    taunt: clean(p.taunt, 110),
  };
}

/**
 * Plan one boss phase. env: { OPENROUTER_API_KEY, OPENROUTER_MODEL? }.
 * Returns { status, body } so both the Vercel function and the dev server can send it.
 */
export async function plan(body, env, fetchImpl = fetch) {
  if (!env.OPENROUTER_API_KEY) return { status: 503, body: { ok: false, error: 'tactician offline: no OPENROUTER_API_KEY on the server' } };
  let req;
  try { req = parseRequest(body); } catch (e) { return { status: 400, body: { ok: false, error: e.message } }; }
  const requestedModel = env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const model = requestedModel === DEFAULT_MODEL || requestedModel.endsWith(':free') ? requestedModel : DEFAULT_MODEL;
  // a returning player's history from Supabase (≤0.7 s, skipped when tracking is off)
  const history = historyLine(await profile(req.player, env, fetchImpl), req.boss);
  const messages = buildMessages(req, history);
  messages[0].content += ' Respond with a JSON object matching this schema: ' + JSON.stringify(schemaFor(BOSSES[req.boss].moves));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  const t0 = Date.now();
  try {
    const r = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'DOMAIN: Eclipse at the Shrine' },
      body: JSON.stringify({
        model, models: [model, ...FALLBACK_MODELS.filter((m) => m !== model)].slice(0, 3), messages, max_tokens: 220, temperature: 0.55,
        response_format: { type: 'json_object' },
      }),
    });
    if (!r.ok) {
      // keep OpenRouter's reason in the server log only: it can reveal account state (credits, guardrails) to callers
      const detail = await r.json().then((j) => clean(j?.error?.message || j?.error || '', 400)).catch(() => '');
      console.error('tactician: model service', r.status, detail);
      return { status: 502, body: { ok: false, error: `model service answered ${r.status}` } };
    }
    const data = await r.json();
    const plan = parsePlan(data?.choices?.[0]?.message?.content, req.boss);
    return { status: 200, body: { ok: true, plan, remembered: !!history, model: data?.model || model, ms: Date.now() - t0, tokens: data?.usage?.total_tokens ?? null } };
  } catch (e) {
    return { status: 504, body: { ok: false, error: e.name === 'AbortError' ? 'model timed out' : 'bad model answer' } };
  } finally { clearTimeout(timer); }
}

// ---- abuse guard: a public endpoint that spends money. Per-instance, best effort.
const hits = new Map();
export function allow(ip, now = Date.now()) {
  const w = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (w.length >= 20) { hits.set(ip, w); return false; }
  w.push(now); hits.set(ip, w);
  if (hits.size > 5000) hits.clear();
  return true;
}

