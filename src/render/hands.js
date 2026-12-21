import * as THREE from 'three';
import { std, glow, glowSprite, damp, clamp, rimify } from './util.js';
import { Spring } from './motion.js';

/** underdamped follow: reaches the target as fast as damp(rate) but settles with a little overshoot, so poses "land" */
const spr = (sp, target, rate, dt, z = 0.74) => { sp.k = (rate * 1.15) ** 2; sp.c = 2 * z * Math.sqrt(sp.k); return sp.step(target, dt); };

const SKIN = 0x8c7058; // a little less saturated than before: it read orange under the warm key
const SEGS = [0.042, 0.03, 0.024];
const FINGER_LEN = [0.94, 1.06, 0.97, 0.74]; // index, middle, ring, pinky (real hand proportions)
const REST = [0.2, 0.3, 0.22]; // relaxed knuckle / mid / tip flexion: fingers are never ramrod straight
const RESTF = [0.85, 0.7, 1.0, 1.3]; // pinky and ring rest more curled than index/middle
const SPLAY = [-0.04, 0.0, 0.03, 0.09]; // natural fan of the resting fingers
const BEND = [1.25, 1.45, 1.0];


// ---------------------------------------------------------------- arm: a bound forearm and a draped kimono sleeve
// Both are tubes along one curve from the wrist back to an elbow anchor far below the lens, so the arm always enters
// from the bottom of the screen (it used to point straight at the camera and blot the view out). The sleeve rings are
// spring-followed with growing lag toward the elbow: the cloth drags behind the hand and settles with a sway.
const ARM_RINGS = 12, ARM_RAD = 24;
function tubeGeo(rings, rad) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rings * (rad + 1) * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rings * (rad + 1) * 3), 3));
  const idx = [];
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = a + 1, c = a + rad + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  g.setIndex(idx);
  return g;
}
function makeArm(side) {
  const group = new THREE.Group();
  const wrapMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
  const sleeveMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide });
  const wrap = new THREE.Mesh(tubeGeo(ARM_RINGS, ARM_RAD), wrapMat);
  const sleeve = new THREE.Mesh(tubeGeo(ARM_RINGS, ARM_RAD), sleeveMat);
  wrap.frustumCulled = sleeve.frustumCulled = false;
  const hem = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 6, 28), glow(0xd0182a, 1.4));
  hem.frustumCulled = false;
  hem.visible = false;
  group.add(wrap, sleeve, hem);
  const pts = Array.from({ length: ARM_RINGS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), init: false }));
  return { group, wrap, sleeve, hem, pts, side, sway: 0 };
}
const _a = { T: new THREE.Vector3(), N: new THREE.Vector3(), B: new THREE.Vector3(), c: new THREE.Vector3(), ref: new THREE.Vector3(0, 0, -1), q: new THREE.Quaternion(), m: new THREE.Matrix4() };
/** wrist (camera space) + hand orientation -> refresh both tubes. elbow is the anchor far below the lens */
function updateArm(arm, wrist, back, dt, t, tall = 0) {
  const side = arm.side;
  const E = new THREE.Vector3(side * 0.36 * (1 - 0.6 * tall), -0.95 - 0.2 * tall, 0.02);
  const rm = 1 - 0.42 * tall;
  // quadratic Bezier: leaves the wrist along the hand's own backward axis, then falls to the elbow
  const P1 = wrist.clone().addScaledVector(back, 0.3);
  P1.y = Math.min(P1.y, wrist.y - 0.1);
  const centers = [];
  for (let i = 0; i < ARM_RINGS; i++) {
    const u = i / (ARM_RINGS - 1);
    const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    centers.push(new THREE.Vector3(a * wrist.x + b * P1.x + c * E.x, a * wrist.y + b * P1.y + c * E.y, a * wrist.z + b * P1.z + c * E.z));
  }
  // overlap: ring i follows its ideal centre on a spring that gets looser toward the elbow, so the sleeve trails
  for (let i = 0; i < ARM_RINGS; i++) {
    const r = arm.pts[i], u = i / (ARM_RINGS - 1);
    if (!r.init) { r.p.copy(centers[i]); r.init = true; }
    const k = 900 - 640 * u, cdamp = 2 * 0.62 * Math.sqrt(k);
    const steps = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / steps;
    for (let s = 0; s < steps; s++) {
      r.v.addScaledVector(centers[i].clone().sub(r.p), k * h).addScaledVector(r.v, -cdamp * h);
      r.p.addScaledVector(r.v, h);
    }
  }
  const lag = arm.pts.map((r, i) => (i === 0 ? centers[0] : r.p));
  const fill = (mesh, from, to, r0, r1, kind) => {
    const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color;
    for (let i = 0; i < ARM_RINGS; i++) {
      const u = i / (ARM_RINGS - 1), w = from + (to - from) * u;
      const wi = Math.min(ARM_RINGS - 1, Math.max(0, w * (ARM_RINGS - 1)));
      const i0 = Math.floor(wi), i1 = Math.min(ARM_RINGS - 1, i0 + 1), f = wi - i0;
      _a.c.copy(lag[i0]).lerp(lag[i1], f);
      if (i0 < ARM_RINGS - 1) _a.T.copy(lag[i1]).sub(lag[i0]); else _a.T.copy(lag[i0]).sub(lag[i0 - 1]);
      _a.T.normalize();
      _a.N.crossVectors(_a.T, _a.ref).normalize(); if (_a.N.lengthSq() < 0.5) _a.N.set(1, 0, 0);
      _a.B.crossVectors(_a.T, _a.N).normalize();
      const rad = (r0 + (r1 - r0) * u) * rm;
      for (let j = 0; j <= ARM_RAD; j++) {
        const ang = (j / ARM_RAD) * Math.PI * 2;
        let rr = rad;
        let shade = 1;
        if (kind === 'sleeve') {
          // folds that run along the sleeve and drift with the sway, deeper toward the open end
          const fold = Math.sin(ang * 4 + u * 5 + t * 0.9 + side) * 0.5 + Math.sin(ang * 7 - u * 9) * 0.25;
          rr *= 1 + fold * 0.13 * (0.3 + u);
          shade = 0.55 + 0.45 * (fold * 0.5 + 0.5) - 0.18 * u;
          // the sleeve hangs: its underside sags below the arm line
          if (Math.sin(ang) < 0) rr *= 1 + 0.12 * u;
        } else {
          shade = 0.82 + 0.18 * Math.sin(ang * 2 + i * 1.9) + ((i % 2) ? 0.0 : -0.1); // cloth bands
        }
        const cx = Math.cos(ang) * rr, sy = Math.sin(ang) * rr;
        const k3 = (i * (ARM_RAD + 1) + j) * 3;
        pos.array[k3] = _a.c.x + _a.N.x * cx + _a.B.x * sy;
        pos.array[k3 + 1] = _a.c.y + _a.N.y * cx + _a.B.y * sy;
        pos.array[k3 + 2] = _a.c.z + _a.N.z * cx + _a.B.z * sy;
        if (kind === 'sleeve') { const band = u < 0.025 ? 1 : 0; // the red trim is painted into the cloth, so it can never tilt away from it
          col.array[k3] = band ? 0.62 * shade : 0.1 * shade + 0.015; col.array[k3 + 1] = band ? 0.03 : 0.085 * shade + 0.012; col.array[k3 + 2] = band ? 0.06 : 0.2 * shade + 0.03; }
        else { col.array[k3] = 0.25 * shade; col.array[k3 + 1] = 0.12 * shade; col.array[k3 + 2] = 0.08 * shade; } // forearm in the hand's skin tone
      }
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  };
  fill(arm.wrap, 0, 0.3, 0.031, 0.04, 'wrap');
  fill(arm.sleeve, 0.1, 1, 0.052, 0.17, 'sleeve');
  // the hem: a red trim ring at the sleeve mouth, tilted to the cloth
  const w1 = 0.1 * (ARM_RINGS - 1), j0 = Math.floor(w1), f1 = w1 - j0;
  _a.c.copy(lag[j0]).lerp(lag[j0 + 1], f1);
  _a.T.copy(lag[j0 + 1]).sub(lag[j0]).normalize();
  _a.q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _a.T);
  arm.hem.position.copy(_a.c); arm.hem.quaternion.copy(_a.q); arm.hem.scale.setScalar(0.044 * rm);
}

/** tapered, round-ended finger/limb segment from y=0..len (lathe), radius r0 at the base and r1 at the tip */
function taper(r0, r1, len, zs = 0.88, pad = 1) {
  const pts = [];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r0), Math.sin(a) * r0)); }
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r1), len + Math.sin(a) * r1)); }
  const g = new THREE.LatheGeometry(pts, 14).scale(1, 1, zs);
  // baked skin shading: dark creases at both joints, lighter fleshy pad on the palm side (-z), a faint knuckle wrinkle band
  const P = g.attributes.position, col = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i), z = P.getZ(i);
    const u = THREE.MathUtils.clamp(y / len, 0, 1);
    let v = 1;
    v *= 1 - 0.30 * Math.exp(-((u + 0.02) ** 2) / 0.006); // base crease
    v *= 1 - 0.16 * Math.exp(-((u - 0.5) ** 2) / 0.004) * 0.6; // faint mid wrinkle
    v *= 1 - 0.14 * Math.exp(-((u - 1.0) ** 2) / 0.01); // distal crease
    v *= 1 + 0.09 * pad * THREE.MathUtils.clamp(-z / (r0 * zs), -1, 1); // pad side lighter, back side darker
    col[i * 3] = v; col[i * 3 + 1] = v * 0.97; col[i * 3 + 2] = v * 0.95;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function makeHand(side) {
  const root = new THREE.Group();
  // warm skin graded for night: no emissive (the old emissive + rim light is what turned thin fingers pink)
  const skin = std(SKIN, { roughness: 0.62, metalness: 0, emissive: 0x0e0904 });
  const skinV = std(SKIN, { roughness: 0.62, metalness: 0, emissive: 0x0e0904 }); skinV.vertexColors = true;
    const skinDeep = std(0x6e4636, { roughness: 0.7 });
  const fabric = std(0x14151f, { roughness: 0.95 });
  const leather = std(0x2e1c14, { roughness: 0.6 });
  const steel = std(0x262a33, { roughness: 0.42, metalness: 0.6 });
  const nailMat = std(0xa87c6c, { roughness: 0.35 });
  const ellip = (r, sx, sy, sz, mat, x = 0, y = 0, z = 0, seg = [16, 12]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg[0], seg[1]).scale(sx, sy, sz), mat);
    m.position.set(x, y, z); root.add(m); return m;
  };

  // palm and heel (skin), a broad thenar pad, a slightly flatter back of the hand
  ellip(0.5, 0.080, 0.100, 0.030, skin, 0, 0.046, 0);
  ellip(0.5, 0.056, 0.046, 0.030, skin, -side * 0.010, 0.010, 0.002, [12, 8]);
  ellip(0.5, 0.044, 0.060, 0.026, skinDeep, side * 0.0, 0.065, -0.006, [10, 8]); // palm hollow tone
  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 4, 12).scale(1.25, 1, 0.78), skin);
  wrist.position.y = -0.014; root.add(wrist);
  // knuckle bulges (metacarpal heads) + short tendon ridges running down the back of the hand
  const kx = (i) => side * (-0.03 + i * 0.02);
  for (let i = 0; i < 4; i++) {
    ellip(0.5, 0.022, 0.024, 0.022, skin, kx(i), 0.088, 0.004, [12, 8]);
    const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.03, 3, 6).scale(1, 1, 0.7), skin);
    t.position.set(kx(i) * 0.92, 0.074, 0.0148); t.rotation.z = -kx(i) * 1.6; root.add(t);
  }
  // tekko / kote: dark quilted wrist cuff, leather straps, steel back-of-hand plate
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.034, 0.056, 20, 1, true).scale(1.0, 1, 0.76), fabric);
  cuff.material.side = THREE.DoubleSide; cuff.position.y = -0.012; root.add(cuff);
  const strap = (y, sx, sz, tube, mat = leather, tilt = 0) => {
    const g = new THREE.TorusGeometry(1, 0.05, 6, 28); g.rotateX(Math.PI / 2); g.scale(sx, tube, sz);
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.rotation.z = tilt; root.add(m); return m;
  };
  strap(0.012, 0.0405, 0.0315, 0.12, leather, 0.03);
  strap(-0.034, 0.0375, 0.0285, 0.12, leather, -0.03);
  strap(0.034, 0.0415, 0.0175, 0.11, leather, -0.05); // strap holding the plate across the hand
  ellip(0.5, 0.040, 0.034, 0.006, steel, 0, 0.05, 0.0152, [20, 10]);
  for (const dy of [-0.012, 0.012]) ellip(0.5, 0.036, 0.0025, 0.008, leather, 0, 0.05 + dy * 0.9, 0.0158, [10, 6]);
  // seal mark: the technique glow lives here (colour driven from update)
  const ringMat = glow(0xb68cff, 0.8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0014, 6, 20), ringMat);
  ring.position.set(0, 0.05, 0.0164); root.add(ring);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0027, 8), ringMat); dot.position.set(0, 0.05, 0.0164); root.add(dot);
  for (let k = 0; k < 2; k++) { const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.016), ringMat); bar.position.set(0, 0.05, 0.0163); bar.rotation.z = k ? Math.PI / 2 : 0; root.add(bar); }

  // fingers: three tapered segments each, joint spheres hide the seams, nails sit on the back
  const fingers = [];
  const RAD = [0.0098, 0.0086, 0.0075];
  for (let i = 0; i < 4; i++) {
    let parent = new THREE.Group();
    parent.position.set(kx(i), 0.092, 0.002);
    root.add(parent);
    const joints = [];
    const w = 1 - i * 0.04;
    for (let j = 0; j < 3; j++) {
      const len = SEGS[j] * FINGER_LEN[i];
      const joint = new THREE.Group();
      const r0 = RAD[j] * w, r1 = (RAD[j + 1] ?? 0.006) * w;
      joint.add(new THREE.Mesh(taper(r0, r1, len), skinV));
      if (j > 0) { const kn = new THREE.Mesh(new THREE.SphereGeometry(r0 * 1.02, 10, 8).scale(1, 0.85, 0.85), skin); kn.position.z = 0.0008; joint.add(kn); }
      if (j === 2) {
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8).scale(0.0100, 0.0125, 0.0030), nailMat);
        nail.position.set(0, len * 0.78, r1 * 0.8); joint.add(nail);
      }
      parent.add(joint);
      joints.push(joint);
      const next = new THREE.Group();
      next.position.y = len; joint.add(next);
      parent = next;
    }
    joints.ph = Math.random() * 6.28; joints.amp = 0.6 + Math.random() * 0.8;
    fingers.push(joints);
  }
  // thumb: broad thenar base, two tapered segments
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-side * 0.04, 0.016, 0.002);
  thumbBase.rotation.z = side * 0.75;
  root.add(thumbBase);
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10).scale(0.044, 0.058, 0.028), skin);
  thenar.position.set(0, 0.012, 0.0); thumbBase.add(thenar);
  const thumb = [];
  let tp = thumbBase;
  [[0.034, 0.0112, 0.0092], [0.03, 0.0092, 0.0068]].forEach(([len, r0, r1], j) => {
    const joint = new THREE.Group();
    joint.add(new THREE.Mesh(taper(r0, r1, len, 0.9), skinV));
    if (j === 1) {
      const kn = new THREE.Mesh(new THREE.SphereGeometry(r0 * 1.05, 10, 8), skin); joint.add(kn);
      const nail = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8).scale(0.0125, 0.0135, 0.0032), nailMat);
      nail.position.set(0, len * 0.76, r1 * 0.8); joint.add(nail);
    }
    tp.add(joint);
    thumb.push(joint);
    const next = new THREE.Group();
    next.position.y = len; joint.add(next);
    tp = next;
  });
  const arm = makeArm(side);
  const aura = glowSprite(0xb68cff, 0.5, 0);
  aura.position.set(0, 0.07, -0.035);
  root.add(aura);
  // energy motes that gather between the fingers while a sign charges
  const motes = [];
  for (let i = 0; i < 9; i++) { const m = glowSprite(0xb68cff, 0.03, 0); m.position.set(0, 0.13, -0.04); root.add(m); motes.push(m); }

  const sp = { pos: [0, 1, 2].map(() => new Spring()), rot: [0, 1, 2].map(() => new Spring()), curl: [0, 1, 2, 3, 4].map(() => new Spring()), inited: false };
  return { sp, root, arm, motes, thumbBase, fingers, thumb, ring, ringMat, aura, side, cur: { pos: new THREE.Vector3(), rot: new THREE.Euler(), curl: [0.4, 0.35, 0.4, 0.45, 0.5], spread: 0.3 } };
}

// Poses are expressed in camera space (camera looks down -z).
// curl order: thumb, index, middle, ring, pinky.
const IDLE = {
  R: { pos: [0.25, -0.24, -0.5], rot: [-0.62, -0.22, 0.28], curl: [0.4, 0.38, 0.42, 0.48, 0.55], spread: 0.3 },
  L: { pos: [-0.25, -0.24, -0.5], rot: [-0.62, 0.22, -0.28], curl: [0.4, 0.38, 0.42, 0.48, 0.55], spread: 0.3 },
};
// All signs are read from behind: back of the hand toward the lens, fingers up and slightly forward. `c` is the centre
// finger index that finger spreading fans around (0.5 splits index from middle for the V), `out` swings the thumb away.
const POSES = {
  red: { // open palm, fingers spread, presented to the enemy (Fireball)
    R: { pos: [0.21, -0.2, -0.5], rot: [-0.3, 0.06, 0.02], curl: [0, 0, 0, 0, 0], spread: 1.1, out: 0.3 },
    L: { pos: [-0.27, -0.27, -0.5], rot: [-0.62, 0.22, -0.28], curl: [0.45, 0.42, 0.46, 0.52, 0.58], spread: 0.3 },
  },
  blue: { // L: index up, thumb out (Singularity)
    R: { pos: [0.21, -0.2, -0.5], rot: [-0.32, 0.12, -0.06], curl: [-0.1, 0, 1, 1, 1], spread: 0.1, out: 1.05 },
    L: { pos: [-0.27, -0.27, -0.5], rot: [-0.62, 0.22, -0.28], curl: [0.45, 0.42, 0.46, 0.52, 0.58], spread: 0.3 },
  },
  guard: { // both fists up front, knuckles toward the enemy
    R: { pos: [0.17, -0.2, -0.5], rot: [-0.7, -0.15, 0.45], curl: [0.85, 1, 1, 1, 1], spread: 0 },
    L: { pos: [-0.17, -0.2, -0.52], rot: [-0.7, 0.15, -0.45], curl: [0.85, 1, 1, 1, 1], spread: 0 },
  },
  slash: { // V: index and middle split (Sever)
    R: { pos: [0.2, -0.19, -0.5], rot: [-0.4, 0, 0.0], curl: [0.9, 0, 0, 1, 1], spread: 2.6, c: 0.5, out: 0.2 },
    L: { pos: [-0.27, -0.27, -0.5], rot: [-0.62, 0.22, -0.28], curl: [0.45, 0.42, 0.46, 0.52, 0.58], spread: 0.3 },
  },
  domain: { // Circle: thumb and index tips meet in a ring held up to the eye, other fingers open
    R: { pos: [0.19, -0.17, -0.47], rot: [-0.3, 0.8, 0.1], curl: [0.55, 0.85, 0.05, 0.08, 0.14], spread: 0.9, out: 0.0 },
    L: { pos: [-0.27, -0.27, -0.5], rot: [-0.62, 0.22, -0.28], curl: [0.45, 0.42, 0.46, 0.52, 0.58], spread: 0.3 },
  },
  finisher: { // crossed seal: both hands, two fingers each, forming an X
    R: { pos: [0.17, -0.27, -0.55], rot: [-0.5, 0, 0.95], curl: [0.9, 0, 0, 1, 1], spread: 0.1 },
    L: { pos: [-0.17, -0.27, -0.57], rot: [-0.5, 0, -0.95], curl: [0.9, 0, 0, 1, 1], spread: 0.1 },
  },
};
const HOLD = { red: 0.7, blue: 0.95, guard: 1.4, slash: 0.5, domain: 1.1, finisher: 1.5 };
const COLORS = { red: 0xff6a4a, blue: 0x6aaeff, guard: 0x7fe6e6, slash: 0xf2b8ff, domain: 0xc27aff, finisher: 0xffffff };

export class Hands {
  constructor(camera) {
    this.root = new THREE.Group();
    camera.add(this.root);
    this.R = makeHand(1);
    this.L = makeHand(-1);
    this.root.add(this.R.root, this.L.root, this.R.arm.group, this.L.arm.group);
    rimify(this.root, 0x6f64c8, 0.12);
    this.active = null;
    this.t = 0;
    this.kick = 0;
    this.hint = '';
    this.time = 0;
    this.bob = 0;
    this.sway = 0;
    this.visible = true;
    for (const [h, pose] of [[this.R, IDLE.R], [this.L, IDLE.L]]) {
      h.cur.pos.set(...pose.pos);
      h.cur.rot.set(...pose.rot);
      h.cur.curl = [...pose.curl];
    }
  }

  /** Ren is struck: both hands snap up toward the face and shake, then recover. */
  flinch(amount = 1, dir = 0) { this.flinchT = Math.min(1, (this.flinchT || 0) + 0.6 * amount); this.flinchDir = (this.flinchDir || 0) * 0.3 + dir; if (dir) { this.R.sp.pos[0].v += dir * 1.4 * amount; this.L.sp.pos[0].v += dir * 1.4 * amount; } this.R.sp.pos[2].v += 0.9 * amount; this.L.sp.pos[2].v += 0.9 * amount; }
  /** Dodging: the hands swing against the body's lean. */
  lean(dir) { this.leanV = (this.leanV || 0) + dir * 1.2; }

  /** a cast has a physical kick: thrusts shove the hand past its pose, cuts whip across, seals clap together */
  impulse(key) {
    const R = this.R.sp, L = this.L.sp;
    switch (key) {
      case 'red': R.pos[2].v -= 1.5; R.pos[1].v += 0.25; L.pos[2].v += 0.5; for (const c of R.curl) c.v -= 5; break;
      case 'blue': R.pos[2].v -= 0.7; R.rot[0].v += 1.2; break;
      case 'slash': R.pos[0].v -= 2.6; R.rot[2].v += 6; L.pos[0].v += 0.5; break;
      case 'guard': R.pos[1].v += 0.9; L.pos[1].v += 0.9; R.pos[2].v -= 0.4; L.pos[2].v -= 0.4; for (const c of [...R.curl, ...L.curl]) c.v += 6; break;
      case 'domain': R.pos[1].v += 0.4; R.rot[2].v -= 2; break;
      case 'finisher': R.pos[0].v += 1.2; L.pos[0].v -= 1.2; R.pos[2].v -= 0.8; L.pos[2].v -= 0.8; break;
      default: break;
    }
  }
  play(key) { globalThis.__rigs?.ren?.anim?.play(key === 'red' ? 'sign_red' : key === 'blue' ? 'sign_blue' : key === 'guard' ? 'sign_guard' : key === 'slash' ? 'sign_slash' : key === 'domain' ? 'sign_domain' : key === 'finisher' ? 'finisher' : key); this.active = key; this.t = 0; this.kick = 1; this.impulse(key); if (this.rig?.play(key, { once: true, fade: 0.08 })) this.rigBusy = 1.1; }

  /** Supplied first-person arms GLB (CHR_001_FP) replaces the TEMPORARY procedural hands. */
  attachRig(rig) {
    this.rig = rig;
    this.R.root.visible = false;
    this.L.root.visible = false;
    rig.root.position.set(...(rig.def.offset || [0, -0.32, -0.38]));
    this.root.add(rig.root);
    rig.play('idle');
  }
  setHint(sign) { this.hint = ({ fist: 'guard', palm: 'red', v: 'slash', l: 'blue' })[sign] ?? sign; }
  setVisible(v) { this.root.visible = v; }

  update(dt, { bob = 0, speed = 0, reduced = false, turnX = 0, turnY = 0, aspect = 1.6 } = {}) {
    this.time += dt;
    // portrait phones: a narrow view and a tall HUD at the bottom. Bring the hands in from the edges and up above
    // the technique cards, or Ren's casting happens entirely off screen.
    const tall = clamp((0.95 - aspect) / 0.45);
    const fx = 1 - 0.68 * tall, fy = -0.02 * tall, fz = 0.0 * tall;
    this.flinchT = Math.max(0, (this.flinchT || 0) - dt * 2.2);
    const fl = this.flinchT || 0;
    // lean spring
    this.leanX = this.leanX || 0; this.leanV = this.leanV || 0;
    this.leanV += (-120 * this.leanX - 14 * this.leanV) * dt; this.leanX += this.leanV * dt;
    // weighted sway: the hands lag behind camera turns on a spring, then settle (less when reduce motion is on)
    this.sw = this.sw || { x: 0, y: 0, vx: 0, vy: 0 };
    const sw = this.sw, k = reduced ? 0.3 : 1;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      sw.vx += (-110 * sw.x - 12 * sw.vx - turnX * 0.9 * k) * h; sw.x += sw.vx * h;
      sw.vy += (-110 * sw.y - 12 * sw.vy - turnY * 0.9 * k) * h; sw.y += sw.vy * h;
    }
    sw.x = clamp(sw.x, -0.06, 0.06); sw.y = clamp(sw.y, -0.05, 0.05);
    if (this.rig) {
      this.rig.update(dt);
      this.rigBusy = (this.rigBusy || 0) - dt;
      if (this.rigBusy <= 0 && this.rig.current?.name !== 'idle') this.rig.play('idle', { fade: 0.25 });
      this.rig.root.position.y = (this.rig.def.offset?.[1] ?? -0.32) + Math.sin(bob) * 0.006 * speed;
    }
    this.t += dt;
    this.kick = Math.max(0, this.kick - dt * 3.4);
    const act = this.active && this.t < HOLD[this.active] ? this.active : null;
    if (!act && this.active) { this.relT = 0.5; this._relKey = this.active; }
    this.relT = Math.max(0, (this.relT || 0) - dt);
    if (!act) this.active = null;
    const key = act || (this.hint && POSES[this.hint] ? this.hint : null);
    const rate = act ? (act === 'slash' || act === 'red' ? 30 : 22) : 12; // snappier tracking for the fast casts
    for (const h of [this.R, this.L]) {
      const idle = h.side > 0 ? IDLE.R : IDLE.L;
      const pose = key ? POSES[key][h.side > 0 ? 'R' : 'L'] : idle;
      const c = h.cur;
      let ox = 0, oy = 0, oz = 0;
      if (act === 'slash' && h.side > 0) {
        // anticipation: cock the hand out and up, then a fast cut across with follow-through
        const p = clamp(this.t / HOLD.slash);
        if (p < 0.16) { const w = p / 0.16; ox = 0.06 + 0.1 * w; oy = 0.05 * w; }
        else { const q = clamp((p - 0.16) / 0.4), e = 1 - (1 - q) ** 3; ox = 0.16 - 0.46 * e; oy = 0.05 + 0.06 * Math.sin(q * Math.PI) - 0.08 * e; }
      }
      if (act === 'red' && h.side > 0) {
        // draw back a beat, then thrust past the rest pose and settle
        const e = this.t - 0.06;
        oz = e < 0 ? 0.05 * (this.t / 0.06) : -0.08 * Math.exp(-e * 5) + 0.05 * Math.exp(-e * 45);
      }
      if (act === 'blue') {
        // L-sign: a small coil back, then the hand eases forward and holds, so the pull of the black hole reads in the wrist
        const q = clamp(this.t / HOLD.blue);
        oz = q < 0.15 ? 0.04 * (q / 0.15) : -0.06 * Math.sin(clamp((q - 0.15) / 0.85) * Math.PI);
        if (h.side > 0) oy += 0.012 * Math.sin(q * Math.PI);
      }
      if (act === 'guard') {
        // brace: the fists drop a touch on the instant of impact, then bounce back up and tighten
        const q = this.t; oy += (-0.035 * Math.exp(-q * 9) + 0.018 * Math.exp(-q * 4) * Math.sin(q * 22)) * (q < 0.6 ? 1 : 0);
        ox += -h.side * 0.015 * Math.exp(-q * 7);
      }
      if (act === 'domain' || act === 'finisher') oz = -0.03 * Math.sin(this.time * 30) * (1 - clamp(this.t / HOLD[act]));
      // the off hand answers the casting hand: pulls back to balance a thrust, braces for a cut
      if (act && h.side < 0 && (act === 'red' || act === 'blue' || act === 'slash')) {
        const q = clamp(this.t / HOLD[act]), w = Math.sin(q * Math.PI);
        oz += 0.05 * w; oy -= 0.02 * w; ox += (act === 'slash' ? 0.04 : -0.02) * w;
      }
      if (!act && this.relT > 0) { const rr = this.relT / 0.5; oy -= 0.03 * rr * rr * (h.side > 0 ? 1 : 0.5); oz += 0.02 * rr; }
      const breathe = Math.sin(this.time * 1.6 + (h.side > 0 ? 0 : 1.3));
      const reach = key ? 0 : 1;
      // walking: a figure-eight, opposite hands out of phase
      const walk = speed * (h.side > 0 ? 1 : -1);
      const wx = Math.sin(bob) * 0.008 * walk, wy = -Math.abs(Math.sin(bob)) * 0.014 * speed;
      // flinch: up toward the face, tremble
      const fxl = fl * fl, shake = Math.sin(this.time * 70 + h.side) * 0.006 * fxl;
      // constant micro-motion: a faint tremor (stronger while a sign is held under tension) and a slow pulse
      const tr = key ? 0.0011 : 0.0006, trx = Math.sin(this.time * 9.3 + h.side * 2) * tr + Math.sin(this.time * 17.1 + h.side) * tr * 0.5, try_ = Math.sin(this.time * 7.7 + 1 + h.side) * tr + Math.sin(this.time * 13.9) * tr * 0.5;
      const px = (pose.pos[0] + ox) * fx - h.side * 0.07 * fxl + wx + this.leanX * 0.05 + trx;
      const py = pose.pos[1] + oy + fy + breathe * 0.004 * reach + wy + 0.12 * fxl + shake + try_;
      const pz = pose.pos[2] + oz + fz + 0.08 * fxl;
      const S = h.sp;
      if (!S.inited) { S.inited = true; S.pos.forEach((q, i) => { q.x = c.pos.getComponent(i); }); S.rot.forEach((q, i) => { q.x = [c.rot.x, c.rot.y, c.rot.z][i]; }); S.curl.forEach((q, i) => { q.x = c.curl[i]; }); }
      c.pos.x = spr(S.pos[0], px, rate, dt);
      c.pos.y = spr(S.pos[1], py, rate, dt);
      c.pos.z = spr(S.pos[2], pz, rate, dt);
      c.rot.x = spr(S.rot[0], pose.rot[0], rate, dt);
      c.rot.y = spr(S.rot[1], pose.rot[1], rate, dt);
      c.rot.z = spr(S.rot[2], pose.rot[2] + (act === 'slash' && h.side > 0 ? (this.t / HOLD.slash < 0.16 ? -0.35 * (this.t / HOLD.slash / 0.16) : 0.75 * Math.sin(clamp((this.t / HOLD.slash - 0.16) / 0.6) * Math.PI)) : 0), act === 'slash' ? 30 : rate, dt);
      // fingers close in a wave (index leads, pinky trails) and fidget a little at rest
      for (let i = 0; i < 5; i++) {
        const flex = key ? 0 : Math.max(0, Math.sin(this.time * 0.21 + h.side * 3 + i * 0.35)) ** 12 * 0.22;
        const fidget = Math.sin(this.time * (key ? 6.1 + i * 0.9 : 0.7 + i * 0.23) + i * 1.7 + h.side) * (key ? 0.012 : 0.06) + flex;
        c.curl[i] = Math.max(-0.12, Math.min(1.12, spr(S.curl[i], clamp(pose.curl[i] + fidget + fxl * 0.4), rate * (1.5 - i * 0.12), dt, 0.6)));
      }
      c.spread = damp(c.spread, pose.spread, rate, dt);

      h.root.position.copy(c.pos);
      h.root.scale.setScalar(1 - 0.3 * tall);
      h.root.position.x += this.sw.x; h.root.position.y += this.sw.y;
      const wshift = key ? 0 : Math.sin(this.time * 0.55 + h.side) * 0.025;
      h.root.rotation.set(c.rot.x + 0.1 * tall - this.sw.y * 2 + fxl * 0.5 + wshift * 0.6, c.rot.y + this.sw.x * 1.5, c.rot.z + this.sw.x * 2.5 - h.side * fxl * 0.4 + this.leanX * 0.6 + wshift - (this.flinchDir || 0) * fxl * 0.25);
      // arm: wrist point in camera space, then both tubes follow it
      { h.root.updateMatrix(); const back = new THREE.Vector3(0, -1, 0).applyEuler(h.root.rotation);
        const wrist = new THREE.Vector3(0, -0.03, 0).applyEuler(h.root.rotation).multiplyScalar(h.root.scale.x).add(h.root.position);
        updateArm(h.arm, wrist, back, dt, this.time, tall); }
      c.out = damp(c.out ?? 0.3, pose.out ?? 0.3, rate, dt);
      c.ctr = damp(c.ctr ?? 1.5, pose.c ?? 1.5, rate, dt);
      h.thumbBase.rotation.z = h.side * (0.5 + c.out);
      // fingers
      for (let f = 0; f < 4; f++) {
        const curl = c.curl[f + 1];
        // relaxed fingers: resting flexion fades out as the finger curls closed or is held stiff for a sign; a slow per-finger sway on top
        const relax = clamp(1 - Math.abs(curl) * 1.4) * (key === 'slash' || key === 'finisher' ? 0.45 : 1);
        const fj = h.fingers[f], ph = fj.ph, sway = Math.sin(this.time * (0.9 + f * 0.17) + ph) * 0.05 * fj.amp * relax;
        const spread = (f - c.ctr) * c.spread * 0.2 * (1 - curl) + SPLAY[f] * relax * (key ? 0.5 : 1);
        fj.forEach((j, k) => {
          j.rotation.x = -(curl * BEND[k] + REST[k] * RESTF[f] * relax) + sway * (1 + k * 0.5);
          j.rotation.z = k === 0 ? -spread * h.side : Math.sin(this.time * 0.7 + ph + k) * 0.012 * relax;
        });
      }
      const tc = c.curl[0];
      h.thumb[0].rotation.set(-tc * 0.55, 0, 0);
      h.thumb[1].rotation.set(-tc * 1.0, 0, 0);
      h.thumb[0].rotation.y = -h.side * tc * 0.5;
      // sigil glow
      const col = act ? COLORS[act] : key ? COLORS[key] : 0xb68cff;
      h.ringMat.color.setHex(col).multiplyScalar(act ? 3.2 : 2.0);
      const on = act && (act !== 'red' && act !== 'blue' && act !== 'slash' ? true : h.side > 0);
      h.aura.material.color.setHex(col);
      h.aura.material.opacity = damp(h.aura.material.opacity, on ? 0.42 : 0, 14, dt); // was 0.9: a palm-sized glow, not a mist between the camera and the boss
      h.aura.scale.setScalar(0.24 + this.kick * 0.28);
      // energy gathers between the fingers: motes spiral in toward the palm while a sign is held, then flash out
      { const chg = on ? clamp(1 - this.t / HOLD[act]) : 0, kk = this.kick;
        h.motes.forEach((m, i) => {
          const ph = this.time * (1.4 + i * 0.11) + i * 0.7, rr = (0.05 + 0.05 * ((ph * 0.5) % 1)) * (1 - 0.6 * chg) + kk * 0.06 * (i % 3);
          m.position.set(Math.cos(ph * 3) * rr, 0.115 + Math.sin(ph * 2) * 0.035 * (1 + kk), -0.045 + Math.sin(ph * 3) * rr * 0.6);
          m.material.color.setHex(col);
          m.material.opacity = damp(m.material.opacity, on ? (0.35 + 0.65 * chg) * (0.5 + 0.5 * Math.sin(ph * 5)) + kk * 0.5 : 0, 10, dt);
          m.scale.setScalar(0.03 + 0.03 * chg + kk * 0.04);
        }); }
    }
  }
}
