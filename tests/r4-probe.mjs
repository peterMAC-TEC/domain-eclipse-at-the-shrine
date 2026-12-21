// Dev-only: probe the live fight DOM. node tests/r4-probe.mjs <url> <w> <h> <out> <from> <secs,...>
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url, w = '390', h = '844', out = 'qa-r4ui', from = 'beast', times = '14,20'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 700 });
await sleep(4000);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1200);
await b.eval(`window.__domain.begin({ from: '${from}', camera: false })`);
for (let i = 0; i < 14; i++) { const c = await b.eval('document.body.className'); if (!/storytime/.test(c)) break; await b.eval(`document.querySelector(".interlude").click(); dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }))`); await sleep(1000); }
let t0 = Date.now();
for (const s of times.split(',').map(Number)) {
  await sleep(Math.max(0, s * 1000 - (Date.now() - t0)));
  await b.shot(`${out}/p-${from}-${w}x${h}-${s}.png`);
  console.log(s, await b.eval(`document.body.className + ' | ' + window.__domain.game.status + ' | ' + JSON.stringify([...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();const c=getComputedStyle(e);return r.width>40&&r.height>20&&c.display!=='none'&&c.visibility!=='hidden'&&+c.opacity>0.05&&e.id&&!['app','stage'].includes(e.id)}).map(e=>e.id+'.'+String(e.className).split(' ')[0]+':'+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)))`));
}
console.log(b.logs.filter(l=>!/characters|ASSET|CHR_|See /.test(l)).slice(0, 6));
await b.close();
