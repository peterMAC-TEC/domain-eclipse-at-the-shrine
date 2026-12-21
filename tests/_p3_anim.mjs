import { launch } from './cdp.mjs';
const out = process.argv[2], port = 4377, tag = process.argv[3], extra = process.argv[4] || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/${extra}`, width: 1280, height: 720 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(8000);
await b.eval(`window.__domain.begin({ from: 'rival', sealed: true })`);
for (let i = 0; i < 40; i++) {
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(400);
  const st = await b.eval(`(() => { const g = window.__domain.game; return g.status + ':' + (g.stageTime > ((g.introUntil || 0) - g.stageAt) + 0.5); })()`);
  if (st === 'fight:true') break;
}
for (let k = 0; k < 8; k++) { await sleep(900); await b.shot(`${out}/${tag}-${k}.png`); }
await b.close(); process.exit(0);
