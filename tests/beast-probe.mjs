// Dev-only CDP probe: fights the Fourfold Beast through the real game, sampling the beast's actor EVERY frame.
// Fails (exit 1) if the beast is ever hidden / non-finite / off-screen while the fight is live.
//   node tests/beast-probe.mjs [--url http://127.0.0.1:4220/] [--secs 90] [--shots dir]
import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:4220/'), secs = +arg('secs', 90), shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url, width: 1280, height: 800 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(3000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(800);
await b.eval(`(() => {
  const D = window.__domain, g = D.game, st = D.stage;
  const P = (window.__probe = { frames: 0, bad: [], log: [], events: {}, rounds: new Set() });
  const emit0 = g.emit.bind(g);
  g.emit = (t, p) => { P.events[t] = (P.events[t] || 0) + 1; if (t === 'phase') P.rounds.add(p); P.log.push({ t: +g.t.toFixed(2), ev: t, p: typeof p === 'object' ? (p?.key || p?.attack || '') : p }); return emit0(t, p); };
  D.begin({ from: 'beast' });
  const cam = st.camera, v = new (cam.position.constructor)(), box = null;
  const fr = new (window.__THREE_FRUSTUM || Object)();
  function sample() {
    requestAnimationFrame(sample);
    if (g.chapter?.id !== 'beast' || g.t < 0.3) return;
    const a = st.foe; if (!a) { P.bad.push({ t: g.t, why: 'no foe', st: g.status }); return; }
    P.frames++;
    const info = { t: +g.t.toFixed(2), st: g.status, hp: Math.round(g.foe?.hp || 0), ph: g.phase };
    const why = [];
    if (!a.group.visible && g.status !== 'down') why.push('group hidden');
    const p = a.group.position, s = a.group.scale;
    if (![p.x, p.y, p.z, s.x, s.y, s.z].every(Number.isFinite)) why.push('nonfinite transform');
    let nanMesh = 0, hidMesh = 0, op0 = 0, total = 0;
    a.group.traverse((o) => { if (o.isMesh) { total++; if (!o.visible) hidMesh++; const m = o.material; if (m && m.transparent && m.opacity < 0.02) op0++; const e = o.matrixWorld.elements; if (e.some((x) => !Number.isFinite(x))) nanMesh++; } });
    if (nanMesh) why.push('nan matrices ' + nanMesh);
    v.copy(p).project(cam);
    const onscreen = v.z < 1 && Math.abs(v.x) < 1.05 && v.y > -1.05 && v.y < 1.05;
    if (g.status === 'fight' && !onscreen) why.push('offscreen ' + v.x.toFixed(2) + ',' + v.y.toFixed(2) + ',' + v.z.toFixed(2));
    if (g.status === 'fight' && Math.abs(p.z - (st.foePos?.z ?? p.z)) > 4) why.push('drift z ' + p.z.toFixed(1));
    if (op0 > total * 0.5) why.push('mostly transparent ' + op0 + '/' + total);
    if (why.length) P.bad.push({ ...info, why: why.join('; '), hidMesh, total });
    if (P.frames % 30 === 0) P.log.push({ ...info, pos: [p.x, p.y, p.z].map((x) => +x.toFixed(1)), hidMesh, total, ndc: [v.x, v.y].map((x) => +x.toFixed(2)) });
  }
  sample();
  return 1;
})()`);
await sleep(1500);
// drive the fight with real key inputs
const KEY = { red: '1', blue: '2', guard: '3', slash: '4', domain: ' ' };
const t0 = Date.now(); let n = 0, shotN = 0;
while (Date.now() - t0 < secs * 1000) {
  const s = await b.eval(`(() => { const g = window.__domain.game; return { ch: g.chapter?.id, st: g.status, tg: g.telegraph?.key, hp: g.foe?.hp, seal: g.sealFull, dom: g.domainActive, fin: g.finisherReady, il: !document.getElementById('interlude').hidden }; })()`);
  if (s.ch !== 'beast' || s.st === 'won' || s.st === 'defeat') break;
  if (s.il) { await b.eval(`document.getElementById('interlude').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`); }
  if (process.argv.includes('--look')) await b.eval(`window.__domain.stage.look(0.5, 0.25)`); // hostile drag-look every tick
  let k;
  if (s.st === 'boon' || s.st === 'gate') break;
  if (s.st === 'fight') {
    if (s.tg) k = 'guard'; else k = (process.argv.includes('--domain') ? ['red', 'blue', 'slash', 'red', 'domain'] : ['red', 'blue', 'slash', 'red', 'blue'])[n++ % 5];
    await b.eval(`(() => { const k=${JSON.stringify(KEY[k])}; dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true})); setTimeout(()=>dispatchEvent(new KeyboardEvent('keyup',{key:k,bubbles:true})),70); })()`);
  } else if (s.st === 'execution') { await b.eval(`(() => { const w=window.__domain.game.exec?.wait; if (w) window.__domain.act(w.sign) })()`); }
  if (shots && n % 6 === 0 && shotN < 25) await b.shot(`${shots}/beast-${String(shotN++).padStart(2, '0')}.png`);
  await sleep(260);
}
const R = await b.eval(`(() => { const P = window.__probe; return { frames: P.frames, badCount: P.bad.length, bad: P.bad.slice(0, 15), rounds: [...P.rounds], events: P.events, tail: P.log.slice(-25), status: window.__domain.game.status, chapter: window.__domain.game.chapter?.id }; })()`);
console.log(JSON.stringify({ ...R, consoleErrors: b.logs.slice(0, 10) }, null, 1));
await b.close();
process.exit(R.badCount ? 1 : 0);
