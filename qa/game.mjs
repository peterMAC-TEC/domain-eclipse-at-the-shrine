// Real-game deterministic capture. node qa/game.mjs <chapter> <out> <ticksTotal> <everyTicks> <w> <h> [forceKeys] [startAfterTicks] [touch]
import { launch } from '../tests/cdp.mjs';
import { writeFileSync } from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [chapter, out, total, every, W = '1100', H = '650', keys = '', pre = '0', touch = ''] = process.argv.slice(2);
const b = await launch({ url: 'about:blank', width: +W, height: +H, touch: !!touch });
import { readFileSync } from 'node:fs';
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync('qa/vt.js', 'utf8') });
await b.send('Page.navigate', { url: 'http://127.0.0.1:4234/' }); await sleep(1500);
await b.eval(`(() => { const k = Object.keys(localStorage).find((x) => /settings/.test(x)) || 'domain2-settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.quality = 'medium'; s.v = 2; localStorage.setItem(k, JSON.stringify(s)); })()`);
await b.send('Page.reload'); await sleep(5000);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1200);
await b.eval(`globalThis.__rigFixed = true; window.__domain.begin({ from: '${chapter}', camera: false }); 1`);
await sleep(1500);
// take over the loop: stub rAF so we step by hand at a fixed 60 Hz
await b.eval(`(() => { __vt.stopPump(); const real = (window.__vt.base + window.__vt.now); window.__T = real + 50; window.__step = (n) => { for (let i = 0; i < n; i++) { window.__T += 1000 / 60; __vt.advance(1000 / 60); window.__domain.tick(window.__T); } }; window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; return 1; })()`);
await sleep(300);
await b.eval(`(() => { const g = window.__domain.game; window.__hp = setInterval(() => { g.health = 100; }, 50); 1 })()`);
const st = () => b.eval(`(() => { const g = window.__domain.game, s = window.__domain.stage; return JSON.stringify({ st: g.status, ch: g.chapter?.id, intro: (g.introUntil || 0) > g.t, cine: !!s.cine, t: +g.t.toFixed(2), foe: g.foe && { hp: g.foe.hp } }); })()`);
// advance until fight is live
let n = 0; const INTRO = +(process.env.INTRO || 0); let ii = 0;
for (let i = 0; i < 400; i++) {
  const step = INTRO || 30;
  await b.eval(`__step(${step})`); n += step;
  if (INTRO && !(+process.env.INTROMAX && ii >= +process.env.INTROMAX)) { await b.shot(`${out}-intro-${String(ii++).padStart(3, '0')}.png`); }
  const s = JSON.parse(await st());
  if (s.st === 'fight' && !s.intro && !s.cine && !(await b.eval(`!document.getElementById('interlude').hidden`))) { console.log('fight live after ticks', n, JSON.stringify(s)); break; }
  if (i === 399) console.log('never reached fight', JSON.stringify(s));
}
if (+pre) await b.eval(`__step(${+pre})`);
const list = keys ? keys.split(',') : [''];
let idx = 0;
for (const key of list) {
  if (process.env.ACT) await b.eval(`window.__domain.act('${process.env.ACT}', 'qa')`);
  if (key) await b.eval(`(() => { const g = window.__domain.game; g.telegraph = { key: '${key}', resist: 'none', source: 'force', start: g.t, end: g.t + 1.5 }; g.foe && (g.foe.nextAt = g.t + 99); })()`);
  for (let f = 0; f * +every < +total; f++) {
    await b.eval(`__step(${+every})`);
    await b.shot(`${out}${key ? '-' + key : ''}-${String(f).padStart(3, '0')}.png`);
  }
  idx++;
}
console.log(JSON.stringify(b.logs.filter((l) => !/favicon|DevTools|GPU stall|WebGL|swiftshader|AudioContext|audio assets|not supplied|TEMPORARY|machiya/i.test(l)).slice(0, 8)));
await b.close(); process.exit(0);
