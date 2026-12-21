// Camera-lock guard for EVERY boss intro: real game in headless Chrome. The entrance clock is stepped to fixed points (k = 0..1) and the
// real camera is measured against the real body of the foe. Fails (exit 1) if the foe is ever mostly out of frame, buried in the lens
// (the old "red blur" on the Beast), too far away to read, or the camera sits inside it.   Needs a dev server:
//   node tests/boss-intro-frame.mjs [--url http://127.0.0.1:5225/] [--shots dir] [--only beast]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:5225/'), shots = arg('shots', ''), only = arg('only', '');
if (shots) mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BOSSES = ['rival', 'beast', 'warden', 'final'];
const KS = [0.03, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.98];
let bad = 0;
for (const id of BOSSES) {
  if (only && only !== id) continue;
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const b = await launch({ url, width: w, height: h, touch: w < 500 });
    await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
    await sleep(2500);
    await b.eval(`window.__domain.begin({ from: ${JSON.stringify(id)} })`);
    const ok = await b.eval(`new Promise((r) => { const t = setInterval(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); const g = window.__domain.game; if (g.chapter?.id === ${JSON.stringify(id)} && g.status === 'fight' && g.t > 0.05 && !document.body.classList.contains('storytime')) { clearInterval(t); r(1); } }, 100); setTimeout(() => { clearInterval(t); r(0); }, 60000); })`);
    const fr = [];
    if (ok) for (const k of KS) {
      // park the entrance clock at k (two frames so the director and the cut blend settle), then measure
      const m = await b.eval(`new Promise((res) => {
        const D = window.__domain, g = D.game, st = D.stage, cam = st.camera;
        g.bossIntro = 100; const set = () => { g.introUntil = g.t + g.bossIntro * (1 - ${k}); };
        set(); let n = 0;
        const step = () => { set(); if (++n < 4 || ((st.cutBlend || st.handoff) && n < 80)) return requestAnimationFrame(step);
          cam.updateMatrixWorld(); const fb = st.foeBounds(), fp = st.foe.group.position, V = cam.position.clone();
          const pts = [0.02, 0.5, 0.97].map((q) => V.clone().set(fp.x, fp.y + fb.h * q, fp.z).project(cam));
          const inside = pts.filter((v) => v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1).length;
          const dist = cam.position.distanceTo(V.set(fp.x, fp.y + fb.h * 0.5, fp.z));
          res({ blocked: st.sightBlocked(), k: ${k}, inside, frac: Math.abs(pts[2].y - pts[0].y) / 2, dist, h: fb.h, fov: cam.fov, intro: g.status === 'fight' && g.introUntil > g.t, cut: !!st.cutBlend }); };
        requestAnimationFrame(step); })`);
      if (shots) await b.shot(`${shots}/${id}_${w}_k${k}.png`);
      fr.push(m);
    }
    await b.close();
    if (!fr.length) { console.log(`FAIL intro-camera ${id} ${w}x${h}: could not reach the boss entrance`); bad++; continue; }
    const pts = fr.filter((f) => f.intro);
    const early = pts.filter((f) => f.k <= 0.3), hh = fr[0].h;
    const why = [];
    if (pts.length < KS.length - 1) why.push(`entrance ended early (${pts.length}/${KS.length} samples inside it)`);
    if (early.some((f) => f.inside < 3)) why.push(`whole body not in frame in the establishing part (k=${early.filter((f) => f.inside < 3).map((f) => f.k)})`);
    const blk = pts.filter((f) => f.blocked); if (blk.length) why.push(`scenery blocks the foe (k=${blk.map((f) => f.k)}: ${JSON.stringify(blk[0].blocked)})`);
    if (pts.some((f) => f.inside < 2)) why.push('foe mostly out of frame');
    if (pts.some((f) => f.frac > 1.1)) why.push(`foe overfills the lens (${Math.max(...pts.map((f) => f.frac)).toFixed(2)})`);
    if (pts.some((f) => f.dist < hh * 0.9)) why.push(`camera too close (${Math.min(...pts.map((f) => f.dist)).toFixed(1)} < ${(hh * 0.9).toFixed(1)})`);
    if (pts.length && pts[pts.length - 1].frac < 0.35) why.push(`ends too small (${pts[pts.length - 1].frac.toFixed(2)})`);
    console.log(`${why.length ? 'FAIL' : 'PASS'} intro-camera ${id} ${w}x${h}: frac ${Math.min(...pts.map((f) => f.frac)).toFixed(2)}..${Math.max(...pts.map((f) => f.frac)).toFixed(2)}, dist ${Math.min(...pts.map((f) => f.dist)).toFixed(1)}..${Math.max(...pts.map((f) => f.dist)).toFixed(1)}${why.length ? ' :: ' + why.join('; ') : ''}`);
    if (why.length) bad++;
  }
}
process.exit(bad ? 1 : 0);
