import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const out = process.argv[2], port = process.argv[3] || 4360, tag = process.argv[4] || 'a';
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/`, width: 1280, height: 720 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(9000);
await b.eval(`window.__domain.begin({ from: 'warden', sealed: true })`);
await b.eval(`new Promise((r) => { const t = setInterval(() => { const g = window.__domain.game; if (g.status === 'fight' && g.stageTime > ((g.introUntil || 0) - g.stageAt) + 0.5) { clearInterval(t); r(1); } }, 100); setTimeout(()=>r(0),30000) })`);
await b.eval(`(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); })()`);
await sleep(1500);
await b.shot(`${out}/${tag}-idle.png`);
for (const s of ['palm','fist','l','v']) {
  await b.eval(`window.__domain.stage.setHint('${s}')`); await sleep(900);
  await b.shot(`${out}/${tag}-${s}.png`);
}
await b.eval(`window.__domain.stage.setHint('')`);
await b.eval(`window.__domain.act('red','key',{})`); await sleep(300);
await b.shot(`${out}/${tag}-cast.png`);
await b.close(); process.exit(0);
