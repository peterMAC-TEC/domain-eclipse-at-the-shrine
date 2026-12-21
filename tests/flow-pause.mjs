// Dev-only: Esc over a cutscene shows the pause menu on top, holds the timeline, and a stray key does not skip. Needs vite (default :5311).
import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = process.argv[2] || 'http://127.0.0.1:5311/', out = process.argv[3] || '';
const b = await launch({ url, width: 1280, height: 720 }); await sleep(3000);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const key = (k, extra = '') => b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}${extra} }))`);
const top = () => b.eval(`(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return e ? (e.closest('#pause') ? 'pause' : e.closest('#panels') ? 'panels' : e.closest('#interlude') ? 'interlude' : e.tagName) : null; })()`);
await b.eval(`document.getElementById('boot')?.remove(); document.getElementById('intro').hidden = true`);
for (const [name, start] of [['panel', `window.__domain.begin({ from: 'wake' })`], ['narrated', `window.__domain.begin({ from: 'rival' })`]]) {
  await b.eval(start); await sleep(2500);
  const kind = name === 'panel' ? 'panels' : 'interlude';
  if (name === 'narrated') { for (let i = 0; i < 40 && await top() !== 'interlude'; i++) { await key(' '); await sleep(400); } await sleep(1600); }
  ok(await top() === kind, `${name}: cutscene is on screen (${await top()})`);
  await key('Escape'); await sleep(500);
  ok(await top() === 'pause', `${name}: pause menu draws above the cutscene (${await top()})`);
  const t0 = await b.eval(`window.__domain.panels.info()?.t ?? -1`);
  await key('Enter'); await key('x'); await sleep(900);
  ok(await top() === 'pause', `${name}: a stray key while paused does not skip the cutscene (${await top()})`);
  const t1 = await b.eval(`window.__domain.panels.info()?.t ?? -1`); ok(Math.abs(t1 - t0) < 0.06, `${name}: timeline frozen while paused (${t0} -> ${t1})`);
  if (out) await b.shot(`${out}/pause-${name}.png`);
  await key('Escape'); await sleep(400);
  ok(await top() === kind, `${name}: Esc again resumes the cutscene (${await top()})`);
  await b.eval(`window.__domain.panels.cancel(); document.getElementById('pause-title-btn').click()`); await sleep(600);
}
console.log('errors:', b.logs.filter((l) => !/favicon|GPU|WebGL|sculpt|THREE|characters|title.js/i.test(l)).slice(0, 6));
await b.close(); process.exit(bad ? 1 : 0);
