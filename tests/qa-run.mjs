// Dev-only: full-campaign QA in headless Chrome through real inputs (see tests/qa-campaign.js).
//   node tests/qa-run.mjs --url http://localhost:5173/ --mode touch --ending mercy --w 480 --h 800 --quality low --shots out/
import { launch } from './cdp.mjs';
import { mkdirSync, readFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://localhost:5173/'), mode = arg('mode', 'key'), ending = arg('ending', 'bell');
const w = +arg('w', 1280), h = +arg('h', 800), quality = arg('quality', 'medium'), shots = arg('shots', ''), dieOnce = arg('die', ''), from = arg('from', 'train');
const camera = arg('camera', 'none');
if (shots) mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await launch({ url: 'about:blank', width: w, height: h, touch: mode === 'touch', camera });
// set the quality before the game boots (settings live in localStorage)
await b.send('Page.navigate', { url: url + (url.includes('?') ? '&qa' : '?qa') }); await sleep(800);
await b.eval(`(() => { const k = Object.keys(localStorage).find((x) => /settings/.test(x)) || 'domain2-settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.quality = '${quality}'; s.v = 2; localStorage.setItem(k, JSON.stringify(s)); return k; })()`);
await b.send('Page.reload'); await sleep(4500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
const tag = `${mode}-${ending}-${w}x${h}-${quality}`;
if (shots) await b.shot(`${shots}/${tag}-00-title.png`);
// dismiss the loading/title the way a player would (Enter), then start the QA runner
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1200);
const appliedQuality = await b.eval(`window.__domain.stage.quality || window.__domain.settings?.quality`);
// the production build does not ship tests/, so the runner is injected as plain script text
const runner = readFileSync(new URL('./qa-campaign.js', import.meta.url), 'utf8').replace(/^export /m, '');
await b.eval(`${runner}\n; qa(${JSON.stringify({ mode, ending, dieOnce, from })}); 1`);
const seen = new Set(); let last = '';
const t0 = Date.now();
while (Date.now() - t0 < 12 * 60 * 1000) {
  await sleep(1500);
  const s = await b.eval(`(() => { const g = window.__domain.game, R = window.__qa; return { ch: g.chapter?.id, kind: g.chapter?.kind, st: g.status, done: R?.done, il: !document.getElementById('interlude').hidden }; })()`);
  const key = `${s.ch}-${s.st}`;
  // one screenshot per new chapter/status pair: title, story, fights, boons, the choice, the end screen
  if (shots && key !== last && !seen.has(key)) { seen.add(key); await sleep(900); await b.shot(`${shots}/${tag}-${String(seen.size).padStart(2, '0')}-${key}.png`); }
  last = key;
  if (s.done) break;
}
await sleep(2500);
if (shots) await b.shot(`${shots}/${tag}-99-end.png`);
const R = await b.eval(`(() => { const R = window.__qa, g = window.__domain.game; return { result: R.result, secs: R.secs, chapters: R.chapters.map((c) => c.id), errors: R.errors, combos: R.combos, hollowed: R.hollowed, ending: R.endingTaken, retries: R.retries, lives: g.lives, autoQuality: window.__domain.stage.quality, endShown: !document.getElementById('end').hidden, stalls: R.stalls }; })()`);
console.log(JSON.stringify({ tag, appliedQuality, ...R, chapterCount: R.chapters.length, consoleErrors: b.logs.filter((l) => !/favicon|DevTools|GPU stall|WebGL|swiftshader|AudioContext/i.test(l)).slice(0, 12) }, null, 1));
await b.close();
process.exit(R.result === 'won' && !R.errors.length ? 0 : 1);
