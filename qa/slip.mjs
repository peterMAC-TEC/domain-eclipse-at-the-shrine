// foot slip analysis from rec json: planted = foot y within 0.025 of its min and rising slowly; report planted-frame speeds relative to ground
import { readFileSync } from 'node:fs';
const f = process.argv[2]; const t0 = +(process.argv[3] ?? 0), t1 = +(process.argv[4] ?? 99);
const rec = JSON.parse(readFileSync(f, 'utf8')).filter((r) => r.t >= t0 && r.t <= t1);
for (const n of ['L', 'R']) {
  const ys = rec.map((r) => r.y[n]); const mn = Math.min(...ys);
  const sp = []; let pf = 0;
  for (let i = 1; i < rec.length; i++) {
    if (ys[i] < mn + 0.03 && ys[i - 1] < mn + 0.03) { const d = Math.hypot(rec[i].xz[n][0] - rec[i - 1].xz[n][0], rec[i].xz[n][1] - rec[i - 1].xz[n][1]) * 60; sp.push(d); pf++; }
  }
  sp.sort((a, b) => a - b);
  const q = (p) => (sp[Math.floor(sp.length * p)] ?? 0).toFixed(2);
  console.log(n, 'minY', mn.toFixed(3), 'plantedFrames', pf, 'of', rec.length, 'worldSpeed m/s p50', q(0.5), 'p75', q(0.75), 'p90', q(0.9), 'max', (sp[sp.length - 1] ?? 0).toFixed(2));
}
let mj = 0, at = 0; for (let i = 1; i < rec.length; i++) { const d = Math.hypot(rec[i].hips[0] - rec[i - 1].hips[0], rec[i].hips[2] - rec[i - 1].hips[2]); /*hips moves w/ walker*/ }
