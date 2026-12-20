// Recognition-rate benchmark for hand signs under realistic conditions, using synthetic landmark frames
// (landmark jitter from poor lighting, loose fists, mirrored hands, slow and fast thrusts, low handedness confidence).
// Run: node tests/gestures-noise.mjs            (prints the table; asserts minimum rates)
//      HANDS=../src/input/hands.before.mjs BASELINE=1 node tests/gestures-noise.mjs   (benchmark another build: `git show 77904e4:src/input/hands.js` is the pre-fix recogniser)
// SYNTHETIC ONLY: this proves the logic against modelled noise. It is not a webcam test.
import { makeRng, build, toImage, jitter, vary, SIGNS } from './lib/synth.mjs';
const mod = await import(process.env.HANDS || '../src/input/hands.js');
const { HandTracker } = mod;
const hd = (name, score) => [{ categoryName: name, score }];

function trial(rnd, { sign, mirror = false, sigma = 0, conf = 0.95, spec = SIGNS[sign], sd = 0.06, ms = 700, thrust = null, tilt = 0 }) {
  const tr = new HandTracker({ video: {}, canvas: { getContext: () => ({}) } });
  const fired = [];
  const base = { ...spec, ext: vary(spec.ext, sd, rnd) };
  const rot = tilt * (rnd() * 2 - 1);
  for (let t = 0; t < ms; t += 33) {
    let k = 1;
    if (thrust) { const u = Math.max(0, Math.min(1, (t - thrust.at) / thrust.dur)); k = 1 + (thrust.grow - 1) * u; }
    const pts = jitter(build(base, { mirror, k, rot }), sigma, rnd);
    const res = { landmarks: [toImage(pts, mirror ? 0.65 : 0.35)], worldLandmarks: [], handedness: [hd(mirror ? 'Right' : 'Left', conf)] };
    const info = HandTracker.interpret(tr, res, 1, t);
    if (info.fired) fired.push({ t, f: info.fired });
  }
  return fired;
}
const N = 150;
function rate(label, expected, opts, win = [0, 1e9]) {
  const rnd = makeRng(7);
  let ok = 0, wrong = 0;
  for (let i = 0; i < N; i++) {
    const f = trial(rnd, opts);
    const first = f[0];
    if (first && first.f === expected && first.t >= win[0] && first.t <= win[1] && f.length === 1) ok++;
    else if (first && first.f !== expected) wrong++;
  }
  return { label, rate: ok / N, wrong: wrong / N };
}
const rows = [];
const add = (r) => rows.push(r);
for (const [name, sigma] of [['clean', 0.02], ['lighting jitter', 0.06], ['heavy jitter', 0.1]]) {
  for (const m of [false, true]) {
    const h = m ? 'left ' : 'right';
    add(rate(`fist (tight)   ${h} ${name}`, 'guard', { sign: 'fist', mirror: m, sigma, tilt: 0.3 }));
    add(rate(`fist (loose)   ${h} ${name}`, 'guard', { sign: 'looseFist', mirror: m, sigma, tilt: 0.3 }));
    add(rate(`fist (near)    ${h} ${name}`, 'guard', { sign: 'nearFist', mirror: m, sigma, tilt: 0.3 }));
    add(rate(`V sign         ${h} ${name}`, 'slash', { sign: 'v', mirror: m, sigma, tilt: 0.3 }));
    add(rate(`L sign         ${h} ${name}`, 'blue', { sign: 'l', mirror: m, sigma, tilt: 0.3 }));
  }
}
add(rate('fist, low-light handedness 0.4', 'guard', { sign: 'fist', sigma: 0.06, conf: 0.4 }));
add(rate('loose fist, low-light handedness 0.4', 'guard', { sign: 'looseFist', sigma: 0.06, conf: 0.4 }));
// Fireball: hold the palm 350 ms, then thrust. fast = x1.5 in 150 ms, slow = x1.35 over 600 ms. Launch must land within 1000 ms of the thrust start.
for (const [name, sigma] of [['clean', 0.02], ['lighting jitter', 0.06]]) for (const m of [false, true]) {
  const h = m ? 'left ' : 'right';
  add(rate(`fireball fast thrust ${h} ${name}`, 'red', { sign: 'palm', mirror: m, sigma, ms: 1700, thrust: { at: 350, dur: 150, grow: 1.5 } }, [350, 1100]));
  add(rate(`fireball slow thrust ${h} ${name}`, 'red', { sign: 'palm', mirror: m, sigma, ms: 1700, thrust: { at: 350, dur: 600, grow: 1.35 } }, [350, 1300]));
  add(rate(`fireball lazy palm thrust ${h} ${name}`, 'red', { sign: 'lazyPalm', mirror: m, sigma, ms: 1700, thrust: { at: 350, dur: 250, grow: 1.4 } }, [350, 1200]));
}
// false launch: a steady palm held 900 ms with only jitter must not launch (that is the old failure the thrust threshold prevents)
{
  const rnd = makeRng(11); let early = 0;
  for (let i = 0; i < N; i++) { const f = trial(rnd, { sign: 'palm', sigma: 0.06, ms: 900 }); if (f.length) early++; }
  rows.push({ label: 'steady palm, jitter, 900 ms: false launches', rate: 1 - early / N, wrong: early / N });
}
console.log('recognition rate (higher is better); wrong = a different sign fired first');
for (const r of rows) console.log(`${(r.rate * 100).toFixed(0).padStart(4)}%  wrong ${(r.wrong * 100).toFixed(0).padStart(3)}%  ${r.label}`);
const avg = (re) => { const s = rows.filter((r) => re.test(r.label)); return s.reduce((a, r) => a + r.rate, 0) / s.length; };
const sum = { fist: avg(/^fist/), 'V+L': avg(/^(V|L) /), fireball: avg(/^fireball/), 'no false launch': avg(/false launches/) };
console.log('SUMMARY', JSON.stringify(Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v * 100).toFixed(1)]))));
if (!process.env.BASELINE) {
  const bad = sum.fist < 0.9 || sum['V+L'] < 0.9 || sum.fireball < 0.85 || sum['no false launch'] < 0.97;
  if (bad) { console.log('FAIL: recognition rates below target'); process.exit(1); }
}
