import * as THREE from 'three';
import { std, glow, glowSprite, damp, clamp } from './util.js';

const SKIN = 0xd49a86;
const SEGS = [0.04, 0.028, 0.022];
const FINGER_LEN = [1, 1.1, 1.0, 0.8]; // index, middle, ring, pinky
const BEND = [1.25, 1.45, 1.0];

function makeHand(side) {
  const root = new THREE.Group();
  const skin = std(SKIN, { roughness: 0.55, emissive: 0x2a0a08 });
  const sleeveMat = std(0x120c1a, { roughness: 0.7 });
  const trimMat = glow(0xd0182a, 1.5);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.092, 0.03), skin);
  palm.position.y = 0.046;
  root.add(palm);
  const knuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.0155, 0.07, 3, 8), skin);
  knuckle.rotation.z = Math.PI / 2;
  knuckle.position.set(0, 0.092, 0);
  root.add(knuckle);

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

  return { root, sleeve, fingers, thumb, ring, ringMat, aura, side, cur: { pos: new THREE.Vector3(), rot: new THREE.Euler(), curl: [0.4, 0.35, 0.4, 0.45, 0.5], spread: 0.3 } };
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
    R: { pos: [0.03, -0.1, -0.52], rot: [-1.5, 0, 0.95], curl: [0.9, 0, 0, 1, 1], spread: 0 },
    L: { pos: [-0.03, -0.1, -0.54], rot: [-1.5, 0, -0.95], curl: [0.9, 0, 0, 1, 1], spread: 0 },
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

  play(key) { this.active = key; this.t = 0; this.kick = 1; if (this.rig?.play(key, { once: true, fade: 0.08 })) this.rigBusy = 1.1; }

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

  update(dt, { bob = 0, speed = 0, reduced = false, turnX = 0, turnY = 0 } = {}) {
    this.time += dt;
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
      const breathe = Math.sin(this.time * 1.6 + (h.side > 0 ? 0 : 1.3));
      const reach = key ? 0 : 1;
      c.pos.x = damp(c.pos.x, pose.pos[0] + ox, rate, dt);
      c.pos.y = damp(c.pos.y, pose.pos[1] + oy + breathe * 0.004 * reach - Math.abs(Math.sin(bob)) * 0.012 * speed, rate, dt);
      c.pos.z = damp(c.pos.z, pose.pos[2] + oz, rate, dt);
      c.rot.x = damp(c.rot.x, pose.rot[0], rate, dt);
      c.rot.y = damp(c.rot.y, pose.rot[1], rate, dt);
      c.rot.z = damp(c.rot.z, pose.rot[2] + (act === 'slash' && h.side > 0 ? (this.t / HOLD.slash < 0.16 ? -0.35 * (this.t / HOLD.slash / 0.16) : 0.75 * Math.sin(clamp((this.t / HOLD.slash - 0.16) / 0.6) * Math.PI)) : 0), act === 'slash' ? 30 : rate, dt);
      for (let i = 0; i < 5; i++) c.curl[i] = damp(c.curl[i], pose.curl[i], rate * 1.2, dt);
      c.spread = damp(c.spread, pose.spread, rate, dt);

      h.root.position.copy(c.pos);
      h.root.position.x += this.sw.x; h.root.position.y += this.sw.y;
      h.root.rotation.set(c.rot.x - this.sw.y * 2, c.rot.y + this.sw.x * 1.5, c.rot.z + this.sw.x * 2.5);
      // When the wrist pitches forward (palm thrust, L-sign, seals) the forearm points back at the lens. A full-length
      // sleeve then ends a few cm from the camera and blots out the enemy as a giant black disc. Shorten it with pitch,
      // keeping the cuff end fixed at the wrist.
      if (h.sleeve) {
        const pitch = -h.root.rotation.x;
        const t = clamp((pitch - 1.08) / 0.32); const s = 1 - 0.7 * t * t * (3 - 2 * t);
        h.sleeve.scale.y = s; h.sleeve.position.y = 0.05 - 0.35 * s;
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
