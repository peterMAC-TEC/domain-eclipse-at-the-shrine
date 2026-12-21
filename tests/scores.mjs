// Leaderboard server logic: parsing, sanitizing, rate limit, offline behaviour, RPC wiring (injected fetch).
import { cleanName, parseScore, submitScore, topScores, allowScore } from '../server/scores.js';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const P = '123e4567-e89b-42d3-a456-426614174000';

ok(cleanName('  Ren<script>  ') === 'Renscript', 'strips tags');
ok(cleanName('') === 'Pilgrim' && cleanName(null) === 'Pilgrim' && cleanName('<<>>') === 'Pilgrim', 'blank -> Pilgrim');
ok(cleanName('A'.repeat(40)).length === 16, 'caps at 16');
ok(cleanName('f u c k') === 'Pilgrim' && cleanName('SHIT') === 'Pilgrim', 'light profanity filter');
ok(cleanName('Mia-Rose_1') === 'Mia-Rose_1', 'keeps normal names');

const g = parseScore({ player: P.toUpperCase(), name: 'Ana', score: 1234.6, seconds: 99999, difficulty: 'lapse', ending: 'bell' });
ok(g.player === P && g.score === 1235 && g.seconds === 7200 && g.difficulty === 'lapse' && g.ending === 'bell', 'parse ok');
ok(parseScore({ player: P, score: 5, difficulty: 'x', ending: '<b>' }).difficulty === 'mid', 'bad difficulty -> mid');
ok(parseScore({ player: P, score: 5, ending: '<b>' }).ending === '', 'bad ending dropped');
for (const bad of [null, {}, { player: 'x', score: 1 }, { player: P, score: -1 }, { player: P, score: 1e9 }, { player: P, score: 'abc' }]) {
  let t = false; try { parseScore(bad); } catch { t = true; } ok(t, `rejects ${JSON.stringify(bad)}`);
}

// offline: no env
ok((await submitScore({ player: P, score: 5 }, {})).status === 503, 'submit offline 503');
const off = await topScores({});
ok(off.status === 200 && off.body.online === false && off.body.scores.length === 0, 'top offline empty');

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'sb-secret-123' };
let seen;
const fakeOk = (v) => async (url, init) => { seen = { url, init }; return { ok: true, status: 200, text: async () => JSON.stringify(v) }; };
const s = await submitScore({ player: P, name: 'Ana', score: 900, seconds: 60 }, env, fakeOk({ ok: true, rank: 3, best: 900 }));
ok(s.status === 200 && s.body.rank === 3 && s.body.name === 'Ana', 'submit ok');
ok(seen.url.endsWith('/rpc/submit_score') && JSON.parse(seen.init.body).p_score === 900, 'rpc args');
ok(!JSON.stringify(s.body).includes('sb-secret'), 'no key leak');
ok((await submitScore({ player: 'bad', score: 1 }, env, fakeOk({}))).status === 400, 'bad id 400');
ok((await submitScore({ player: P, score: 1 }, env, fakeOk({ ok: false, error: 'slow down' }))).status === 429, 'db rate limit 429');
ok((await submitScore({ player: P, score: 1 }, env, async () => ({ ok: false, status: 500 }))).status === 502, 'db error 502');
ok((await submitScore({ player: P, score: 1 }, env, async () => { throw new Error('x'); })).status === 504, 'throw 504');

const t = await topScores(env, fakeOk([{ name: '<b>Zed</b>', score: 50, difficulty: 'mid', ending: 'bell', created_at: '2026-01-01T00:00:00Z', player: 'leak' }]));
ok(t.body.online && t.body.scores[0].name === 'bZedb' && !('player' in t.body.scores[0]), 'top sanitized, no player ids');
const te = await topScores(env, async () => { throw new Error('down'); });
ok(te.status === 200 && te.body.online === false, 'top falls back offline on error');

let allowed = 0; for (let i = 0; i < 20; i++) if (allowScore('1.2.3.4', 1000)) allowed++;
ok(allowed === 12 && allowScore('1.2.3.4', 1000 + 61000), 'rate limit 12/min then recovers');

if (fails) process.exit(1);
console.log('scores: all checks passed');
