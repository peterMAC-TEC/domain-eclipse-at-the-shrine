// Dev-only CDP probe: per-frame screenshots of every technique hitting the Beast, plus a readability measure.
// For each frame: mean luma + detail (stddev) inside the beast's projected box, luma of the surrounding frame, and the
// contrast between them. A frame is "lost" if the box is blown out (>0.92), crushed (<0.03) or has no detail (<0.02).
//   node tests/beast-readable.mjs [--url http://127.0.0.1:4220/] [--shots dir]
import { launch } from './cdp.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:4220/'), shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: 1280, height: 800 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(3000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(800);
const measure = async (name, i) => {
  const { data } = await b.send('Page.captureScreenshot', { format: 'png' });
  if (shots) writeFileSync(`${shots}/${name}-${String(i).padStart(2, '0')}.png`, Buffer.from(data, 'base64'));
  return b.eval(`(async () => {
    const D = window.__domain, st = D.stage, W = innerWidth, H = innerHeight;
    const img = new Image(); img.src = 'data:image/png;base64,${data}'; await img.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    const p = st.foePos.clone(); p.y += 2.1 * 0.9; p.project(st.camera);
    const cx = (p.x * 0.5 + 0.5) * W, cy = (-p.y * 0.5 + 0.5) * H, hw = W * 0.12, hh = H * 0.2;
    const px = (x0, y0, w, h) => { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); return x.getImageData(x0, y0, Math.max(1, Math.min(W - x0, w | 0)), Math.max(1, Math.min(H - y0, h | 0))).data; };
    const stat = (d) => { let s = 0, s2 = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255; s += l; s2 += l * l; } const m = s / n; return [m, Math.sqrt(Math.max(0, s2 / n - m * m))]; };
    const [m, sd] = stat(px(cx - hw, cy - hh, hw * 2, hh * 2));
    const [cm] = stat(px(cx - hw * 0.3, cy - hh * 0.1, hw * 0.6, hh * 0.9)); // the body core
    const [b1] = stat(px(cx - hw * 1.9, cy - hh * 0.1, hw * 0.6, hh * 0.9)), [b2] = stat(px(cx + hw * 1.3, cy - hh * 0.1, hw * 0.6, hh * 0.9)); // background either side
    const bm = (b1 + b2) / 2;
    return { luma: +m.toFixed(3), detail: +sd.toFixed(3), bg: +bm.toFixed(3), contrast: +Math.abs(cm - bm).toFixed(3), vis: D.stage.foe.group.visible, lost: m > 0.92 || m < 0.03 || sd < 0.02 };
  })()`);
};
const TECH = process.argv.includes('--rest') ? { rest: 'none' } : process.argv.includes('--hold') ? { guardHold: 'guard', sealCharge: 'none', fireCharge: 'none' } : process.argv.includes('--extra') ? { poiseBreak: 'slash', phase2: 'red', blackStar: 'blue' } : { fireball: 'red', fireballCharged: 'red', singularity: 'blue', sever: 'slash', domain: 'domain', counter: 'guard', poiseBreak: 'slash', phase2: 'red', blackStar: 'blue' };
const report = {};
for (const [name, key] of Object.entries(TECH)) {
  await b.eval(`(() => { const D = window.__domain; D.begin({ from: 'beast', sealed: true }); window.__ev = []; const g = D.game, e0 = g.emit.bind(g); g.emit = (t, p) => { window.__ev.push(t); return e0(t, p); }; })()`);
  if (process.argv.includes('--norig')) await b.eval(`(() => { const st = window.__domain.stage; st.bossLook = () => { st.bossRim.intensity = 0; st.bossHalo.visible = false; }; })()`);
  // wait out the intro
  await b.eval(`new Promise((r) => { const t = setInterval(() => { const g = window.__domain.game; if (g.status === 'fight' && g.stageTime > ((g.introUntil || 0) - g.stageAt) + 0.8) { clearInterval(t); r(1); } }, 100); })`);
  if (key === 'guard') await b.eval(`new Promise((r) => { const t = setInterval(() => { const g = window.__domain.game; if (g.telegraph && g.telegraph.end - g.t < 0.25) { clearInterval(t); r(1); } }, 16); })`);
  if (key === 'domain') await b.eval(`(() => { const g = window.__domain.game; g.streak = 99; g.streakUntil = g.t + 99; g.cd.domain = 0; g.energy = 100; })()`);
  if (name === 'poiseBreak') await b.eval(`window.__domain.game.foe.poise = 1`);
  if (name === 'phase2') await b.eval(`(() => { const f = window.__domain.game.foe; f.hp = f.max * 0.655; })()`);
  if (name === 'blackStar') { await b.eval(`window.__domain.act('slash')`); await sleep(250); }
  if (name === 'sealCharge' || name === 'fireCharge') await b.eval(`(() => { const st = window.__domain.stage; st.setCharge = () => {}; st.chargeLevel = 1; st.chargeKey = '${name === 'sealCharge' ? 'domain' : 'red'}'; })()`);
  const frames = [await measure(name, 0)];
  if (key !== 'none') await b.eval(`window.__domain.act(${JSON.stringify(key)}, 'key', ${name === 'fireballCharged' ? '{ charge: 1 }' : '{}'})`);
  for (let i = 1; i <= (key === 'domain' ? 40 : 14); i++) { await sleep(key === 'domain' ? 150 : 60); frames.push(await measure(name, i)); }
  report[name] = { lost: frames.filter((f) => f.lost).length, minDetail: Math.min(...frames.map((f) => f.detail)), maxLuma: Math.max(...frames.map((f) => f.luma)), minContrast: Math.min(...frames.map((f) => f.contrast)), frames: frames.map((f) => `${f.luma}/${f.detail}/${f.contrast}${f.lost ? '!' : ''}`).join(' ') };
}
console.log(JSON.stringify(report, null, 1));
await b.close();
process.exit(Object.values(report).some((r) => r.lost) ? 1 : 0);
