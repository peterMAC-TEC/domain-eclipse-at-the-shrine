// Layered procedural animator for the samurai rigs. See motion.js for the pose/IK/gait primitives.
//
// Layer order each frame:
//   stance (what the character does when nothing happens)  ->  gait (speed-driven, planted feet)
//   -> attack layer (wind-up scrubbed by the game's telegraph progress, strike played in time)
//   -> one-shot / held moves (hit, stagger, dodge, kneel, victory, execution beats)
//   -> procedural additive layer (breathing, weight shift, look-at, velocity lean, springs)
// Everything blends in pose space and a single IK solve writes the bones, so layers never fight.
import * as THREE from 'three';
import { Skel, NEUTRAL, P, clonePose, lerpPose, sampleKeys, gaitPose, ease, Spring, Spring3 } from './motion.js';

const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (c, t, r, dt) => c + (t - c) * (1 - Math.exp(-r * dt));
const K = (t, pose = {}, e = 'io') => ({ t, pose, ease: e });
const vscale = (a, k) => a.map((x) => x * k);

// ------------------------------------------------------------------ stances
const STANCE = {
  // Ren, the pilgrim: loose, weary, hands low
  ren: P({
    hip: [0, -0.02, 0], hipR: [0.02, 0, 0], ch: [0.04, 0, 0], hd: [-0.03, 0, 0],
    hL: [0.25, -0.36, 0.05], hR: [-0.25, -0.36, 0.05],
  }),
  // Kagero: low two-handed guard, blade angled at the opponent, weight settled
  kagero: P({
    hip: [0.02, -0.11, 0.03], hipR: [0.06, 0.2, 0], sp: [0.03, -0.06, 0], ch: [0.05, -0.1, 0], nk: [-0.02, -0.05, 0], hd: [-0.03, -0.08, 0],
    hR: [-0.10, -0.22, 0.37], bd: [0.12, -0.3, 0.95], bw: 1, th: 0.85, roll: 0.15,
    eR: [-0.8, -0.6, -0.4], eL: [0.8, -0.6, -0.4],
    fL: [0.13, 0, -0.17], fR: [-0.07, 0, 0.2], fpL: [0, 0.35], fpR: [0, -0.1],
    kL: [0.5, 0, 1], kR: [-0.35, 0, 1],
  }),
};

// Unarmed / armed variants: before the sword is drawn Kagero stands easy with his right hand on the hilt and his left on the
// scabbard; once drawn (a `draw` move) he settles into the guard. Ren is unarmed until the gate, then carries a low guard.
const HAND_ON_HILT = { hR: [0.19, -0.38, 0.28], hL: [0.31, -0.34, 0.17], eR: [-0.1, -0.55, -0.7], eL: [0.8, -0.5, -0.5], bw: 0, th: 0 };
const UNARMED = {
  ren: STANCE.ren,
  kagero: P({ hip: [0.01, -0.03, 0], hipR: [0.03, 0.14, 0], sp: [0.02, -0.04, 0], ch: [0.03, -0.06, 0], hd: [-0.02, -0.04, 0], fL: [0.1, 0, -0.04], fR: [-0.07, 0, 0.1], fpL: [0, 0.2], fpR: [0, -0.05], ...HAND_ON_HILT }),
};
const ARMED = {
  ren: P({ ...STANCE.kagero, hip: [0.01, -0.07, 0.02], hipR: [0.04, 0.14, 0], ch: [0.04, -0.06, 0], th: 0.8, hR: [-0.1, -0.02, 0.4], bd: [0.1, 0.02, 0.99], fL: [0.1, 0, -0.12], fR: [-0.06, 0, 0.15] }),
  kagero: STANCE.kagero,
};

// ------------------------------------------------------------------ Kagero attack library
// wind: keys over normalised telegraph progress (0..1). strike: keys in seconds, starting at the wind's last pose.
const twoHand = (hR, bd, o = {}) => ({ hR, bd, bw: 1, th: 1, ...o });
const ATTACKS = {
  cleave: {
    wind: [K(0), K(0.4, { ...twoHand([-0.12, 0.1, 0.3], [0, 0.6, 0.8]), ch: [-0.05, 0, 0], hip: [0, -0.14, -0.02] }, 'io'),
      K(1, { ...twoHand([-0.3, 0.4, -0.06], [-0.22, 0.88, -0.42]), ch: [-0.3, 0.12, 0], sp: [-0.12, 0, 0], hd: [-0.18, 0, 0], hip: [0, -0.1, -0.07], hipR: [-0.05, 0.12, 0], fR: [-0.07, 0, 0.0], fL: [0.12, 0, -0.2] }, 'in')],
    strike: [K(0.0), K(0.09, { ...twoHand([-0.07, 0.0, 0.5], [0, -0.3, 0.95]), ch: [0.6, 0, 0], sp: [0.3, 0, 0], hd: [0.18, 0, 0], hip: [0, -0.24, 0.2], fR: [-0.05, 0, 0.55], fL: [0.13, 0, -0.3] }, 'out5'),
      K(0.26, { ...twoHand([-0.07, -0.03, 0.52], [0, -0.35, 0.94]), ch: [0.64, 0, 0], sp: [0.32, 0, 0], hd: [0.2, 0, 0], hip: [0, -0.26, 0.22], fR: [-0.05, 0, 0.55], fL: [0.13, 0, -0.3] }, 'io'),
      K(0.6, { ...twoHand([-0.1, -0.32, 0.38], [0, -0.85, 0.5]), ch: [0.5, 0, 0], sp: [0.25, 0, 0], hip: [0, -0.22, 0.14], fR: [-0.05, 0, 0.5], fL: [0.13, 0, -0.28] }, 'io'),
      K(1.25, {}, 'io5')],
  },
  splitter: {
    wind: [K(0), K(0.5, { ...twoHand([-0.28, 0.2, 0.1], [-0.4, 0.85, -0.1]), ch: [-0.08, -0.35, 0], hip: [0, -0.18, 0] }, 'io'),
      K(1, { ...twoHand([-0.34, 0.34, -0.06], [-0.6, 0.78, -0.35]), ch: [-0.15, -0.48, -0.1], sp: [-0.06, -0.2, 0], hd: [-0.12, 0.35, 0], hip: [0, -0.22, -0.04], hipR: [0, -0.15, 0], fL: [0.25, 0, 0.1], fR: [-0.2, 0, -0.2] }, 'in')],
    strike: [K(0), K(0.11, { ...twoHand([0.14, -0.22, 0.45], [0.55, -0.45, 0.8]), ch: [0.45, 0.7, 0.12], sp: [0.2, 0.3, 0], hd: [0.1, -0.3, 0], hip: [0.02, -0.28, 0.12], hipR: [0.1, 0.5, 0], fL: [0.25, 0, 0.35], fR: [-0.2, 0, -0.25] }, 'out5'),
      K(0.3, { ...twoHand([0.18, -0.3, 0.45], [0.8, -0.5, 0.5]), ch: [0.5, 0.78, 0.1], hipR: [0.1, 0.55, 0], hip: [0.02, -0.3, 0.12], fL: [0.25, 0, 0.35], fR: [-0.2, 0, -0.25] }, 'io'),
      K(1.35, {}, 'io5')],
  },
  rapture: {
    wind: [K(0), K(0.5, { ...twoHand([-0.05, -0.2, 0.1], [0.25, -0.2, -0.9], { th: 0.3 }), ch: [0.18, 0.3, 0], hip: [0, -0.2, 0] }, 'io'),
      K(1, { ...twoHand([-0.02, -0.2, 0.06], [0.35, -0.15, -0.9], { th: 0.2 }), ch: [0.22, 0.45, 0.03], sp: [0.08, 0.2, 0], hd: [0.05, -0.3, 0], hip: [0, -0.26, -0.03], hipR: [0.1, 0.3, 0], fL: [0.2, 0, 0.0], fR: [-0.12, 0, -0.22] }, 'in')],
    strike: [K(0), K(0.07, { ...twoHand([0.22, 0.0, 0.47], [0.9, 0.0, 0.45], { th: 0.4 }), ch: [0.3, -0.55, 0], sp: [0.1, -0.25, 0], hip: [0, -0.24, 0.12], hipR: [0.1, -0.35, 0], fR: [-0.1, 0, 0.4] }, 'out5'),
      K(0.22, { ...twoHand([-0.38, 0.08, 0.42], [-0.95, 0.0, 0.35], { th: 0.4 }), ch: [0.3, 0.6, 0], sp: [0.1, 0.25, 0], hipR: [0.1, 0.4, 0], hip: [0, -0.26, 0.1], fR: [-0.1, 0, 0.42], hd: [0.05, -0.2, 0] }, 'out5'),
      K(0.4, { ...twoHand([-0.05, 0.25, 0.4], [0.1, 0.5, 0.9], { th: 0.4 }), ch: [0.1, 0, 0], hipR: [0.05, 0, 0] }, 'out'),
      K(0.52, { ...twoHand([-0.06, -0.12, 0.52], [0, -0.45, 0.9]), ch: [0.55, 0, 0], sp: [0.3, 0, 0], hip: [0, -0.28, 0.2], fR: [-0.06, 0, 0.6], fL: [0.13, 0, -0.3] }, 'out5'),
      K(0.9, { ...twoHand([-0.08, -0.25, 0.4], [0, -0.7, 0.7]), ch: [0.45, 0, 0], hip: [0, -0.24, 0.15], fR: [-0.06, 0, 0.55] }, 'io'),
      K(1.5, {}, 'io5')],
  },
  dash: {
    wind: [K(0), K(0.5, { ...twoHand([-0.3, -0.06, 0.26], [-0.55, -0.05, -0.8], { th: 0.3 }), ch: [0.35, 0.0, 0], sp: [0.1, 0, 0], hip: [0, -0.28, -0.05], hd: [-0.35, 0, 0] }, 'io'),
      K(1, { ...twoHand([-0.36, -0.04, 0.2], [-0.8, 0.0, -0.6], { th: 0.2 }), eR: [-0.9, 0.2, -0.3], ch: [0.48, 0.1, 0], sp: [0.16, 0, 0], hd: [-0.42, 0, 0], hip: [0, -0.34, -0.1], hipR: [0.15, 0.3, 0], fL: [0.1, 0, -0.38], fR: [-0.1, 0, 0.2] }, 'in')],
    strike: [K(0), K(0.08, { ...twoHand([-0.04, -0.02, 0.53], [0, -0.02, 1], { th: 0.5 }), ch: [0.65, 0, 0], sp: [0.28, 0, 0], hd: [-0.3, 0, 0], hip: [0, -0.3, 0.3], fR: [-0.07, 0, 0.7], fL: [0.1, 0.1, -0.5], fpL: [0.6, 0.35], hipR: [0.2, 0.1, 0] }, 'out5'),
      K(0.35, { ...twoHand([-0.05, -0.05, 0.5], [0, -0.1, 1], { th: 0.5 }), ch: [0.6, 0, 0], hip: [0, -0.3, 0.3], fR: [-0.07, 0, 0.7], fL: [0.1, 0.05, -0.5] }, 'io'),
      K(1.2, {}, 'io5')],
  },
  mirage: {
    wind: [K(0), K(0.5, { ...twoHand([0.0, -0.08, 0.33], [0.95, 0.2, 0.25]), ch: [0.05, 0.25, 0], hip: [0, -0.18, 0] }, 'io'),
      K(1, { ...twoHand([0.04, -0.04, 0.3], [0.97, 0.25, 0.1]), ch: [0.02, 0.4, 0], sp: [0, 0.15, 0], hip: [0, -0.2, 0], hipR: [0.05, 0.1, 0], fL: [0.22, 0, 0.0], fR: [-0.18, 0, -0.1], hd: [0, -0.2, 0] }, 'io')],
    strike: [K(0), K(0.1, { ...twoHand([-0.3, 0.02, 0.42], [-0.9, 0.1, 0.45]), ch: [0.25, -0.65, 0], sp: [0.1, -0.3, 0], hipR: [0.05, -0.4, 0], hip: [0, -0.22, 0.12], fR: [-0.18, 0, 0.3] }, 'out5'),
      K(0.45, { ...twoHand([-0.34, -0.05, 0.4], [-0.95, -0.1, 0.3]), ch: [0.22, -0.7, 0], hipR: [0.05, -0.45, 0], hip: [0, -0.22, 0.1], fR: [-0.18, 0, 0.3] }, 'io'),
      K(1.2, {}, 'io5')],
  },
  stormfall: {
    wind: [K(0), K(0.45, { ...twoHand([-0.2, 0.38, 0.05], [-0.15, 0.95, -0.2]), ch: [-0.2, 0.06, 0], hip: [0, -0.1, 0] }, 'out'),
      K(1, { ...twoHand([-0.32, 0.46, -0.05], [-0.25, 0.9, -0.38]), ch: [-0.34, 0.14, 0], sp: [-0.15, 0.06, 0], hd: [-0.2, -0.1, 0], hip: [0, -0.06, -0.05], eL: [0.8, 0.3, -0.5], eR: [-0.8, 0.3, -0.5] }, 'io')],
    strike: [K(0), K(0.12, { ...twoHand([-0.02, -0.18, 0.48], [0, -0.75, 0.65]), ch: [0.8, 0, 0], sp: [0.35, 0, 0], hd: [0.2, 0, 0], hip: [0, -0.44, 0.25], fR: [-0.05, 0, 0.62], fL: [0.13, 0.0, -0.35] }, 'out5'),
      K(0.5, { ...twoHand([-0.02, -0.2, 0.46], [0, -0.78, 0.62]), ch: [0.8, 0, 0], hip: [0, -0.46, 0.25], fR: [-0.05, 0, 0.62], fL: [0.13, 0, -0.35] }, 'io'),
      K(1.5, {}, 'io5')],
  },
};
ATTACKS.default = ATTACKS.splitter;
// The camera faces him head-on: a deep forward bow hides the face behind the pauldrons, so cap the torso pitch and
// let the hips and lead foot carry the lunge instead.
for (const a of Object.values(ATTACKS)) {
  for (const k of [...a.wind, ...a.strike]) {
    if (k.pose.ch) k.pose.ch = [Math.min(k.pose.ch[0], 0.3), k.pose.ch[1], k.pose.ch[2]];
    if (k.pose.sp) k.pose.sp = [Math.min(k.pose.sp[0], 0.1), k.pose.sp[1], k.pose.sp[2]];
    if (k.pose.hd) k.pose.hd = [Math.max(k.pose.hd[0], -0.3), k.pose.hd[1], k.pose.hd[2]];
  }
}

// Smooth strikes: the first segment from the held wind-up to the first strike pose takes at least ~0.16 s and starts and
// ends softly, so the blade travels as a visible arc over ~8 frames instead of teleporting overhead -> slam in 3.
for (const a of Object.values(ATTACKS)) {
  if (a.__smoothed) continue;
  a.__smoothed = true;
  const k1 = a.strike[1], want = 0.3;
  if (k1 && k1.t < want) {
    const shift = want - k1.t;
    for (let i = 1; i < a.strike.length; i++) a.strike[i] = { ...a.strike[i], t: a.strike[i].t + shift };
    a.strike[1].ease = 'io';
  }
  // later segments of multi-hit strikes (rapture's sweeps) get the same treatment: no hop under 0.2 s, softer attack
  for (let i = 2; i < a.strike.length - 1; i++) {
    const gap = a.strike[i].t - a.strike[i - 1].t;
    if (gap < 0.2) { const sh = 0.2 - gap; for (let j = i; j < a.strike.length; j++) a.strike[j] = { ...a.strike[j], t: a.strike[j].t + sh }; }
    if (a.strike[i].ease === 'out5') a.strike[i] = { ...a.strike[i], ease: 'out' };
  }
}

// ------------------------------------------------------------------ one-shot / held moves
const kneelPose = (o = {}) => ({
  hip: [0, -0.27, 0.03], hipR: [0.06, 0.08, 0.03], sp: [0.08, 0, 0], ch: [0.22, 0, 0], hd: [0.2, 0, 0], nk: [0.1, 0, 0],
  fL: [0.1, 0, 0.22], fR: [-0.1, 0.06, -0.17], fpR: [0.5, 0], kL: [0.3, 0, 1],
  hR: [-0.1, -0.42, 0.3], bd: [0, -0.97, 0.2], bw: 1, th: 0, hL: [0.22, -0.28, 0.26], ...o,
});
const MOVES = {
  hit: (o = {}) => { const s = o.side || 1; return { dur: 0.55, fadeIn: 0.03, fadeOut: 0.28, keys: [K(0), K(0.07, { ch: [-0.4, 0.15 * s, 0.1 * s], sp: [-0.18, 0, 0], hd: [-0.28, -0.14 * s, 0.14 * s], hipR: [-0.05, 0.12 * s, 0.1 * s], hip: [0, -0.06, -0.1], hL: [0.42, -0.18, 0.1], hR: [-0.3, -0.12, 0.08] }, 'out5'), K(0.2, { ch: [-0.3, 0.1 * s, 0.08 * s], hd: [-0.3, -0.1 * s, 0.15 * s], hip: [0, -0.1, -0.08], hL: [0.4, -0.22, 0.15] }, 'out'), K(0.55, {}, 'io')] }; },
  stagger: () => ({ dur: 99, hold: true, fadeIn: 0.22, fadeOut: 0.45, keys: [K(0), K(0.18, { ch: [-0.3, 0, 0.1], hd: [-0.3, 0, 0.1], hip: [0, -0.18, -0.1], bw: 1 }, 'out5'), K(0.7, kneelPose(), 'io5')] }),
  enrage: () => ({ dur: 2.2, fadeIn: 0.2, fadeOut: 0.4, keys: [K(0), K(0.35, { ch: [0.18, 0, 0], hd: [0.2, 0, 0], hip: [0, -0.2, 0], hL: [0.3, -0.2, 0.15], bw: 1 }, 'in2'), K(0.6, { ch: [-0.4, 0, 0], sp: [-0.12, 0, 0], hd: [-0.55, 0, 0], hip: [0, -0.06, -0.04], hL: [0.55, 0.1, -0.05], hR: [-0.3, 0.1, 0.05], bd: [-0.2, 0.9, 0.3], th: 0, bw: 1, fL: [0.2, 0, 0], fR: [-0.2, 0, 0] }, 'out5'), K(1.9, { ch: [-0.4, 0, 0], hd: [-0.55, 0, 0], hip: [0, -0.07, -0.04], hL: [0.55, 0.1, -0.05], hR: [-0.3, 0.1, 0.05], bd: [-0.2, 0.9, 0.3], th: 0, fL: [0.2, 0, 0], fR: [-0.2, 0, 0] }, 'lin'), K(2.2, {}, 'io')] }),
  execCaught: () => ({ dur: 99, hold: true, fadeIn: 0.12, fadeOut: 0.4, keys: [K(0), K(0.2, { ...twoHand([-0.1, 0.38, 0.1], [0, 0.95, 0.2]), ch: [-0.3, 0, 0.05], hd: [-0.3, 0, 0], hip: [0, -0.1, -0.08] }, 'out5')] }),
  execStruggle: () => ({ dur: 99, hold: true, fadeIn: 0.3, fadeOut: 0.4, keys: [K(0), K(0.5, { ...twoHand([-0.1, 0.3, 0.2], [0, 0.9, 0.4]), ch: [0.2, 0, 0.05], hd: [0.0, 0, 0], hip: [0, -0.22, 0.05], fR: [-0.08, 0, 0.22], fL: [0.13, 0, -0.25] }, 'io'), K(1.3, { ...twoHand([-0.08, 0.1, 0.35], [0, 0.6, 0.8]), ch: [0.4, 0, 0.05], hd: [0.2, 0, 0], hip: [0, -0.3, 0.05], fR: [-0.08, 0, 0.26], fL: [0.13, 0, -0.3] }, 'io')] }),
  execKneel: () => ({ dur: 99, hold: true, fadeIn: 0.45, fadeOut: 0.5, keys: [K(0), K(0.6, kneelPose({ ch: [0.34, 0, 0], hd: [0.32, 0, 0] }), 'io5')] }),
  // released into light: no tumble. From the kneel he lets go slowly, the sword hand opens, the head lifts and the whole
  // body settles with a long, soft sag (nothing snaps, every channel eases on its own schedule)
  dissolve: () => ({ dur: 99, hold: true, fadeIn: 0.9, fadeOut: 0.6, keys: [K(0),
    K(0.7, kneelPose({ ch: [0.38, 0, 0.03], hd: [0.3, 0, 0.05], hR: [-0.1, -0.46, 0.26], hL: [0.2, -0.3, 0.2] }), 'io5'),
    K(1.8, kneelPose({ ch: [0.3, 0, 0.05], sp: [0.12, 0, 0.02], hd: [-0.12, 0.1, 0.06], hip: [0, -0.31, 0.03], hR: [-0.1, -0.52, 0.2], hL: [0.14, -0.4, 0.14], bd: [0, -1, 0.1], bw: 0.4 }), 'io5'),
    K(3.2, kneelPose({ ch: [0.34, 0, 0.04], sp: [0.14, 0, 0.02], hd: [-0.2, 0.06, 0.04], hip: [0, -0.32, 0.03], hR: [-0.12, -0.55, 0.18], hL: [0.1, -0.44, 0.1], bd: [0, -1, 0.1], bw: 0.2 }), 'io5')] }),
  // ---- emotes for cutscene acting (callable by name: bow, nod, point, clench, shrug, turnAway, kneelDown, handToChest)
  bow: () => ({ dur: 2.6, fadeIn: 0.25, fadeOut: 0.5, keys: [K(0), K(0.75, { ch: [0.42, 0, 0], sp: [0.2, 0, 0], hd: [0.02, 0, 0], hip: [0, -0.1, -0.1], hL: [0.1, -0.3, 0.3], hR: [-0.1, -0.3, 0.3], bw: 0 }, 'io5'), K(1.5, { ch: [0.42, 0, 0], sp: [0.2, 0, 0], hd: [0.02, 0, 0], hip: [0, -0.1, -0.1], hL: [0.1, -0.3, 0.3], hR: [-0.1, -0.3, 0.3], bw: 0 }, 'lin'), K(2.6, {}, 'io')] }),
  nod: () => ({ dur: 1.0, fadeIn: 0.1, fadeOut: 0.3, keys: [K(0), K(0.22, { hd: [0.34, 0, 0], nk: [0.12, 0, 0], ch: [0.06, 0, 0] }, 'io'), K(0.46, { hd: [0.04, 0, 0] }, 'io'), K(0.66, { hd: [0.28, 0, 0], nk: [0.08, 0, 0] }, 'io'), K(1.0, {}, 'io')] }),
  shrug: () => ({ dur: 1.5, fadeIn: 0.15, fadeOut: 0.4, keys: [K(0), K(0.35, { hL: [0.3, -0.12, 0.28], hR: [-0.3, -0.12, 0.28], ch: [-0.04, 0, 0], hd: [0.02, 0, 0.14], nk: [0, 0, 0.08], bw: 0 }, 'out5'), K(0.9, { hL: [0.3, -0.12, 0.28], hR: [-0.3, -0.12, 0.28], hd: [0.02, 0, 0.14], bw: 0 }, 'lin'), K(1.5, {}, 'io')] }),
  point: () => ({ dur: 2.0, fadeIn: 0.2, fadeOut: 0.45, keys: [K(0), K(0.35, { hR: [-0.12, 0.2, 0.66], ch: [0.04, -0.14, 0], sp: [0, -0.1, 0], hd: [0, -0.1, 0], bw: 0 }, 'out5'), K(1.4, { hR: [-0.12, 0.2, 0.66], ch: [0.04, -0.14, 0], sp: [0, -0.1, 0], hd: [0, -0.1, 0], bw: 0 }, 'lin'), K(2.0, {}, 'io')] }),
  clench: () => ({ dur: 2.4, fadeIn: 0.25, fadeOut: 0.5, keys: [K(0), K(0.5, { hR: [-0.18, 0.02, 0.38], hL: [0.2, -0.3, 0.26], ch: [0.08, 0, 0], hd: [0.18, 0, 0], hip: [0, -0.04, 0], bw: 0 }, 'io5'), K(1.8, { hR: [-0.18, 0.02, 0.38], hL: [0.2, -0.3, 0.26], ch: [0.08, 0, 0], hd: [0.2, 0, 0], hip: [0, -0.05, 0], bw: 0 }, 'lin'), K(2.4, {}, 'io')] }),
  handToChest: () => ({ dur: 99, hold: true, fadeIn: 0.45, fadeOut: 0.6, keys: [K(0), K(0.8, { hR: [0.04, 0.06, 0.24], ch: [0.1, 0, 0], hd: [0.24, 0, 0.04], bw: 0 }, 'io5')] }),
  turnAway: () => ({ dur: 99, hold: true, fadeIn: 0.7, fadeOut: 0.7, keys: [K(0), K(0.9, { hipR: [0, 0.85, 0], sp: [0, -0.12, 0], nk: [0, -0.2, 0], hd: [0.08, -0.25, 0], hip: [0, -0.02, 0], fpL: [0, 0.5], fpR: [0, 0.7] }, 'io5')] }),
  kneelDown: () => ({ dur: 99, hold: true, fadeIn: 0.8, fadeOut: 0.8, keys: [K(0), K(1.1, kneelPose({ ch: [0.18, 0, 0], hd: [0.1, 0, 0], bw: 0, hR: [-0.1, -0.4, 0.28], hL: [0.1, -0.4, 0.28] }), 'io5')] }),
  death: () => ({ dur: 99, hold: true, fadeIn: 0.3, fadeOut: 0.5, keys: [K(0), K(0.35, kneelPose({ hip: [0, -0.25, -0.04], ch: [-0.2, 0, 0], hd: [-0.4, 0, 0] }), 'out5'), K(1.4, kneelPose({ ch: [0.55, 0, 0], sp: [0.2, 0, 0], hd: [0.5, 0, 0], hip: [0, -0.32, 0.08] }), 'io5'),
    // the last of the strength leaves: the body keeps sagging after it has kneeled, the head hangs, one shoulder drops
    K(2.6, kneelPose({ ch: [0.7, 0.05, 0.06], sp: [0.28, 0, 0.04], hd: [0.66, 0.1, 0.08], hip: [0, -0.35, 0.1], hL: [0.14, -0.46, 0.2], hR: [-0.12, -0.5, 0.22] }), 'io'),
    K(4.2, kneelPose({ ch: [0.66, 0.04, 0.05], sp: [0.26, 0, 0.03], hd: [0.62, 0.08, 0.06], hip: [0, -0.34, 0.09], hL: [0.14, -0.45, 0.2], hR: [-0.12, -0.49, 0.21] }), 'io')] }),
  victory: () => ({ dur: 99, hold: true, fadeIn: 1.0, fadeOut: 0.6, keys: [K(0), K(1.2, { ...twoHand([-0.1, 0.3, 0.2], [0, 0.97, 0.2], { th: 0 }), hL: [0.24, -0.35, 0.05], ch: [-0.1, 0, 0], hd: [-0.15, 0, 0] }, 'io5'), K(2.6, { ...twoHand([-0.1, 0.3, 0.2], [0, 0.97, 0.2], { th: 0 }), hL: [0.2, -0.38, 0.08], ch: [-0.14, 0.06, 0.02], hd: [-0.22, 0.12, 0.03], hip: [0, -0.01, 0] }, 'io'), K(4.4, { ...twoHand([-0.1, 0.3, 0.2], [0, 0.97, 0.2], { th: 0 }), hL: [0.25, -0.34, 0.04], ch: [-0.08, -0.05, -0.02], hd: [-0.1, -0.1, -0.02] }, 'io')] }),
  dodgeL: () => ({ dur: 0.5, fadeIn: 0.05, fadeOut: 0.2, keys: [K(0), K(0.1, { hip: [0.3, -0.18, 0], ch: [0.1, 0, 0.3], fL: [0.45, 0, 0], fR: [0.15, 0.04, 0] }, 'out5'), K(0.25, { hip: [0.3, -0.18, 0], ch: [0.1, 0, 0.3], fL: [0.45, 0, 0], fR: [0.15, 0.04, 0] }, 'lin'), K(0.5, {}, 'io')] }),
  dodgeR: () => ({ dur: 0.5, fadeIn: 0.05, fadeOut: 0.2, keys: [K(0), K(0.1, { hip: [-0.3, -0.18, 0], ch: [0.1, 0, -0.3], fR: [-0.45, 0, 0], fL: [-0.15, 0.04, 0] }, 'out5'), K(0.25, { hip: [-0.3, -0.18, 0], ch: [0.1, 0, -0.3], fR: [-0.45, 0, 0], fL: [-0.15, 0.04, 0] }, 'lin'), K(0.5, {}, 'io')] }),
  dodgeBack: () => ({ dur: 0.55, fadeIn: 0.05, fadeOut: 0.22, keys: [K(0), K(0.1, { hip: [0, -0.16, -0.25], ch: [-0.2, 0, 0], fL: [0, 0.1, -0.4], fR: [0, 0.1, -0.4] }, 'out5'), K(0.28, { hip: [0, -0.16, -0.25], ch: [-0.2, 0, 0], fL: [0, 0, -0.4], fR: [0, 0, -0.4] }, 'lin'), K(0.55, {}, 'io')] }),
  turn: () => ({ dur: 0.6, fadeIn: 0.1, fadeOut: 0.2, keys: [K(0), K(0.2, { hipR: [0.05, 0.3, 0], ch: [0, -0.2, 0], hd: [0, 0.2, 0] }, 'out'), K(0.6, {}, 'io')] }),
};
MOVES.stagger_ren = MOVES.stagger;
MOVES.land = () => ({ dur: 0.5, fadeIn: 0.02, fadeOut: 0.25, keys: [K(0), K(0.08, { hip: [0, -0.3, 0], ch: [0.35, 0, 0], hd: [-0.15, 0, 0], hL: [0.4, -0.1, 0.1], hR: [-0.4, -0.1, 0.1] }, 'out5'), K(0.5, {}, 'io')] });

// ---- Ren's casting performance (third person: cinematics and the execution)
const castMove = (dur, keys) => () => ({ dur, fadeIn: 0.07, fadeOut: 0.3, keys });
MOVES.sign_red = castMove(1.0, [K(0), K(0.14, { hR: [-0.18, 0.0, 0.1], hL: [0.3, -0.22, 0.05], ch: [-0.05, -0.2, 0], hip: [0, -0.06, -0.04] }, 'io'),
  K(0.24, { hR: [-0.08, 0.02, 0.53], hL: [0.3, -0.25, 0.0], wR: [-1.3, 0, 0], ch: [0.18, 0.15, 0], hip: [0, -0.1, 0.06], fL: [0.05, 0, 0.3], fR: [-0.05, 0, -0.12], hd: [0.05, 0, 0] }, 'out5'),
  K(0.7, { hR: [-0.08, 0.02, 0.5], hL: [0.3, -0.25, 0.0], wR: [-1.3, 0, 0], ch: [0.16, 0.12, 0], hip: [0, -0.1, 0.06], fL: [0.05, 0, 0.3], fR: [-0.05, 0, -0.12] }, 'lin'), K(1.0, {}, 'io')]);
MOVES.sign_blue = castMove(1.1, [K(0), K(0.2, { hR: [-0.12, 0.12, 0.42], hL: [0.05, -0.05, 0.3], wR: [-0.5, 0, 0.5], ch: [0.08, -0.1, 0], hd: [0.05, 0.1, 0] }, 'out'), K(0.8, { hR: [-0.12, 0.14, 0.44], hL: [0.05, -0.05, 0.3], wR: [-0.5, 0, 0.5], ch: [0.08, -0.1, 0] }, 'lin'), K(1.1, {}, 'io')]);
MOVES.sign_guard = castMove(1.4, [K(0), K(0.12, { hR: [-0.04, 0.02, 0.36], hL: [0.04, 0.0, 0.34], wR: [0, 0, 0.9], wL: [0, 0, -0.9], ch: [0.1, 0, 0], hip: [0, -0.12, 0], fL: [0.1, 0, 0.1], fR: [-0.1, 0, -0.1] }, 'out5'), K(1.1, { hR: [-0.04, 0.02, 0.36], hL: [0.04, 0.0, 0.34], wR: [0, 0, 0.9], wL: [0, 0, -0.9], ch: [0.1, 0, 0], hip: [0, -0.12, 0] }, 'lin'), K(1.4, {}, 'io')]);
MOVES.sign_slash = castMove(0.8, [K(0), K(0.12, { hR: [-0.38, 0.14, 0.2], ch: [0, -0.4, 0], hipR: [0, -0.2, 0], hip: [0, -0.06, 0] }, 'io'), K(0.26, { hR: [0.22, -0.08, 0.45], ch: [0.12, 0.5, 0], hipR: [0, 0.25, 0], hip: [0, -0.1, 0.05], fL: [0.05, 0, 0.25] }, 'out5'), K(0.5, { hR: [0.26, -0.1, 0.4], ch: [0.1, 0.45, 0] }, 'io'), K(0.8, {}, 'io')]);
MOVES.sign_domain = castMove(1.2, [K(0), K(0.2, { hR: [-0.1, 0.2, 0.36], hL: [0.14, 0.04, 0.3], wR: [-0.4, 0, 0.3], ch: [0.04, 0, 0], hd: [0.02, 0, 0] }, 'out'), K(0.95, { hR: [-0.1, 0.2, 0.36], hL: [0.14, 0.04, 0.3], wR: [-0.4, 0, 0.3] }, 'lin'), K(1.2, {}, 'io')]);
MOVES.domain = castMove(1.8, [K(0), K(0.25, { hR: [-0.05, 0.22, 0.3], hL: [0.05, 0.22, 0.3], wR: [0, 0, 1.0], wL: [0, 0, -1.0], ch: [-0.18, 0, 0], hd: [-0.15, 0, 0], hip: [0, -0.1, -0.03] }, 'out'), K(1.5, { hR: [-0.05, 0.25, 0.3], hL: [0.05, 0.25, 0.3], wR: [0, 0, 1.0], wL: [0, 0, -1.0], ch: [-0.2, 0, 0], hd: [-0.18, 0, 0], hip: [0, -0.1, -0.03] }, 'io'), K(1.8, {}, 'io')]);
MOVES.finisher = MOVES.domain;
// drawing: the right hand sweeps to the hilt, the scabbard hand pins the saya, the blade clears (event 'draw' swaps the
// sword into the hand) and cuts out into the guard. `sheathe` is the reverse with its event at the koiguchi.
const REACH = { hR: [0.19, -0.37, 0.28], hL: [0.31, -0.34, 0.17], th: 0, bw: 0 };
MOVES.draw = (o = {}) => ({ dur: 1.15, fadeIn: 0.1, fadeOut: 0.35, events: [{ t: 0.44, name: 'draw' }], keys: [K(0),
  K(0.2, { ...REACH, ch: [0.1, 0.22, 0.04], hip: [0.02, -0.12, 0.02], hipR: [0.04, 0.2, 0], fL: [0.12, 0, -0.08], fR: [-0.08, 0, 0.12] }, 'io'),
  K(0.42, { ...REACH, hR: [0.12, -0.3, 0.26], ch: [0.12, 0.3, 0.06], hip: [0.02, -0.16, 0.0], hipR: [0.06, 0.28, 0] }, 'in2'),
  K(0.62, { hR: [-0.1, -0.12, 0.5], hL: [0.3, -0.3, 0.14], bd: [0.1, -0.2, 0.97], bw: 1, th: 0.3, ch: [0.18, -0.34, -0.04], hip: [0, -0.18, 0.1], hipR: [0.06, -0.1, 0], fL: [0.12, 0, 0.2], fR: [-0.06, 0, -0.1] }, 'out5'),
  K(0.9, { hR: [-0.1, -0.2, 0.4], bd: [0.12, -0.3, 0.95], bw: 1, th: 0.8, ch: [0.08, -0.12, 0], hip: [0.02, -0.12, 0.04] }, 'io'), K(1.15, {}, 'io')] });
MOVES.sheathe = () => ({ dur: 1.3, fadeIn: 0.15, fadeOut: 0.35, events: [{ t: 0.78, name: 'sheathe' }], keys: [K(0),
  K(0.35, { hR: [-0.06, -0.1, 0.46], bd: [0.1, -0.25, 0.95], bw: 1, th: 0.2, hL: [0.3, -0.3, 0.14], ch: [0.1, 0.2, 0] }, 'io'),
  K(0.78, { ...REACH, hR: [0.17, -0.34, 0.3], ch: [0.1, 0.26, 0.04], hip: [0.02, -0.1, 0.02] }, 'io5'),
  K(1.0, { ...REACH, ch: [0.04, 0.08, 0], hip: [0.01, -0.04, 0] }, 'io'), K(1.3, {}, 'io')] });
// gate stance: weight back, feet wide, hands on the sword, shoulders square to the threat (held until released)
MOVES.brace = () => ({ dur: 99, hold: true, fadeIn: 0.35, fadeOut: 0.5, keys: [K(0),
  K(0.45, { ...REACH, hip: [0.0, -0.17, -0.04], hipR: [0.1, -0.14, 0], sp: [0.03, 0.1, 0], ch: [0.1, 0.12, 0.02], hd: [0.0, 0.0, 0], fL: [0.16, 0, -0.14], fR: [-0.14, 0, 0.2], fpL: [0, 0.4], fpR: [0, -0.2], kL: [0.45, 0, 1], kR: [-0.4, 0, 1], eR: [-0.2, -0.5, -0.7] }, 'out5')] });
// a drop from the torii beam: tucked in the air, legs reaching, a heavy crouch on impact at t=0.62, then up into the guard
MOVES.drop = () => ({ dur: 1.9, fadeIn: 0.04, fadeOut: 0.4, keys: [K(0, { hip: [0, 0.05, 0], hL: [0.6, 0.1, 0.05], hR: [-0.6, 0.1, 0.05], ch: [-0.08, 0, 0], fL: [0.14, 0.36, 0.1], fR: [-0.14, 0.3, 0.16], fpL: [0.4, 0], fpR: [0.4, 0], kL: [0.2, 0, 1], kR: [-0.2, 0, 1] }, 'lin'),
  K(0.45, { hip: [0, 0.0, 0.02], hL: [0.5, 0.25, 0.0], hR: [-0.5, 0.25, 0.0], ch: [-0.14, 0, 0], fL: [0.13, 0.12, 0.2], fR: [-0.13, 0.08, 0.26], fpL: [0.25, 0], fpR: [0.25, 0] }, 'in2'),
  K(0.62, { hip: [0, -0.36, 0.06], hL: [0.42, -0.18, 0.1], hR: [-0.42, -0.1, 0.12], ch: [0.55, 0, 0], sp: [0.2, 0, 0], hd: [0.3, 0, 0], fL: [0.2, 0, 0.28], fR: [-0.22, 0, 0.22], kL: [0.5, 0, 1], kR: [-0.5, 0, 1] }, 'out5'),
  K(0.95, { hip: [0, -0.38, 0.06], ch: [0.58, 0, 0], sp: [0.22, 0, 0], hd: [0.25, 0, 0], hL: [0.42, -0.2, 0.1], hR: [-0.4, -0.12, 0.14], fL: [0.2, 0, 0.28], fR: [-0.22, 0, 0.22] }, 'io'),
  K(1.5, { hip: [0, -0.16, 0.02], ch: [0.18, 0, 0] }, 'io'), K(1.9, {}, 'io')] });
// waking: flat on the back, breathing, turns his head, rolls up onto his elbows, sits (knees up), a hand to the brow, then
// pushes to a crouch and stands with a swaying breath. ~7 s. Feet stay planted on the ground plane throughout.
const LYING = { hip: [0, -0.81, 0.02], hipR: [-1.5, 0, 0], sp: [0.0, 0, 0], ch: [0.05, 0, 0], nk: [0.12, 0, 0], hd: [-0.05, 0, 0], hL: [0.3, -0.4, 0.0], hR: [-0.3, -0.4, 0.0], fL: [0.12, -0.02, 0.74], fR: [-0.12, -0.02, 0.76], fpL: [-0.25, 0.1], fpR: [-0.3, -0.1], bw: 0, th: 0, kL: [0.2, 0.2, 1], kR: [-0.2, 0.2, 1] };
MOVES.wake = (o = {}) => ({ dur: 7.4, fadeIn: o.instant ? 0.01 : 0.5, fadeOut: 0.7, keys: [K(0, LYING, 'lin'),
  K(1.1, { ...LYING, ch: [0.09, 0, 0], hd: [-0.05, 0.1, 0.05] }, 'io'),
  K(2.2, { ...LYING, ch: [0.05, 0, 0], hd: [-0.08, -0.32, -0.06], hL: [0.3, -0.38, 0.02] }, 'io'),
  K(2.9, { ...LYING, hipR: [-1.4, 0, 0], ch: [0.12, 0.1, 0.1], hd: [0.1, -0.1, 0], hR: [-0.3, -0.42, -0.1] }, 'io'),
  K(3.7, { hip: [0, -0.8, -0.05], hipR: [-0.35, 0, 0], sp: [0.3, 0, 0], ch: [0.28, 0, 0], nk: [0.1, 0, 0], hd: [0.18, 0, 0], hL: [0.24, -0.26, -0.25], hR: [-0.24, -0.26, -0.25], fL: [0.2, 0.18, 0.42], fR: [-0.2, 0.16, 0.38], fpL: [0.4, 0.1], fpR: [0.4, -0.1], kL: [0.4, 0, 1], kR: [-0.4, 0, 1], bw: 0, th: 0 }, 'io5'),
  K(4.6, { hip: [0, -0.78, -0.02], hipR: [-0.05, 0, 0], sp: [0.18, 0, 0], ch: [0.2, 0.1, 0], hd: [0.22, 0.1, 0], hL: [0.1, 0.22, 0.26], hR: [-0.24, -0.26, -0.25], fL: [0.2, 0.18, 0.42], fR: [-0.2, 0.16, 0.38], fpL: [0.4, 0.1], fpR: [0.4, -0.1], bw: 0, th: 0 }, 'io'),
  K(5.5, { hip: [0, -0.42, 0.1], hipR: [0.12, 0, 0], sp: [0.34, 0, 0], ch: [0.34, 0, 0], hd: [0.1, 0, 0], hL: [0.3, -0.26, 0.2], hR: [-0.3, -0.26, 0.2], fL: [0.17, 0, 0.14], fR: [-0.15, 0, -0.1], bw: 0, th: 0 }, 'io5'),
  K(6.3, { hip: [0, -0.07, 0], hipR: [0.05, 0, 0], sp: [0.1, 0, 0], ch: [0.1, 0, 0], hd: [0.0, 0.05, 0], hL: [0.25, -0.34, 0.05], hR: [-0.25, -0.34, 0.05] }, 'io'),
  K(6.9, { hd: [-0.2, 0.3, 0], ch: [-0.02, 0.1, 0] }, 'io'), K(7.4, {}, 'io')] });
MOVES.victory = MOVES.victory;

const LIMB_BONES = ['UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R', 'Hand_L', 'Hand_R'];
export const MOVE_NAMES = Object.keys(MOVES);

// ------------------------------------------------------------------ the animator
export class Animator {
  constructor(rig, profile = 'kagero') {
    this.rig = rig;
    this.skel = new Skel(rig.scene);
    this.ok = this.skel.ok;
    this.profile = profile;
    this.stance = STANCE[profile] || STANCE.kagero;
    this.pose = clonePose(this.stance);
    this.scratch = clonePose(this.stance);
    this.time = Math.random() * 20;
    this.phase = 0;
    this.v = { z: 0, x: 0 };            // smoothed velocity, rig units/s, character frame
    this.target = { z: 0, x: 0 };
    this.prevV = { z: 0, x: 0 };
    this.moves = [];
    this.atk = { kind: null, mode: 'none', p: 0, t: 0, w: 0, call: -1, hold: 0 };
    this.frame = 0;
    this.lean = new Spring3(55, 9);
    this.sway = new Spring3(40, 7);
    this.headLook = { yaw: new Spring(60, 10), pitch: new Spring(60, 10) };
    this.look = { yaw: 0, pitch: 0 };
    this.armLag = new Spring3(120, 9);
    this.armSwing = profile === 'kagero' ? 0.25 : 1;
    this.shake = 0;
    this.debug = { stepF: 0, beta: 0, SL: 0, run: 0, gw: 0 };
    this.enabled = true;
    this.armed = profile === 'ren' ? false : true; // Kagero starts armed unless the actor sheathes him (`rig.kat`)
    this.armedW = this.armed ? 1 : 0;
    this.onEvent = null;
    this._base = clonePose(this.stance);
    // acting layer
    this.say_ = { left: 0, dur: 0, i: 1, gesture: 'auto', w: 0, seed: Math.random() * 40 };
    this.listenW = 0; this.listening = false;
  }
  /**
   * Speak for `dur` seconds. The body acts it: syllable nods, head sway, breath lift, weight shift and hand gestures.
   * opts: intensity 0..1.5 (default 1), gesture 'auto'|'none'|'open'|'emphatic'|'point'
   */
  say(dur, opts = {}) {
    const S = this.say_;
    S.left = dur; S.dur = dur; S.i = opts.intensity ?? 1; S.gesture = opts.gesture || 'auto'; S.seed = Math.random() * 40;
    if (S.gesture === 'point' && this.has('point')) this.play('point');
    return true;
  }
  stopSay() { this.say_.left = 0; }
  /** the listening pose: a slight head tilt, a small lean back, an occasional nod */
  listen(on = true) { this.listening = !!on; }

  /** sword state: armed blends the stance from hand-on-hilt to the guard; instant skips the blend */
  setArmed(on, instant = false) { this.armed = on; if (instant) this.armedW = on ? 1 : 0; this.onEvent?.(on ? 'draw' : 'sheathe', true); }

  /** desired character-frame velocity in WORLD units/s (z forward, x to the character's left) */
  setVelocity(vz, vx = 0) {
    const s = Math.max(1e-3, this.rig.scene.scale.x);
    this.target.z = vz / s; this.target.x = vx / s;
  }
  setLook(yaw = 0, pitch = 0) { this.look.yaw = yaw; this.look.pitch = pitch; }

  /** Start a one-shot or held move. Returns false for unknown names. */
  play(name, o = {}) {
    const mk = MOVES[name];
    if (!mk) return false;
    const ex = this.moves.find((m) => m.name === name && !m.releasing);
    if (ex && ex.hold) return true;
    const def = mk(o);
    // moves of the same family replace each other (a hit during a stagger is ignored; a stagger replaces a hit)
    this.moves.push({ name, def, t: 0, w: 0, hold: !!def.hold, releasing: false, speed: o.speed || 1 });
    this.impulse(name, o);
    return true;
  }
  /**
   * Physical kick for a move: the keyframes carry the pose, these shove the secondary springs (torso lean, arm lag, head)
   * so the body rocks, overshoots and settles instead of just interpolating.
   */
  impulse(name, o = {}) {
    const side = o.side || 1;
    switch (name) {
      case 'hit': this.lean.a[0].v -= 4; this.lean.a[2].v += 2.4 * side; this.armLag.a[0].v -= 34; this.armLag.a[2].v += 22 * side; this.headLook.pitch.v -= 1.5; this.headLook.yaw.v += 1.5 * side; this.shake = Math.max(this.shake, 0.6); break;
      case 'stagger': case 'stagger_ren': this.lean.a[0].v -= 7; this.armLag.a[0].v -= 40; this.headLook.pitch.v -= 5; this.shake = Math.max(this.shake, 1); break;
      case 'land': this.lean.a[0].v += 4.5; this.armLag.a[0].v += 30; this.headLook.pitch.v += 3; break;
      case 'dodgeL': this.lean.a[2].v += 4; this.armLag.a[2].v += 26; this.headLook.yaw.v -= 3; break;
      case 'dodgeR': this.lean.a[2].v -= 4; this.armLag.a[2].v -= 26; this.headLook.yaw.v += 3; break;
      case 'dodgeBack': this.lean.a[0].v -= 4; this.armLag.a[0].v -= 26; break;
      case 'enrage': this.headLook.pitch.v += 5; break;
      default: break;
    }
  }
  release(name) { for (const m of this.moves) if (m.name === name || !name) m.releasing = true; }
  has(name) { return !!MOVES[name]; }
  isHeld(name) { return this.moves.some((m) => m.name === name && !m.releasing); }

  /** per-frame telegraph scrub: kind of attack and normalised progress 0..1 */
  wind(kind, p) {
    const a = this.atk;
    if (a.kind !== kind || a.mode === 'strike' || a.mode === 'release' || a.mode === 'none') { a.kind = kind; a.t = 0; }
    a.mode = 'wind'; a.p = p; a.call = this.frame; a.hold = 0;
  }
  /** the blow lands: play strike/follow-through/recovery in real time from the wind-up's end pose */
  strike(kind = null) {
    const a = this.atk;
    if (kind) a.kind = kind;
    if (!a.kind) a.kind = 'default';
    a.mode = 'strike'; a.t = 0; a.p = 1;
    // follow-through: the torso and sleeves are thrown past the cut and swing back
    this.lean.a[0].v += 3.4; this.armLag.a[0].v += 22; this.headLook.pitch.v += 2.5;
  }
  get attacking() { return this.atk.mode !== 'none' && this.atk.w > 0.05; }

  update(dt) {
    if (!this.ok || !this.enabled) return;
    this.frame++;
    // envelopes (blend in/out) run on real time: the game slows foes to 5-12 % during executions and deaths, and a move
    // that fades in on slowed time would never arrive. Pose time itself stays on the (slowed) game clock.
    const now = (globalThis.performance || Date).now();
    const rdt = globalThis.__rigFixed || this._last === undefined ? dt : Math.max(dt, Math.min(0.05, (now - this._last) / 1000));
    this._last = now;
    this.time += dt;
    const t = this.time;
    // ---- velocity smoothing (accel-limited so start/stop read as weight, not a switch)
    const rate = 7;
    this.prevV.z = this.v.z; this.prevV.x = this.v.x;
    this.v.z = damp(this.v.z, this.target.z, rate, dt);
    this.v.x = damp(this.v.x, this.target.x, rate, dt);
    const sp = Math.hypot(this.v.z, this.v.x);
    const busy = Math.min(1, this.atk.w + this.moves.reduce((a, m) => Math.max(a, m.w), 0));
    const gw = sstep(0.06, 0.45, sp) * (1 - busy * 0.92);
    // ---- stance + gait
    this.armedW = damp(this.armedW, this.armed ? 1 : 0, 6, dt);
    const base = lerpPose(UNARMED[this.profile] || this.stance, ARMED[this.profile] || this.stance, this.armedW, this._base);
    const out = this.scratch;
    lerpPose(base, base, 0, out);
    // idle life: slow weight transfer, a foot re-adjust every few seconds, postural sway on two incommensurate rhythms.
    // Ren is relaxed (big shifts); Kagero is a duelist (smaller, with a ready bounce).
    const relaxed = this.profile === 'ren' ? 2.0 : 0.55;
    const idleW = 1 - gw;
    const nz = (f, ph) => Math.sin(t * f + ph) * 0.6 + Math.sin(t * f * 2.31 + ph * 1.7) * 0.28 + Math.sin(t * f * 0.43 + ph * 0.6) * 0.12;
    const shift = nz(0.21, 0.4) * idleW * relaxed;                  // -1 weight on right foot .. +1 on left
    const sway2 = nz(0.37, 2.1) * idleW;
    out.hip[0] += 0.05 * shift; out.hipR[2] += 0.05 * shift; out.hipR[1] += 0.03 * nz(0.17, 1.2) * idleW;
    out.sp[2] -= 0.035 * shift; out.ch[2] -= 0.025 * shift; out.nk[2] += 0.03 * shift; // spine S-curve: shoulders answer the hip
    out.hip[1] -= 0.012 * Math.abs(shift) * idleW;                   // sinking onto the loaded leg
    out.fL[1] += Math.max(0, -shift) * 0.03; out.fR[1] += Math.max(0, shift) * 0.03; // the unloaded heel lifts a little
    out.fL[2] -= Math.max(0, -shift) * 0.05; out.fR[2] -= Math.max(0, shift) * 0.05;
    out.fpL[1] += 0.08 * nz(0.11, 0.3) * idleW; out.fpR[1] -= 0.08 * nz(0.13, 1.9) * idleW;
    out.hip[2] += 0.012 * sway2; out.ch[0] += 0.016 * sway2; out.hd[1] += 0.05 * nz(0.14, 3.3) * idleW * relaxed; out.hd[0] += 0.03 * nz(0.19, 0.8) * idleW;
    out.hL[2] += 0.03 * Math.sin(t * 0.8 + 1) * idleW * relaxed; out.hR[2] -= 0.03 * Math.sin(t * 0.8 + 1) * idleW * relaxed;
    if (this.profile !== 'ren') { const bn = Math.sin(t * 3.1); out.hip[1] += 0.01 * bn * idleW; out.fL[1] += Math.max(0, bn) * 0.012 * idleW; out.fR[1] += Math.max(0, -bn) * 0.012 * idleW; }
    if (gw > 0.001) {
      const g = gaitPose(out, this.phase, this.v.z, this.v.x, this._g || (this._g = {}));
      const stepF = g.stepF;
      this.phase = (this.phase + dt * stepF * 0.5 * (sp > 0.02 ? 1 : 0)) % 1;
      this.debug = { stepF, beta: g.beta, SL: g.SL, run: g.run, gw };
      // arms: keep the blade ready when armed, swing freely otherwise
      const gp = g.pose;
      if (this.armSwing < 1) for (const k of ['hL', 'hR']) { gp[k][0] = out[k][0] + (gp[k][0] - out[k][0]) * this.armSwing; gp[k][1] = out[k][1] + (gp[k][1] - out[k][1]) * this.armSwing; gp[k][2] = out[k][2] + (gp[k][2] - out[k][2]) * this.armSwing; }
      lerpPose(out, gp, gw, out);
    }
    // ---- attack layer
    this.updateAttack(dt, out, rdt);
    // ---- moves
    for (let i = this.moves.length - 1; i >= 0; i--) {
      const m = this.moves[i];
      const t0 = m.t; m.t += dt * m.speed;
      const d = m.def;
      if (d.events) for (const e of d.events) if (t0 < e.t && m.t >= e.t) { if (e.name === 'draw') this.armed = true; else if (e.name === 'sheathe') this.armed = false; this.onEvent?.(e.name); }
      const fin = d.fadeIn ?? 0.08;
      const fout = d.fadeOut ?? 0.25;
      let target = 1;
      if (m.releasing || (!m.hold && m.t > d.dur - fout)) target = 0;
      m.w = target > m.w ? Math.min(target, m.w + rdt / Math.max(0.01, fin)) : Math.max(target, m.w - rdt / Math.max(0.01, fout));
      if (target === 0 && m.w <= 0) { this.moves.splice(i, 1); continue; }
      const sm = sampleKeys(d.keys, Math.min(m.t, d.dur), out, this._ms || (this._ms = {}));
      lerpPose(out, sm, ease.io(m.w), out);
    }
    // ---- procedural additive layer
    const calm = 1 - Math.min(1, this.atk.w + this.moves.reduce((a, m) => Math.max(a, m.w), 0)) * 0.6;
    const br = Math.sin(t * 1.55) * 0.5 + 0.5;
    out.ch[0] += (0.012 + 0.006 * (1 - gw)) * (br - 0.5) * 2 * calm;
    out.sp[0] += 0.008 * (br - 0.5) * 2;
    out.hL[1] += 0.008 * (br - 0.5) * 2; out.hR[1] += 0.008 * (br - 0.5) * 2;
    out.hd[0] -= 0.01 * (br - 0.5) * 2;
    out.ch[1] += 0.02 * Math.sin(t * 0.37) * (1 - gw) * calm;
    out.hip[1] += Math.sin(t * 1.55 + 0.4) * 0.004;
    // velocity lean (accelerate -> lean into it, stop -> rock back), springs give the overshoot
    const az = (this.v.z - this.prevV.z) / Math.max(dt, 1e-3), ax = (this.v.x - this.prevV.x) / Math.max(dt, 1e-3);
    const ln = this.lean.step([Math.max(-1, Math.min(1, az * 0.05)), 0, Math.max(-1, Math.min(1, ax * 0.05))], dt);
    out.ch[0] += ln[0] * 0.5; out.sp[0] += ln[0] * 0.3; out.hipR[2] += ln[2] * 0.3; out.ch[2] -= ln[2] * 0.35;
    out.hd[0] -= ln[0] * 0.25;
    out.hip[2] += ln[0] * 0.02;
    // arms lag behind the torso (overlapping action)
    const lag = this.armLag.step([ln[0], 0, ln[2]], dt);
    out.hL[2] -= lag[0] * 0.12; out.hR[2] -= lag[0] * 0.12; out.hL[0] += lag[2] * 0.1; out.hR[0] += lag[2] * 0.1;
    // ---- acting layer (dialogue): the speaker's body punctuates speech; the listener tilts and rocks back
    const S = this.say_;
    if (S.left > 0) S.left = Math.max(0, S.left - rdt);
    S.w = damp(S.w, S.left > 0 ? 1 : 0, S.left > 0 ? 7 : 4, dt);
    this.listenW = damp(this.listenW, this.listening ? 1 : 0, 3.5, dt);
    if (S.w > 0.002) {
      const w = S.w * S.i, sd = S.seed;
      const syl = Math.max(0, Math.sin(t * 7.3 + sd)) * (0.5 + 0.5 * Math.sin(t * 1.9 + sd * 0.7)); // syllable beats gated by phrase
      const phr = 0.5 + 0.5 * Math.sin(t * 0.9 + sd * 1.3);                                            // phrase swell
      const em = S.gesture === 'emphatic' ? 1.7 : S.gesture === 'none' ? 0 : 1;
      out.hd[0] += w * (0.045 * syl - 0.012); out.nk[0] += w * 0.018 * syl;
      out.hd[1] += w * 0.07 * Math.sin(t * 0.8 + sd); out.hd[2] += w * 0.03 * Math.sin(t * 0.55 + sd * 2);
      out.ch[0] -= w * 0.03 * phr; out.sp[0] -= w * 0.012 * phr;
      out.hipR[2] += w * 0.035 * Math.sin(t * 0.45 + sd); out.hipR[1] += w * 0.05 * Math.sin(t * 0.37 + sd * 3);
      // hands come up and beat with the phrases (one hand, then the other)
      const gR = Math.max(0, Math.sin(t * 0.62 + sd)), gL = Math.max(0, Math.sin(t * 0.62 + sd + 2.4));
      const beat = 0.5 + 0.5 * Math.sin(t * 5.2 + sd);
      out.hR[1] += w * em * gR * (0.2 + 0.07 * beat); out.hR[2] += w * em * gR * 0.2; out.hR[0] -= w * em * gR * 0.05;
      out.hL[1] += w * em * gL * (0.17 + 0.06 * beat); out.hL[2] += w * em * gL * 0.17;
      if (this.armedW < 0.5) out.bw *= 1 - Math.min(1, w * em * Math.max(gR, gL)) * 0.85; // free the sword hand to gesture
    }
    if (this.listenW > 0.002) {
      const l = this.listenW;
      out.nk[2] += 0.07 * l; out.hd[2] += 0.07 * l; out.hd[0] += 0.03 * l;
      out.ch[0] -= 0.035 * l; out.hip[2] -= 0.02 * l; out.hipR[1] += 0.05 * l;
      out.hd[0] += l * 0.1 * Math.pow(Math.max(0, Math.sin(t * 0.7 + 2.5)), 10); // an occasional small nod
    }
    // hollowed (villagers): bowed, slack-armed, a vacant tilt of the head and a slow, uneven sway
    if (this.hollow) {
      const h = this.hollow;
      out.ch[0] += 0.13 * h; out.sp[0] += 0.1 * h; out.hd[0] += 0.2 * h + 0.05 * Math.sin(t * 0.43);
      out.hd[2] += (0.16 + 0.05 * Math.sin(t * 0.31)) * h; out.nk[2] += 0.06 * h;
      out.ch[2] += 0.04 * Math.sin(t * 0.52 + 1) * h; out.hip[0] += 0.03 * Math.sin(t * 0.29) * h;
      out.hL[2] -= 0.02 * h; out.hR[2] -= 0.02 * h; out.hL[1] -= 0.05 * h; out.hR[1] -= 0.05 * h;
    }
    // head: look-at with lag so the eyes lead and the neck follows
    const hy = this.headLook.yaw.step(this.look.yaw, dt), hp = this.headLook.pitch.step(this.look.pitch, dt);
    out.nk[1] += hy * 0.4; out.hd[1] += hy * 0.6; out.nk[0] += hp * 0.4; out.hd[0] += hp * 0.6;
    if (this.shake > 0) { const s = this.shake; out.ch[2] += Math.sin(t * 61) * 0.02 * s; out.hR[1] += Math.sin(t * 53) * 0.01 * s; out.hL[1] += Math.sin(t * 57 + 1) * 0.01 * s; this.shake = Math.max(0, this.shake - dt * 4); }
    // keep the legs inside the range the hakama skin can take without tearing into flat panels
    for (const f of [out.fL, out.fR]) { f[2] = Math.max(-0.34, Math.min(0.42, f[2])); f[0] = Math.max(-0.4, Math.min(0.4, f[0])); }
    this.pose = out;
    // floor guard for the blade: after the solve, lift the hands by any deficit (capped per frame)
    this.skel.apply(out);
    if (this.tipFn && this.atk.w > 0.05) {
      for (let it = 0; it < 2; it++) {
        const y = this.tipFn();
        if (y == null || y > 0.03) break;
        const up = Math.min(0.4, (0.03 - y) / Math.max(1e-3, this.rig.scene.scale.x) * 1.15);
        out.hR[1] += up; out.hL[1] += up * out.th;
        this.skel.apply(out);
      }
    }
    this.limitSpin(dt);
  }

  /**
   * Last line of defence against a pop: no limb bone may turn faster than ~1500 deg/s (25 deg per frame at 60 fps).
   * IK elbow-plane flips and keyframe jumps that would snap a forearm in one frame are spread over a few frames instead.
   */
  limitSpin(dt) {
    if (dt < 1e-4) return;
    const maxA = (1250 * Math.PI / 180) * Math.max(dt, 1 / 90);
    const prev = this._lq || (this._lq = {});
    for (const n of LIMB_BONES) {
      const b = this.skel.b[n];
      if (!b) continue;
      const q = prev[n];
      if (q) {
        const ang = q.angleTo(b.quaternion);
        if (ang > maxA) b.quaternion.copy(q.clone().rotateTowards(b.quaternion, maxA));
        q.copy(b.quaternion);
      } else prev[n] = b.quaternion.clone();
    }
  }

  updateAttack(dt, out, rdt = dt) {
    const a = this.atk;
    const atk = ATTACKS[a.kind] || ATTACKS.default;
    let target = 0;
    if (a.mode === 'wind') {
      if (a.call !== this.frame - 1 && a.call !== this.frame) { a.hold += dt; if (a.hold > 0.5) { a.mode = 'release'; } }
      target = Math.min(1, a.p / 0.1 + 0.001);
    } else if (a.mode === 'strike') {
      a.t += dt;
      const dur = atk.strike[atk.strike.length - 1].t;
      target = a.t > dur - 0.45 ? 0 : 1;
      if (a.t >= dur) { a.mode = 'none'; a.w = 0; return; }
    } else if (a.mode === 'release') target = 0;
    else if (a.mode === 'none') return;
    a.w = damp(a.w, target, a.mode === 'strike' && target === 1 ? 16 : a.mode === 'wind' ? 12 : 6, rdt);
    if (a.mode === 'release' && a.w < 0.01) { a.mode = 'none'; a.w = 0; return; }
    let sm;
    if (a.mode === 'strike') {
      const windEnd = atk.wind[atk.wind.length - 1].pose;
      const keys = atk.strike.map((k, i) => (i === 0 ? { ...k, pose: windEnd } : k));
      sm = sampleKeys(keys, a.t, out, this._as || (this._as = {}));
    } else sm = sampleKeys(atk.wind, a.mode === 'release' ? 1 : a.p, out, this._as || (this._as = {}));
    lerpPose(out, sm, a.mode === 'strike' ? Math.min(1, a.w) : ease.io(Math.min(1, a.w)), out);
    // the held wind-up trembles under tension
    if (a.mode === 'wind' && a.p > 0.55) this.shake = Math.max(this.shake, 0.5 * (a.p - 0.55) / 0.45);
  }
}
