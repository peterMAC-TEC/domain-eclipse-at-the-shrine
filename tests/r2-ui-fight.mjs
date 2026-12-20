// Dev-only: skip cinematics to reach a fight and shoot HUD. node tests/r2-ui-fight.mjs <url> <w> <h> <out> <from> <fightSecs,...>
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url, w = '1280', h = '800', out = 'qa-r2ui', from = 'stairs', times = '2,5'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 700 });
await sleep(5000);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1500);
await b.eval(`window.__domain.begin({ from: '${from}', camera: false })`);
for (let i = 0; i < 60; i++) {
  const c = await b.eval(`document.body.className`);
  if (!/storytime|cinematic/.test(c)) break;
  await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'x' })); dispatchEvent(new KeyboardEvent('keyup', { key: 'x' }))`); await sleep(700);
}
let t0 = Date.now();
for (const s of times.split(',').map(Number)) {
  await sleep(Math.max(0, s * 1000 - (Date.now() - t0)));
  await b.shot(`${out}/fight-${from}-${w}x${h}-${s}.png`);
  console.log(s, await b.eval(`document.body.className + ' | ' + window.__domain.game.status + ' | ' + window.__domain.game.chapter?.id`));
}
await b.close();
