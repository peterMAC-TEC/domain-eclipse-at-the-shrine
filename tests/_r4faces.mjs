import { launch } from './cdp.mjs';
const out = process.argv[2] || 'qa-r4chars', port = process.argv[3] || 5221, w = +(process.argv[4] || 1280), h = +(process.argv[5] || 720);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/`, width: w, height: h });
await sleep(3500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.panels) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`document.getElementById('boot')?.remove()`); await sleep(300);
const { INTERLUDES } = { INTERLUDES: await b.eval(`import('/src/data/interludes.js').then((m) => JSON.parse(JSON.stringify(m.INTERLUDES)))`) };
for (const [id, bi, tag] of [['brothers', 2, 'kagero'], ['rope', 2, 'sorai'], ['end_bell', 3, 'ren']]) {
  let at = 0; for (let i = 0; i < bi; i++) at += INTERLUDES[id].beats[i].dur;
  await b.eval(`window.__domain.panels.play(${JSON.stringify(id)})`);
  await b.eval(`window.__domain.panels.seek(${at + 0.2})`); await sleep(1700);
  await b.shot(`${out}/${tag}-${w}x${h}-a.png`);
  await sleep(1800);
  await b.shot(`${out}/${tag}-${w}x${h}-b.png`);
  await b.eval(`window.__domain.panels.cancel()`);
}
console.log(b.logs.filter((l) => !/favicon|GPU|WebGL/i.test(l)).slice(0, 8));
await b.close(); process.exit(0);
