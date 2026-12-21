// Dev-only: fast frames of story interludes by seeking (one frame per beat, caption settled). Needs vite running.
//   node tests/story-quick.mjs --url http://127.0.0.1:5224/ --w 390 --h 844 --touch 1 --out qa-r4story/x --only hook,names [--at 0.55]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:5173/'), w = +arg('w', 1280), h = +arg('h', 720), out = arg('out', 'qa-story'), only = arg('only', ''), touch = arg('touch', '') === '1', at = +arg('at', 0.7);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: w, height: h, touch });
await sleep(3500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`document.getElementById('boot')?.remove()`); await sleep(300);
const IL = await b.eval(`import('/src/data/interludes.js').then((m) => JSON.parse(JSON.stringify(m.INTERLUDES)))`);
const ids = only ? only.split(',') : Object.keys(IL);
for (const id of ids) {
  if (!IL[id]) { console.log('missing', id); continue; }
  await b.eval(`window.__domain.panels.play(${JSON.stringify(id)})`);
  let t0 = 0;
  for (let i = 0; i < IL[id].beats.length; i++) {
    const d = IL[id].beats[i].dur;
    await b.eval(`window.__domain.panels.seek(${(t0 + d * at).toFixed(2)})`); await sleep(1700);
    await b.shot(`${out}/${id}-b${i}.png`);
    t0 += d;
  }
  await b.eval(`window.__domain.panels.cancel()`);
}
console.log('errors:', b.logs.filter((l) => /EXCEPTION|panel-art|panels/i.test(l) && !/title.js/.test(l)).slice(0, 6));
await b.close(); process.exit(0);
