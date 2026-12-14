// Anonymous progress tracking (client side). Sends small gameplay events to /api/track, which stores them in
// Supabase so we can see how far players get and how they fight, and so the boss AI can remember a returning
// player. The player id is a random UUID kept in this browser only. Never sent: names, camera frames, device ids.
// Players can turn it off in Settings ("Share anonymous play stats"). Failures are silent: the game never waits.

const ENDPOINT = '/api/track';
const KEY = 'domain2-player';
const session = crypto.randomUUID?.() || fallbackId();
let player = '';
let enabled = true;
let online = null; // null = unknown, false = server has no database configured
let runStart = Date.now();
let fight = null; // counters at the start of the current boss fight

function fallbackId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function playerId() {
  if (player) return player;
  try { player = localStorage.getItem(KEY) || ''; } catch { /* private mode */ }
  if (!/^[0-9a-f-]{36}$/.test(player)) { player = crypto.randomUUID?.() || fallbackId(); try { localStorage.setItem(KEY, player); } catch { /* ignore */ } }
  return player;
}

/** The id the boss AI may use to look up this player's history ('' when sharing is off). */
export const trackedPlayer = () => (enabled && online !== false ? playerId() : '');

export function setTracking(on) { enabled = !!on; }

function send(type, chapter = null, data = {}) {
  if (!enabled || online === false) return;
  const body = JSON.stringify({ player: playerId(), session, type, chapter, data });
  fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .then((r) => { if (r.status === 503) online = false; })
    .catch(() => { /* offline: drop it */ });
}

const device = () => (matchMedia('(pointer: coarse)').matches ? 'phone/tablet' : 'computer');

export function trackSession(difficulty) { send('session', null, { device: device(), input: 'touch/keys', difficulty }); }
export function trackRun(from, camera) { runStart = Date.now(); send('run', from || null, { from: from || 'start', input: camera ? 'camera' : 'touch/keys' }); }
export function trackCamera() { send('session', null, { input: 'camera' }); }
export function trackChapter(id, index) { send('chapter', id, { index }); }
const secs = () => Math.round((Date.now() - runStart) / 1000);
export function trackFinished() { send('finished', 'epilogue', { seconds: secs() }); }

/** Call when a boss fight starts: remember the counters so the fight's own numbers can be sent at the end. */
export function fightStart(tactician) {
  const t = tactician || {};
  fight = { uses: { ...(t.uses || {}) }, perfects: t.perfects || 0, dodges: t.dodges || 0, chargedShots: t.chargedShots || 0 };
}

/** Call when a boss fight ends (won or lost). */
export function fightEnd(game, tactician, result) {
  const ch = game.chapter?.id;
  if (result === 'won') send('boss_win', ch, { seconds: secs(), executed: !!game.executedBoss });
  else send('death', ch, { seconds: secs() });
  if (!fight || !game.foe) { fight = null; return; }
  const t = tactician || {};
  const uses = {};
  for (const k of ['red', 'blue', 'slash', 'guard']) uses[k] = Math.max(0, (t.uses?.[k] || 0) - (fight.uses[k] || 0));
  send('fight', ch, {
    boss: game.foe.key, result,
    habits: {
      uses, perfects: Math.max(0, (t.perfects || 0) - fight.perfects), dodges: Math.max(0, (t.dodges || 0) - fight.dodges),
      chargedShots: Math.max(0, (t.chargedShots || 0) - fight.chargedShots), outcomes: game.brain?.log || {},
    },
  });
  fight = null;
}

/** A death outside a boss fight (or the run ending). */
export function trackDeath(chapter) { send('death', chapter, { seconds: secs() }); }

// play time: one tick a minute while the game is running and visible
setInterval(() => {
  if (document.visibilityState === 'visible' && document.body.classList.contains('running')) send('heartbeat', null, { seconds: 60 });
}, 60_000);
