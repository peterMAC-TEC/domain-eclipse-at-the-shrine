// Dev-only: boot a fight and capture frames to check the world grade / rim light. node tests/r4-look-shot.mjs <url> <outdir> [from]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url, out = 'qa-r4look', from = 'rival'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: 1280, height: 720 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(2500);
await b.eval(`document.getElementById('boot')?.remove()`);
await b.eval(`window.__domain.begin({ from: ${JSON.stringify(from)}, camera: false })`);
for (let i = 0; i < 30; i++) { await sleep(600); await b.eval(`(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); window.__domain.panels?.skip?.(); })()`); }
await sleep(2000); await b.shot(`${out}/fight-${from}-a.png`);
await sleep(3000); await b.shot(`${out}/fight-${from}-b.png`);
console.log(b.logs.filter((l) => /rror|shader|WebGL/i.test(l)).slice(0, 8));
await b.close(); process.exit(0);
