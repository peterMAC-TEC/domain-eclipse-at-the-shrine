// Dev-only: drive the real game into each interlude trigger and check play, skip and resume (needs vite on :5195).
import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = process.env.URL || 'http://127.0.0.1:5195/', out = process.argv[2] || '../../flow-out';
const b = await launch({ url, width: 1280, height: 720 }); await sleep(3500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`document.getElementById('boot')?.remove()`);
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const st = () => b.eval(`JSON.stringify({ il: window.__domain.panels.id(), ch: window.__domain.game.chapter?.id, status: window.__domain.game.status, story: document.body.classList.contains('storytime'), hidden: document.getElementById('panels')?.hidden })`).then(JSON.parse);
for (const from of ['wake', 'boon0', 'boon1', 'boon2']) {
  await b.eval(`window.__domain.begin({ from: ${JSON.stringify(from)} })`); await sleep(1500);
  let s = await st(); ok(!!s.il, `${from}: interlude ${s.il} playing, chapter ${s.ch}`);
  const t0 = (await b.eval(`window.__domain.game.t`));
  await sleep(1200); const t1 = await b.eval(`window.__domain.game.t`); ok(Math.abs(t1 - t0) < 0.05, `${from}: game time frozen behind it`);
  await b.shot(`${out}/flow-${from}.png`);
  await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))`); await sleep(900);
  s = await st(); ok(!s.il, `${from}: skipped cleanly (il=${s.il}, storytime=${s.story}) status=${s.status}`);
}
// ending flow: jump to the choice
await b.eval(`window.__domain.begin({ from: 'final' })`); await sleep(2500);
await b.eval(`(() => { const g = window.__domain.game; g.status = 'choice'; g.choiceAt = g.t - 5; g.emit('choice', { kicker: 'K', title: 'T', text: 'x', options: [{id:'bell',pick:'red',key:'1',sign:'Palm',name:'Ring',text:''},{id:'mercy',pick:'guard',key:'3',sign:'Fist',name:'Hand',text:''}] }); })()`); await sleep(800);
let s = await st(); ok(s.il === 'rope', `choice: rope interlude plays first (${s.il})`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))`); await sleep(900);
ok(await b.eval(`!document.getElementById('choice')?.hidden`), 'choice: the choice screen appears after the interlude');
await b.eval(`window.__domain.game.chooseEnding(1)`); await sleep(1200);
s = await st(); ok(s.il === 'end_mercy', `mercy ending: ${s.il}`); await b.shot(`${out}/flow-mercy.png`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))`); await sleep(900);
// pause freezes the timeline
await b.eval(`window.__domain.panels.play('names')`); await sleep(1200);
const a = await b.eval(`window.__domain.panels.info().t`);
console.log('errors:', b.logs.filter((l) => !/favicon|GPU|WebGL|sculpt|THREE/i.test(l)).slice(0, 8));
await b.close(); process.exit(bad ? 1 : 0);
