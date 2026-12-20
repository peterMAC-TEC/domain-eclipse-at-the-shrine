import { lab, sleep } from './lib-motion.mjs';
import { writeFileSync } from 'node:fs';
const [W, H, tag] = [+process.argv[2], +process.argv[3], process.argv[4]];
const b = await lab('hands-lab.html', W, H, H > W);
await b.send('Page.reload'); await sleep(3500);
await b.eval(`__hl.size(${W}, ${H}); 1`);
const signs = ['red', 'blue', 'guard', 'slash', 'domain', 'finisher'];
const times = [0.06, 0.15, 0.4, 1.0];
const code = (sign) => `(async()=>{
  const hl = __hl, cv = document.querySelector('canvas');
  const cw = ${Math.round(W >= H ? 420 : 205)}, ch = Math.round(cw * ${H} / ${W});
  const frames = [];
  const cover = () => { // screen bbox fraction of hands incl arms
    const T = hl.hands.root.constructor; const cam = hl.hands.root.parent; let res = [];
    for (const h of [hl.hands.R, hl.hands.L]) { const box = new (window.__THREE_BOX)(); }
    return 0; };
  hl.hands.active = null; hl.hands.hint = ''; hl.step(0.8);
  frames.push(['idle', cv.toDataURL()]);
  hl.hands.hint = '${sign}'; hl.step(1.2); frames.push(['hold', cv.toDataURL()]);
  hl.hands.hint = ''; hl.step(0.8);
  hl.hands.play('${sign}'); let t = 0;
  for (const at of ${JSON.stringify(times)}) { hl.step(at - t); t = at; frames.push(['c'+at, cv.toDataURL()]); }
  const cols = 3, rows = Math.ceil(frames.length / cols);
  const sc = document.createElement('canvas'); sc.width = cw * cols; sc.height = (ch + 0) * rows;
  const g = sc.getContext('2d'); g.fillStyle='#000'; g.fillRect(0,0,sc.width,sc.height);
  await Promise.all(frames.map((f, i) => new Promise((r) => { const im = new Image(); im.onload = () => { g.drawImage(im, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); g.fillStyle = '#ff0'; g.font = '12px monospace'; g.fillText(f[0], (i % cols) * cw + 3, Math.floor(i / cols) * ch + 12); r(); }; im.src = f[1]; })));
  return sc.toDataURL('image/png'); })()`;
for (const s of signs) {
  const url = await b.eval(code(s));
  writeFileSync(`qa/frames/hands-${tag}-${s}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log('done', s);
}
console.log(b.logs.filter(l=>!/TEMPORARY|manifest|not supplied/.test(l)).slice(0, 5));
await b.close(); process.exit(0);
