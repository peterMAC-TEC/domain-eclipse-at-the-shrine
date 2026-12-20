import * as THREE from 'three';
import { std, glow, glowSprite, damp, clamp } from './util.js';
import { Spring } from './motion.js';

/** underdamped follow: reaches the target as fast as damp(rate) but settles with a little overshoot, so poses "land" */
const spr = (sp, target, rate, dt, z = 0.74) => { sp.k = (rate * 1.15) ** 2; sp.c = 2 * z * Math.sqrt(sp.k); return sp.step(target, dt); };

const SKIN = 0xd49a86;
const SEGS = [0.04, 0.028, 0.022];
const FINGER_LEN = [1, 1.1, 1.0, 0.8]; // index, middle, ring, pinky
const BEND = [1.25, 1.45, 1.0];

function makeHand(side) {
  const root = new THREE.Group();
  const skin = std(SKIN, { roughness: 0.55, emissive: 0x2a0a08 });
  const sleeveMat = std(0x120c1a, { roughness: 0.7 });
  const trimMat = glow(0xd0182a, 1.5);

  // palm: a rounded slab (heel of the hand thicker than the fingers' base), not a box
  const palmGeo = new THREE.SphereGeometry(0.5, 16, 12);
  palmGeo.scale(0.088, 0.1, 0.034);
  const palm = new THREE.Mesh(palmGeo, skin);
  palm.position.set(0, 0.046, 0);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8).scale(0.06, 0.045, 0.034), skin);
  heel.position.set(-side * 0.012, 0.012, 0.004);
  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.03, 4, 10).scale(1.25, 1, 0.75), skin);
  wrist.position.y = -0.012;
  root.add(palm, heel, wrist);
  // forearm wraps: cloth bands between the wrist and the sleeve (a shinobi's bound arms)
  const wrapMat = std(0xe6dcc8, { roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.031 + i * 0.004, 0.029 + i * 0.004, 0.022, 12), wrapMat);
    band.position.y = -0.04 - i * 0.022;
    band.rotation.z = (i % 2 ? 0.12 : -0.1) * side;
    root.add(band);
  }
  const knuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.0155, 0.07, 3, 8), skin);
  knuckle.rotation.z = Math.PI / 2;
  knuckle.position.set(0, 0.092, 0);
  root.add(knuckle);

  const nailMat = std(0xf0c6b6, { roughness: 0.3 });
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const baseX = side * (-0.03 + i * 0.02);
    let parent = new THREE.Group();
    parent.position.set(baseX, 0.092, 0);
    root.add(parent);
    const joints = [];
    for (let j = 0; j < 3; j++) {
      const len = SEGS[j] * FINGER_LEN[i];
      const joint = new THREE.Group();
      const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095 - j * 0.0008, len, 3, 8), skin);
      seg.position.y = len / 2;
      joint.add(seg);
      if (j === 2) { // fingernail
        const nail = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6).scale(0.014, 0.012, 0.004), nailMat);
        nail.position.set(0, len * 0.75, 0.0075);
        joint.add(nail);
      }
      parent.add(joint);
      joints.push(joint);
      const next = new THREE.Group();
      next.position.y = len;
      joint.add(next);
      parent = next;
    }
    fingers.push(joints);
  }
  // thumb
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-side * 0.04, 0.018, 0.002);
  thumbBase.rotation.z = side * 0.75;
  root.add(thumbBase);
  const thumb = [];
  let tp = thumbBase;
  [0.034, 0.03].forEach((len, j) => {
    const joint = new THREE.Group();
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115 - j * 0.0012, len, 3, 8), skin);
    seg.position.y = len / 2;
    joint.add(seg);
    tp.add(joint);
    thumb.push(joint);
    const next = new THREE.Group();
    next.position.y = len;
    joint.add(next);
    tp = next;
  });

  // sleeve + sigil ring
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.1, 0.7, 14, 1, true), sleeveMat);
  sleeve.material.side = THREE.DoubleSide;
  sleeve.position.y = -0.3;
  // cloth folds: a few vertices pushed in so the sleeve is not a perfect tube
  { const pa = sleeve.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const a = Math.atan2(pa.getZ(i), pa.getX(i)); const f = 1 + Math.sin(a * 5 + pa.getY(i) * 9) * 0.06; pa.setX(i, pa.getX(i) * f); pa.setZ(i, pa.getZ(i) * f); } sleeve.geometry.computeVertexNormals(); }
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.007, 6, 24), trimMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = -0.0;
  const ringMat = glow(0xb68cff, 2.2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 6, 28), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.045;
  root.add(sleeve, cuff, ring);

  const aura = glowSprite(0xb68cff, 0.5, 0);
  aura.position.set(0, 0.07, 0.04);
  root.add(aura);

  const sp = { pos: [0, 1, 2].map(() => new Spring()), rot: [0, 1, 2].map(() => new Spring()), curl: [0, 1, 2, 3, 4].map(() => new Spring()), inited: false };
  return { sp, root, sleeve, fingers, thumb, ring, ringMat, aura, side, cur: { pos: new THREE.Vector3(), rot: new THREE.Euler(), curl: [0.4, 0.35, 0.4, 0.45, 0.5], spread: 0.3 } };
}

// Poses are expressed in camera space (camera looks down -z).
// curl order: thumb, index, middle, ring, pinky.
const IDLE = {
  R: { pos: [0.27, -0.33, -0.55], rot: [-1.0, -0.15, 0.3], curl: [0.35, 0.35, 0.4, 0.45, 0.5], spread: 0.3 },
  L: { pos: [-0.27, -0.33, -0.55], rot: [-1.0, 0.15, -0.3], curl: [0.35, 0.35, 0.4, 0.45, 0.5], spread: 0.3 },
};
const POSES = {
  red: { // open palm thrust forward (Fireball)
    R: { pos: [0.17, -0.23, -0.66], rot: [-1.55, 0, 0.06], curl: [0, 0, 0, 0, 0], spread: 0.4 },
    L: { pos: [-0.3, -0.32, -0.55], rot: [-1.0, 0.15, -0.3], curl: [0.4, 0.4, 0.45, 0.5, 0.55], spread: 0.3 },
  },
  blue: { // L: index up, thumb out (Singularity)
    R: { pos: [0.17, -0.23, -0.62], rot: [-1.38, 0, 0.06], curl: [0, 0, 1, 1, 1], spread: 0.1 },
    L: { pos: [-0.3, -0.32, -0.55], rot: [-1.0, 0.15, -0.3], curl: [0.4, 0.4, 0.45, 0.5, 0.55], spread: 0.3 },
  },
  guard: { // both fists crossed up front
    R: { pos: [0.075, -0.21, -0.55], rot: [-1.3, 0, 0.55], curl: [0.8, 1, 1, 1, 1], spread: 0 },
    L: { pos: [-0.075, -0.21, -0.57], rot: [-1.3, 0, -0.55], curl: [0.8, 1, 1, 1, 1], spread: 0 },
  },
  slash: { // V: index and middle spread (Sever)
    R: { pos: [0.2, -0.24, -0.6], rot: [-1.4, 0, 0.12], curl: [0.85, 0, 0, 1, 1], spread: 0.55 },
    L: { pos: [-0.3, -0.32, -0.55], rot: [-1.0, 0.15, -0.3], curl: [0.4, 0.4, 0.45, 0.5, 0.55], spread: 0.3 },
  },
  domain: { // Circle: right thumb and index tips touch in a ring held up to the eye, other fingers open
    R: { pos: [0.08, -0.17, -0.55], rot: [-1.45, 0.2, 0.3], curl: [0.55, 0.62, 0.05, 0.1, 0.15], spread: 0.3 },
    L: { pos: [-0.3, -0.32, -0.55], rot: [-1.0, 0.15, -0.3], curl: [0.4, 0.4, 0.45, 0.5, 0.55], spread: 0.3 },
  },
  finisher: {
    R: { pos: [0.07, -0.18, -0.62], rot: [-1.5, 0, 0.95], curl: [0.9, 0, 0, 1, 1], spread: 0 },
    L: { pos: [-0.07, -0.18, -0.64], rot: [-1.5, 0, -0.95], curl: [0.9, 0, 0, 1, 1], spread: 0 },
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
    this.root.add(this.R.root, this.L.root);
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
  flinch(amount = 1) { this.flinchT = Math.min(1, (this.flinchT || 0) + 0.6 * amount); }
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
    const fx = 1 - 0.5 * tall, fy = 0.17 * tall, fz = 0.02 * tall;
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
        oz = e < 0 ? 0.07 * (this.t / 0.06) : -0.17 * Math.exp(-e * 5) + 0.07 * Math.exp(-e * 45);
      }
      if (act === 'blue') oz = -0.05 * Math.sin(clamp(this.t / HOLD.blue) * Math.PI);
      if (act === 'domain' || act === 'finisher') oz = -0.03 * Math.sin(this.time * 30) * (1 - clamp(this.t / HOLD[act]));
      // the off hand answers the casting hand: pulls back to balance a thrust, braces for a cut
      if (act && h.side < 0 && (act === 'red' || act === 'blue' || act === 'slash')) {
        const q = clamp(this.t / HOLD[act]), w = Math.sin(q * Math.PI);
        oz += 0.05 * w; oy -= 0.02 * w; ox += (act === 'slash' ? 0.04 : -0.02) * w;
      }
      const breathe = Math.sin(this.time * 1.6 + (h.side > 0 ? 0 : 1.3));
      const reach = key ? 0 : 1;
      // walking: a figure-eight, opposite hands out of phase
      const walk = speed * (h.side > 0 ? 1 : -1);
      const wx = Math.sin(bob) * 0.008 * walk, wy = -Math.abs(Math.sin(bob)) * 0.014 * speed;
      // flinch: up toward the face, tremble
      const fxl = fl * fl, shake = Math.sin(this.time * 70 + h.side) * 0.006 * fxl;
      const px = (pose.pos[0] + ox) * fx - h.side * 0.07 * fxl + wx + this.leanX * 0.05;
      const py = pose.pos[1] + oy + fy + breathe * 0.004 * reach + wy + 0.12 * fxl + shake;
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
        const fidget = key ? 0 : Math.sin(this.time * (0.7 + i * 0.23) + i * 1.7 + h.side) * 0.06;
        c.curl[i] = Math.max(-0.12, Math.min(1.12, spr(S.curl[i], clamp(pose.curl[i] + fidget + fxl * 0.4), rate * (1.5 - i * 0.12), dt, 0.6)));
      }
      c.spread = damp(c.spread, pose.spread, rate, dt);

      h.root.position.copy(c.pos);
      h.root.scale.setScalar(1 - 0.12 * tall);
      h.root.position.x += this.sw.x; h.root.position.y += this.sw.y;
      h.root.rotation.set(c.rot.x + 0.42 * tall - this.sw.y * 2 + fxl * 0.5, c.rot.y + this.sw.x * 1.5, c.rot.z + this.sw.x * 2.5 - h.side * fxl * 0.4 + this.leanX * 0.6);
      // When the wrist pitches forward (palm thrust, L-sign, seals) the forearm points back at the lens. A full-length
      // sleeve then ends a few cm from the camera and blots out the enemy as a giant black disc. Shorten it with pitch,
      // keeping the cuff end fixed at the wrist.
      if (h.sleeve) {
        const pitch = -h.root.rotation.x;
        const t = clamp((pitch - 1.08) / 0.32); const s = 1 - 0.7 * t * t * (3 - 2 * t);
        const sl = s * (1 - 0.55 * tall) * (act && h.side > 0 ? 0.6 : 1); // the casting arm: show the hand, not a sleeve tunnel
        h.sleeve.scale.y = sl; h.sleeve.position.y = 0.05 - 0.35 * sl;
      }
      // fingers
      for (let f = 0; f < 4; f++) {
        const curl = c.curl[f + 1];
        const spread = (f - 1.5) * c.spread * 0.12 * (1 - curl);
        h.fingers[f].forEach((j, k) => {
          j.rotation.x = -curl * BEND[k];
          j.rotation.z = k === 0 ? -spread * h.side : 0;
        });
      }
      const tc = c.curl[0];
      h.thumb[0].rotation.set(-tc * 0.55, 0, 0);
      h.thumb[1].rotation.set(-tc * 1.0, 0, 0);
      h.thumb[0].rotation.y = -h.side * tc * 0.5;
      // sigil glow
      const col = act ? COLORS[act] : key ? COLORS[key] : 0xb68cff;
      h.ringMat.color.setHex(col).multiplyScalar(act ? 3.2 : 2.0);
      h.ring.rotation.z += dt * (act ? 6 : 1.2);
      const on = act && (act !== 'red' && act !== 'blue' && act !== 'slash' ? true : h.side > 0);
      h.aura.material.color.setHex(col);
      h.aura.material.opacity = damp(h.aura.material.opacity, on ? 0.9 : 0, 14, dt);
      h.aura.scale.setScalar(0.35 + this.kick * 0.5);
    }
  }
}
