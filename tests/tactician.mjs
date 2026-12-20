// The tactician server module, without a network: request validation, prompt, output clamping, offline path.
import { parseRequest, parsePlan, buildMessages, plan } from '../server/tactician.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const req = parseRequest({ boss: 'rival', event: 'phase', phase: 7, difficulty: 'lapse', uses: { red: 5, hax: 9 }, recent: ['red', 'nope', 'guard'], outcomes: { dash: { hit: 3, blocked: 1, perfect: 0, evaded: 0 }, ward: { hit: 9 } }, extra: 'x' });
ok(req.phase === 3, 'phase clamped');
ok(!('hax' in req.uses) && req.uses.red === 5, 'unknown technique dropped');
ok(req.recent.join() === 'red,guard', 'recent filtered');
ok(req.outcomes.dash && !req.outcomes.ward, 'only the boss\'s own moves');
ok(!('extra' in req), 'unknown field dropped');
let threw = false; try { parseRequest({ boss: 'god' }); } catch { threw = true; } ok(threw, 'unknown boss rejected');
const msgs = buildMessages(req);
ok(msgs.length === 2 && msgs[1].content.includes('dash'), 'prompt built');
const p = parsePlan(JSON.stringify({ weights: { dash: 4, stormfall: -0.5, roar: 1 }, focus: 'evil', insight: '<b>you guard</b>'.repeat(20), taunt: 'Too slow.' }), 'rival');
ok(p.weights.dash === 1 && !('roar' in p.weights), 'weights clamped to own moves');
ok(p.focus === 'pressure', 'unknown focus replaced');
ok(!p.insight.includes('<') && p.insight.length <= 70, 'insight cleaned');
const off = await plan({ boss: 'rival' }, {});
ok(off.status === 503, 'no key -> offline 503');
const fake = async () => ({ ok: true, json: async () => ({ model: 'm', usage: { total_tokens: 300 }, choices: [{ message: { content: JSON.stringify({ weights: { dash: 0.9, splitter: 0, stormfall: 0.4, mirage: -1 }, focus: 'bait-shield', insight: 'you guard on rhythm', taunt: 'I have seen this dance.' }) } }] }) });
const on = await plan({ boss: 'rival', phase: 2 }, { OPENROUTER_API_KEY: 'test' }, fake);
ok(on.status === 200 && on.body.plan.focus === 'bait-shield' && on.body.tokens === 300, 'plan round trip');
let sentModel;
await plan({ boss: 'rival' }, { OPENROUTER_API_KEY: 'test', OPENROUTER_MODEL: 'anthropic/claude-haiku-5.5' }, async (_url, options) => {
  sentModel = JSON.parse(options.body);
  return fake();
});
ok(sentModel.model === 'openrouter/free' && sentModel.models.every((m) => m === 'openrouter/free' || m.endsWith(':free')), 'paid model configurations are ignored');
const slow = (_u, o) => new Promise((_r, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))));
const t0 = Date.now(); const to = await plan({ boss: 'beast' }, { OPENROUTER_API_KEY: 'test' }, slow);
ok(to.status === 504 && Date.now() - t0 < 4600, 'times out fast');
// the brain uses a plan
const { Game } = await import('../src/game/engine.js');
const g = new Game(() => {}); g.bossIntro = 0; g.difficulty = 'lapse'; g.start({ from: 'rival' });
for (let i = 0; i < 90; i++) g.step(1 / 30);
g.adoptPlan({ weights: { stormfall: 1, dash: -1, splitter: -1, mirage: -1 }, focus: 'break-guard', insight: 'you only ever block', taunt: 'x' });
const picks = {}; for (let i = 0; i < 40; i++) { const d = g.tactic(); picks[d.attack] = (picks[d.attack] || 0) + 1; g.turns++; }
ok((picks.stormfall || 0) >= 15, 'plan steers the brain: ' + JSON.stringify(picks));
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

