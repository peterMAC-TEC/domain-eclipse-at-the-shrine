// Dev-only: the demo docked over the live scene, a camera sign (simulated onSign event) advancing it, and a landscape fight frame.
// node tests/shots-demo.mjs <url> <w> <h> <outdir>
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url = 'http://127.0.0.1:4216/', w = '1280', h = '800', out = 'qa-demo'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: +w, height: +h, touch: +w < 900 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(5000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1500);
await b.eval(`window.__domain.demo.open()`); await sleep(600);
const title = () => b.eval(`document.getElementById('demo-title').textContent`);
const next = () => b.eval(`document.getElementById('demo-next').click()`);
await next(); await sleep(500); // Fireball step
console.log('step', await title());
await b.eval(`window.__domain.onSign({ sign: 'red', fired: 'red', hands: 1, charge: 0.5 })`); await sleep(350);
const st1 = await b.eval(`document.getElementById('demo-status').textContent`);
console.log('after camera sign:', st1, '| tried chip done:', await b.eval(`!!document.querySelector('#demo-try [data-k="red"].done')`));
await sleep(500); await b.shot(`${out}/demo-fireball-${w}x${h}.png`);
await next(); await sleep(300);
await b.eval(`window.__domain.onSign({ sign: 'blue', fired: 'blue', hands: 1 })`); await sleep(450);
console.log('blue tried:', await b.eval(`!!document.querySelector('#demo-try [data-k="blue"].done')`));
await b.shot(`${out}/demo-blue-${w}x${h}.png`);
await b.eval(`window.__domain.demo.close(false)`);
await b.eval(`window.__domain.begin({ from: 'rival', camera: false })`);
for (let i = 0; i < 45; i++) { // dismiss story interludes the way a player would, until the fight is on
  const s = await b.eval(`window.__domain.game.status + '|' + !document.getElementById('interlude').hidden`);
  if (s === 'fight|false') break;
  if (s.endsWith('true')) await b.eval(`document.getElementById('interlude').click(); dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }))`);
  await sleep(1500);
}
await sleep(6000);
await b.eval(`window.__domain.proof.toggle(true); window.__domain.proof.onPlan({ weights: { dash: 0.8, splitter: -0.4, stormfall: 0.3, mirage: -1 }, focus: 'bait-shield', insight: 'you guard on rhythm', taunt: 'I have seen this dance.' }); window.__domain.hud.say('KAGERO · Turn back, Ren. Master Sorai ordered no one past this gate.', 30, 2)`); await sleep(900);
await b.shot(`${out}/fight-proof-${w}x${h}.png`);
await b.eval(`window.__domain.proof.toggle(false)`); await sleep(500);
await b.shot(`${out}/fight-${w}x${h}.png`);
console.log('status', await b.eval(`window.__domain.game.status`));
await b.close();
