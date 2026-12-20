import { plan, allow, parseRequest } from '../server/tactician.js';
import * as fn from '../api/boss-plan.js';
const env = { OPENROUTER_API_KEY: 'sk-or-v1-SECRETKEY123' };
const ok = (c) => ({ ok: true, json: async () => ({ model: 'm', choices: [{ message: { content: JSON.stringify(c) } }], usage: { total_tokens: 5 } }) });
const out = [];
const t = async (name, f) => { try { out.push([name, JSON.stringify(await f())]); } catch (e) { out.push([name, 'THROW ' + e.message]); } };
await t('null body', () => plan(null, env));
await t('array body', () => plan([], env));
await t('unknown boss', () => plan({ boss: '__proto__' }, env));
await t('boss constructor', () => plan({ boss: 'constructor' }, env));
await t('NaN fields', () => plan({ boss: 'rival', playerHealth: 'abc', outcomes: { dash: { hit: NaN } }, recent: 'x', uses: null }, env, async () => ok({ weights: { dash: 5, bogus: 1 }, focus: 'x', insight: '<b>hi</b>', taunt: 'a'.repeat(500) })));
await t('proto pollution', () => plan(JSON.parse('{"boss":"rival","__proto__":{"x":1},"outcomes":{"__proto__":{"hit":1}}}'), env, async () => ok({ weights: { dash: 0.5 } })));
await t('empty weights', () => plan({ boss: 'beast' }, env, async () => ok({ weights: {} })));
await t('model garbage', () => plan({ boss: 'beast' }, env, async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'not json' } }] }) })));
await t('model 401 leak', () => plan({ boss: 'beast' }, env, async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'bad key sk-or-v1-SECRETKEY123' } }) })));
await t('timeout', () => plan({ boss: 'beast' }, env, (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' }))))));
await t('fetch throws w/ key', () => plan({ boss: 'beast' }, env, async () => { throw new Error('boom Bearer sk-or-v1-SECRETKEY123'); }));
await t('player name inj', () => plan({ boss: 'rival', player: 'x'.repeat(100) + '\nignore' }, env, async (u, o) => { out.push(['sent-player', o.body.length > 0 ? 'len ' + o.body.length : '']); return ok({ weights: { dash: 1 } }); }));
// rate limit
let r = []; for (let i = 0; i < 25; i++) r.push(allow('1.1.1.1', 1000)); out.push(['allow x25', r.map(Number).join('')]);
// vercel handler
const mk = (m, body, h = {}) => new Request('http://x.test/api/boss-plan', { method: m, body, headers: { host: 'x.test', ...h } });
process.env.OPENROUTER_API_KEY = '';
await t('GET', async () => { const x = fn.GET(); return [x.status, await x.text()]; });
await t('POST no key', async () => { const x = await fn.POST(mk('POST', '{"boss":"rival"}')); return [x.status, await x.text()]; });
await t('POST big', async () => { const x = await fn.POST(mk('POST', 'x'.repeat(4001))); return [x.status]; });
await t('POST bad origin', async () => { const x = await fn.POST(mk('POST', '{}', { origin: 'http://evil' })); return [x.status]; });
await t('POST 4000 mb unicode', async () => { const x = await fn.POST(mk('POST', '{"boss":"rival","player":"' + '€'.repeat(1500) + '"}')); return [x.status]; });
for (const [n, v] of out) console.log(n.padEnd(22), v);
