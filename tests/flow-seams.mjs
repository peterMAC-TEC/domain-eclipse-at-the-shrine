// Dev-only: play the real title -> opening flow and log every overlay change with timestamps, plus periodic frames.
//   node tests/flow-seams.mjs --url http://127.0.0.1:5311/ --w 1280 --h 720 --secs 70 --out ../../flow-out/a [--from wake] [--touch 1]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:5311/'), w = +arg('w', 1280), h = +arg('h', 720), secs = +arg('secs', 60), out = arg('out', 'flow-out'), from = arg('from', ''), touch = arg('touch', '') === '1', every = +arg('every', 2000);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: w, height: h, touch });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(1500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { const e = document.getElementById('boot'); if (!e || e.hidden || getComputedStyle(e).display === 'none') { clearInterval(t); r(1); } else dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }, 400); setTimeout(() => r(0), 30000); })`);
await sleep(800);
await b.eval(`(() => {
  const ids = ['boot', 'intro', 'wipe', 'panels', 'storyobj', 'place', 'interlude', 'title-card', 'pause', 'drill-skip', 'end', 'boon', 'choice', 'defeat', 'cue', 'dialogue', 'objective', 'coach', 'fallen', 'kill'];
  const tl = window.__tl = []; const t0 = performance.now(); let last = '';
  const vis = (e) => { if (!e || e.hidden) return 0; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; return Math.round(+cs.opacity * 100) / 100; };
  const place = document.querySelector('.place-card');
  setInterval(() => {
    const g = window.__domain.game; const o = {};
    for (const i of ids) { const v = vis(document.getElementById(i)); if (v) o[i] = v; }
    if (place) { const v = vis(place); if (v) o.place = v; }
    o.ch = g.chapter?.id; o.st = g.status; o.pn = window.__domain.panels.id() || '';
    o.bd = [...document.body.classList].filter((c) => /storytime|panel-il|cinematic|running|drill/.test(c)).join('+');
    const s = JSON.stringify(o);
    if (s !== last) { tl.push(Math.round(performance.now() - t0) + ' ' + s); last = s; }
  }, 50);
})()`);
if (!process.argv.includes('--firsttime')) await b.eval(`localStorage.setItem('domain2-demo-seen', '1')`);
await b.shot(`${out}/00-title.png`);
if (from) await b.eval(`window.__domain.begin({ from: ${JSON.stringify(from)} })`);
else await b.eval(`document.getElementById('start-keyboard').click()`);
const t0 = Date.now(); let n = 1;
while (Date.now() - t0 < secs * 1000) { await sleep(every); if (every >= 100000) continue; await b.shot(`${out}/${String(n++).padStart(2, '0')}-${Math.round((Date.now() - t0) / 100) / 10}s.png`); }
const tl = await b.eval(`window.__tl`);
console.log(tl.join('\n'));
console.log('errors:', b.logs.filter((l) => !/favicon|GPU|WebGL|sculpt|THREE/i.test(l)).slice(0, 8));
await b.close(); process.exit(0);
