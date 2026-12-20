// Dev-only: phone-size review set: title, demo, subtitle, fight, pause, results. node tests/shots-phone.mjs <url> <w> <h> <outdir>
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url = 'http://127.0.0.1:4218/', w = '390', h = '844', out = 'qa-phone'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: true });
const P = (n) => `${out}/${n}-${w}x${h}.png`;
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(5000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(3500);
await b.shot(P('1-title'));
await b.eval(`localStorage.removeItem('domain2-demo-seen'); window.__domain.demo.open()`); await sleep(700);
await b.eval(`document.getElementById('demo-next').click(); document.getElementById('demo-next').click()`); await sleep(300);
await b.eval(`window.__domain.onSign({ sign: 'blue', fired: 'blue', hands: 1 })`); await sleep(700);
await b.shot(P('2-demo'));
await b.eval(`window.__domain.demo.close(false)`);
await b.eval(`window.__domain.begin({ from: 'wake', camera: false })`); await sleep(6000);
await b.shot(P('3-story-subtitle'));
await b.eval(`window.__domain.begin({ from: 'rival', camera: false })`);
for (let i = 0; i < 45; i++) {
  const s = await b.eval(`window.__domain.game.status + '|' + !document.getElementById('interlude').hidden`);
  if (s === 'fight|false') break;
  if (s.endsWith('true')) await b.eval(`document.getElementById('interlude').click(); dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
  await sleep(1500);
}
await sleep(7000);
await b.shot(P('4-fight'));
await b.eval(`document.getElementById('btn-pause').click()`); await sleep(700);
await b.shot(P('5-pause'));
await b.eval(`document.getElementById('pause-resume').click()`); await sleep(300);
await b.eval(`window.__domain.game.health = 0; window.__domain.game.lives = 0; null`); await sleep(6000);
await b.shot(P('6-after'));
await b.close();
