// UX layer checks that need no browser: demo coverage of every technique, no secrets in the frontend bundle sources,
// proof-panel server limits (bounded weights, offline fallback), and required markup hooks.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TECHNIQUES } from '../src/data/content.js';
import { parsePlan, parseRequest, plan } from '../server/tactician.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// every technique has what the demonstration shows: sign, key, cost, cooldown
for (const [k, t] of Object.entries(TECHNIQUES)) ok(t.sign && t.key && typeof t.cost === 'number' && t.cooldown > 0 && t.glyph, `technique ${k} has demo facts`);
const demo = read('src/ui/demo.js');
for (const k of ['red', 'blue', 'guard', 'slash', 'domain']) ok(new RegExp(`id: '${k}', technique: '${k}'`).test(demo), `local demo script covers ${k}`);
ok(demo.includes("import.meta.glob('../data/demo.js'"), 'demo imports data/demo.js defensively');
ok(/Escape/.test(demo) && /aria-modal/.test(demo), 'demo closes with Esc and is a modal dialog');

// markup hooks
const html = read('index.html');
ok(html.includes('id="open-demo"') && html.includes('id="ai-chip"') && html.includes('id="dialogue"'), 'index.html hooks present');

// no API keys or provider secrets in frontend sources, docs or html
const walk = (d, out = []) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!['node_modules', 'vendor', 'assets', 'dist'].includes(f)) walk(p, out); } else if (/\.(js|mjs|css|html|md)$/.test(f)) out.push(p); } return out; };
const root = fileURLToPath(new URL('..', import.meta.url));
const secret = /sk-or-v1-[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{32,}|OPENROUTER_API_KEY\s*=\s*['"]?[A-Za-z0-9_-]{20,}/;
const hit = [...walk(join(root, 'src')), ...walk(join(root, 'docs')), join(root, 'index.html')].filter((p) => secret.test(readFileSync(p, 'utf8')));
ok(hit.length === 0, `no secrets in frontend/docs: ${hit.join(',')}`);
ok(!/import\.meta\.env\.VITE_OPENROUTER|VITE_OPENROUTER/.test(walk(join(root, 'src')).map((p) => readFileSync(p, 'utf8')).join('')), 'no VITE_ key exposure');

// the proof panel's guarantees come from the server module
const p = parsePlan({ weights: { dash: 9, splitter: -9, stormfall: 0.2, mirage: 'x', roar: 1 }, focus: 'x', insight: 'a', taunt: 'b' }, 'rival');
ok(Object.values(p.weights).every((w) => w >= -1 && w <= 1) && !('roar' in p.weights), 'weights bounded and restricted to the boss moves');
const r = parseRequest({ boss: 'rival', uses: { red: 5000 } });
ok(r.uses.red === 999, 'habit numbers are capped');
ok((await plan({ boss: 'rival' }, {})).status === 503, 'offline answer when no key (fallback state)');
const src = read('src/ui/proof.js');
ok(/LIVE/.test(src) && /FALLBACK/.test(src) && /Proof log/.test(src), 'proof panel shows live/fallback state and a log');

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
