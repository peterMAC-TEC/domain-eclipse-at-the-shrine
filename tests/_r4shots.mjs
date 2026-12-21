// Dev-only: frames of a boss intro / finisher. node tests/_r4shots.mjs <outdir> <chapter> [w h] [mode=intro|fin]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [out, id, W = 1280, H = 720, mode = 'intro'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5225/', width: +W, height: +H, touch: +W < 500 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(3000);
await b.eval(`window.__domain.begin({from:'${id}'})`);
await b.eval(`new Promise((r) => { const t = setInterval(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); const g = window.__domain.game; if (g.t > 0.05 && g.status === 'fight') { clearInterval(t); r(1); } }, 100); setTimeout(() => r(0), 40000); })`);
if (mode === 'intro') {
  for (const k of [0.02, 0.2, 0.4, 0.55, 0.75, 0.97]) { await b.eval(`(() => { const g = window.__domain.game; g.introUntil = g.t + g.bossIntro * (1 - ${k}) + 0.15; })()`); await sleep(120); await b.eval(`(() => { const g = window.__domain.game; g.introUntil = g.t + g.bossIntro * (1 - ${k}); })()`); await b.shot(`${out}/${id}_${W}_k${k}.png`); }
} else {
  await b.eval(`(() => { const g = window.__domain.game; g.introUntil = 0; g.finisherReady = true; window.__domain.act('finisher', 'key', {}); })()`);
  console.log('status', await b.eval('window.__domain.game.status'));
  for (const tt of [0.3, 0.7, 0.95, 1.3, 1.6, 1.75, 2.0, 2.5, 3.0]) {
    await b.eval(`(() => { const g = window.__domain.game; g.finisherAt = g.t - ${tt}; })()`); await sleep(60);
    await b.eval(`(() => { const g = window.__domain.game; g.finisherAt = g.t - ${tt}; })()`);
    await b.shot(`${out}/${id}_${W}_fin${tt}.png`);
  }
}
console.log(b.logs.filter((l) => !/favicon|GPU|WebGL|TEMPORARY|character models/i.test(l)).slice(0, 6));
await b.close(); process.exit(0);
