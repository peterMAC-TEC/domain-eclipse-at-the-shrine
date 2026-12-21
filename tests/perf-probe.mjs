// Dev-only: per-boss-fight frame-time probe (rAF deltas p50/p95/p99, hitches >33ms, JS update vs render CPU time, renderer.info,
// camera/joint velocity spikes). Plays the campaign with the QA bot from --from.
//   node tests/perf-probe.mjs --url http://127.0.0.1:4173/ --w 1280 --h 800 --throttle 1 --from rival --out qa/perf-before.json
import { launch } from './cdp.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:4173/'), w = +arg('w', 1280), h = +arg('h', 800), thr = +arg('throttle', 1), from = arg('from', 'rival'), out = arg('out', ''), quality = arg('quality', 'medium');
const touch = w < 700;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'about:blank', width: w, height: h, touch });
await b.send('Page.navigate', { url: url + '?qa' }); await sleep(800);
await b.eval(`(() => { const k = Object.keys(localStorage).find((x) => /settings/.test(x)) || 'domain2-settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.quality = '${quality}'; s.v = 2; localStorage.setItem(k, JSON.stringify(s)); })()`);
await b.send('Page.reload'); await sleep(4500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
if (thr > 1) await b.send('Emulation.setCPUThrottlingRate', { rate: thr });
await sleep(+arg('settle', 0)); await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1200);
const probe = `(() => {
  const D = window.__domain, g = D.game, st = D.stage, P = (window.__perf = { fights: {}, cur: null, jsU: 0, jsR: 0 });
  const wrap = (o, k, f) => { const orig = o[k].bind(o); o[k] = (...a) => { const t = performance.now(); const r = orig(...a); P[f] += performance.now() - t; return r; }; };
  wrap(st, 'update', 'jsU'); wrap(st.post, 'render', 'jsR');
  P.sub = {}; P.recent = [];
  const emit0 = g.emit.bind(g); g.emit = (t, p) => { P.recent.push([performance.now(), t + (p && p.key ? ':' + p.key : '')]); if (P.recent.length > 40) P.recent.shift(); return emit0(t, p); };
  const info = st.renderer.info; const prev = { pos: null, look: null, fov: 0 };
  let lt = performance.now();
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = now - lt; lt = now;
    const boss = g.status === 'fight' && g.chapter?.kind === 'boss' ? g.chapter.id : null;
    const id = boss;
    if (id) {
      const F = (P.fights[id] ||= { dt: [], u: [], r: [], calls: 0, tris: 0, progs: 0, camV: [], fovV: [] });
      F.dt.push(dt); F.u.push(P.jsU); F.r.push(P.jsR);
      for (const [k, v] of Object.entries(P.sub)) { F.sub ||= {}; (F.sub[k] ||= []).push(v); } P.sub = {};
      if (dt > 45) (F.hl ||= []).push({ dt: +dt.toFixed(0), u: +P.jsU.toFixed(1), r: +P.jsR.toFixed(1), ev: P.recent.filter((e) => now - e[0] < 250).map((e) => e[1]).join(',') });
      F.calls = Math.max(F.calls, info.render.calls); F.tris = Math.max(F.tris, info.render.triangles); F.progs = info.programs?.length || 0;
      const c = st.camera.position, q = st.camera.quaternion; const cur = [c.x, c.y, c.z];
      if (prev.pos && dt < 100) { const v = Math.hypot(cur[0] - prev.pos[0], cur[1] - prev.pos[1], cur[2] - prev.pos[2]) / (dt / 1000); F.camV.push(v); }
      prev.pos = cur;
    } else prev.pos = null;
    { const n = info.programs?.length || 0; if (n > (P.np || 0)) { (P.newProgs ||= []).push({ n, st: g.status, ch: g.chapter?.id, names: info.programs.slice(P.np || 0).map((x) => x.name + ':' + x.cacheKey.length), ev: P.recent.slice(-3).map((e) => e[1]).join(',') }); P.np = n; } }
    P.jsU = 0; P.jsR = 0;
  })(performance.now());
})(); 1`;
await b.eval(probe);
const runner = readFileSync(new URL('./qa-campaign.js', import.meta.url), 'utf8').replace(/^export /m, '');
await b.eval(`${runner}\n; qa(${JSON.stringify({ mode: touch ? 'touch' : 'key', ending: 'bell', dieOnce: '', from })}); 1`);
console.error('started'); const t0 = Date.now();
while (Date.now() - t0 < 14 * 60 * 1000) { await sleep(2000); console.error('poll', await b.eval('window.__domain.game.status + \" \" + (window.__domain.game.chapter && window.__domain.game.chapter.id)'));  if (await b.eval(`!!window.__qa?.done || Object.keys(window.__perf.fights).includes('${arg('stop','')}')`)) break; }
const data = await b.eval(`(() => { const o = {}; for (const [k, F] of Object.entries(window.__perf.fights)) {
  const s = (a) => a.slice().sort((x, y) => x - y), q = (a, p) => { const z = s(a); return +(z[Math.min(z.length - 1, Math.floor(z.length * p))] || 0).toFixed(1); };
  const mean = (a) => +(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(2);
  o[k] = { frames: F.dt.length, fpsAvg: +(1000 / mean(F.dt)).toFixed(1), p50: q(F.dt, .5), p95: q(F.dt, .95), p99: q(F.dt, .99), max: q(F.dt, 1), hitch33: F.dt.filter((x) => x > 33.4).length, hitch50: F.dt.filter((x) => x > 50).length,
    updMs: mean(F.u), renMs: mean(F.r), updP99: q(F.u, .99), renP99: q(F.r, .99), calls: F.calls, sub: Object.fromEntries(Object.entries(F.sub || {}).map(([k, a]) => [k, [mean(a), q(a, .99)]])), hl: (F.hl || []).slice(0, 25), tris: F.tris, progs: F.progs, camVp99: q(F.camV, .99), camVmax: q(F.camV, 1), camVp50: q(F.camV, .5) }; }
  return { newProgs: window.__perf.newProgs, quality: window.__domain.stage.quality, result: window.__qa.result, fights: o }; })()`);
console.log(JSON.stringify({ w, h, thr, ...data, errs: b.logs.filter((l) => /EXCEPTION/.test(l)).slice(0, 5) }, null, 1));
if (out) writeFileSync(out, JSON.stringify({ w, h, thr, ...data }, null, 1));
await b.close();
process.exit(0);
