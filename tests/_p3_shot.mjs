import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const out = process.argv[2], port = process.argv[3] || 4377, tag = process.argv[4] || 'a', extra = process.argv[5] || '';
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/${extra}`, width: +(process.env.W||1280), height: +(process.env.H||720) });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(8000);
await b.eval(`window.__domain.begin({ from: 'rival', sealed: true })`);
for (let i = 0; i < 40; i++) {
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await b.eval(`(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); })()`);
  await sleep(400);
  const st = await b.eval(`(() => { const g = window.__domain.game; return g.status + ':' + g.stage + ':' + (g.stageTime > ((g.introUntil || 0) - g.stageAt) + 0.5); })()`);
  if (i % 5 === 0) console.log(st);
  if (st.startsWith('fight') && st.endsWith('true')) break;
}
await sleep(1500);
await b.shot(`${out}/${tag}-idle.png`);
const only = process.argv[6];
for (const s of ['palm','fist','l','v']) {
  await b.eval(`window.__domain.stage.setHint('${s}')`); await sleep(1100);
  await b.shot(`${out}/${tag}-${s}.png`);
}
await b.eval(`window.__domain.stage.setHint('')`);
await b.eval(`window.__domain.act('slash','key',{})`); await sleep(250);
await b.shot(`${out}/${tag}-cast.png`);
console.log((b.logs||[]).slice(0,5));
await b.close(); process.exit(0);
