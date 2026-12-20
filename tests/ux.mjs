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
const D = await import('../src/data/demo.js');
ok(['red', 'blue', 'guard', 'slash', 'domain'].every((k, i) => D.DEMO_STEPS[i]?.id === k), 'data/demo.js has the five technique steps in order');
ok(D.DEMO_EXTRAS.map((e) => e.id).join() === 'dodge,finisher' && D.DEMO_INTRO && D.DEMO_OUTRO && D.demoStep('red'), 'extras, intro, outro, demoStep exported');
for (const st of D.DEMO_ALL) ok(st.narration && st.does && st.how && st.tip && st.cooldownText && st.who, `demo step ${st.id} has narration/does/how/tip/cooldown/who`);
ok(/import \* as DEMO_DATA from '..\/data\/demo.js'/.test(demo) && /buildSteps/.test(demo), 'demo UI consumes data/demo.js');
ok(/demoCast/.test(demo) && /setHint/.test(demo), 'demo drives stage.demoCast and stage.setHint');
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

// run lifecycle + test hook gating (main.js)
const main = read('src/main.js');
ok(/later\(\(\) => hud\.showEnd\('defeat'/.test(main) && /later\(\(\) => hud\.showEnd\('won'/.test(main), 'end cards go through the cancellable later()');
ok(/function cancelEndTimers/.test(main) && /cancelEndTimers\(\); pendingDefeat = false; hud\.hideEnd\(\)/.test(main), 'begin() cancels stale end-card timers');
ok(/import\.meta\.env\.DEV \|\| \/\[\?&\]qa/.test(main), '__domain gated behind DEV or ?qa');
ok(/speechSynthesis\.pause/.test(main) && /whilePaused/.test(main), 'pause freezes narrator and interlude timers');
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
