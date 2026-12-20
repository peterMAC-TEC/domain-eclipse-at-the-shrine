import { launch } from './cdp.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'out'), from = arg('from', 'rival'), secs = +arg('secs', 120), every = +arg('every', 600);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5183/', width: 1280, height: 720 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(3000);
await b.shot(`${out}/title.png`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1200);
const runner = readFileSync(new URL('./qa-campaign.js', import.meta.url), 'utf8').replace(/^export /m, '');
await b.eval(`${runner}\n; qa(${JSON.stringify({ mode: 'key', ending: 'bell', dieOnce: '', from })}); 1`);
const t0 = Date.now(); let n = 0, last = '';
while (Date.now() - t0 < secs * 1000) {
  const s = await b.eval(`(() => { const g = window.__domain.game, st = window.__domain.stage; return g.chapter?.id + '_' + g.status + '_' + (st.exec?.shot || '') + '_' + (st.sceneName||'') + (st.cine?st.cine.name:''); })()`);
  await b.shot(`${out}/${String(n++).padStart(3, '0')}_${s.replace(/[^\w]+/g, '-')}.png`);
  await sleep(every);
}
console.log(b.logs.slice(0, 8));
await b.close(); process.exit(0);
