import * as THREE from 'three';
import { std, glow, additive, glowSprite, paperTexture, damp, lerp, clamp, smooth, rng } from './util.js';
import { sculptGeo, sculptMat } from './sculpt.js';
import { Spring, Spring3, Chain } from './motion.js';

const ease = (t) => t * t * (3 - 2 * t);
/**
 * Telegraph pose curve: the boss snaps most of the way into its wind-up early (so the threat reads at once), then
 * creeps the last stretch under tension until the strike releases. Pair with `tremble` for the held beat.
 */
const windup = (t) => (t < 0.55 ? 0.82 * (1 - (1 - t / 0.55) ** 3) : 0.82 + 0.18 * ease((t - 0.55) / 0.45));
/** a small shiver while a strike is held back, growing toward release */
const tremble = (tg, t) => (tg ? Math.sin(t * 47) * 0.018 * Math.max(0, (tg.p - 0.6) / 0.4) : 0);
const rageLvl = (s) => (s.phase || 1) - 1;

/** A cloth ribbon (sash tail, scarf end) hung from a bone: nested segments driven by a spring chain. */
class Streamer {
  constructor(bone, { pos = [0, 0, 0], w = 0.07, seg = 0.14, n = 4, mat, yaw = 0, k = 60, c = 6 }) {
    this.root = new THREE.Group();
    this.root.position.set(...pos);
    this.root.rotation.y = yaw;
    bone.add(this.root);
    this.segs = [];
    let parent = this.root;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.position.y = i ? -seg : 0;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * (1 - i * 0.12), seg * 1.06), mat);
      m.position.y = -seg / 2;
      g.add(m);
      parent.add(g);
      this.segs.push(g);
      parent = g;
    }
    this.chain = new Chain(n, { k, c, taper: 0.9, follow: 0.9 });
  }
  /** pitch>0 streams backward; yaw>0 swings the free end toward +x */
  update(dt, pitch, yaw, t, flutter = 0.06) {
    const out = this.chain.step([pitch, yaw], (i) => [0.05 + Math.sin(t * 3.1 + i * 0.9) * flutter, Math.sin(t * 2.3 + i * 1.3) * flutter * 0.6], dt);
    this.segs.forEach((g, i) => { g.rotation.x = out[i][0]; g.rotation.z = out[i][1]; });
  }
}
/**
 * A swept ribbon behind a moving blade: world-space samples of the edge (base + tip) fade out with age, so every cut leaves
 * a real arc that matches the animation instead of a canned decal.
 */
class BladeTrail {
  constructor(n = 18, color = 0x7ad8ff) {
    this.n = n;
    this.pts = [];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.col = new THREE.Color(color);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3();
  }
  /** blade: Object3D whose local +Y runs along the edge. active: sampling on. */
  update(dt, blade, active, len = 1.17) {
    if (active) {
      this.a.set(0, len * 0.62, 0); this.b.set(0, len, 0);
      blade.localToWorld(this.a); blade.localToWorld(this.b);
      this.pts.unshift({ a: this.a.clone(), b: this.b.clone(), age: 0 });
      if (this.pts.length > this.n) this.pts.pop();
    }
    for (const p of this.pts) p.age += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].age > 0.28) this.pts.pop();
    const pos = this.mesh.geometry.attributes.position, col = this.mesh.geometry.attributes.color;
    const m = this.pts.length;
    this.mesh.visible = m > 1;
    if (m < 2) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, m - 1)];
      const f = i < m ? Math.max(0, 1 - p.age / 0.28) ** 1.5 : 0;
      pos.setXYZ(i * 2, p.a.x, p.a.y, p.a.z); pos.setXYZ(i * 2 + 1, p.b.x, p.b.y, p.b.z);
      col.setXYZ(i * 2, 0, 0, 0); col.setXYZ(i * 2 + 1, this.col.r * f * 1.3, this.col.g * f * 1.3, this.col.b * f * 1.3);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }
}
/** chest orientation of a rig in its own frame as pitch/roll, used as the "inertia" source for cloth */
const _e = new THREE.Euler();
function torsoAngles(rig) {
  const q = rig.anim?.skel?.chestQ;
  if (!q) return [0, 0];
  _e.setFromQuaternion(q, 'YXZ');
  return [_e.x, _e.z];
}

function limb(len, rTop, rBot, mat, open = false) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 10, 1, open), mat);
  m.position.y = -len / 2;
  return m;
}

/** Shared base: every actor has a root group, a kick (strike lunge) and a hurt flash. */
class Actor {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.kick = 0;
    this.hurt = 0;
    // spring state: kick snaps out and springs back with a little overshoot; recoil is the knockback from your hits
    this._kPrev = 0; this._kv = 0;
    this.recoil = 0; this._rv = 0; this.tilt = 0;
    this.time = Math.random() * 10;
    this.flashMats = [];
  }
  /**
   * Swap the TEMPORARY procedural body for a loaded GLB rig (see render/characters.js). Procedural meshes are hidden,
   * except the `keep` subtrees (pure VFX such as lightning or clones), so effects keep working on top of the model.
   */
  attachRig(rig, { keep = [] } = {}) {
    const keepSet = new Set();
    keep.forEach((k) => k?.traverse((o) => keepSet.add(o)));
    (this.root || this.group).traverse((o) => { if (o.isMesh && !keepSet.has(o)) o.visible = false; });
    this.group.add(rig.root);
    // the rig shares the hurt flash
    rig.scene.traverse((o) => {
      if (o.isMesh && o.material?.emissive) { o.material = o.material.clone(); this.flashMats.push(o.material); }
    });
    this.rig = rig;
    rig.play('idle');
  }

  /** footwork speed the stage applies after update() (circling, lunges), in the actor's own frame; smoothed */
  measureMotion(dt) {
    const ap = this._recoilApplied;
    const X = (ap?.x || 0) + (this.offX || 0), Z = (ap?.z || 0);
    if (this._mx !== undefined && dt > 1e-4) {
      this.vx = damp(this.vx || 0, Math.max(-5, Math.min(5, (X - this._mx) / dt)), 10, dt);
      this.vz = damp(this.vz || 0, Math.max(-5, Math.min(5, (Z - this._mz) / dt)), 10, dt);
    }
    this._mx = X; this._mz = Z;
    this.speed = Math.hypot(this.vx || 0, this.vz || 0);
    return this.speed;
  }
  /** rising edge of the kick spring (a blow just landed): true once per strike */
  kickEdge() {
    if (this.kick > 0.3 && !this._kEdge) { this._kEdge = true; return true; }
    if (this.kick < 0.12) this._kEdge = false;
    return false;
  }

  /** Lunge depth with a per-frame travel cap (0.3 m), so no strike or frame hitch can teleport a boss at the camera. */
  stepZ(target) {
    const z = this._lz ?? target;
    this._lz = z + Math.max(-0.3, Math.min(0.3, target - z));
    return this._lz;
  }

  /** Knockback impulse from a landed hit (strength ~0.3 light .. 1.2 heavy). */
  knock(strength = 0.6) { this._rv -= strength * 7; }

  tickCommon(dt) {
    if (!this.manualRig) this.rig?.update(dt);
    // a blow sets `kick` from outside (often straight to 1). Teleporting a 2.6 m lunge in one frame reads as a pop, so a
    // sudden raise is turned into an impulse the spring then carries: it eases out over ~0.15 s and rings back
    if (this._kPrev !== undefined && this.kick - this._kPrev > 0.25) {
      const d = Math.min(1, this.kick - this._kPrev);
      this.kick = this._kPrev;
      this._kv += d * 10.5;
    }
    // damped springs (sub-stepped so a frame hitch can't blow them up)
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      // lunge: externally raised kick is a displacement; spring back underdamped (~20% overshoot)
      const ka = -95 * this.kick - 9.5 * this._kv;
      this._kv += ka * h; this.kick += this._kv * h;
      // knockback: stiffer, slightly bouncier
      const ra = -150 * this.recoil - 13 * this._rv;
      this._rv += ra * h; this.recoil += this._rv * h;
    }
    if (Math.abs(this.kick) < 1e-4 && Math.abs(this._kv) < 1e-3) { this.kick = 0; this._kv = 0; }
    this._kPrev = this.kick;
    this.hurt = Math.max(0, this.hurt - dt * 6.5); // a crisp ~0.15 s hit flash, so the silhouette never washes out
    this.time += dt;
    const c = this.hurtColor || [1.4, 0.35, 0.3];
    const hk = this.hurt * (0.1 + 0.2 * this.hurt); // a rim-weighted tint, never a full-body white-out // sharp spike, short tail (the rim shader pushes it to the silhouette edge)
    for (const m of this.flashMats) m.emissive?.setRGB(hk * c[0], hk * c[1], hk * c[2]);
  }
  track(mat) { this.flashMats.push(mat); return mat; }
  /** Idle gesture scheduler: every few seconds a short, varied behaviour (n cycles 0,1,2) plays while no attack is
   *  telegraphed, so a waiting boss keeps living instead of looping one breath. Returns { on, p (0..1..0), u, n }. */
  idleBeat(dt, allowed, gapMin = 3, gapMax = 7, dur = 1.8) {
    const b = (this._ib ||= { next: 1.5 + Math.random() * 2.5, t: -1, n: Math.floor(Math.random() * 3) });
    if (!allowed) { if (b.t >= 0 && b.t < dur) b.t = Math.min(dur, b.t + dt * 3); else b.t = -1; if (b.t >= dur) b.t = -1; }
    else if (b.t < 0) { b.next -= dt; if (b.next <= 0) { b.t = 0; b.n = (b.n + 1) % 3; } }
    else { b.t += dt; if (b.t >= dur) { b.t = -1; b.next = gapMin + Math.random() * (gapMax - gapMin); } }
    const u = b.t < 0 ? 0 : b.t / dur;
    return { on: b.t >= 0, p: b.t < 0 ? 0 : Math.sin(Math.PI * u), u, n: b.n };
  }
}

// ---------------------------------------------------------------- THE HOLLOW ABBOT
export class Abbot extends Actor {
  constructor() {
    super();
    const robeMat = this.track(std(0x1a1020, { roughness: 0.55, metalness: 0.2 }));
    const trim = glow(0xa040ff, 1.6);
    const bone = std(0xe9dfd0, { roughness: 0.5, emissive: 0x2a1a14 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.55);
    this.group.add(root);

    // sculpted robe (src/render/sculpts.js): bell-shaped with deep folds, sash, collar and prayer beads
    const sculpted = this.track(sculptMat({ roughness: 0.6 }));
    const robe = new THREE.Mesh(sculptGeo('abbot.robe'), sculpted);
    root.add(robe);
    this.robe = robe;
    // void core: a small black eclipse in the chest, ringed in violet
    this.core = new THREE.Group();
    this.core.position.set(0, 1.95, 0.62);
    const hole = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 8, 40), additive(0xc070ff, 2.4, { opacity: 0.95 }));
    this.coreGlow = glowSprite(0xa040ff, 1.6, 0.7);
    this.core.add(this.coreGlow, hole, this.coreRing);
    root.add(this.core);
    // mantle of bone spikes on the shoulders
    for (let i = 0; i < 9; i++) {
      const a = -1.2 + (i / 8) * 2.4;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.55 - Math.abs(i - 4) * 0.04, 5), bone);
      sp.position.set(Math.sin(a) * 0.62, 2.42, Math.cos(a) * 0.18 - 0.1);
      sp.rotation.set(-0.35, 0, -Math.sin(a) * 0.9);
      root.add(sp);
    }
    // void smoke: the hem dissolves into drifting dark wisps
    this.wisps = Array.from({ length: 10 }, (_, i) => {
      const w = glowSprite(i % 3 ? 0x2a0a44 : 0x7a2ad8, 1.2 + (i % 3) * 0.4, 0.5);
      w.material.blending = i % 3 ? THREE.NormalBlending : THREE.AdditiveBlending;
      w.userData.a = (i / 10) * Math.PI * 2;
      root.add(w);
      return w;
    });

    // arms
    this.arms = [-1, 1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.62, 2.3, 0);
      const sleeve = new THREE.Mesh(sculptGeo('abbot.arm'), sculpted);
      sleeve.scale.x = s;
      // elbow: the forearm, cuff and hand hang from their own pivot so the sleeve folds and drags
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.74, 0.03);
      const fore = new THREE.Mesh(sculptGeo('abbot.forearm'), sculpted);
      fore.scale.x = s;
      elbow.add(fore);
      pivot.add(sleeve, elbow);
      root.add(pivot);
      return { pivot, elbow, s };
    });

    // head + mask
    const head = (this.head = new THREE.Group());
    head.position.set(0, 2.95, 0.04);
    head.add(new THREE.Mesh(sculptGeo('abbot.head'), sculpted));
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), glow(0xd070ff, 3));
      eye.position.set(s * 0.1, 0.06, 0.215);
      eye.rotation.z = -s * 0.28;
      const streak = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.2, 0.02), glow(0x8a2ad8, 1.6));
      streak.position.set(s * 0.105, -0.13, 0.245);
      streak.scale.set(0.7, 0.8, 1);
      head.add(eye, streak);
    }
    for (let i = 0; i < 7; i++) {
      const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.004, 0.9 + (i % 3) * 0.2, 4), std(0x07040a));
      strand.position.set(-0.36 + i * 0.12, -0.45, 0.1 - Math.abs(i - 3) * 0.04);
      head.add(strand);
    }
    root.add(head);

    // halo
    this.halo = new THREE.Group();
    this.halo.position.set(0, 2.55, -0.65);
    this.rings = [1.5, 1.9, 2.3].map((r, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025 + i * 0.006, 8, 90), additive(0xff3a2a, 1.6, { opacity: 0.8 }));
      this.halo.add(ring);
      return ring;
    });
    this.frags = Array.from({ length: 9 }, (_, i) => {
      const f = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), glow(0xc070ff, 2));
      f.userData.a = (i / 9) * Math.PI * 2;
      f.userData.r = 1.9 + (i % 3) * 0.28;
      this.halo.add(f);
      return f;
    });
    root.add(this.halo);
    this.aura = glowSprite(0x9a3aff, 9, 0.55);
    this.aura.position.set(0, 2.5, -0.9);
    root.add(this.aura);

    this.lean = 0;
    this.armPose = [{ x: 0, z: 0.2 }, { x: 0, z: 0.2 }];
    this.hover = 0.4;
  }

  /** s: { tg:{key,p}, phase, frozen, awake, power } */
  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const { tg, phase = 1, frozen = false, awake = 1 } = s;
    const tint = phase >= 3 ? 0xe040ff : phase === 2 ? 0xb04aff : 0x8a3aff;
    this.rings.forEach((r, i) => {
      r.material.color.setHex(tint).multiplyScalar(1.6);
      r.rotation.z += dt * (frozen ? 0.05 : (0.35 + i * 0.22 + (tg?.key === 'toll' ? 2.4 : 0)) * (i % 2 ? -1 : 1));
      r.visible = i < Math.max(2, phase);
      r.material.opacity = 0.35 + 0.5 * awake;
    });
    this.frags.forEach((f, i) => {
      const a = f.userData.a + t * (0.5 + (i % 3) * 0.15) * (frozen ? 0.05 : 1);
      f.position.set(Math.cos(a) * f.userData.r, Math.sin(a) * f.userData.r, 0);
      f.rotation.set(t, t * 1.3, 0);
      f.material.color.setHex(tint).multiplyScalar(2);
      f.visible = i < 3 + phase * 2 && awake > 0.5;
    });
    this.aura.material.color.setHex(tint);
    this.coreRing.rotation.z += dt * 2.2;
    this.coreRing.material.color.setHex(tint).multiplyScalar(2.4);
    const pulse = 1 + Math.sin(t * 3) * 0.08 + (tg ? tg.p * 0.5 : 0);
    this.core.scale.setScalar(pulse);
    this.coreGlow.material.color.setHex(tint);
    this.wisps.forEach((w, i) => {
      const a = w.userData.a + t * 0.4;
      const ph = (t * 0.35 + i * 0.1) % 1;
      w.position.set(Math.cos(a) * (1.1 + ph * 0.6), 0.1 - ph * 0.5, Math.sin(a) * (1.1 + ph * 0.6));
      w.material.opacity = Math.sin(ph * Math.PI) * 0.45 * (0.4 + 0.6 * awake);
    });
    this.aura.material.opacity = (0.28 + 0.2 * Math.sin(t * 2.1) + (tg ? tg.p * 0.3 : 0)) * (0.4 + 0.6 * awake);

    // body pose from telegraph
    const A = (this._a ||= {
      elbow: [new Spring3(24, 3), new Spring3(24, 3)], armL: [new Spring(30, 4.8), new Spring(30, 4.8)], armR: [new Spring(30, 4.8), new Spring(30, 4.8)],
      lean: new Spring(26, 5), hover: new Spring(18, 4.5), robe: new Spring3(18, 2.6), head: new Spring3(34, 6),
    });
    let lean = 0, spreadL = 0.22, spreadR = 0.22, fwdL = 0, fwdR = 0, headX = 0, rise = 0;
    const p = tg ? windup(tg.p) : 0;
    // slow menace between attacks: the arms drift apart and together, and every so often the right hand rises in a
    // long, unhurried beckoning gesture while the head tilts to watch
    const still = frozen ? 0 : 1;
    const bk = Math.max(0, Math.sin(((t % 13) / 13) * Math.PI * 2 - 1.2)) ** 3 * still * (tg ? 0 : 1);
    spreadL += Math.sin(t * 0.43) * 0.07 * still; spreadR += Math.sin(t * 0.37 + 2) * 0.07 * still;
    fwdL += Math.sin(t * 0.31 + 1) * 0.06 * still; fwdR += (Math.sin(t * 0.29) * 0.06 + bk * 0.95) * still;
    spreadR -= bk * 0.12;
    const ib = this.idleBeat(dt, !tg && !frozen, 3.5, 7, 2.6);
    if (ib.on) {
      if (ib.n === 0) { spreadL = spreadR = 0.22 - 0.38 * ib.p; fwdL = fwdR = 0.95 * ib.p; headX += 0.2 * ib.p; } // hands drawn into prayer
      else if (ib.n === 1) { spreadL += 0.55 * ib.p; spreadR += 0.55 * ib.p; rise += 0.22 * ib.p; headX -= 0.12 * ib.p; } // slow open-armed breath, rising
      else { fwdL += 0.5 * ib.p; spreadL -= 0.12 * ib.p; headX += 0.08 * ib.p; } // left hand lifts, palm-up
    }
    if (tg) {
      const e = ease(p);
      // anticipation: the arms draw in and the head dips for the first moments, then open into the real pose
      const gather = Math.max(0, 1 - tg.p / 0.22) * Math.min(1, tg.p / 0.05);
      switch (tg.key) {
        case 'descent': spreadL = spreadR = 0.22 + e * 2.65 - gather * 0.4; fwdL = fwdR = -e * 0.35; lean = -0.22 * e + gather * 0.08; rise = e * 0.5; headX = -0.25 * e; break;
        case 'cleave': spreadR = 1.55 * e + 0.2 - gather * 0.3; fwdR = -0.9 * e; spreadL = 0.25; lean = 0.12 * e; headX = 0.1; break;
        case 'rapture': spreadL = spreadR = 0.22 + e * 1.5 - gather * 0.3; fwdL = fwdR = e * 0.35; headX = -0.1 * e; break;
        case 'ward': spreadL = spreadR = -0.25 * e; fwdL = fwdR = e * 1.35; headX = 0.1 * e; break;
        case 'toll': spreadL = spreadR = 0.22 + e * 2.9 - gather * 0.4; fwdL = fwdR = e * 0.15; rise = e * 0.7; headX = -0.3 * e; break;
        case 'sweep': spreadL = spreadR = 0.22 + e * 1.1 - gather * 0.25; fwdL = fwdR = e * 0.6; break;
        default: break;
      }
    }
    // strike snap: arms slam toward the player
    const k = this.kick;
    lean += k * 0.55;
    fwdL += k * 1.5;
    fwdR += k * 1.5;
    spreadL *= 1 - k * 0.7;
    spreadR *= 1 - k * 0.7;
    if (this.kickEdge()) { A.robe.a[0].v -= 3.5; A.hover.v -= 2; A.head.a[0].v += 3; }
    const sway = frozen ? 0 : Math.sin(t * 1.3) * 0.04;
    const ln = A.lean.step(lean, dt);
    const hv = A.hover.step(0.4 + rise + (frozen ? 0 : Math.sin(t * 1.6) * 0.12), dt);
    const [lx, lz] = [A.armL[0].step(fwdL, dt), A.armL[1].step(spreadL + sway, dt)];
    const [rx, rz] = [A.armR[0].step(fwdR, dt), A.armR[1].step(spreadR - sway, dt)];
    this.armPose[0].x = lx; this.armPose[0].z = lz; this.armPose[1].x = rx; this.armPose[1].z = rz;
    this.arms[0].pivot.rotation.set(-lx, 0, -lz);
    this.arms[1].pivot.rotation.set(-rx, 0, rz);
    // elbows: a loose spring per arm. The forearm folds as the arm rises or the body lunges, trails behind every
    // swing, and wobbles a little as the heavy cuff settles, so the sleeve drapes instead of standing out like a pole
    A.elbow.forEach((e, i) => {
      const x = i ? rx : lx, z = i ? rz : lz, sg = i ? 1 : -1;
      const v = e.step([0.32 + Math.max(0, x) * 0.55 + (k * 0.4) + Math.sin(t * 1.5 + i * 1.7) * 0.05, sg * -0.05 + Math.sin(t * 1.1 + i) * 0.03, sg * (-0.12 - z * 0.25) + Math.sin(t * 0.9 + i * 2) * 0.05], dt);
      this.arms[i].elbow.rotation.set(-v[0], v[1], v[2]);
    });
    this.root.position.y = hv - (awake < 1 ? (1 - awake) * 0.35 : 0);
    this.root.rotation.x = ln;
    // slow weight drift: the hovering body lists gently from side to side between attacks
    this.root.rotation.z = tremble(tg, t) * 0.6 + Math.sin(t * 0.27) * 0.025 * still * (1 - p);
    this.root.position.z = this.stepZ(k * 1.3);
    // the robe hangs from the shoulders like a pendulum: it lags every lean and rise, then swings back
    const rb = A.robe.step([-ln * 0.35 - (hv - 0.4) * 0.12 + Math.sin(t * 0.9) * 0.02, 0, -(lz - rz) * 0.05 + Math.sin(t * 0.7 + 1) * 0.025], dt);
    this.robe.rotation.set(rb[0], rb[1], rb[2]);
    this.robe.scale.set(1 + Math.sin(t * 1.1) * 0.008, 1 + Math.sin(t * 0.8 + 1) * 0.012 + (hv - 0.4) * 0.03, 1 + Math.sin(t * 1.1) * 0.008);
    const hd = A.head.step([headX + bk * 0.12 + 0.03 * Math.sin(t * 0.5), Math.sin(t * 0.7) * 0.08 * still + bk * 0.18, Math.sin(t * 0.33) * 0.04 + bk * 0.07], dt);
    this.head.rotation.set(hd[0], hd[1], hd[2]);
  }
}

// ---------------------------------------------------------------- WRAITHS
export class Wraith extends Actor {
  constructor() {
    super();
    // sculpted shroud (src/render/sculpts.js), painted in greys so bodyMat's colour tints it per wraith kind
    this.bodyMat = this.track(sculptMat({ color: 0x1d1626, roughness: 0.6, transparent: true, opacity: 0.95 }));
    const boneMat = this.track(sculptMat({ roughness: 0.5, emissive: 0x201830 }));
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.5);
    this.group.add(root);
    this.cloak = new THREE.Mesh(sculptGeo('wraith.cloak'), this.bodyMat);
    this.mask = new THREE.Mesh(sculptGeo('wraith.mask'), boneMat);
    this.mask.position.set(0, 2.05, 0.22);
    this.mask.rotation.x = 0.1;
    this.eyeMat = glow(0x8cf0ff, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.02), this.eyeMat);
      e.position.set(s * 0.1, 2.11, 0.36);
      e.rotation.z = -s * 0.28;
      root.add(e);
    }
    this.arms = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 0.4, 1.72, 0.05);
      const sleeve = new THREE.Mesh(sculptGeo('wraith.arm'), this.bodyMat);
      sleeve.scale.x = s;
      const claw = new THREE.Mesh(sculptGeo('wraith.claw'), boneMat);
      claw.position.set(0, -1.38, 0.05);
      claw.scale.x = s;
      p.add(sleeve, claw);
      p.userData.claw = claw;
      root.add(p);
      return p;
    });
    // armour plates, visible while the wraith has a shield
    this.plates = new THREE.Group();
    const plateMat = glow(0xffa040, 1.4);
    const shellMat = std(0x5a4a60, { metalness: 0.55, roughness: 0.35, emissive: 0x1a1020 }); shellMat.side = THREE.DoubleSide;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      // a curved, tapering lame (a shell cut from a cylinder, narrower at the foot) with a glowing arched rim: not a slab
      const R = 0.75;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.62, 0.8, 14, 1, true, -0.34, 0.68), shellMat);
      const rimGeo = new THREE.TorusGeometry(R, 0.022, 5, 12, 0.68); rimGeo.rotateZ(Math.PI / 2 - 0.34);
      const rim = new THREE.Mesh(rimGeo, plateMat);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.4;
      plate.add(rim);
      plate.position.set(Math.sin(a) * (0.95 - R), 1.2, Math.cos(a) * (0.95 - R));
      plate.rotation.y = a;
      this.plates.add(plate);
    }
    root.add(this.cloak, this.mask, this.plates);
    this.glowS = glowSprite(0x8cf0ff, 5, 0.4);
    this.glowS.position.y = 1.4;
    root.add(this.glowS);
    this.kind = 'hollow';
    this.spawn = 0;
  }

  configure(kind) {
    this.kind = kind;
    const c = { hollow: [0x1d1626, 0x8cf0ff, 1.5], swift: [0x10222a, 0x6dffb7, 1.25], armored: [0x2a1c22, 0xffb060, 1.65] }[kind];
    this.bodyMat.color.setHex(c[0]);
    this.eyeMat.color.setHex(c[1]).multiplyScalar(3);
    this.glowS.material.color.setHex(c[1]);
    this.root.scale.setScalar(c[2]);
    this.spawn = 0;
  }

  /** wraiths drift: a slow figure-of-eight, banking into the drift, trailing cloak and arms; a bite rears back, then lunges */
  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    this.spawn = Math.min(1, this.spawn + dt * 1.6);
    const warn = s.warn || 0; // 0..1 as a bite approaches
    const swift = this.kind === 'swift';
    const Wr = (this._wr ||= { seed: Math.random() * 6, bank: new Spring3(30, 5), arm: [new Spring3(36, 5), new Spring3(36, 5)], cloak: new Spring3(20, 3), wrist: [new Spring3(55, 3.2), new Spring3(55, 3.2)], rear: new Spring(60, 6), x: 0 });
    const sp = (swift ? 1.5 : 1) * 0.6;
    const ox = Math.sin(t * 0.7 * sp + Wr.seed) * (swift ? 0.55 : 0.3), oz = Math.sin(t * 1.4 * sp + Wr.seed) * 0.18;
    const vx = (ox - Wr.x) / Math.max(dt, 1e-3); Wr.x = ox;
    // anticipation: it recoils up and back before the bite, then the kick throws it at the player
    const coil = warn * warn * (3 - 2 * warn);
    const rr = Wr.rear.step(coil, dt);
    if (this.kickEdge()) { Wr.cloak.a[0].v -= 4; Wr.arm[0].a[0].v -= 8; Wr.arm[1].a[0].v -= 8; }
    this.root.position.x = ox;
    this.root.position.y = 0.5 + Math.sin(t * (swift ? 4.4 : 2.2)) * 0.18 + (1 - ease(this.spawn)) * 2.5 + rr * 0.55;
    this.root.position.z = this.stepZ(this.kick * 2.2 - rr * 1.0 + oz);
    const bk = Wr.bank.step([this.kick * 0.5 - rr * 0.35 + Math.sin(t * 38) * 0.03 * warn * warn - Math.cos(t * 1.4 * sp + Wr.seed) * 0.04, Math.sin(t * 0.8) * 0.12 - vx * 0.05, -vx * 0.18], dt);
    this.root.rotation.set(bk[0], bk[1], bk[2]);
    this.bodyMat.opacity = 0.35 + 0.6 * ease(this.spawn);
    // the shroud ripples as if in a slow current
    const cl = Wr.cloak.step([Math.sin(t * 1.9 + Wr.seed) * 0.05 + vx * 0.02, 0, Math.sin(t * 1.3) * 0.05 - vx * 0.1], dt);
    this.cloak.rotation.set(cl[0], cl[1], cl[2]);
    this.cloak.scale.set(1 + Math.sin(t * 2.3) * 0.03, 1 + Math.sin(t * 1.7 + 1) * 0.025 - rr * 0.04, 1 + Math.sin(t * 2.3) * 0.03);
    [0, 1].forEach((i) => {
      const sg = i ? 1 : -1;
      const a = Wr.arm[i].step([-0.3 - warn * 1.3 - this.kick - Math.sin(t * 1.7 + i) * 0.08, 0, sg * (0.25 + 0.1 * Math.sin(t * (2 + i * 0.2) + i)) + vx * -0.05 * sg], dt);
      // the arm is not a rod: the sleeve swings with a delay along its length (a lagging, curling wrist) and the claw
      // hooks over as the bite lands, so the lunge reads as a whip rather than a stiff pole
      const w = Wr.wrist[i].step([-(a[0] + 0.3) * 0.9 - warn * 0.5 + this.kick * 1.1 + 0.15 * Math.sin(t * 2.6 + i * 2), 0.12 * Math.sin(t * 1.9 + i), -(a[2] - sg * 0.25) * 0.8 + sg * this.kick * 0.5], dt);
      this.arms[i].rotation.set(a[0], a[1], a[2]);
      this.arms[i].userData.claw.rotation.set(w[0], w[1], w[2]);
      this.arms[i].rotation.x += 0.0;
    });
    this.plates.visible = this.kind === 'armored' && (s.shield ?? 0) > 0;
    this.plates.rotation.y += dt * 0.9;
    this.plates.children.forEach((pl, i) => { pl.rotation.x = Math.sin(t * 1.7 + i * 1.3) * 0.07 + warn * 0.25; pl.position.y = 1.2 + Math.sin(t * 1.3 + i * 2.1) * 0.06; }); // the lames bob and flare as the bite winds up
    this.glowS.material.opacity = 0.3 + warn * 0.5 + this.hurt * 0.5;
  }
}

// ---------------------------------------------------------------- THE FOURFOLD BEAST
// A sealed fox-guardian: one great head, three bone masks bound into its mane (four lives, one body),
// and flame tails that multiply as the fight goes on.
export class Beast extends Actor {
  constructor() {
    super();
    const fur = this.track(std(0x1d1012, { roughness: 0.85 }));
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.5);
    this.group.add(root);
    this.torso = new THREE.Group();
    this.torso.position.y = 1.35;
    // sculpted body (src/render/sculpts.js): one seamless torso with mane, spine ridge and painted ember stripes
    const body = this.track(sculptMat({ roughness: 0.82, emissive: 0x5a1c0c, emissiveIntensity: 0.55 })); // ember undercoat so the fur holds form against the eclipse backlight
    const part = (name) => new THREE.Mesh(sculptGeo(name), body);
    this.torso.add(part('beast.torso'));
    // legs: front and hind shapes, each hanging from its shoulder/hip pivot
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
      const pv = new THREE.Group();
      pv.position.set(sx * 0.82, 0.1, sz > 0 ? 0.95 : -1.35);
      // two segments: the upper hangs from the shoulder/hip, the lower from the elbow/hock, so each leg flexes
      const front = sz > 0;
      const leg = part(front ? 'beast.legFu' : 'beast.legBu');
      leg.scale.x = sx; // mirror the left side
      pv.add(leg);
      const joint = new THREE.Group();
      joint.position.set(0, front ? -0.62 : -0.88, front ? 0.06 : -0.26);
      const low = part(front ? 'beast.legFl' : 'beast.legBl');
      low.scale.x = sx;
      joint.add(low);
      pv.add(joint);
      pv.userData = { sx, sz, joint };
      this.torso.add(pv);
      return pv;
    });
    const flame = (k = 1.4) => glow(0xff6a2a, k);
    // the great head
    this.heads = new THREE.Group();
    this.heads.position.set(0, 0.85, 2.1);
    const head = new THREE.Group();
    head.scale.setScalar(1.22); // a big head reads as a predator, not a pup
    this.heads.add(head);
    head.add(part('beast.head'));
    for (const s of [-1, 1]) {
      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 4), flame(0.8));
      earIn.position.set(s * 0.38, 0.6, 0.06);
      earIn.rotation.set(-0.25, 0, -s * 0.35);
      head.add(earIn);
    }
    this.eyeMat = glow(0xff4a3a, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), this.eyeMat);
      e.scale.set(1.5, 0.5, 0.5);
      e.position.set(s * 0.28, 0.12, 0.5);
      e.rotation.z = -s * 0.35;
      head.add(e);
    }
    // jaw opens for the roar
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.32, 0.25);
    this.jaw.add(part('beast.jaw'));
    const maw = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), flame(2));
    maw.position.set(0, -0.3, 0.92);
    maw.scale.set(1.1, 0.4, 1);
    this.maw = maw;
    head.add(this.jaw, maw);
    this.torso.add(this.heads);
    // three bone masks bound into the mane: the other three lives
    this.masks = [[-1.05, 0.65], [1.05, 0.65], [0, 1.25]].map(([x, y]) => {
      const m = new THREE.Group();
      m.position.set(x, y, 1.38);
      m.add(part('beast.mask'));
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.03), this.eyeMat);
        e.position.set(s * 0.09, 0.06, 0.11);
        e.rotation.z = -s * 0.3;
        m.add(e);
      }
      this.torso.add(m);
      return m;
    });
    // flame tails: chains of shrinking segments ending in a burning tip
    this.tails = [0, 1, 2, 3].map((i) => {
      const base = new THREE.Group();
      base.position.set(-0.45 + i * 0.3, 0.45, -2.0);
      let parent = base;
      const segs = [];
      const rr = (k) => 0.23 * Math.pow(0.78, k); // smooth geometric taper: one flowing tail rather than a chain of beads
      for (let k = 0; k < 6; k++) {
        const seg = new THREE.Group();
        seg.position.set(0, k ? 0.42 : 0, 0);
        const mat = k < 3 ? fur : flame(1.1 + k * 0.25);
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(rr(k + 1), rr(k), 0.44, 10, 1), mat);
        cone.position.y = 0.21;
        const joint = new THREE.Mesh(new THREE.SphereGeometry(rr(k) * 1.02, 10, 8), mat);
        seg.add(cone, joint);
        if (k < 4) for (const sd of [-1, 1]) { // fur tufts along the tail
          const tuft = new THREE.Mesh(new THREE.ConeGeometry(rr(k) * 0.42, 0.3, 5), k < 2 ? fur : flame(1.2 + k * 0.2));
          tuft.position.set(sd * rr(k) * 0.8, 0.28, -0.02); tuft.rotation.z = -sd * 0.9;
          seg.add(tuft);
        }
        parent.add(seg);
        parent = seg;
        segs.push(seg);
      }
      for (let f = 0; f < 3; f++) { // forked flame tip
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7 - f * 0.12, 6), flame(2.2));
        fl.position.set((f - 1) * 0.07, 0.4, 0); fl.rotation.z = (f - 1) * -0.45;
        parent.add(fl);
      }
      const tip = glowSprite(0xff7a2a, 1.4, 0.8);
      tip.position.y = 0.35;
      parent.add(tip);
      base.userData.segs = segs;
      this.torso.add(base);
      return base;
    });
    root.add(this.torso);
    this.aura = glowSprite(0xff3a30, 9, 0.4);
    this.aura.position.set(0, 1.8, 0);
    root.add(this.aura);
  }

  /** weighty prowl, breathing, coil -> pounce / rear -> slam, spring-chain tails that whip and drag */
  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const tg = s.tg;
    const key = tg?.key;
    const p = tg ? windup(tg.p) : 0;
    const sp = this.measureMotion(dt);
    const edge = this.kickEdge();
    const B = (this._m ||= {
      pitch: new Spring(70, 8.5), lift: new Spring(80, 10), roll: new Spring(60, 9), yaw: new Spring(50, 8),
      neck: new Spring(26, 4.4), neckY: new Spring(22, 4), head: new Spring(90, 9), headYaw: new Spring(70, 9), jaw: new Spring(120, 12), legs: [0, 1, 2, 3].map(() => [new Spring(110, 11), new Spring(110, 11)]),
      tails: [0, 1, 2, 3].map(() => new Chain(6, { k: 75, c: 7.5, taper: 0.9, follow: 0.86 })), gait: 0, stretch: new Spring(90, 9), ear: [new Spring(120, 7), new Spring(120, 7)],
    });
    // ---- stance targets by attack: rapture = coil low then pounce; descent = rear up then slam; roar = rear, chest out
    let pitch = 0, lift = 0, headP = 0, jawT = 0.03, fRear = 0, hRear = 0, stretch = 1, tailUp = 0, roll = 0, yaw = 0;
    if (key === 'rapture') { pitch = 0.2 * p; lift = -0.42 * p; headP = 0.3 * p; fRear = 0.25 * p; hRear = -0.5 * p; tailUp = p; yaw = Math.sin(t * 40) * 0.01 * p; }
    else if (key === 'descent') { pitch = -0.55 * p; lift = 0.5 * p; headP = 0.5 * p; fRear = -1.25 * p; hRear = 0.2 * p; tailUp = -0.3 * p; jawT = 0.03 + p * 0.25; }
    else if (key === 'roar') { pitch = -0.6 * p; lift = 0.55 * p; headP = -0.1 * p; fRear = -1.0 * p; hRear = 0.15 * p; jawT = 0.95 * p; stretch = 1 + 0.05 * p; tailUp = 0.5 * p; }
    else if (key) { pitch = -0.2 * p; lift = 0.2 * p; fRear = -0.4 * p; }
    const ib = this.idleBeat(dt, !key && !(s.stagger), 2.6, 6, 2.0);
    let idleYaw = 0, pawL = 0, earFlick = 0;
    if (ib.on) {
      if (ib.n === 0) { headP += 0.42 * ib.p; lift -= 0.12 * ib.p; pitch += 0.06 * ib.p; idleYaw = Math.sin(ib.u * 9) * 0.1 * ib.p; } // low sniff, nose working
      else if (ib.n === 1) { idleYaw = Math.sin(ib.u * Math.PI * 2) * 0.62 * ib.p; headP -= 0.1 * ib.p; earFlick = ib.p; } // slow scan left then right
      else { pawL = ib.p; headP += 0.2 * ib.p; lift -= 0.08 * ib.p; jawT += 0.06 * ib.p; idleYaw = -0.15 * ib.p; } // scrapes a paw, jaw loose
    }
    const k = this.kick;
    if (this._m2 === undefined) this._m2 = key;
    if (edge) { B.tails.forEach((c, i) => c.kick(-7 - i, (i - 1.5) * 4)); B.pitch.v += (this._lastKey === 'descent' || this._lastKey === 'roar') ? 5 : -3.5; B.lift.v += this._lastKey === 'descent' ? -6 : 2.5; }
    if (key) this._lastKey = key;
    pitch += k * (this._lastKey === 'descent' ? 0.55 : -0.28);
    jawT += k * 0.7;
    fRear += k * (this._lastKey === 'descent' ? 1.45 : -0.95);
    hRear += k * (this._lastKey === 'descent' ? 0 : 0.7);
    stretch += k * 0.1;
    // ---- prowl: diagonal pairs swing; breathing; weight rolls onto the planted side
    const amp = 0.25 + Math.min(1, sp / 0.9) * 0.75;
    B.gait += dt * (0.55 + Math.min(2.2, sp * 2.6)) * (key ? 0.2 : 1);
    const g = B.gait;
    const breath = Math.sin(t * 1.7);
    const sway = Math.sin(g);
    const ptc = B.pitch.step(pitch + Math.sin(g * 2) * 0.012 * amp, dt);
    const lf = B.lift.step(lift + Math.abs(Math.sin(g)) * 0.035 * amp - 0.01, dt);
    const rl = B.roll.step(roll + sway * 0.04 * amp, dt);
    const yw = B.yaw.step(yaw + sway * 0.05 * amp + (this.vx || 0) * -0.05, dt);
    this.torso.rotation.set(ptc, yw, rl + tremble(tg, t) * 1.5);
    this.torso.position.y = 1.35 + lf + breath * 0.022;
    const sx = B.stretch.step(stretch, dt);
    this.torso.scale.set(1 + breath * 0.012, 1 + breath * 0.018, sx);
    this.root.position.z = this.stepZ(k * 2.6 + (tg ? -p * (key === 'rapture' ? 0.8 : 0.4) : 0));
    // ---- legs
    this.legs.forEach((l, i) => {
      const { sx: lsx, sz } = l.userData;
      const front = sz > 0;
      const ph = (lsx * sz > 0 ? 0 : Math.PI);
      const swing = Math.sin(g + ph);
      const [rs, ls] = B.legs[i];
      const rot = rs.step((front ? fRear : hRear) + swing * 0.34 * amp * (front ? 1 : 0.8) + (i === 1 ? -pawL * (0.9 + Math.sin(this.time * 14) * 0.35) : 0), dt);
      const lift2 = ls.step(Math.max(0, Math.cos(g + ph)) * 0.16 * amp + (front && key === 'descent' ? p * 0.35 : 0), dt);
      l.rotation.x = rot;
      l.position.y = 0.1 + lift2;
      // the carpus / hock folds as the paw lifts and when the leg rears, and counter-rotates so a planted paw stays flat
      const j = l.userData.joint;
      j.rotation.x = (front ? 1 : -1) * 0 + lift2 * 3.4 - rot * (front ? 0.55 : 0.7) + Math.max(0, -rot) * 0.9 + (front ? 0 : 0.12);
    });
    // ---- head: leads the weight, lags the torso; jaw pants
    // overlap: the head and neck follow the torso a beat late (a slow spring chases the body angle, and the gap is
    // played back as counter-rotation), so every pitch and yaw of the body arrives in the head half a second later
    const nk = B.neck.step(ptc, dt), nkY = B.neckY.step(yw, dt);
    const hp = B.head.step(headP - ptc * 0.55 - (nk - ptc) * 0.9 + Math.sin(t * 1.3) * 0.03 + (this.kick > 0.3 ? 0.2 : 0), dt);
    const hy = B.headYaw.step(-yw * 0.7 - (nkY - yw) * 1.1 + Math.sin(t * 0.43) * 0.1 + (this.vx || 0) * 0.08 + idleYaw, dt);
    this.heads.rotation.set(hp, hy, Math.sin(t * 1.3) * 0.05 - rl * 0.6 + earFlick * Math.sin(t * 9) * 0.04 + idleYaw * 0.2);
    const jw = B.jaw.step(jawT + (breath * 0.5 + 0.5) * 0.025, dt);
    this.jaw.rotation.x = jw * 0.75;
    this.maw.material.color.setRGB(2 + jw * 3, 0.6 + jw, 0.2);
    this.eyeMat.color.setRGB(3 + p * 2, 0.6, 0.5);
    this.heads.scale.setScalar(1 + (key === 'roar' ? p * 0.18 : 0));
    // ---- tails: spring chains; the root whips with the body, drags behind motion, raises when coiled
    const ph = s.phase || 1;
    this.tails.forEach((tl, i) => {
      tl.visible = i < 1 + ph;
      const spread = (i - 1.5) * 0.34;
      const base = [-0.9 - tailUp * 0.7 + Math.sin(t * 1.4 + i) * 0.12 - ptc * 0.5, spread + Math.sin(t * 1.9 + i * 2) * 0.16 + (this.vx || 0) * 0.25 + yw * 0.8];
      const out = B.tails[i].step(base, (n) => [0.17 + Math.sin(t * 2.1 + n) * 0.05 + (n > 2 ? 0.08 : 0), (n % 2 ? 1 : -1) * 0.03], dt);
      tl.rotation.set(out[0][0], 0, out[0][1]);
      tl.userData.segs.forEach((sg, n) => { if (n > 0) { sg.rotation.x = out[n][0]; sg.rotation.z = out[n][1]; } });
    });
    this.masks.forEach((m, i) => { m.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.12 + rl * 0.5; m.rotation.x = (nk - ptc) * (0.6 + i * 0.2); m.position.z = 1.38 + ptc * 0.1; });
    this.aura.material.opacity = 0.2 + (ph - 1) * 0.12 + p * 0.4;
  }
}

// ---------------------------------------------------------------- KAGERO, THE SHADOW HEIR (rival)
export class Rival extends Actor {
  constructor() {
    super();
    this.manualRig = true;
    const metal = std(0xcfd3e4, { metalness: 0.9, roughness: 0.25 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.6);
    this.group.add(root);
    this.body = new THREE.Group();
    root.add(this.body);
    // sculpted body (src/render/sculpts.js): legs, open haori coat, sash, pauldrons, masked face and swept hair in one mesh
    const bodyMat = this.track(sculptMat({ roughness: 0.7 }));
    this.bodyMat = bodyMat;
    this.body.add(new THREE.Mesh(sculptGeo('rival.body'), bodyMat));
    this.eyeMat = glow(0x4ab8ff, 3);
    this.eyeRings = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CircleGeometry(0.032, 14), this.eyeMat);
      e.position.set(s * 0.075, 1.98, 0.178);
      this.body.add(e);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.046, 18), glow(0x140404, 1));
      ring.position.set(s * 0.075, 1.98, 0.18);
      this.body.add(ring);
      this.eyeRings.push(ring);
    }
    // twin scarf tails that stream behind
    this.scarf = new THREE.Group();
    this.scarf.position.set(0, 1.74, -0.16);
    this.scarf.add(new THREE.Mesh(sculptGeo('rival.scarf'), bodyMat));
    this.body.add(this.scarf);
    // arms: pivot at shoulder; the right hand holds a blade
    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    this.armL.position.set(-0.34, 1.66, 0);
    this.armR.position.set(0.34, 1.66, 0);
    for (const [a, sx] of [[this.armL, -1], [this.armR, 1]]) {
      const arm = new THREE.Mesh(sculptGeo('rival.arm'), bodyMat);
      arm.scale.x = sx;
      a.add(arm);
      this.body.add(a);
    }
    this.blade = new THREE.Group();
    this.blade.position.set(0, -0.74, 0);
    // katana: a slightly curved blade (bent box), round tsuba guard and a wrapped grip
    const blGeo = new THREE.BoxGeometry(0.045, 1.15, 0.014, 1, 12, 1);
    const bp = blGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) + 0.575; bp.setZ(i, bp.getZ(i) + 0.05 * (y / 1.15) ** 2); if (bp.getY(i) > 0.5) bp.setX(i, bp.getX(i) * (1 - (bp.getY(i) - 0.5) * 8 * Math.max(0, Math.sign(bp.getX(i))))); }
    blGeo.computeVertexNormals();
    const bl = new THREE.Mesh(blGeo, metal);
    bl.position.y = 0.6;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.018, 16), std(0x2a2a30, { metalness: 0.7, roughness: 0.35 }));
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.26, 8), std(0x1a1d2a, { roughness: 0.9 }));
    grip.position.y = -0.13;
    this.blade.add(bl, guard, grip);
    this.blade.rotation.x = Math.PI / 2;
    this.armR.add(this.blade);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1.15), additive(0x5ac8ff, 1.4, { opacity: 0.55 }));
    edge.position.y = 0.6;
    this.edge = edge;
    this.blade.add(edge);
    // lightning crackles over his body
    this.boltMat = additive(0x6ad0ff, 1.3, { opacity: 0.6 }); // crackle, not a white-out: he must stay readable while charging
    this.bolts = Array.from({ length: 7 }, () => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.45, 0.025), this.boltMat);
      this.body.add(b);
      return b;
    });
    this.boltT = 0;
    // slash arc that sweeps across the screen when he strikes
    this.trailMat = additive(0x6ad0ff, 1.8, { opacity: 0 });
    this.trail = new THREE.Mesh(new THREE.RingGeometry(0.62, 1.3, 28, 1, 0, 1.9), this.trailMat);
    this.trail.position.set(0, 1.5, 0.9);
    this.trail.rotation.z = 0.5;
    this.body.add(this.trail);
    // mirage clones: translucent silhouettes
    this.cloneMat = new THREE.MeshBasicMaterial({ color: 0x1a4a8a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.clones = new THREE.Group();
    [-3.3, -1.7, 1.7, 3.3].forEach((x, i) => {
      const c = new THREE.Group();
      c.add(new THREE.Mesh(sculptGeo('rival.body'), this.cloneMat));
      for (const sx of [-1, 1]) { const arm = new THREE.Mesh(sculptGeo('rival.arm'), this.cloneMat); arm.position.set(sx * 0.34, 1.66, 0); arm.rotation.x = -0.9; arm.scale.x = sx; c.add(arm); }
      c.position.set(x, 0, 0.4 + (i % 2) * 0.5);
      this.clones.add(c);
    });
    root.add(this.clones);
    // substitution log
    this.log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.7, 10), std(0x5b3c22, { roughness: 0.9 }));
    this.log.position.y = 1.1;
    this.log.visible = false;
    root.add(this.log);
    this.subT = 0;
    this.offX = 0;
  }

  attachRig(rig, { weapon = null } = {}) {
    super.attachRig(rig, { keep: [...this.bolts, this.trail, this.log, this.edge] });
    // sword: the supplied katana GLB on the hand socket, else the procedural blade moved onto it (TEMPORARY)
    const kat = !weapon && rig.attachKatana ? rig.attachKatana({ drawn: false }) : null;
    if (kat) {
      // the jointed katana replaces the box blade: the glow edge rides on it and the trail samples its length
      this.blade.visible = false;
      this.blade = kat.held; this.katana = kat;
      this.edge.parent?.remove(this.edge); this.edge.scale.set(0.5, 0.62, 1); this.edge.position.set(0, 0.5, 0.0045); kat.held.add(this.edge);
      rig.anim?.setArmed(false, true);
      if (rig.anim) {
        const tip = new THREE.Vector3(), base = new THREE.Vector3();
        rig.anim.tipFn = () => { // tip height above the foe's ground plane
          rig.scene.updateMatrixWorld(true);
          kat.held.localToWorld(tip.set(0, 0.86, 0));
          this.group.getWorldPosition(base);
          return tip.y - base.y;
        };
      }
    }
    const blade = weapon || this.blade;
    if (!kat && rig.attach(blade, 'handR')) {
      if (weapon) this.blade.visible = false;
      else { blade.position.set(0, 0, 0); blade.rotation.set(Math.PI / 2, 0, 0); { const k = 1.6 / Math.max(1e-3, rig.scene.scale.x); blade.scale.set(k * 0.55, k, k * 0.7); } blade.traverse((o) => { o.visible = true; }); }
    }
    // secondary motion: the scarf and two sash tails are cloth on spring chains, driven by his own movement
    if (rig.anim) {
      const neck = rig.scene.getObjectByName('Neck'), spine = rig.scene.getObjectByName('Spine');
      if (neck && spine) {
        this.scarfPivot = new THREE.Group();
        this.scarfPivot.position.set(0, 0.03, -0.075);
        const sc = new THREE.Mesh(sculptGeo('rival.scarf'), this.bodyMat);
        sc.scale.setScalar(0.62);
        this.scarfPivot.add(sc);
        neck.add(this.scarfPivot);
        const cloth = std(0x1b3a86, { roughness: 0.8, emissive: 0x06142e });
        cloth.side = THREE.DoubleSide;
        this.track(cloth);
        this.sashes = [-1, 1].map((sx) => new Streamer(spine, { pos: [sx * 0.07, -0.03, -0.15], w: 0.075, seg: 0.15, n: 4, mat: cloth, yaw: 0 }));
        this.lag = new Spring3(34, 5);
      }
      this.bladeTrail = new BladeTrail();
    }
    // afterimages become translucent copies of the real model
    this.ghosts = this.clones.children.map((c) => {
      const g = rig.ghost(this.cloneMat);
      g.object.scale.multiplyScalar(1 / 1.6);
      c.add(g.object);
      const idle = rig.clips.get(rig.def.clips?.counter) || rig.clips.get(rig.def.clips?.idle);
      if (idle) g.mixer.clipAction(idle).play();
      return g;
    });
  }

  swap() {
    this.subT = 1;
    this.logX = this.body.position.x;
    // reappear to one side, but always inside the view (on a portrait phone 2.4 x 1.6 m used to land off-screen,
    // which read as "he disappeared after I hit him")
    const reach = Math.min(2.4, ((this.halfW ?? 6) * 0.62) / 1.6);
    this.offX = (Math.random() < 0.5 ? -1 : 1) * reach;
    this.log.position.x = 0;
  }

  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const tg = s.tg;
    const p = tg ? windup(tg.p) : 0;
    const key = tg?.key;
    const stagger = s.stagger || 0;
    const kneel = damp(this.body.userData.kneel || 0, stagger ? 1 : 0, 8, dt);
    this.body.userData.kneel = kneel;
    this.halfW = s.foeHalfW ?? this.halfW;
    this.offX = damp(this.offX, 0, 3.5, dt);
    this.subT = Math.max(0, this.subT - dt * 1.6);
    this.log.visible = this.subT > 0.01;
    this.log.rotation.z = (1 - this.subT) * 0.5;
    this.log.scale.setScalar(0.4 + this.subT * 0.6);
    this.body.position.x = this.offX;
    this.body.position.y = -kneel * 0.55 + Math.sin(t * 2.2) * 0.025;
    this.body.rotation.x = kneel * 0.3;
    this.body.rotation.z = tremble(tg, t);
    let lunge = 0, armR = -0.25, armL = 0.15, armRz = 0, armLz = 0;
    if (key === 'dash') { lunge = p * 0.7; this.body.rotation.x += p * 0.5; armR = -2.2 * p; armL = 0.8 * p; }
    else if (key === 'cleave') { armR = -2.9 * p; this.body.rotation.x -= p * 0.15; }
    else if (key === 'rapture') { armR = -2.4 * p * (Math.sin(t * 9) > 0 ? 1 : 0.4); armL = -1.2 * p; }
    else if (key === 'mirage') { armR = -1.25 * p; armL = -1.25 * p; armRz = -0.5 * p; armLz = 0.5 * p; this.body.position.y -= p * 0.12; }
    else if (key) { armR = -2.0 * p; }
    armR += this.kick * 1.8;
    this.body.position.z = damp(this.body.position.z, lunge + this.kick * 0.8, 14, dt);
    this.armR.rotation.x = damp(this.armR.rotation.x, armR, 14, dt);
    this.armL.rotation.x = damp(this.armL.rotation.x, armL, 14, dt);
    this.armR.rotation.z = damp(this.armR.rotation.z, armRz, 14, dt);
    this.armL.rotation.z = damp(this.armL.rotation.z, armLz, 14, dt);
    this.scarf.rotation.x = Math.sin(t * 3) * 0.12 - 0.2 - lunge * 0.4;
    this.scarf.rotation.y = Math.sin(t * 2.2) * 0.2;
    this.boltT -= dt;
    if (this.boltT <= 0) {
      this.boltT = 0.05 + Math.random() * 0.06;
      const charge = 0.35 + p * 0.65 + (rageLvl(s) * 0.15);
      this.bolts.forEach((b) => {
        b.visible = Math.random() < charge * 0.55;
        b.position.set((Math.random() - 0.5) * 0.9, 0.4 + Math.random() * 1.8, (Math.random() - 0.5) * 0.5);
        b.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        b.scale.y = 0.5 + Math.random() * 1.2;
      });
    }
    this.trail.visible = !this.rig?.anim; // the legacy ring slab was filling the upper third of the frame; BladeTrail carries the cut
    this.trailMat.opacity = damp(this.trailMat.opacity, this.kick > 0.4 ? 0.85 : 0, this.kick > 0.4 ? 40 : 9, dt);
    this.trail.rotation.z = key === 'cleave' ? 1.1 : key === 'dash' ? -0.2 : 0.5 + Math.sin(t * 9) * 0.5;
    this.trail.scale.setScalar(1 + (1 - this.kick) * 0.5);
    this.edge.material.opacity = 0.35 + p * 0.55;
    // eyes burn brighter as he gets serious
    const rage = (s.phase || 1) - 1;
    this.eyeMat.color.setRGB(0.4 + rage * 0.3, 1.4 + p * 1.5, 3 + p * 3);
    this.eyeRings.forEach((r) => { r.rotation.z += dt * (2 + rage * 3 + p * 6); });
    // mirage clones
    // Afterimage: only Kagero himself is real; the copies flicker more. During his execution they collapse into him.
    const ex = s.execClones;
    const show = ex != null ? 1 - ex : key === 'mirage' ? smooth(0, 0.45, tg.p) : 0;
    this.cloneMat.opacity = show * (ex != null ? 0.45 : 0.3) * (0.75 + Math.sin(t * 23) * 0.25);
    this.clones.visible = show > 0.01;
    this.clones.children.forEach((c, i) => { c.position.x = [-3.3, -1.7, 1.7, 3.3][i] * (ex != null ? 1 - ex : 0.5 + 0.5 * show) + Math.sin(t * 5 + i) * 0.04; });
    // GLB rig: the animator turns the same state (telegraph progress, kick, hurt, stagger) into a full-body performance
    if (this.rig) {
      const an = this.rig.anim;
      this.rig.root.position.set(this.offX * 1.6, an ? 0 : -kneel * 0.2, this.body.position.z * 1.6);
      if (an) this.driveRig(dt, s, { key, rage, stagger });
      else {
        const map = this.rig.def.telegraph || {};
        const clip = s.execAnim || (stagger ? 'stagger' : key ? map[key] || 'charge' : rage >= 2 && this.rig.has('enrage') && !this.enraged ? 'enrage' : 'idle');
        if (clip === 'enrage') this.enraged = true;
        const once = !!s.execAnim || clip === 'stagger' || clip === 'enrage';
        if (!this.rig.play(clip, { once })) this.rig.play('idle');
        this.rig.swordPose({ wind: p, strike: Math.max(0, Math.min(1, this.kick)), kind: key, kneel, dt });
        this.rig.update(dt);
      }
      if (this.ghosts && this.clones.visible) this.ghosts.forEach((g) => (g.sync ? g.sync() : g.mixer.update(dt)));
    }
  }

  /** map the game's combat state onto the animator (wind-up scrubbed by telegraph progress, strike on the kick edge) */
  driveRig(dt, s, { key, rage, stagger }) {
    const an = this.rig.anim;
    const tg = s.tg;
    // locomotion: how fast he is actually travelling (circling footwork, lunges, side-steps), in his own frame
    const ap = this._recoilApplied;
    const X = this.offX * 1.6 + (ap?.x || 0), Z = this.body.position.z * 1.6 + (ap?.z || 0);
    if (this._px !== undefined && dt > 1e-4) {
      const vx = (X - this._px) / dt, vz = (Z - this._pz) / dt;
      this._vx = damp(this._vx || 0, Math.max(-6, Math.min(6, vx)), 12, dt);
      this._vz = damp(this._vz || 0, Math.max(-6, Math.min(6, vz)), 12, dt);
    }
    this._px = X; this._pz = Z;
    this.vx = this._vx || 0; this.vz = this._vz || 0;
    const busy = tg || this.kick > 0.05 || stagger || s.execAnim;
    an.setVelocity(busy ? 0 : this._vz || 0, busy ? 0 : this._vx || 0);
    // the sword leaves its scabbard when the fight starts (first telegraph, a blow, or an execution)
    if (this.rig.kat && !this.rig.kat.drawn && !this._drawing && !an.moves.some((m) => m.name === 'draw')) {
      if (s.execAnim) an.setArmed(true, true);
      else if (tg || stagger || this.kick > 0.05 || this.hurt > 0.3) { an.play('draw', { speed: 1.35 }); this._drawing = true; }
    }
    // attack layer
    if (tg && key) { an.wind(key, tg.p); this._lastKey = key; }
    if (this.kick > 0.5 && !this._kickArmed) { this._kickArmed = true; an.strike(this._lastKey || 'default'); }
    else if (this.kick < 0.12) this._kickArmed = false;
    // flinch on the hit flash's rising edge
    if (this.hurt > 0.9 && !this._hurtArmed) { this._hurtArmed = true; if (!stagger) an.play('hit', { side: this.hitSide || 1 }); }
    else if (this.hurt < 0.3) this._hurtArmed = false;
    // stagger / execution holds
    if (stagger && !s.execAnim) { if (!an.isHeld('stagger')) an.play('stagger'); } else an.release('stagger');
    if (s.execAnim !== this._execAnim) {
      if (this._execAnim) an.release(this._execAnim);
      this._execAnim = s.execAnim || null;
      if (this._execAnim) an.play(this._execAnim);
    }
    if (rage >= 2 && !this.enraged && !tg) { this.enraged = true; an.play('enrage'); }
    an.setLook(Math.sin(this.time * 0.31) * 0.08, 0.02);
    this.rig.update(dt);
    this.updateCloth(dt);
  }

  updateTrail(dt) {
    const bt = this.bladeTrail;
    if (!bt) return;
    if (!bt.mesh.parent) { let top = this.group; while (top.parent) top = top.parent; top.add(bt.mesh); }
    const an = this.rig.anim;
    // sample while a blow is being delivered (strike window), so wind-up holds do not smear
    const striking = an.atk.mode === 'strike' && an.atk.t > 0.02 && an.atk.t < 0.75;
    bt.update(dt, this.blade, striking && this.group.visible && this.rig.kat?.drawn !== false, this.katana ? 0.86 : 1.17);
  }

  updateCloth(dt) {
    this.updateTrail(dt);
    if (!this.lag) return;
    const t = this.time;
    const [tp, tr] = torsoAngles(this.rig);
    // inertia: the cloth keeps its old orientation while the torso swings, then catches up
    const L = this.lag.step([tp, 0, tr], dt);
    const dp = L[0] - tp, dr = L[2] - tr;
    const vz = this.vz || 0, vx = this.vx || 0, kick = this.kick;
    const pitch = 0.16 + dp * 1.1 + Math.max(-0.5, Math.min(1.2, vz * 0.22)) + kick * 0.9;
    const yaw = dr * 1.2 - vx * 0.18;
    this.sashes.forEach((sh, i) => sh.update(dt, pitch + 0.02 * i, yaw + (i ? 0.08 : -0.08), t + i * 1.7));
    this.scarfPivot.rotation.set(-0.5 + dp * 0.9 + Math.max(-0.4, Math.min(1, vz * 0.18)) * 0.7 + kick * 0.5 + Math.sin(t * 2.4) * 0.06 + Math.sin(t * 5.3) * 0.02, Math.sin(t * 1.9) * 0.08, yaw * 0.6);
  }
}

// ---------------------------------------------------------------- THE LANTERN WARDEN
export class Warden extends Actor {
  constructor() {
    super();
    const iron = this.track(std(0x251d24, { roughness: 0.45, metalness: 0.7 }));
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.34); // tall enough to loom, small enough that the camera frames the helm and its face
    this.group.add(root);
    this.body = new THREE.Group();
    root.add(this.body);
    // sculpted armour (src/render/sculpts.js): kabuto, menpo, layered sode, laced cuirass, kusazuri, greaves, and arms
    // that hold the glaive and the lantern shield
    const armourMat = this.track(sculptMat({ roughness: 0.5, metalness: 0.35 }));
    this.body.add(new THREE.Mesh(sculptGeo('warden.body'), armourMat));
    // articulated legs: thigh from the hip, shin from the knee; update() solves two-bone IK so the feet stay planted while the
    // hips sway, squat, stomp and kneel
    this.legs = [-1, 1].map((side) => {
      const hip = new THREE.Group(); hip.position.set(side * 0.3, 1.42, 0.02);
      hip.add(new THREE.Mesh(sculptGeo('warden.thigh'), armourMat));
      const knee = new THREE.Group(); knee.position.set(0.03, -0.64, 0.02);
      knee.add(new THREE.Mesh(sculptGeo('warden.shin'), armourMat));
      hip.add(knee); this.body.add(hip);
      return { hip, knee, side };
    });
    this.eyeMat = glow(0x40ff9a, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.034, 0.02), this.eyeMat);
      e.position.set(s * 0.1, 3.1, 0.385);
      e.rotation.z = s * 0.3; // a slanted, furious glare
      this.body.add(e);
      const eg = glowSprite(0x40ff9a, 0.3, 0.55); eg.position.set(s * 0.1, 3.1, 0.43); this.body.add(eg);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.9, 5), glow(0x2ad880, 1.3));
      horn.position.set(s * 0.3, 3.75, 0.2);
      horn.rotation.z = -s * 0.7;
      this.body.add(horn);
    }
    // tattered cape and belt lanterns
    const capeM = this.track(std(0x3a0f12, { roughness: 0.85 }));
    capeM.side = THREE.DoubleSide;
    const cape = new THREE.Mesh(new THREE.LatheGeometry([[0.62, 2.9], [0.72, 2.2], [0.85, 1.2], [1.0, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)), 16, Math.PI * 0.62, Math.PI * 0.76), capeM);
    { // pleated, tattered cape: radial ripples that deepen toward the hem plus a jagged lower edge (was a smooth cone)
      const cg = cape.geometry = new THREE.LatheGeometry([[0.62, 2.9], [0.7, 2.5], [0.76, 2.0], [0.84, 1.5], [0.92, 0.95], [1.0, 0.45], [1.04, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)), 40, Math.PI * 0.62, Math.PI * 0.76);
      const pp = cg.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), ang = Math.atan2(x, z), d = Math.hypot(x, z);
        const low = 1 - Math.min(1, y / 2.9);
        const rip = Math.sin(ang * 17) * 0.05 * (0.2 + low) + Math.sin(ang * 6 + y * 2) * 0.03;
        const k = (d + rip) / d;
        pp.setXYZ(i, x * k, y - (y < 0.5 ? Math.abs(Math.sin(ang * 23)) * 0.28 : 0), z * k);
      }
      cg.computeVertexNormals();
    }
    this.cape = cape;
    this.body.add(cape);
    // paper lanterns on cords: lantern bodies glow jade, black lacquer caps, a tassel; each pivots from the belt so it swings
    const lampBody = new THREE.SphereGeometry(0.13, 12, 10), capGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.05, 10), lampCap = std(0x120c10, { roughness: 0.5 });
    this.beltLamps = [-0.45, 0, 0.45].map((x, i) => {
      const lamp = new THREE.Group();
      lamp.position.set(x, 1.62 - Math.abs(x) * 0.2, 0.6);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 4), lampCap); cord.position.y = -0.08;
      const bodyM = new THREE.Mesh(lampBody, glow(0x40ff9a, 1.9)); bodyM.scale.set(0.95, 1.25, 0.95); bodyM.position.y = -0.32;
      const top = new THREE.Mesh(capGeo, lampCap); top.position.y = -0.2;
      const bot = top.clone(); bot.position.y = -0.46;
      const tas = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.14, 5), std(0xd22a1c, { roughness: 0.7 })); tas.position.y = -0.56; tas.rotation.x = Math.PI;
      const halo = glowSprite(0x40ff9a, 0.7, 0.55); halo.position.y = -0.32;
      lamp.add(cord, bodyM, top, bot, tas, halo);
      this.body.add(lamp);
      return lamp;
    });

    // great lantern shield
    this.shield = new THREE.Group();
    // held off to the side and angled so it frames the Warden instead of hiding it
    this.shield.position.set(-1.45, 2.0, 0.45);
    this.shield.scale.setScalar(0.72);
    this.shieldBaseY = 0.55;
    const frame = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 40), iron);
    this.paperMat = new THREE.MeshBasicMaterial({ map: paperTexture('#3affa0'), color: new THREE.Color(1.1, 0.9, 0.7), toneMapped: false, side: THREE.DoubleSide });
    const paper = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32), this.paperMat);
    this.shield.add(frame, paper);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.05), iron);
      rib.rotation.z = (i / 6) * Math.PI;
      this.shield.add(rib);
    }
    this.shieldGlow = glowSprite(0x40ff9a, 4, 0.5);
    this.shieldGlow.position.z = -0.1;
    this.shield.add(this.shieldGlow);
    this.body.add(this.shield);
    // the holding arm: an armoured upper arm and forearm from the left shoulder to a grip bar on the shield's back,
    // with a gauntlet fist and a strap across the frame, re-aimed every frame so the shield is visibly held, not floating
    this.holdArm = new THREE.Group();
    const upper = new THREE.Mesh(sculptGeo('warden.upper'), armourMat), fore = new THREE.Mesh(sculptGeo('warden.fore'), armourMat);
    const fist = new THREE.Group();
    // the glaive hand gets the same two-segment arm, re-aimed from the shoulder to the grip every frame
    this.gripArm = { upper: new THREE.Mesh(sculptGeo('warden.upper'), armourMat), fore: new THREE.Mesh(sculptGeo('warden.fore'), armourMat) };
    this.body.add(this.gripArm.upper, this.gripArm.fore);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 8), iron);
    bar.rotation.z = Math.PI / 2;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 20), iron);
    this.shield.add(bar, strap);
    bar.position.set(0, -0.15, -0.22); strap.position.set(0, -0.15, -0.2);
    this.holdArm.add(upper, fore, fist);
    this.holdParts = { upper, fore, fist };
    this.body.add(this.holdArm);

    // staff with blade
    this.staff = new THREE.Group();
    this.staff.position.set(0.95, 2.2, 0.4);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), std(0x1b100c));
    shaft.position.y = 0.4;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.02), std(0xcfcfe0, { metalness: 0.9, roughness: 0.2 }));
    blade.position.y = 3.3;
    blade.rotation.z = 0.12;
    this.staff.add(shaft, blade);
    this.body.add(this.staff);
    this.broken = false;
  }

  /**
   * Two-bone IK for both legs, in body space: the ankles stay where they were while the hips drop (squat, kneel, stomp)
   * or slide sideways (weight shift); when the figure is actually being carried around, a slow stride swings the legs.
   */
  solveLegs(dt, yaw, kneel) {
    const sp = this.measureMotion(dt);
    const amp = Math.min(1, sp / 1.3);
    this._gait = (this._gait || 0) + dt * (2.2 + sp * 1.8);
    const bx = this.body.position.x, L = 0.64;
    const bob = Math.abs(Math.sin(this._gait)) * 0.04 * amp;
    this.body.position.y += bob;
    const drop = -this.body.position.y;
    for (const leg of this.legs) {
      const ph = this._gait + (leg.side < 0 ? 0 : Math.PI);
      const lift = Math.max(0, Math.cos(ph)) * amp;
      const swing = Math.sin(ph) * 0.5 * amp;
      const D = Math.max(0.3, 2 * L - drop - lift * 0.2), dx = -bx - leg.side * kneel * 0.1;
      const Dp = Math.min(2 * L - 0.002, Math.hypot(D, dx));
      const a = Math.acos(Dp / (2 * L));
      leg.hip.rotation.set(-a + swing, -yaw * 0.55, Math.asin(Math.max(-0.9, Math.min(0.9, dx / Dp))));
      leg.knee.rotation.x = 2 * a + lift * 0.5;
    }
  }

  /** a heavy iron guardian: everything has inertia. Slow weight shifts, a gathering pull-back before each swing,
   *  overshoot on the follow-through, a stomp that rattles the lamps and cape, and a kneeling collapse. */
  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const tg = s.tg;
    const key = tg?.key;
    const p = tg ? windup(tg.p) : 0;
    const stagger = s.stagger || 0;
    const sr = s.shieldRatio ?? 1;
    const W = (this._w ||= {
      staffX: new Spring(38, 6.5), staffZ: new Spring(38, 6.5), yaw: new Spring(34, 7), lean: new Spring(46, 7), drop: new Spring(70, 8),
      shield: new Spring3(50, 7), cape: new Spring3(26, 3.4), lamps: [0, 1, 2].map(() => new Spring(60, 2.4)), sway: new Spring(14, 5), head: new Spring(60, 9),
      settle: new Spring(46, 3.4), upper: new Spring(18, 3.6), shX: new Spring(14, 4),
    });
    const edge = this.kickEdge();
    this.shield.visible = sr > 0.001;
    this.paperMat.color.setRGB(0.4 + 0.5 * sr, 0.7 + 1.1 * sr, 0.5 + 0.7 * sr);
    this.shieldGlow.material.opacity = 0.15 + 0.5 * sr;
    // kneeling when staggered
    const kneel = damp(this.body.userData.kneel || 0, stagger ? 1 : 0, 6, dt);
    this.body.userData.kneel = kneel;
    // a slow weight shift side to side (the armour creaks onto each hip) and a long, heavy breath
    const shift = Math.sin(t * 0.62) * (1 - kneel);
    const breath = Math.sin(t * 1.15);
    let staffX = 0.2, staffZ = -0.1, yaw = 0, lean = 0, drop = 0;
    const ib = this.idleBeat(dt, !key && !stagger, 3, 6.5, 2.2);
    if (ib.on) {
      if (ib.n === 0) { staffZ += Math.sin(ib.u * Math.PI * 2) * 0.9 * ib.p; staffX += 0.25 * ib.p; } // lazy glaive twirl
      else if (ib.n === 1) { yaw += Math.sin(ib.u * Math.PI) * 0.22; lean += 0.03 * ib.p; W.lamps.forEach((l, i) => { l.v += Math.sin(ib.u * 20 + i) * 0.4; }); } // turns his helm to look you over, lamps rattle
      else { drop -= 0.05 * ib.p; staffX -= 0.5 * ib.p; lean -= 0.05 * ib.p; if (ib.u > 0.55 && !this._thump) { this._thump = true; W.settle.v += 3; W.cape.a[0].v -= 3; } if (ib.u < 0.2) this._thump = false; } // plants the glaive butt with a thump
    }
    if (key) {
      // a "gather": the weapon first pulls the other way (first 25 %), then loads toward the real wind-up pose
      const gather = Math.max(0, 1 - tg.p / 0.25) * Math.min(1, tg.p / 0.06);
      switch (key) {
        case 'sweep': staffX = 1.4 * p - 0.2 - gather * 0.35; staffZ = -1.5 * p + gather * 0.3; yaw = -0.4 * p + gather * 0.12; lean = 0.06 * p; break;
        case 'cleave': staffX = -1.2 * p + gather * 0.3; lean = -0.08 * p; drop = -0.04 * p; break;
        case 'descent': staffX = -2.4 * p + gather * 0.3; drop = p * 0.6; lean = -0.14 * p; break;
        case 'rapture': staffZ = -p * 1.2; staffX = p * 0.6; yaw = 0.15 * p; break;
        default: break;
      }
    }
    const k = this.kick;
    if (edge) { W.staffX.v -= 14; W.drop.v -= 6; W.lean.v += 2.2; W.cape.a[0].v -= 5; W.settle.v -= 3.2; W.upper.v += 1.4; W.lamps.forEach((l, i) => { l.v += (i - 1) * 5 + 2; }); }
    staffX += k * 2.2; lean += k * 0.22;
    const sxv = W.staffX.step(staffX, dt), szv = W.staffZ.step(staffZ, dt);
    const yw = W.yaw.step(yaw, dt), ln = W.lean.step(lean, dt), dp = W.drop.step(drop, dt);
    this.body.position.y = -kneel * 0.7 + Math.sin(t * 1.5) * 0.03 + breath * 0.02 + dp;
    this.body.rotation.x = kneel * 0.35 + ln;
    this.body.rotation.z = tremble(tg, t) * 0.7 + shift * 0.025;
    this.body.rotation.y = yw + W.sway.step(Math.sin(t * 0.31) * 0.05, dt);
    // weight and settling: the hips carry the shift, the upper body lags it and overshoots, and every stomp
    // squashes the whole figure a little before it rises again
    const st = W.settle.step(0, dt), ub = W.upper.step(shift * 0.05 - yw * 0.25, dt), shx = W.shX.step(shift * 0.09, dt);
    // chest breath: the cuirass swells a touch on each slow inhale (fades out while kneeling or winding up)
    const bre = breath * 0.012 * (1 - kneel) * (1 - p);
    this.body.scale.set(1 - st * 0.02 + bre * 0.5, 1 + st * 0.045 + bre, 1 - st * 0.02 + bre * 0.7);
    this.body.rotation.z += ub - shift * 0.03; this.body.rotation.x += st * 0.04;
    this.body.position.x = (shx - shift * 0.06) * 0.8;
    this.root.position.z = this.stepZ(k * 1.8);
    this.root.position.x = shift * 0.06;
    this.staff.rotation.x = -sxv; this.staff.rotation.z = szv;
    this.staff.position.set(0.95 - szv * 0.12, 2.2 + Math.min(0.2, Math.abs(sxv) * 0.09), 0.4 - Math.max(-0.5, Math.min(0.5, sxv * 0.26)));
    // legs: plant the feet and let the hips carry the motion
    this.solveLegs(dt, yw, kneel);
    // shield: drifts, tilts away on a sweep, jolts on a stomp
    const sh = W.shield.step([Math.sin(t * 0.8) * 0.04, 0.55 + (key === 'sweep' ? -p * 0.5 : 0) + yw * 0.3, Math.sin(t * 0.5) * 0.05 + ln * 0.4], dt);
    this.shield.rotation.x = sh[0]; this.shield.rotation.y = sh[1];
    this.shield.rotation.z += dt * 0.15;
    {
      // hand on the grip bar (shield space -> body space), elbow dropped and out, shoulder fixed on the torso
      const g = this._hg || (this._hg = new THREE.Vector3()), sh = this._hs || (this._hs = new THREE.Vector3(-0.72, 2.38, 0.12)), el = this._he || (this._he = new THREE.Vector3());
      this.shield.updateMatrix();
      g.set(0, -0.15, -0.22).applyMatrix4(this.shield.matrix);
      el.copy(sh).lerp(g, 0.5).add(this._hd || (this._hd = new THREE.Vector3(-0.22, -0.32, -0.08)));
      const seg = (m, a, b) => { m.position.copy(a).lerp(b, 0.5); m.scale.set(1, a.distanceTo(b), 1); m.quaternion.setFromUnitVectors(this._up || (this._up = new THREE.Vector3(0, 1, 0)), this._dv || (this._dv = new THREE.Vector3()).copy(a).sub(b).normalize()); };
      seg(this.holdParts.upper, sh, el); seg(this.holdParts.fore, el, g);
      // the glaive arm: the hand travels with the haft (thrusts forward on the strike, drags back on the wind-up)
      const gh = this._gh || (this._gh = new THREE.Vector3()), gs = this._gs || (this._gs = new THREE.Vector3(0.74, 2.36, 0.1)), ge = this._ge || (this._ge = new THREE.Vector3());
      gh.copy(this.staff.position);
      ge.copy(gs).lerp(gh, 0.5).add(this._gd || (this._gd = new THREE.Vector3(0.3, -0.3, -0.14)));
      seg(this.gripArm.upper, gs, ge); seg(this.gripArm.fore, ge, gh);
    }
    // cloth and lamps are pendulums driven by the body's motion
    const cp = W.cape.step([-ln * 0.9 + Math.sin(t * 1.1) * 0.03, yw * 0.8 + Math.sin(t * 0.9) * 0.05, shift * 0.1], dt);
    this.cape.rotation.x = cp[0] * 0.25; this.cape.rotation.y = cp[1]; this.cape.rotation.z = cp[2] * 0.3;
    this.beltLamps.forEach((l, i) => { l.rotation.z = W.lamps[i].step(yw * 0.8 - shift * 0.15 + Math.sin(t * 1.3 + i) * 0.04, dt); });
    this.eyeMat.color.setRGB(0.6 + p * 1.5, 3, 1.4 - p * 0.6);
  }
}

// ---------------------------------------------------------------- THE SHRINE WISP
export class Wisp extends Actor {
  constructor() {
    super();
    // sculpted teardrop flame with paper streamers; unlit, tinted each frame, shaded by its vertex colours
    this.core = new THREE.Mesh(sculptGeo('wisp.body'), glow(0xffc27a, 2.2, { vertexColors: true }));
    this.faceMat = glow(0x2a0c06, 1);
    // calm, abstract face: two thin downturned-closed slits, like a spirit at rest (no round eyes, no smile)
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), this.faceMat);
      e.scale.set(1.9, 0.22, 0.5);
      e.rotation.z = s * -0.22;
      e.position.set(s * 0.12, 0.1, 0.27);
      this.core.add(e);
    }
    this.group.add(this.core);
    this.aura = glowSprite(0xff8a3a, 4, 0.6);
    this.group.add(this.aura);
    this.tail = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3 - i * 0.04, 10, 8), additive(0xff8a3a, 1.2, { opacity: 0.4 - i * 0.055 }));
      this.group.add(m);
      return m;
    });
  }
  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const p = s.tg ? windup(s.tg.p) : 0;
    const red = new THREE.Color().setRGB(1, 0.12, 0.1);
    const cool = new THREE.Color().setRGB(1, 0.46, 0.16);
    const c = cool.lerp(red, p);
    this.core.material.color.copy(c).multiplyScalar(1.15); // bright, but low enough that the flame shading survives bloom
    this.aura.material.color.copy(c);
    this.core.position.y = Math.sin(t * 2) * 0.2 + this.kick * 0.2;
    this.core.position.z = this.kick * 4 - p * 0.6;
    this.core.scale.setScalar(1 + p * 0.4);
    this.aura.position.copy(this.core.position);
    this.tail.forEach((m, i) => {
      m.position.set(Math.sin(t * 2.2 - i * 0.5) * 0.25 * (i + 1) * 0.6, this.core.position.y - 0.1 - i * 0.18, -0.3 - i * 0.34 + this.core.position.z);
      m.material.color.copy(c).multiplyScalar(1.3);
    });
  }
}

// ---------------------------------------------------------------- THE PILGRIM (shown in the opening shot)
export class Pilgrim extends Actor {
  constructor() {
    super();
    this.manualRig = true;
    const red = std(0xb11e2a, { emissive: 0x300508 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.05);
    this.group.add(root);
    // sculpted pilgrim (src/render/sculpts.js): hooded travelling robe, rope belt and gourd, red scarf, kasa on the back
    const robe = new THREE.Mesh(sculptGeo('pilgrim.body'), sculptMat({ roughness: 0.8 }));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.8, 0.03), red); // scarf end streaming behind
    tail.position.set(0.12, 1.2, -0.28);
    this.tail = tail;
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), glow(0xb68cff, 2.4));
    emblem.position.set(0.05, 1.15, -0.48); // the seal charm hangs at the centre of the kasa
    this.emblem = emblem;
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 16), glow(0xb68cff, 2.4));
      ring.position.set(s * 0.36, 0.85, 0.06);
      root.add(ring);
    }
    root.add(robe, tail, emblem);
  }
  attachRig(rig, o) {
    super.attachRig(rig, o);
    rig.attachKatana?.({ drawn: false });
    rig.anim?.setArmed(false, true);
  }

  update(dt) {
    this.tickCommon(dt);
    if (this.rig?.anim) {
      // Ren walks at the speed he is actually being carried at, so his feet plant instead of skating
      const g = this.group, y = g.rotation.y;
      const fx = Math.sin(y), fz = Math.cos(y);
      if (this._gp && dt > 1e-4) {
        const vx = (g.position.x - this._gp.x) / dt, vz = (g.position.z - this._gp.z) / dt;
        const f = vx * fx + vz * fz, l = vx * fz - vz * fx;
        const jump = Math.hypot(vx, vz) > 12; // a cut / teleport, not walking
        this._pv = jump ? 0 : damp(this._pv || 0, f, 10, dt); this._pl = jump ? 0 : damp(this._pl || 0, l, 10, dt);
      }
      (this._gp ||= new THREE.Vector3()).copy(g.position);
      const meas = Math.abs(this._pv || 0) > 0.15;
      const want = this.cineMotion === 'walk' ? 1.45 : this.cineMotion === 'run' ? 4.2 : 0;
      this.rig.anim.setVelocity(meas ? this._pv : want, meas ? this._pl : 0);
      const cm = this.cineMotion;
      if (cm !== this._cm && this._cm && this.rig.anim.isHeld(this._cm)) this.rig.anim.release(this._cm); // a held move ends when the cue moves on
      if (cm && cm !== 'walk' && cm !== 'run' && cm !== 'idle' && cm !== this._cm && this.rig.anim.has(cm)) this.rig.anim.play(cm, { instant: !this._cmSeen });
      if (cm) this._cmSeen = true;
      this._cm = cm;
      this.rig.update(dt);
    } else this.rig?.play(this.cineMotion || 'idle');
    this.tail.rotation.x = Math.sin(this.time * 2) * 0.15 - 0.15;
    this.emblem.rotation.y += dt * 2;
    this.root.position.y = Math.sin(this.time * 1.4) * 0.015;
  }
}

