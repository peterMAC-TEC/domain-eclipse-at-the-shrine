import { launch } from '../tests/cdp.mjs';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const URL = process.env.QA_URL || 'http://127.0.0.1:4232/';
export const NOISE = /X3577|X3595|X4000|Program Info Log|favicon|DevTools|GPU stall|swiftshader|AudioContext|baked pack|TEMPORARY procedural|character models not supplied|ASSET_MANIFEST|CHR_00|Invalid typed array|decodePack|loadSculptPack|Promise.all/;
// open page with settings pre-seeded, wait for game, return browser
export async function open({ w, h, touch = false, quality = 'medium', camera = 'none', url = URL, wait = true, net = false }) {
  const b = await launch({ url: 'about:blank', width: w, height: h, touch, camera });
  b.reqs = [];
  if (net) {
    await b.send('Network.enable');
  }
  await b.send('Page.navigate', { url }); await sleep(700);
  await b.eval(`(() => { const k = Object.keys(localStorage).find((x) => /settings/.test(x)) || 'domain2-settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.quality = '${quality}'; s.v = 2; localStorage.setItem(k, JSON.stringify(s)); })()`);
  await b.send('Page.reload');
  if (wait) {
    await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
    await sleep(3500);
  }
  return b;
}
export const press = (b, key) => b.eval(`dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true})); setTimeout(()=>dispatchEvent(new KeyboardEvent('keyup',{key:${JSON.stringify(key)},bubbles:true})),60); 1`);
export const clean = (logs) => logs.filter((l) => !NOISE.test(l));
