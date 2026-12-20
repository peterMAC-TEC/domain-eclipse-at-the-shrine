// Dev-only: title/loader state shots with polling. node tests/r1-shots.mjs <url> <w> <h> <out>
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url, w = '1280', h = '800', out = 'qa-r1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 700 });
for (let i = 0; i < 60; i++) { const c = await b.eval(`document.getElementById('boot')?.className + '|' + document.body.className`); console.log(i, c); if (/ready/.test(c) || /^undefined/.test(c)) break; await sleep(1000); }
await b.shot(`${out}/boot-${w}x${h}.png`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(4000);
await b.shot(`${out}/title-${w}x${h}.png`);
console.log(b.logs.slice(0, 10));
await b.close();
