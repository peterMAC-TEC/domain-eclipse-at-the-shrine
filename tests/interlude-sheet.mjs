// Dev-only: one settled frame per beat of every interlude (for contact sheets). Needs vite running.
//   node tests/interlude-sheet.mjs --url http://127.0.0.1:5311/ --w 390 --h 844 --touch 1 --out ../../flow-out/phone [--only hook,names] [--frac 0.6]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:5311/'), w = +arg('w', 1280), h = +arg('h', 720), out = arg('out', 'il-sheet'), only = arg('only', ''), touch = arg('touch', '') === '1', frac = +arg('frac', 0.6);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: w, height: h, touch });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
await sleep(1000);
await b.eval(`document.getElementById('boot')?.remove()`);
const INTERLUDES = await b.eval(`import('/src/data/interludes.js').then((m) => JSON.parse(JSON.stringify(m.INTERLUDES)))`);
const ids = only ? only.split(',') : Object.keys(INTERLUDES);
for (const id of ids) {
  await b.eval(`window.__domain.panels.play(${JSON.stringify(id)})`);
  let at = 0;
  for (let i = 0; i < INTERLUDES[id].beats.length; i++) {
    const d = INTERLUDES[id].beats[i].dur;
    await b.eval(`window.__domain.panels.seek(${at + 0.1})`); await sleep(450);
    await b.eval(`window.__domain.panels.seek(${at + d * frac})`); await sleep(500);
    await b.shot(`${out}/${id}-${i}.png`);
    at += d;
  }
  await b.eval(`window.__domain.panels.cancel()`);
}
console.log('errors:', b.logs.filter((l) => !/favicon|GPU|WebGL|sculpt|THREE|characters/i.test(l)).slice(0, 10));
await b.close(); process.exit(0);
