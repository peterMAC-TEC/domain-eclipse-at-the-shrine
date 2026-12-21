// dev: node tests/_r3il.mjs url out w h id:t,id:t   (t = absolute seconds into interlude)
import { launch } from './cdp.mjs';
const [url, out, w, h, spec] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 700 });
await sleep(3500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`document.getElementById('boot')?.remove()`);
for (const it of spec.split(',')) {
  const [id, t] = it.split(':');
  await b.eval(`window.__domain.panels.play('${id}')`); await sleep(300);
  await b.eval(`window.__domain.panels.seek(${+t - 1.8})`); await sleep(1900);
  await b.shot(`${out}/${w}x${h}-${id}-${t}.png`);
  await b.eval(`window.__domain.panels.cancel()`);
}
await b.close(); process.exit(0);
