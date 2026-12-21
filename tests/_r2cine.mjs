// R2 cine capture: deterministic stepping (rAF frozen, tick() driven by hand) so shots land on exact game seconds.
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'out'), from = arg('from', 'rival'), what = arg('what', 'exec'), every = +arg('every', 0.5), secs = +arg('secs', 12), fps = 30;
const W = +arg('w', 1280), H = +arg('h', 720);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5205/', width: W, height: H });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(2500);
await b.eval(`(() => { window.__now = performance.now(); window.__realRAF = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; window.__v = 0; const AM = new WeakMap(); const sync = () => { for (const a of document.getAnimations()) { if (!AM.has(a)) { AM.set(a, window.__v); a.pause(); } a.currentTime = window.__v - AM.get(a); } }; window.__step = (n) => { for (let i = 0; i < n; i++) { window.__now += 1000/${fps}; window.__v += 1000/${fps}; window.__domain.tick(window.__now); } sync(); }; window.__domain.begin({ from: ${JSON.stringify(from)}, camera: false }); return 1; })()`);
let n = 0;
const info = () => b.eval(`(() => { const g = window.__domain.game, st = window.__domain.stage; return g.chapter?.id + '_' + g.status + '_' + (st.exec?.shot || '') + '_' + (st.sceneName||'') + (st.cine?st.cine.name:''); })()`);
const snap = async (tag) => { const s = await info(); await b.shot(`${out}/${String(n++).padStart(3, '0')}_${tag}_${s.replace(/[^\w]+/g, '-')}.png`); };
const drive = `(() => { const g = window.__domain.game; const il = document.getElementById('interlude'); if (il && !il.hidden && !il.classList.contains('out')) il.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); if (g.status === 'gate') dispatchEvent(new KeyboardEvent('keydown', { key: 'w', bubbles: true })); window.__step(6); return g.status; })()`;
for (let i = 0; i < 600; i++) { const st = await b.eval(drive); const ilh = await b.eval(`document.getElementById('interlude')?.hidden ?? true`); if (st === 'fight' && ilh) break; }
if (what === 'intro') {
  for (let t = 0; t < secs; t += every) { await snap('intro'); await b.eval(`window.__step(${Math.round(every * fps)})`); }
} else if (what === 'exec') {
  await b.eval(`window.__step(${Math.round(4 * fps)}); (() => { const g = window.__domain.game; g.introUntil = 0; g.energy = 100; g.timeHit = 1e9; g.foe.hp = g.foe.max * 0.2; g.poiseHit(9999); g.cast('guard'); })()`);
  for (let t = 0; t < secs; t += every) {
    await b.eval(`(() => { const g = window.__domain.game; if (g.status==='execution' && g.exec && g.exec.wait) dispatchEvent(new KeyboardEvent('keydown',{key:'4',bubbles:true})); })()`);
    await snap('x'); await b.eval(`window.__step(${Math.round(every * fps)})`);
  }
} else if (what === 'kill') {
  await b.eval(`window.__step(${Math.round(4 * fps)}); (() => { const g = window.__domain.game; g.introUntil = 0; g.energy = 100; g.timeHit = 1e9; g.foe.shield = 0; g.foe.hp = 1; g.cast('slash'); })()`);
  for (let t = 0; t < secs; t += every) { await snap('k'); await b.eval(`window.__step(${Math.round(every * fps)})`); }
}
if (what === 'choice') {
  await b.eval(`window.__step(${Math.round(3 * fps)}); (() => { const g = window.__domain.game; g.introUntil = 0; g.status = 'choice'; g.choiceAt = g.t; g.emit('choice', { kicker: 'THE FOURTH BELL', title: 'Sorai kneels in the broken boundary.', text: 'SORAI · Ring it, and grief returns to every house below.', options: [{ id: 'bell', pick: 'red', key: '1', sign: 'Palm', name: 'Ring the bell', text: 'Strike the bell alone.' }, { id: 'mercy', pick: 'guard', key: '3', sign: 'Fist', name: 'Offer your hand', text: 'Ring it together.' }] }); })()`);
  for (let t = 0; t < secs; t += every) { await snap('c'); await b.eval(`window.__step(${Math.round(every * fps)})`); }
}
console.log(b.logs.filter((l) => !/CHR_|characters/.test(l)).slice(0, 8));
await b.close(); process.exit(0);
