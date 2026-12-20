// Dev-only: title, settings, pause-style menus at a given size. node tests/shots-title.mjs <url> <w> <h> <outdir>
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url = 'http://127.0.0.1:4216/', w = '1280', h = '800', out = 'qa-title'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 900 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(5000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(3500);
await b.shot(`${out}/title-${w}x${h}.png`);
await b.eval(`document.getElementById('intro-settings').click()`); await sleep(800);
await b.shot(`${out}/settings-${w}x${h}.png`);
await b.eval(`document.getElementById('settings-close').click(); document.getElementById('open-help-intro').click()`); await sleep(800);
await b.shot(`${out}/help-${w}x${h}.png`);
await b.close();
