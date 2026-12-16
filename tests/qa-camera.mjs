// Dev-only: camera paths in headless Chrome against a running build.
//   node tests/qa-camera.mjs --url http://localhost:4173/
// 1) allowed fake webcam: tracking goes LIVE, the run starts with the camera on
// 2) camera stops mid-fight: the game pauses and says so (watchdog / 'ended'), keys still work after resume
// 3) permission denied: a clear message, the run still starts and is playable by keys
import { launch } from './cdp.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://localhost:4173/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};

async function boot(camera) {
  const b = await launch({ url, width: 1280, height: 800, camera });
  await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
  await sleep(3000);
  await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(800);
  return b;
}
const state = `(() => { const $ = (id) => document.getElementById(id); return { status: window.__domain.game.status, ch: window.__domain.game.chapter?.id, tracking: $('tracking-state')?.textContent, trackingShown: !$('tracking').hidden, notice: $('notice').hidden ? '' : $('notice-text').textContent, paused: !$('pause').hidden, cam: $('btn-camera').textContent }; })()`;

{ // 1 + 2: allowed fake webcam
  const b = await boot('fake');
  await b.eval(`document.getElementById('start-camera').click()`);
  let s; for (let i = 0; i < 40; i++) { await sleep(500); s = await b.eval(state); if (/LIVE/.test(s.tracking || '') || s.notice) break; }
  out.allowed = s;
  // skip into the first fight and wait for it
  await b.eval(`window.__domain.begin({ from: 'rival', camera: true })`);
  for (let i = 0; i < 60; i++) { await sleep(500); await b.eval(`(() => { const il = document.getElementById('interlude'); if (!il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); })()`); if ((await b.eval(state)).status === 'fight') break; }
  for (let i = 0; i < 60; i++) { await sleep(500); if (/LIVE/.test((await b.eval(state)).tracking || '')) break; }
  await sleep(1500);
  const before = await b.eval(state);
  // the camera dies the way a pulled cable looks to the page: frames stop arriving
  await b.eval(`(() => { const v = document.getElementById('video'); v.srcObject?.getVideoTracks().forEach((t) => t.stop()); return 1; })()`);
  await sleep(4500);
  const after = await b.eval(state);
  await b.eval(`document.getElementById('pause-resume').click()`); await sleep(300);
  const hp0 = await b.eval(`window.__domain.game.energy`);
  await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: '4' }))`); await sleep(300);
  const hp1 = await b.eval(`window.__domain.game.energy`);
  out.stopped = { before, after, keysWorkAfter: hp1 < hp0 || (await b.eval(`window.__domain.game.lastFail`)) };
  out.allowedLogs = b.logs.filter((l) => /EXCEPTION/.test(l)).slice(0, 5);
  await b.close();
}
{ // 3: permission denied
  const b = await boot('denied');
  await b.eval(`document.getElementById('start-camera').click()`);
  let s; for (let i = 0; i < 30; i++) { await sleep(500); s = await b.eval(state); if (s.notice) break; }
  await sleep(3000);
  const run = await b.eval(state);
  const e0 = await b.eval(`window.__domain.game.status`);
  out.denied = { atPrompt: s, runAfter: run, gameStatus: e0 };
  out.deniedLogs = b.logs.filter((l) => /EXCEPTION/.test(l)).slice(0, 5);
  await b.close();
}
console.log(JSON.stringify(out, null, 1));
