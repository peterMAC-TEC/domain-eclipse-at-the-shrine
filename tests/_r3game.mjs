import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const out = process.argv[2], port = process.argv[3] || 5201, tag = process.argv[4] || 'a', W = +(process.argv[5]||1280), H = +(process.argv[6]||720);
const only = process.argv[7] ? process.argv[7].split(',') : ['rival','beast','warden','final'];
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/`, width: W, height: H });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(9000);

for (const id of only) {
  await b.eval(`window.__domain.begin({ from: '${id}', sealed: true })`);
  await b.eval(`new Promise((r) => { const t = setInterval(() => { const g = window.__domain.game; if (g.status === 'fight' && g.stageTime > ((g.introUntil || 0) - g.stageAt) + 0.5) { clearInterval(t); r(1); } }, 100); setTimeout(()=>r(0),30000) })`);
  await b.eval(`(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); })()`);
  await sleep(1200);
  await b.shot(`${out}/${tag}-${id}-1.png`);
  await sleep(2500);
  await b.shot(`${out}/${tag}-${id}-2.png`);
  await b.eval(`window.__domain.act('red','key',{})`); await sleep(350);
  await b.shot(`${out}/${tag}-${id}-3.png`);
  console.log(id, await b.eval(`window.__domain.game.status`));
}
console.log(b.logs.filter(l=>!/favicon|GPU|WebGL|TEMPORARY|character models/i.test(l)).slice(0,6));
await b.close(); process.exit(0);
