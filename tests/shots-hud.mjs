// Dev-only: boss intro card, fight dialogue and charge ring at a size. node tests/shots-hud.mjs <url> <w> <h> <outdir> [boss]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url = 'http://127.0.0.1:4219/', w = '1280', h = '800', out = 'qa-hud', from = 'beast'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 700 || +h < 500 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
for (let i = 0; i < 90 && !(await b.eval(`document.getElementById("boot")?.classList.contains("ready") || !document.getElementById("boot")`)); i++) await sleep(1000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(2500);
await b.eval(`window.__domain.begin({ from: '${from}', camera: false })`);
for (let i = 0; i < 60; i++) { // dismiss story interludes until the boss card shows
  const s = await b.eval(`window.__domain.game.status + '|' + !document.getElementById('interlude').hidden + '|' + document.getElementById('title-card').classList.contains('show')`);
  if (s.endsWith('true') && s.startsWith('fight')) break;
  if (s.split('|')[1] === 'true') await b.eval(`document.getElementById('interlude').click(); dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
  await sleep(700);
}
await sleep(700);
await b.shot(`${out}/card-${from}-${w}x${h}.png`);
console.log('card width', await b.eval(`Math.round(document.getElementById('title-card').getBoundingClientRect().width) + ' of ' + innerWidth + ' scrollW ' + document.documentElement.scrollWidth`));
await sleep(3500);
console.log('card opacity after 4s', await b.eval(`getComputedStyle(document.getElementById('title-card')).opacity`));
await b.eval(`window.__domain.hud.say('BEAST · You guard on rhythm, little flame.', 8, 2); document.getElementById('charge-ring').hidden = false; document.getElementById('charge-arc').style.strokeDashoffset = 120; document.getElementById('charge-pct').textContent = '62%'`);
await sleep(800);
await b.shot(`${out}/fight-${from}-${w}x${h}.png`);
await b.close();
