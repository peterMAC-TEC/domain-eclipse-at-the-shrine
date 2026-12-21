// Dev-only: grab one frame per beat (seek to mid-beat, hold paused-free). node tests/s2-shots.mjs --url http://127.0.0.1:5204/ --w 1280 --h 720 --out qa-s2/x [--only a,b]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:5204/'), w = +arg('w', 1280), h = +arg('h', 720), out = arg('out', 'qa-s2/x'), only = arg('only', ''), touch = arg('touch', '') === '1', f = +arg('f', 0.6);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: w, height: h, touch });
await sleep(3500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`document.getElementById('boot')?.remove()`); await sleep(300);
const I = await b.eval(`import('/src/data/interludes.js').then((m) => JSON.parse(JSON.stringify(m.INTERLUDES)))`);
const ids = only ? only.split(',') : Object.keys(I);
for (const id of ids) {
  let at = 0;
  for (let i = 0; i < I[id].beats.length; i++) {
    const d = I[id].beats[i].dur;
    await b.eval(`window.__domain.panels.play(${JSON.stringify(id)})`);
    await b.eval(`window.__domain.panels.seek(${at + d * f})`); await sleep(1800);
    await b.eval(`window.__domain.panels.seek(${at + d * f})`); await sleep(500);
    await b.shot(`${out}/${id}-${i}.png`);
    await b.eval(`window.__domain.panels.cancel()`);
    at += d;
  }
}
console.log('errors:', b.logs.filter((l) => !/favicon|GPU|WebGL|character|title\.js|sculpt|main\.js|EXCEPTION/i.test(l)).slice(0, 6));
await b.close(); process.exit(0);
