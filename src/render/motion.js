// Procedural character animation for the 17-bone samurai skeleton (Ren, Kagero).
//
// The shipped GLBs only carry Idle/Walk/Run, and every bone has an identity rest rotation, so the whole skeleton
// can be driven analytically: a pose is a small dictionary (pelvis, spine chain, hand/foot targets, blade direction)
// and `Skel.apply` turns it into bone rotations with two-bone IK for both arms and both legs. On top of that sit
//   * a gait generator whose planted feet move at exactly the ground speed (no foot skating),
//   * keyframed "moves" (anticipation -> strike -> follow-through -> recovery) with per-segment easing,
//   * a procedural layer: breathing, weight shift, head look-at, velocity lean and spring-damped secondary motion.
// Everything is deterministic given (dt, inputs), so tests and the rig lab can step it frame by frame.
import * as THREE from 'three';

const { Vector3: V3, Quaternion: Q, Euler } = THREE;

// ------------------------------------------------------------------ easing
export const ease = {
  lin: (t) => t,
  io: (t) => t * t * (3 - 2 * t),
  io5: (t) => t * t * t * (t * (6 * t - 15) + 10),
  in: (t) => t * t * t,       // slow gather: anticipation
  in2: (t) => t * t,
  out: (t) => 1 - (1 - t) ** 3,
  out5: (t) => 1 - (1 - t) ** 5,   // snap: the strike itself
  expo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  back: (t) => { const c = 1.9; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }, // overshoot, settle
  hold: (t) => (t < 1 ? 0 : 1),
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ springs
/** Semi-implicit damped spring on a scalar. */
export class Spring {
  constructor(k = 90, c = 11, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; }
  step(target, dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (this.k * (target - this.x) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
export class Spring3 {
  constructor(k, c) { this.a = [new Spring(k, c), new Spring(k, c), new Spring(k, c)]; }
  step(t, dt) { return [this.a[0].step(t[0], dt), this.a[1].step(t[1], dt), this.a[2].step(t[2], dt)]; }
}

// ------------------------------------------------------------------ poses
export const NEUTRAL = Object.freeze({
  hip: [0, 0, 0], hipR: [0, 0, 0],
  sp: [0, 0, 0], ch: [0, 0, 0], nk: [0, 0, 0], hd: [0, 0, 0],
  hL: [0.26, -0.37, 0.03], hR: [-0.26, -0.37, 0.03],
  eL: [0.7, -0.5, -0.6], eR: [-0.7, -0.5, -0.6],
  wL: [0, 0, 0], wR: [0, 0, 0],
  bd: [0, -0.35, 0.94], bw: 0, th: 0, roll: 0,
  fL: [0, 0, 0], fR: [0, 0, 0], fpL: [0, 0], fpR: [0, 0],
  kL: [0.25, 0, 1], kR: [-0.25, 0, 1],
});
const KEYS = Object.keys(NEUTRAL);

export function clonePose(p) {
  const o = {};
  for (const k of KEYS) o[k] = Array.isArray(p[k]) ? p[k].slice() : p[k];
  return o;
}
/** merge partial overrides onto a base pose (returns a new full pose) */
export function P(over = {}, base = NEUTRAL) {
  const o = clonePose(base);
  for (const k in over) o[k] = Array.isArray(over[k]) ? over[k].slice() : over[k];
  return o;
}
export function lerpPose(a, b, k, out = {}) {
  for (const key of KEYS) {
    const x = a[key], y = b[key];
    if (Array.isArray(x)) { const r = out[key] || (out[key] = new Array(x.length)); for (let i = 0; i < x.length; i++) r[i] = x[i] + (y[i] - x[i]) * k; }
    else out[key] = x + (y - x) * k;
  }
  return out;
}
/** evaluate partial keyframes ([{t, ease, ...overrides}]) over a base pose at time t */
export function sampleKeys(keys, t, base, out = {}) {
  const n = keys.length;
  if (t <= keys[0].t) return lerpPose(P(keys[0].pose, base), P(keys[0].pose, base), 0, out);
  if (t >= keys[n - 1].t) return lerpPose(P(keys[n - 1].pose, base), P(keys[n - 1].pose, base), 0, out);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = (t - a.t) / Math.max(1e-5, b.t - a.t);
  const e = (ease[b.ease] || ease.io)(clamp01(u));
  return lerpPose(P(a.pose, base), P(b.pose, base), e, out);
}

// ------------------------------------------------------------------ skeleton + IK
const BONES = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R'];
const eul = (a, order = 'YXZ') => new Q().setFromEuler(new Euler(a[0], a[1], a[2], order));

export class Skel {
  constructor(root) {
    this.b = {};
    this.rp = {};
    for (const n of BONES) {
      const o = root.getObjectByName(n);
      if (!o) { this.ok = false; return; }
      this.b[n] = o;
      this.rp[n] = o.position.clone();
    }
    this.ok = true;
    const rp = this.rp;
    this.upLen = rp.LowerArm_L.length(); this.foLen = rp.Hand_L.length();
    this.thLen = rp.LowerLeg_L.length(); this.shLen = rp.Foot_L.length();
    this.ankle = {
      L: rp.Hips.clone().add(rp.UpperLeg_L).add(rp.LowerLeg_L).add(rp.Foot_L),
      R: rp.Hips.clone().add(rp.UpperLeg_R).add(rp.LowerLeg_R).add(rp.Foot_R),
    };
    this.t = new Array(8).fill(0).map(() => new V3());
    this.qa = new Q(); this.qb = new Q(); this.qc = new Q(); this.qd = new Q();
    this.m = new THREE.Matrix4();
  }

  /** world-space joint positions from the last apply() (rig-local units): handed to attachments and checks */
  apply(p) {
    const { b, rp } = this;
    const qHip = eul(p.hipR);
    const pHip = rp.Hips.clone().add(new V3(...p.hip));
    b.Hips.position.copy(pHip);
    b.Hips.quaternion.copy(qHip);
    // spine chain: local eulers stack up
    const qSp = eul(p.sp), qCh = eul(p.ch), qNk = eul(p.nk), qHd = eul(p.hd);
    b.Spine.position.copy(rp.Spine); b.Spine.quaternion.copy(qSp);
    b.Chest.position.copy(rp.Chest); b.Chest.quaternion.copy(qCh);
    b.Neck.position.copy(rp.Neck); b.Neck.quaternion.copy(qNk);
    b.Head.position.copy(rp.Head); b.Head.quaternion.copy(qHd);
    const wSp = qHip.clone().multiply(qSp);
    const pSp = pHip.clone().add(rp.Spine.clone().applyQuaternion(qHip));
    const wCh = wSp.clone().multiply(qCh);
    const pCh = pSp.clone().add(rp.Chest.clone().applyQuaternion(wSp));
    this.chestPos = pCh; this.chestQ = wCh;
    // ---- arms (targets in chest space)
    const bd = new V3(...p.bd).normalize();
    const hRt = new V3(...p.hR);
    const hLt = new V3(...p.hL);
    if (p.th > 0) hLt.lerp(hRt.clone().addScaledVector(bd, -0.13).add(new V3(0.02, -0.01, 0)), p.th);
    const bdW = bd.clone().applyQuaternion(wCh);
    const qBR = this.lookQ(bdW, p.roll, wCh);
    for (const s of ['L', 'R']) {
      const sh = pCh.clone().add(rp[`UpperArm_${s}`].clone().applyQuaternion(wCh));
      const T = (s === 'L' ? hLt : hRt).clone().applyQuaternion(wCh).add(pCh);
      const pole = new V3(...(s === 'L' ? p.eL : p.eR)).applyQuaternion(wCh);
      const { qU, qF, E, hand } = this.twoBone(sh, T, pole, rp[`LowerArm_${s}`], rp[`Hand_${s}`], this.upLen, this.foLen);
      b[`UpperArm_${s}`].position.copy(rp[`UpperArm_${s}`]);
      b[`UpperArm_${s}`].quaternion.copy(wCh.clone().invert().multiply(qU));
      b[`LowerArm_${s}`].position.copy(rp[`LowerArm_${s}`]);
      b[`LowerArm_${s}`].quaternion.copy(qU.clone().invert().multiply(qF));
      // hand: wrist euler on top of the forearm, blended toward blade aim (right hand; left hand when two-handed)
      let qH = qF.clone().multiply(eul(s === 'L' ? p.wL : p.wR));
      const w = s === 'R' ? p.bw : Math.max(p.th * p.th * p.bw, 0); // squared: the off-hand's blend toward the blade aim is tiny while the grip is loose (no slerp branch flips)
      if (w > 0) qH = qH.slerp(qBR, w);
      b[`Hand_${s}`].position.copy(rp[`Hand_${s}`]);
      b[`Hand_${s}`].quaternion.copy(qF.clone().invert().multiply(qH));
      this[`hand${s}`] = hand; this[`elbow${s}`] = E;
    }
    // ---- legs (ankle targets in character space)
    for (const s of ['L', 'R']) {
      const hipJ = pHip.clone().add(rp[`UpperLeg_${s}`].clone().applyQuaternion(qHip));
      const off = new V3(...(s === 'L' ? p.fL : p.fR));
      const T = this.ankle[s].clone().add(off);
      const pole = new V3(...(s === 'L' ? p.kL : p.kR));
      const { qU, qF } = this.twoBone(hipJ, T, pole, rp[`LowerLeg_${s}`], rp[`Foot_${s}`], this.thLen, this.shLen, 1.15);
      b[`UpperLeg_${s}`].position.copy(rp[`UpperLeg_${s}`]);
      b[`UpperLeg_${s}`].quaternion.copy(qHip.clone().invert().multiply(qU));
      b[`LowerLeg_${s}`].position.copy(rp[`LowerLeg_${s}`]);
      b[`LowerLeg_${s}`].quaternion.copy(qU.clone().invert().multiply(qF));
      const fp = s === 'L' ? p.fpL : p.fpR;
      const qFoot = new Q().setFromEuler(new Euler(fp[0], fp[1], 0, 'YXZ'));
      b[`Foot_${s}`].position.copy(rp[`Foot_${s}`]);
      b[`Foot_${s}`].quaternion.copy(qF.clone().invert().multiply(qFoot));
    }
  }

  /** Two-bone IK: root S, target T, pole hint; returns world quats for upper+lower bones. */
  twoBone(S, T, pole, offMid, offEnd, a, bl, maxAng = 0) {
    const d = T.clone().sub(S);
    let dist = d.length();
    const u = d.divideScalar(Math.max(dist, 1e-5));
    dist = Math.min(dist, (a + bl) * 0.9995);
    dist = Math.max(dist, Math.abs(a - bl) + 0.01);
    const cosA = (a * a + dist * dist - bl * bl) / (2 * a * dist);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const perp = pole.clone().addScaledVector(u, -pole.dot(u));
    if (perp.lengthSq() < 1e-6) perp.set(0, 0, 1).addScaledVector(u, -u.z);
    perp.normalize();
    const E = S.clone().addScaledVector(u, a * cosA).addScaledVector(perp, a * sinA);
    const hand = S.clone().addScaledVector(u, dist);
    const qU = new Q().setFromUnitVectors(offMid.clone().normalize(), E.clone().sub(S).normalize());
    // skirt-aware limit: a thigh swung past ~65 degrees folds the hakama panels flat, so cap it and re-aim the shin
    if (maxAng > 0) {
      const rest = new V3(0, -1, 0);
      const cur = offMid.clone().normalize().applyQuaternion(qU);
      const ang = rest.angleTo(cur);
      if (ang > maxAng) { const k = maxAng / ang; const lim = new Q().setFromUnitVectors(rest, cur); const id = new Q(); qU.copy(new Q().slerpQuaternions(id, lim, k).multiply(new Q().setFromUnitVectors(offMid.clone().normalize(), rest))); E.copy(S).addScaledVector(offMid.clone().applyQuaternion(qU), 1); }
    }
    const qF = new Q().setFromUnitVectors(offEnd.clone().normalize(), hand.clone().sub(E).normalize());
    return { qU, qF, E, hand };
  }

  /** orientation whose +Z points along dirW (blade), roll about it, "up" from the chest frame */
  lookQ(dirW, roll, wCh) {
    const z = dirW.clone().normalize();
    const up = new V3(0, 1, 0).applyQuaternion(wCh);
    let x = up.clone().cross(z);
    if (x.lengthSq() < 1e-6) x = new V3(1, 0, 0).applyQuaternion(wCh);
    x.normalize();
    const y = z.clone().cross(x);
    this.m.makeBasis(x, y, z);
    const q = new Q().setFromRotationMatrix(this.m);
    return q.multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), roll));
  }

  rest() {
    for (const n of BONES) { this.b[n].position.copy(this.rp[n]); this.b[n].quaternion.identity(); }
  }
}

// ------------------------------------------------------------------ gait
/**
 * Locomotion pose. phase in [0,1) is one full stride (two steps). `v` is forward speed in rig units/s and
 * `sx` lateral speed (strafe). Planted feet translate backwards at exactly v: no sliding.
 */
export function gaitPose(base, phase, v, sx, out = {}) {
  const run = sstep(2.0, 3.4, Math.hypot(v, sx));
  const sp = Math.hypot(v, sx);
  const stepF = 1.55 + 0.40 * Math.min(sp, 6) + run * 0.3; // steps per second
  const beta = 0.64 - 0.28 * run;                           // stance fraction
  const SL = sp / stepF;                                    // step length (distance between footfalls)
  const half = Math.min(0.62, beta * SL);                   // half the stance excursion
  const dirZ = sp > 1e-4 ? v / sp : 0, dirX = sp > 1e-4 ? sx / sp : 0;
  const p = clonePose(base);
  const feet = { L: p.fL, R: p.fR };
  const liftH = 0.07 + 0.05 * run + 0.03 * Math.min(1, sp / 2);
  for (const [s, off] of [['L', 0], ['R', 0.5]]) {
    const f = ((phase + off) % 1 + 1) % 1;
    let u, lift = 0;
    if (f < beta) { u = f / beta; u = 1 - 2 * u; lift = 0; } // +1 -> -1 (foot moves backwards under the body)
    else { const w = (f - beta) / (1 - beta); u = -1 + 2 * ease.io(w); lift = Math.sin(Math.PI * w) ** 0.8 * liftH; }
    feet[s][2] += dirZ * half * u;
    feet[s][0] += dirX * half * u * (s === 'L' ? 1 : 1) + (dirX !== 0 ? (s === 'L' ? 0.02 : -0.02) : 0);
    feet[s][1] += lift;
    // toe-off / heel strike
    const pitch = f < beta ? -0.25 * sstep(0.55, 1, f / beta) * (1 - run * 0.2) + 0.12 * (1 - sstep(0, 0.2, f / beta)) : -0.35 * Math.sin(Math.PI * ((f - beta) / (1 - beta)) * 0.9) + 0.15 * sstep(0.7, 1, (f - beta) / (1 - beta));
    (s === 'L' ? p.fpL : p.fpR)[0] = pitch * dirZ;
  }
  const twoPi = Math.PI * 2;
  const crouch = 0.03 + 0.06 * run + 0.01 * Math.min(1, sp);
  const bob = (0.014 + 0.03 * run) * Math.cos(4 * Math.PI * (phase - beta / 2));
  p.hip[1] += -crouch + bob;
  p.hip[0] += 0.028 * Math.cos(twoPi * (phase - beta / 2)) * (1 - run * 0.5) * Math.min(1, sp);
  p.hip[2] += 0.05 * run + 0.02 * Math.min(1, sp);
  const yaw = Math.sin(twoPi * phase);
  p.hipR[1] += -0.11 * yaw * Math.min(1, sp * 0.8 + 0.2) * (1 + run * 0.5);
  p.hipR[2] += 0.035 * Math.cos(twoPi * (phase - beta / 2)) * Math.min(1, sp);
  p.hipR[0] += 0.06 + 0.14 * run;
  p.sp[1] += 0.07 * yaw * (1 + run); p.ch[1] += 0.12 * yaw * (1 + run);
  p.sp[0] += 0.03 + 0.08 * run; p.ch[0] += 0.03 + 0.1 * run;
  p.hd[1] += -0.08 * yaw; p.hd[2] += -0.02 * Math.cos(twoPi * phase);
  // pelvic list and shoulder counter-roll: the hip drops on the swing side, the chest rolls the other way, the head stays level
  const roll = Math.cos(twoPi * (phase - beta / 2)) * Math.min(1, sp);
  p.hipR[2] += 0.02 * roll; p.sp[2] -= 0.05 * roll * (1 + run); p.ch[2] -= 0.04 * roll * (1 + run); p.nk[2] += 0.05 * roll * (1 + run);
  p.nk[0] -= 0.03 * Math.cos(4 * Math.PI * (phase - beta / 2)) * Math.min(1, sp); // head counters the bob
  // elbow breathes with the swing and the wrists trail the hands
  p.hL[1] += 0.03 * Math.sin(twoPi * (phase + 0.5)) * Math.min(1, sp); p.hR[1] += 0.03 * Math.sin(twoPi * phase) * Math.min(1, sp);
  // counter-swing arms
  const sw = (0.1 + 0.17 * Math.min(1, sp / 1.5) + 0.16 * run) * Math.min(1, sp);
  p.hL[2] += sw * Math.sin(twoPi * (phase + 0.5)) * 1.0 - 0.02 * run; p.hL[1] += 0.05 * run * (0.5 + 0.5 * Math.cos(twoPi * phase)) + run * 0.1;
  p.hR[2] += sw * Math.sin(twoPi * phase) * 1.0 - 0.02 * run; p.hR[1] += 0.05 * run * (0.5 - 0.5 * Math.cos(twoPi * phase)) + run * 0.1;
  p.hL[0] -= run * 0.06; p.hR[0] += run * 0.06;
  Object.assign(out, p);
  return { pose: out, stepF, beta, SL, run };
}

export const BONE_NAMES = BONES;

// ------------------------------------------------------------------ secondary motion helpers (bosses, cloth, tails)
/**
 * A chain of spring-damped joints (tail, sash, hair, sleeve). Each joint follows its parent's angle with lag, so a
 * wave travels down the chain: whips, drag and overshoot come for free. angles are [pitch, yaw] per joint.
 */
export class Chain {
  constructor(n, { k = 70, c = 8, taper = 0.88, follow = 0.82 } = {}) {
    this.n = n; this.follow = follow;
    this.sx = []; this.sz = [];
    for (let i = 0; i < n; i++) { const kk = k * taper ** i; const cc = c * Math.sqrt(taper) ** i; this.sx.push(new Spring(kk, cc)); this.sz.push(new Spring(kk, cc)); }
  }
  /** base: [pitch,yaw] of the root joint (target); rest(i): [pitch,yaw] natural curl of joint i. returns array of [x,z] */
  step(base, rest, dt, out = this.out || (this.out = Array.from({ length: this.n }, () => [0, 0]))) {
    let px = base[0], pz = base[1];
    for (let i = 0; i < this.n; i++) {
      const r = rest ? rest(i) : [0, 0];
      const tx = i === 0 ? px + r[0] : px * this.follow + r[0];
      const tz = i === 0 ? pz + r[1] : pz * this.follow + r[1];
      const x = this.sx[i].step(tx, dt), z = this.sz[i].step(tz, dt);
      out[i][0] = x; out[i][1] = z;
      px = x - r[0]; pz = z - r[1]; // the next joint follows the *deflection*, not the rest curl
    }
    return out;
  }
  kick(ix, iz) { for (let i = 0; i < this.n; i++) { this.sx[i].v += ix * (1 - i / this.n * 0.4); this.sz[i].v += iz * (1 - i / this.n * 0.4); } }
}
