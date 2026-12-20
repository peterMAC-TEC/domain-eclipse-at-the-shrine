// Gesture system v1.0 recognition tests with synthetic MediaPipe-style landmarks.
// Run: node tests/gestures.mjs
// These prove the logic (either hand, mirroring, duplicate guard, neutral reset, charge, diamond). Real-webcam
// thresholds still need testing with different players and lighting, as the spec says.
import { classify, toTechnique, diamond, crossedFingers, HandTracker } from '../src/input/hands.js';

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };

// ---------------------------------------------------------------- synthetic hand builder
// Right hand, palm toward the camera, x right, y up, wrist at the origin, hand length ~2 units.
const BASES = { 5: [-0.36, 1.0], 9: [-0.12, 1.02], 13: [0.12, 1.0], 17: [0.34, 0.9] };
function finger(base, up) {
  const [x, y] = base;
  return up
    ? [[x, y, 0], [x, y + 0.45, 0], [x, y + 0.75, 0], [x, y + 1.0, 0]]
    : [[x, y, 0], [x, y + 0.4, -0.05], [x, y + 0.2, -0.25], [x, y + 0.02, -0.2]];
}
const THUMB_OUT = [[-0.3, 0.2, 0], [-0.55, 0.4, 0], [-0.8, 0.55, 0], [-1.05, 0.7, 0]];
const THUMB_IN = [[-0.3, 0.2, 0], [-0.4, 0.45, -0.05], [-0.2, 0.6, -0.1], [0.0, 0.65, -0.1]];
const POSES = {
  fist: { up: [0, 0, 0, 0], thumb: THUMB_IN },
  palm: { up: [1, 1, 1, 1], thumb: THUMB_OUT },
  v: { up: [1, 1, 0, 0], thumb: THUMB_IN, spread: 0.25 },
  l: { up: [1, 0, 0, 0], thumb: THUMB_OUT },
  none: { up: [1, 0, 0, 1], thumb: THUMB_IN }, // rock-on: not a DOMAIN sign
  circle: { up: [0, 1, 1, 1], thumb: [[-0.3, 0.2, 0], [-0.55, 0.5, 0], [-0.75, 0.85, 0], [-0.78, 1.22, 0]], index: [[-0.36, 1.0, 0], [-0.42, 1.4, 0], [-0.6, 1.55, 0], [-0.75, 1.3, 0]] },
  okSign: { up: [0, 1, 1, 1], thumb: [[-0.3, 0.2, 0], [-0.5, 0.5, 0], [-0.62, 0.8, 0], [-0.66, 0.97, 0]], index: [[-0.36, 1.0, 0], [-0.5, 1.22, 0], [-0.62, 1.16, 0], [-0.66, 1.02, 0]] }, // natural OK hand, small ring
  tightO: { up: [0, 0, 0, 0], thumb: [[-0.3, 0.2, 0], [-0.55, 0.5, 0], [-0.72, 0.85, 0], [-0.74, 1.18, 0]], index: [[-0.36, 1.0, 0], [-0.44, 1.38, 0], [-0.62, 1.5, 0], [-0.74, 1.26, 0]] }, // O with the other fingers folded
  pinchFist: { up: [0, 0, 0, 0], thumb: [[-0.3, 0.2, 0], [-0.4, 0.45, -0.05], [-0.38, 0.75, -0.1], [-0.36, 0.98, -0.15]] }, // thumb on a curled index: still a fist
};
/** opts: mirror (left hand), rot (radians CCW), at [x,y] offset, k scale */
function hand(pose, { mirror = false, rot = 0, at = [0, 0], k = 1 } = {}) {
  const p = POSES[pose];
  const pts = [[0, 0, 0], ...p.thumb];
  [5, 9, 13, 17].forEach((b, i) => {
    let base = BASES[b];
    if (p.spread && i < 2) base = [base[0] + (i === 0 ? -p.spread / 2 : p.spread / 2), base[1]];
    const f = i === 0 && p.index ? p.index.map((q) => [...q]) : finger(base, p.up[i]);
    if (p.spread && i < 2 && p.up[i]) f.forEach((q, j) => { q[0] += (i === 0 ? -1 : 1) * j * 0.08; });
    pts.push(...f);
  });
  const c = Math.cos(rot), s = Math.sin(rot);
  return pts.map(([x, y, z]) => {
    const mx = mirror ? -x : x;
    return { x: (mx * c - y * s) * k + at[0], y: (mx * s + y * c) * k + at[1], z: z * k };
  });
}
// to image space (0..1), y down
const toImage = (pts, cx = 0.5, cy = 0.6, k = 0.09) => pts.map((p) => ({ x: cx + p.x * k, y: cy - p.y * k, z: p.z * k }));
const hd = (name) => [{ categoryName: name, score: 0.95 }];

// ---------------------------------------------------------------- 1. single-hand classification, either hand
for (const pose of ['fist', 'palm', 'v', 'l']) {
  ok(classify(hand(pose)) === pose, `right ${pose}`);
  ok(classify(hand(pose, { mirror: true })) === pose, `left (mirrored) ${pose}`);
  ok(classify(hand(pose, { rot: 0.4, k: 0.7 })) === pose, `tilted + smaller ${pose}`);
}
ok(classify(hand('none')) === '', 'an unrelated pose is not a sign');
for (const o of [{}, { mirror: true }, { rot: 0.4, k: 0.7 }, { rot: -0.5 }]) ok(classify(hand('circle', o)) === 'circle', `circle ${JSON.stringify(o)}`);
ok(toTechnique('circle') === 'domain', 'circle -> Forbidden Seal');
for (const o of [{}, { mirror: true }, { rot: 0.5, k: 0.6 }]) ok(classify(hand('okSign', o)) === 'circle', `natural OK hand is a circle ${JSON.stringify(o)}: ${classify(hand('okSign', o))}`);
for (const o of [{}, { mirror: true }]) ok(classify(hand('tightO', o)) === 'circle', `O with folded fingers is a circle ${JSON.stringify(o)}: ${classify(hand('tightO', o))}`);
ok(classify(hand('fist', { rot: 0.3 })) === 'fist' && classify(hand('pinchFist', { mirror: true })) === 'fist', 'fists stay fists after loosening the circle');
{ // crossed fingers (finisher): index and middle up and crossed; depth no longer has to match
  const c = hand('v');
  c[7] = { x: -0.05, y: 1.75, z: 0 }; c[8] = { x: 0.02, y: 1.95, z: -0.6 }; // index tip leans over past the middle finger, far in depth
  c[11] = { x: -0.2, y: 1.7, z: 0 }; c[12] = { x: -0.3, y: 1.92, z: 0.3 };
  ok(crossedFingers(c), 'crossed index and middle are recognised even with different depths');
  ok(!crossedFingers(hand('v')) && !crossedFingers(hand('palm')), 'a V or a palm is not crossed fingers');
}
ok(classify(hand('pinchFist')) === 'fist', 'thumb resting on a curled index is a fist, not a circle: ' + classify(hand('pinchFist')));
ok(toTechnique(classify(hand('palm'))) === 'red' && toTechnique(classify(hand('l'))) === 'blue', 'palm -> Fireball, L -> Singularity');

// ---------------------------------------------------------------- 2. diamond seal geometry
const TH = Math.atan(0.53); // rotation that puts the L's index tip and thumb tip on one vertical line
function diamondPair(gap = 0.03) {
  const a = hand('l', { rot: TH });
  const shiftA = -a[8].x + gap;
  const R = a.map((p) => ({ ...p, x: p.x + shiftA }));
  const L = R.map((p) => ({ ...p, x: -p.x }));
  return [toImage(R), toImage(L)];
}
const [dA, dB] = diamondPair();
ok(diamond(dA, dB) === 'seal', 'diamond seal recognised');
{
  const far = diamondPair(0.9);
  ok(diamond(far[0], far[1]) === 'forming', 'hands converging = forming (single signs suppressed)');
  const apart = [toImage(hand('l'), 0.25), toImage(hand('l', { mirror: true }), 0.75)];
  ok(diamond(apart[0], apart[1]) === '', 'two separate L-signs are not a diamond');
}

// ---------------------------------------------------------------- 3. tracker frames
function tracker(opts = {}) {
  return new HandTracker({ video: {}, canvas: { getContext: () => ({}) }, ...opts });
}
/** run frames at 30 fps; frameFn(t) -> { landmarks, handedness } ; returns fired events */
function run(tr, from, to, frameFn) {
  const out = [];
  for (let t = from; t < to; t += 33) {
    const f = frameFn(t);
    const res = { landmarks: f.map((h) => h.lm), worldLandmarks: f.map((h) => h.world || null).filter(Boolean).length === f.length ? f.map((h) => h.world) : [], handedness: f.map((h) => hd(h.mp)) };
    const info = HandTracker.interpret(tr, res, 1, t);
    if (info.fired) out.push({ t, ...info });
    tr._last = info;
  }
  return out;
}
// MediaPipe label 'Left' on an unmirrored webcam frame = the player's RIGHT hand
const R = (pose, extra = {}) => ({ lm: toImage(hand(pose, extra), 0.35), world: hand(pose, extra), mp: 'Left' });
const L = (pose, extra = {}) => ({ lm: toImage(hand(pose, { mirror: true, ...extra }), 0.65), world: hand(pose, { mirror: true, ...extra }), mp: 'Right' });

{ // handedness is reported from the player's point of view
  const tr = tracker();
  run(tr, 0, 300, () => [R('fist')]);
  ok(tr._last.perHand[0].hand === 'right', 'MediaPipe "Left" on a raw webcam frame = player\'s right hand');
}
{ // held sign fires once; a second identical hand does not duplicate; neutral reset re-arms
  const tr = tracker();
  let ev = run(tr, 0, 1000, () => [R('fist')]);
  ok(ev.length === 1 && ev[0].fired === 'guard' && ev[0].hand === 'right', `right fist -> one Shield (${ev.length})`);
  ev = run(tr, 1000, 1600, () => [R('fist'), L('fist')]);
  ok(ev.length === 0, 'second fist while the first is still up: no duplicate Shield');
  ev = run(tr, 1600, 1720, () => [R('none'), L('none')]);
  ev = run(tr, 1720, 2200, () => [L('fist')]);
  ok(ev.length === 0, 'too short a neutral gap (120 ms): still disarmed');
  ev = run(tr, 2200, 2500, () => [L('none')]);
  ev = run(tr, 2500, 3000, () => [L('fist')]);
  ok(ev.length === 1 && ev[0].hand === 'left', 'after a neutral reset the left fist fires Shield');
}
{ // combos: switch hands freely between different signs, no reset needed
  const tr = tracker();
  const ev = [...run(tr, 0, 400, () => [R('fist')]), ...run(tr, 400, 800, () => [L('v')])];
  ok(ev.map((e) => e.fired).join(',') === 'guard,slash', `right fist -> left V = Shield then Sever (${ev.map((e) => e.fired)})`);
}
{ // Fireball: holding charges, thrust launches
  const tr = tracker();
  let ev = run(tr, 0, 500, () => [R('palm')]);
  ok(ev.length === 0 && tr._last.charging > 0.2, `palm held: charging ${tr._last.charging.toFixed(2)}, not fired yet`);
  ev = run(tr, 500, 700, (t) => [{ ...R('palm', { k: 1 + (t - 500) / 400 }), lm: toImage(hand('palm', { k: 1 + (t - 500) / 400 }), 0.35) }]);
  ok(ev.length === 1 && ev[0].fired === 'red' && ev[0].charge > 0.3 && ev[0].charge < 0.8, `thrust launches Fireball (charge ${ev[0]?.charge?.toFixed(2)})`);
  ev = run(tr, 700, 1500, () => [R('palm', { k: 1.5 })]);
  ok(ev.length === 0, 'palm still up after launch: no repeat (neutral reset required)');
}
{ // Fireball released by dropping the palm, and auto-launch at the hold limit
  const tr = tracker();
  let ev = [...run(tr, 0, 800, () => [L('palm')]), ...run(tr, 800, 1000, () => [L('none')])];
  ok(ev.length === 1 && ev[0].fired === 'red' && ev[0].hand === 'left' && ev[0].charge > 0.5, `release launches a left-hand Fireball (charge ${ev[0]?.charge?.toFixed(2)})`);
  const t2 = tracker();
  ev = run(t2, 0, 2400, () => [R('palm')]);
  ok(ev.length === 1 && ev[0].charge === 1, 'held past the limit: auto-launch at full charge');
}
{ // Diamond Seal: fires Forbidden Seal only when ready; never leaks single-hand Singularity
  const pair = (gap) => { const [a, b] = diamondPair(gap); return [{ lm: a, mp: 'Left' }, { lm: b, mp: 'Right' }]; };
  const tr = tracker({ domainReady: () => true });
  let ev = [...run(tr, 0, 400, (t) => pair(0.9 - Math.min(0.87, t / 400))), ...run(tr, 400, 1200, () => pair(0.03))];
  ok(ev.length === 1 && ev[0].fired === 'domain', `diamond -> Forbidden Seal only (${ev.map((e) => e.fired)})`);
  const locked = tracker({ domainReady: () => false });
  ev = run(locked, 0, 1200, () => pair(0.03));
  ok(ev.length === 0 && locked._last.note === 'seal-locked', 'diamond while the Seal is empty: nothing fires, player is told why');
}
{ // one-hand circle: Forbidden Seal only when the Seal is full, otherwise explain
  const tr = tracker({ domainReady: () => true });
  let ev = run(tr, 0, 900, () => [R('circle')]);
  ok(ev.length === 1 && ev[0].fired === 'domain', `one-hand circle -> Forbidden Seal (${ev.map((e) => e.fired)})`);
  const locked = tracker({ domainReady: () => false });
  ev = run(locked, 0, 900, () => [L('circle')]);
  ok(ev.length === 0 && locked._last.note === 'seal-locked', 'circle while the Seal is empty: nothing fires, player is told why');
}

{ // regression (QA review): closing the hand to launch a Fireball must not also cast Shield
  const tr = tracker();
  const ev = [...run(tr, 0, 800, () => [R('palm')]), ...run(tr, 800, 1600, () => [R('fist')])];
  ok(ev.map((e) => e.fired).join(',') === 'red', `palm then fist = Fireball only (${ev.map((e) => e.fired)})`);
}
{ // regression: one misread frame mid-charge is not a release
  const tr = tracker();
  const ev = run(tr, 0, 900, (t) => [R(t > 400 && t < 440 ? 'none' : 'palm')]);
  ok(ev.length === 0 && tr._last.charging > 0.4, `single dropped frame keeps charging (${ev.length} fired)`);
}
{ // regression: a handedness flip mid-charge does not launch
  const tr = tracker();
  const ev = run(tr, 0, 900, (t) => [{ ...R('palm'), mp: t > 400 ? 'Right' : 'Left' }]);
  ok(ev.length === 0, `label flip on the one tracked hand keeps the charge (${ev.length} fired)`);
}
{ // regression: palm into the circle goes to the Seal without firing a Fireball first
  const tr = tracker({ domainReady: () => true });
  const ev = [...run(tr, 0, 500, () => [R('palm')]), ...run(tr, 500, 1400, () => [R('circle')])];
  ok(ev.map((e) => e.fired).join(',') === 'domain', `palm -> circle = Seal only (${ev.map((e) => e.fired)})`);
}

{ // debug hook: per-frame finger curls and the chosen gesture for a tuning overlay
  globalThis.window = {};
  const tr = tracker();
  run(tr, 0, 300, () => [R('fist')]);
  const d = globalThis.window.__gesture;
  ok(d && d.gesture === 'fist' && d.curl[0].length === 4 && d.curl[0].every((c) => c > 0.6), `window.__gesture exposes curls ${JSON.stringify(d?.curl)} and gesture ${d?.gesture}`);
  delete globalThis.window;
}
{ // low handedness confidence (dim room) no longer drops the sign
  const tr = tracker();
  const ev = run(tr, 0, 600, () => [{ ...R('fist'), mp: 'Left' }].map((h) => ({ ...h })));
  const dim = tracker(); let got = [];
  for (let t = 0; t < 600; t += 33) { const h = R('fist'); const i = HandTracker.interpret(dim, { landmarks: [h.lm], worldLandmarks: [], handedness: [[{ categoryName: 'Left', score: 0.3 }]] }, 1, t); if (i.fired) got.push(i.fired); }
  ok(got.join() === 'guard', `fist with handedness 0.3 still raises the Shield (${got})`);
}
{ // input buffer: a Shield sign 0.2 s before its cooldown ends is not lost
  const { Game } = await import('../src/game/engine.js');
  const g = new Game(() => {}); g.bossIntro = 0; g.start({ from: 'rival' });
  for (let i = 0; i < 30 && g.status !== 'fight'; i++) g.step(0.5);
  g.energy = 100; g.cast('guard'); g.step(0.1);
  g.cd.guard = g.t + 0.2; g.guardUntil = 0;
  ok(g.cast('guard') === false, 'cooldown refuses the early Shield');
  for (let i = 0; i < 9; i++) g.step(1 / 30);
  ok(g.guarding, 'buffered Shield goes up the moment the cooldown ends');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
