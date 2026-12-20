// Dev-only: capture real frames of every story interlude (needs `npx vite --port 5195` running).
//   node tests/interlude-shots.mjs --url http://127.0.0.1:5195/ --w 1280 --h 720 --out qa-interludes [--only names,door] [--reduced]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:5195/'), w = +arg('w', 1280), h = +arg('h', 720), out = arg('out', 'qa-interludes'), only = arg('only', ''), touch = arg('touch', '') === '1';
const reduced = process.argv.includes('--reduced');
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: w, height: h, touch });
await sleep(3500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
if (reduced) await b.eval(`window.__domain.settings.reduced = true`);
await b.eval(`document.getElementById('boot')?.remove()`); await sleep(300);
const { INTERLUDES } = { INTERLUDES: await b.eval(`import('/src/data/interludes.js').then((m) => JSON.parse(JSON.stringify(m.INTERLUDES)))`) };
const ids = only ? only.split(',') : Object.keys(INTERLUDES);
const tag = `${w}x${h}${reduced ? '-reduced' : ''}`;
for (const id of ids) {
  await b.eval(`window.__domain.panels.play(${JSON.stringify(id)})`);
  let at = 0;
  for (let i = 0; i < INTERLUDES[id].beats.length; i++) {
    const d = INTERLUDES[id].beats[i].dur;
    await b.eval(`window.__domain.panels.seek(${at + 0.15})`); await sleep(350);
    await b.shot(`${out}/${tag}-${id}-b${i}a-trans.png`);
    await sleep(1250);
    await b.shot(`${out}/${tag}-${id}-b${i}b.png`);
    await sleep(Math.max(0, (d - 2.2) * 1000));
    await b.shot(`${out}/${tag}-${id}-b${i}c-late.png`);
    at += d;
  }
  console.log(id, 'ok', JSON.stringify(await b.eval(`window.__domain.panels.info()`)));
  await b.eval(`window.__domain.panels.cancel()`);
}
console.log('errors:', b.logs.filter((l) => !/favicon|GPU|WebGL/i.test(l)).slice(0, 10));
await b.close(); process.exit(0);
