import * as THREE from 'three';
import { std, glow, additive, glowSprite, paperTexture, damp, lerp, clamp, smooth, rng } from './util.js';

const ease = (t) => t * t * (3 - 2 * t);
const rageLvl = (s) => (s.phase || 1) - 1;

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

  /** Knockback impulse from a landed hit (strength ~0.3 light .. 1.2 heavy). */
  knock(strength = 0.6) { this._rv -= strength * 7; }

  tickCommon(dt) {
    this.rig?.update(dt);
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
    const hk = this.hurt * (0.3 + 0.4 * this.hurt); // sharp spike, short tail
    for (const m of this.flashMats) m.emissive?.setRGB(hk * c[0], hk * c[1], hk * c[2]);
  }
  track(mat) { this.flashMats.push(mat); return mat; }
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

    // robe
    const pts = [[1.25, 0], [1.2, 0.3], [0.95, 1.1], [0.7, 1.9], [0.56, 2.35], [0.32, 2.62]].map(([x, y]) => new THREE.Vector2(x, y));
    const robe = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), robeMat);
    robe.material.side = THREE.DoubleSide;
    const hem = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.035, 6, 40), trim);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.06;
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.05, 6, 30), glow(0x7a20d0, 1.3));
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 1.55;
    root.add(robe, hem, sash);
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
      pivot.add(limb(1.55, 0.17, 0.44, robeMat, true));
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 20), trim);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -1.55;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bone);
      hand.position.y = -1.6;
      hand.scale.set(0.9, 1.3, 0.7);
      pivot.add(cuff, hand);
      root.add(pivot);
      return { pivot, s };
    });

    // head + mask
    const head = (this.head = new THREE.Group());
    head.position.set(0, 2.95, 0.04);
    const mask = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), bone);
    mask.scale.set(0.3, 0.4, 0.26);
    head.add(mask);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.03), glow(0xd070ff, 3));
      eye.position.set(s * 0.1, 0.07, 0.235);
      eye.rotation.z = -s * 0.28;
      const streak = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.2, 0.02), glow(0x8a2ad8, 1.6));
      streak.position.set(s * 0.1, -0.12, 0.225);
      head.add(eye, streak);
    }
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.025, 0.03), glow(0x8a2ad8, 1.4));
    brow.position.set(0, 0.2, 0.23);
    head.add(brow);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), robeMat);
    hood.scale.set(1, 1.15, 1);
    hood.position.set(0, 0.04, -0.12);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.25, 0.85, 10), std(0x0b0710));
    hat.position.set(0, 0.62, -0.1);
    hat.rotation.x = -0.18;
    head.add(hood, hat);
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
    let lean = 0, spreadL = 0.22, spreadR = 0.22, fwdL = 0, fwdR = 0, headX = 0, rise = 0;
    const p = tg ? tg.p : 0;
    if (tg) {
      const e = ease(p);
      switch (tg.key) {
        case 'descent': spreadL = spreadR = 0.22 + e * 2.65; fwdL = fwdR = -e * 0.35; lean = -0.22 * e; rise = e * 0.5; headX = -0.25 * e; break;
        case 'cleave': spreadR = 1.55 * e + 0.2; fwdR = -0.9 * e; spreadL = 0.25; lean = 0.12 * e; headX = 0.1; break;
        case 'rapture': spreadL = spreadR = 0.22 + e * 1.5; fwdL = fwdR = e * 0.35; headX = -0.1 * e; break;
        case 'ward': spreadL = spreadR = -0.25 * e; fwdL = fwdR = e * 1.35; headX = 0.1 * e; break;
        case 'toll': spreadL = spreadR = 0.22 + e * 2.9; fwdL = fwdR = e * 0.15; rise = e * 0.7; headX = -0.3 * e; break;
        case 'sweep': spreadL = spreadR = 0.22 + e * 1.1; fwdL = fwdR = e * 0.6; break;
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
    const sway = frozen ? 0 : Math.sin(t * 1.3) * 0.04;
    this.lean = damp(this.lean, lean, 10, dt);
    this.hover = damp(this.hover, 0.4 + rise + (frozen ? 0 : Math.sin(t * 1.6) * 0.12), 8, dt);
    const pl = this.armPose[0];
    const pr = this.armPose[1];
    pl.x = damp(pl.x, fwdL, 11, dt); pl.z = damp(pl.z, spreadL + sway, 11, dt);
    pr.x = damp(pr.x, fwdR, 11, dt); pr.z = damp(pr.z, spreadR - sway, 11, dt);
    this.arms[0].pivot.rotation.set(-pl.x, 0, -pl.z);
    this.arms[1].pivot.rotation.set(-pr.x, 0, pr.z);
    this.root.position.y = this.hover - (awake < 1 ? (1 - awake) * 0.35 : 0);
    this.root.rotation.x = this.lean;
    this.root.position.z = k * 1.3;
    this.head.rotation.x = damp(this.head.rotation.x, headX, 9, dt);
    this.head.rotation.y = Math.sin(t * 0.7) * 0.08 * (1 - (frozen ? 1 : 0));
  }
}

// ---------------------------------------------------------------- WRAITHS
export class Wraith extends Actor {
  constructor() {
    super();
    this.bodyMat = this.track(std(0x1d1626, { roughness: 0.6, transparent: true, opacity: 0.95 }));
    const bone = std(0xdcd2e2, { roughness: 0.5, emissive: 0x201830 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.5);
    this.group.add(root);
    const pts = [[0.8, 0], [0.62, 0.7], [0.5, 1.4], [0.3, 1.9], [0.12, 2.1]].map(([x, y]) => new THREE.Vector2(x, y));
    this.cloak = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), this.bodyMat);
    this.cloak.material.side = THREE.DoubleSide;
    this.mask = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), bone);
    this.mask.scale.set(0.8, 1, 0.55);
    this.mask.position.set(0, 2.05, 0.18);
    this.eyeMat = glow(0x8cf0ff, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.03), this.eyeMat);
      e.position.set(s * 0.1, 2.1, 0.43);
      root.add(e);
    }
    this.arms = [-1, 1].map((s) => {
      const p = new THREE.Group();
      p.position.set(s * 0.45, 1.7, 0.05);
      p.add(limb(1.5, 0.05, 0.18, this.bodyMat));
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 5), bone);
      claw.position.y = -1.6;
      claw.rotation.x = Math.PI;
      p.add(claw);
      root.add(p);
      return p;
    });
    // armour plates, visible while the wraith has a shield
    this.plates = new THREE.Group();
    const plateMat = glow(0xffa040, 1.4);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.08), std(0x2c2430, { metalness: 0.7, roughness: 0.4 }));
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.1), plateMat);
      rim.position.y = 0.45;
      plate.add(rim);
      plate.position.set(Math.sin(a) * 0.95, 1.2, Math.cos(a) * 0.95);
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

  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    this.spawn = Math.min(1, this.spawn + dt * 1.6);
    const warn = s.warn || 0; // 0..1 as a bite approaches
    const swift = this.kind === 'swift';
    this.root.position.y = 0.5 + Math.sin(t * (swift ? 4.4 : 2.2)) * 0.18 + (1 - ease(this.spawn)) * 2.5;
    this.root.position.z = this.kick * 2.2 - warn * 0.5;
    this.root.rotation.x = this.kick * 0.5 - warn * 0.25;
    this.root.rotation.y = Math.sin(t * 0.8) * 0.12;
    this.bodyMat.opacity = 0.35 + 0.6 * ease(this.spawn);
    this.arms[0].rotation.set(-0.3 - warn * 1.3 - this.kick, 0, -0.25 - Math.sin(t * 2) * 0.1);
    this.arms[1].rotation.set(-0.3 - warn * 1.3 - this.kick, 0, 0.25 + Math.sin(t * 2.2) * 0.1);
    this.plates.visible = this.kind === 'armored' && (s.shield ?? 0) > 0;
    this.plates.rotation.y += dt * 0.9;
    this.glowS.material.opacity = 0.3 + warn * 0.5 + this.hurt * 0.5;
  }
}

// ---------------------------------------------------------------- THE FOURFOLD BEAST
// A sealed fox-guardian: one great head, three bone masks bound into its mane (four lives, one body),
// and flame tails that multiply as the fight goes on.
export class Beast extends Actor {
  constructor() {
    super();
    const fur = this.track(std(0x2a1410, { roughness: 0.85 }));
    const furDark = this.track(std(0x120a0c, { roughness: 0.9 }));
    const bone = this.track(std(0xeee2cf, { roughness: 0.42, emissive: 0x2a140c }));
    const claw = std(0x0a0608, { roughness: 0.3, metalness: 0.3 });
    const flame = (k = 1.4) => glow(0xff6a2a, k);
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.5);
    this.group.add(root);
    this.torso = new THREE.Group();
    this.torso.position.y = 1.35;
    // chest, belly, haunches
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), fur);
    chest.scale.set(0.95, 0.95, 1.0);
    chest.position.z = 0.7;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), fur);
    belly.scale.set(0.9, 0.75, 1.3);
    belly.position.set(0, -0.1, -0.5);
    const hips = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), furDark);
    hips.scale.set(0.95, 0.85, 0.9);
    hips.position.set(0, 0.05, -1.35);
    this.torso.add(chest, belly, hips);
    // mane: a collar of swept-back spikes
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 5), i % 2 ? furDark : fur);
      sp.position.set(Math.cos(a) * 1.0, 0.25 + Math.sin(a) * 0.95, 1.15);
      sp.rotation.set(-1.2, 0, a - Math.PI / 2);
      this.torso.add(sp);
    }
    // ridge spikes of bone down the spine
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12 - i * 0.012, 0.6 - i * 0.05, 5), bone);
      sp.position.set(0, 0.95 - i * 0.07, 0.2 - i * 0.42);
      sp.rotation.x = -0.5;
      this.torso.add(sp);
    }
    // legs with paws and claws
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
      const pv = new THREE.Group();
      pv.position.set(sx * 0.82, 0.1, sz > 0 ? 0.95 : -1.35);
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), sz > 0 ? fur : furDark);
      thigh.scale.set(1, 1.4, 1.1);
      thigh.position.y = -0.2;
      pv.add(thigh, limb(1.3, 0.22, 0.17, furDark));
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), furDark);
      paw.scale.set(1.1, 0.55, 1.4);
      paw.position.set(0, -1.32, 0.1);
      pv.add(paw);
      for (let c = -1; c <= 1; c++) {
        const cl = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), claw);
        cl.position.set(c * 0.11, -1.36, 0.42);
        cl.rotation.x = Math.PI / 2 + 0.3;
        pv.add(cl);
      }
      pv.userData = { sx, sz };
      this.torso.add(pv);
      return pv;
    });
    // the great head
    this.heads = new THREE.Group();
    this.heads.position.set(0, 0.8, 2.15);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), fur);
    skull.scale.set(1.1, 0.95, 1.05);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 12), fur);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.12, 0.72);
    snout.scale.set(1, 1, 0.75);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), claw);
    nose.position.set(0, -0.02, 1.22);
    this.heads.add(skull, snout, nose);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 4), furDark);
      ear.position.set(s * 0.38, 0.62, -0.05);
      ear.rotation.set(-0.25, 0, -s * 0.35);
      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 4), flame(0.8));
      earIn.position.set(s * 0.38, 0.58, 0.04);
      earIn.rotation.set(-0.25, 0, -s * 0.35);
      this.heads.add(ear, earIn);
    }
    this.eyeMat = glow(0xff4a3a, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), this.eyeMat);
      e.scale.set(1.6, 0.55, 0.6);
      e.position.set(s * 0.28, 0.12, 0.52);
      e.rotation.z = -s * 0.35;
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.32, 0.02), flame(1.1));
      mark.position.set(s * 0.3, -0.1, 0.58);
      mark.rotation.z = s * 0.25;
      this.heads.add(e, mark);
    }
    // jaw opens for the roar
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.32, 0.25);
    const jawM = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 10), furDark);
    jawM.rotation.x = Math.PI / 2;
    jawM.position.z = 0.45;
    jawM.scale.set(1, 1, 0.45);
    this.jaw.add(jawM);
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 5), bone);
      fang.position.set(s * 0.17, 0.12, 0.75);
      this.jaw.add(fang);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), bone);
      top.position.set(s * 0.2, -0.3, 0.95);
      top.rotation.x = Math.PI;
      this.heads.add(top);
    }
    const maw = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), flame(2));
    maw.position.set(0, -0.28, 0.85);
    maw.scale.set(1.2, 0.5, 1);
    this.maw = maw;
    this.heads.add(this.jaw, maw);
    this.torso.add(this.heads);
    // three bone masks bound into the mane: the other three lives
    this.masks = [[-1.05, 0.65], [1.05, 0.65], [0, 1.25]].map(([x, y]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), bone);
      m.scale.set(0.85, 1.1, 0.45);
      m.position.set(x, y, 1.35);
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), this.eyeMat);
        e.position.set(s * 0.09, 0.06, 0.14);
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
      for (let k = 0; k < 6; k++) {
        const seg = new THREE.Group();
        seg.position.set(0, k ? 0.42 : 0, 0);
        const r = 0.26 - k * 0.03;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), k < 3 ? fur : flame(1.1 + k * 0.25));
        ball.scale.set(1, 1.5, 1);
        seg.add(ball);
        parent.add(seg);
        parent = seg;
        segs.push(seg);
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

  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const tg = s.tg;
    const p = tg ? ease(tg.p) : 0;
    const rear = tg ? (tg.key === 'roar' ? p * 0.95 : tg.key === 'descent' ? p * 0.6 : p * 0.35) : 0;
    this.torso.rotation.x = damp(this.torso.rotation.x, -rear * 0.7 + this.kick * 0.3, 10, dt);
    this.torso.position.y = 1.35 + Math.sin(t * 2) * 0.05 + rear * 0.7;
    this.root.position.z = this.kick * 2.6 + (tg ? -p * 0.4 : 0);
    this.heads.rotation.z = Math.sin(t * 1.3) * 0.05;
    this.heads.rotation.x = damp(this.heads.rotation.x, -rear * 0.3 + this.kick * 0.35, 10, dt);
    const open = tg?.key === 'roar' ? p : this.kick * 0.8 + (tg ? p * 0.25 : 0);
    this.jaw.rotation.x = damp(this.jaw.rotation.x, open * 0.75, 14, dt);
    this.maw.material.color.setRGB(2 + open * 3, 0.6 + open, 0.2);
    this.eyeMat.color.setRGB(3 + p * 2, 0.6, 0.5);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 3 + i * 1.7) * 0.06 + rear * 0.35 * (l.userData.sz > 0 ? -1 : 0.3) + this.kick * 0.3 * (l.userData.sz > 0 ? -1 : 0); });
    const ph = s.phase || 1;
    this.tails.forEach((tl, i) => {
      tl.visible = i < 1 + ph;
      tl.rotation.set(-0.9 + Math.sin(t * 1.4 + i) * 0.12, 0, (i - 1.5) * 0.35 + Math.sin(t * 1.9 + i * 2) * 0.18);
      tl.userData.segs.forEach((sg, k) => { sg.rotation.z = Math.sin(t * 2.6 + i + k * 0.7) * 0.18; sg.rotation.x = 0.12 + Math.sin(t * 2.1 + k) * 0.06; });
    });
    this.masks.forEach((m, i) => { m.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.12; });
    this.heads.scale.setScalar(1 + (tg?.key === 'roar' ? p * 0.18 : 0));
    this.aura.material.opacity = 0.2 + (ph - 1) * 0.12 + p * 0.4;
  }
}


// ---------------------------------------------------------------- KAGERO, THE SHADOW HEIR (rival)
export class Rival extends Actor {
  constructor() {
    super();
    const cloth = this.track(std(0x1a2236, { roughness: 0.8 }));
    const cloth2 = this.track(std(0x293453, { roughness: 0.8 }));
    const skin = this.track(std(0xd9ab8c, { roughness: 0.7 }));
    const hairM = std(0x11101a, { roughness: 0.9 });
    const scarfM = std(0xc3281e, { roughness: 0.8 });
    const metal = std(0xcfd3e4, { metalness: 0.9, roughness: 0.25 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.6);
    this.group.add(root);
    this.body = new THREE.Group();
    root.add(this.body);
    for (const s of [-1, 1]) {
      const leg = limb(0.95, 0.13, 0.09, cloth);
      leg.position.set(s * 0.14, 0.95, 0);
      this.body.add(leg);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 8), cloth2);
      wrap.position.set(s * 0.14, 0.3, 0);
      this.body.add(wrap);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.82, 10), cloth);
    torso.position.y = 1.36;
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 20), scarfM);
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 1.0;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skin);
    head.position.y = 1.97;
    this.body.add(torso, sash, head);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 5), hairM);
      spike.position.set(Math.cos(a) * 0.13, 2.16, Math.sin(a) * 0.13 - 0.03);
      spike.rotation.set(Math.sin(a) * 0.6 - 0.3, 0, -Math.cos(a) * 0.6);
      this.body.add(spike);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.03, 6, 24), cloth2);
    band.rotation.x = Math.PI / 2;
    band.position.y = 2.02;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.02), metal);
    plate.position.set(0, 2.03, 0.2);
    this.body.add(band, plate);
    this.eyeMat = glow(0x4ab8ff, 3);
    this.eyeRings = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), this.eyeMat);
      e.position.set(s * 0.075, 1.97, 0.192);
      this.body.add(e);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.052, 16), glow(0x140404, 1));
      ring.position.set(s * 0.075, 1.97, 0.194);
      this.body.add(ring);
      this.eyeRings.push(ring);
    }
    // long scarf that trails behind
    this.scarf = new THREE.Group();
    this.scarf.position.set(0, 1.7, -0.2);
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 1.3), scarfM);
    sc.position.z = -0.6;
    this.scarf.add(sc);
    this.body.add(this.scarf);
    const neck = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 6, 16), scarfM);
    neck.rotation.x = Math.PI / 2;
    neck.position.y = 1.76;
    this.body.add(neck);
    // arms: pivot at shoulder; the right hand holds a blade
    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    this.armL.position.set(-0.34, 1.66, 0);
    this.armR.position.set(0.34, 1.66, 0);
    for (const a of [this.armL, this.armR]) {
      a.add(limb(0.72, 0.09, 0.07, cloth2));
      this.body.add(a);
    }
    this.blade = new THREE.Group();
    this.blade.position.set(0, -0.74, 0);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.0, 0.012), metal);
    bl.position.y = 0.45;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.05), std(0x2a2a30));
    this.blade.add(bl, guard);
    this.blade.rotation.x = Math.PI / 2;
    this.armR.add(this.blade);
    // haori coat, pauldrons and bracers give the silhouette some weight
    const haoriM = this.track(std(0x0c1630, { roughness: 0.75 }));
    haoriM.side = THREE.DoubleSide;
    const haori = new THREE.Mesh(new THREE.LatheGeometry([[0.3, 1.78], [0.34, 1.5], [0.4, 1.1], [0.5, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)), 18, Math.PI * 0.325, Math.PI * 1.35), haoriM); // open at the front
    this.body.add(haori);
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0x2b2f3d, { metalness: 0.6, roughness: 0.4 }));
      pad.position.set(s * 0.34, 1.74, 0);
      pad.scale.set(1, 0.8, 1);
      this.body.add(pad);
    }
    for (const a of [this.armL, this.armR]) {
      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.2, 8), std(0x2b2f3d, { metalness: 0.6, roughness: 0.4 }));
      bracer.position.y = -0.58;
      a.add(bracer);
    }
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 1.0), additive(0x5ac8ff, 1.4, { opacity: 0.55 }));
    edge.position.y = 0.45;
    this.edge = edge;
    this.blade.add(edge);
    // lightning crackles over his body
    this.boltMat = additive(0x6ad0ff, 2.6, { opacity: 0.9 });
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
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.82, 8), this.cloneMat);
      t.position.y = 1.36;
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), this.cloneMat);
      h.position.y = 1.97;
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.95, 8), this.cloneMat);
      l.position.y = 0.5;
      c.add(t, h, l);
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
    const blade = weapon || this.blade;
    if (rig.attach(blade, 'handR')) {
      if (weapon) this.blade.visible = false;
      else { blade.position.set(0, 0, 0); blade.rotation.set(Math.PI / 2, 0, 0); blade.scale.setScalar(1.6 / Math.max(1e-3, rig.scene.scale.x)); blade.traverse((o) => { o.visible = true; }); }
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
    this.offX = (Math.random() < 0.5 ? -1 : 1) * 2.4;
    this.log.position.x = 0;
  }

  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const tg = s.tg;
    const p = tg ? ease(tg.p) : 0;
    const key = tg?.key;
    const stagger = s.stagger || 0;
    const kneel = damp(this.body.userData.kneel || 0, stagger ? 1 : 0, 8, dt);
    this.body.userData.kneel = kneel;
    this.offX = damp(this.offX, 0, 3.5, dt);
    this.subT = Math.max(0, this.subT - dt * 1.6);
    this.log.visible = this.subT > 0.01;
    this.log.rotation.z = (1 - this.subT) * 0.5;
    this.log.scale.setScalar(0.4 + this.subT * 0.6);
    this.body.position.x = this.offX;
    this.body.position.y = -kneel * 0.55 + Math.sin(t * 2.2) * 0.025;
    this.body.rotation.x = kneel * 0.3;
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
        b.visible = Math.random() < charge;
        b.position.set((Math.random() - 0.5) * 0.9, 0.4 + Math.random() * 1.8, (Math.random() - 0.5) * 0.5);
        b.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        b.scale.y = 0.5 + Math.random() * 1.2;
      });
    }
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
    // GLB rig: animation follows the same state the procedural pose uses
    if (this.rig) {
      const map = this.rig.def.telegraph || {};
      const clip = s.execAnim || (stagger ? 'stagger' : key ? map[key] || 'charge' : rage >= 2 && this.rig.has('enrage') && !this.enraged ? 'enrage' : 'idle');
      if (clip === 'enrage') this.enraged = true;
      const once = !!s.execAnim || clip === 'stagger' || clip === 'enrage';
      if (!this.rig.play(clip, { once })) this.rig.play('idle');
      this.rig.root.position.set(this.offX * 1.6, -kneel * 0.2, this.body.position.z * 1.6);
      if (this.ghosts && this.clones.visible) this.ghosts.forEach((g) => g.mixer.update(dt));
    }
  }
}

// ---------------------------------------------------------------- THE LANTERN WARDEN
export class Warden extends Actor {
  constructor() {
    super();
    const iron = this.track(std(0x251d24, { roughness: 0.45, metalness: 0.7 }));
    const lace = std(0x8a1a14);
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.55);
    this.group.add(root);
    this.body = new THREE.Group();
    root.add(this.body);
    for (const s of [-1, 1]) {
      const leg = limb(1.4, 0.2, 0.26, iron);
      leg.position.set(s * 0.28, 0.7, 0);
      this.body.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 1.5, 10), iron);
    torso.position.y = 2.15;
    const sashW = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 24), lace);
    sashW.rotation.x = Math.PI / 2;
    sashW.position.y = 1.7;
    this.body.add(torso, sashW);
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.8), iron);
      pad.position.set(s * 0.82, 2.85, 0);
      pad.rotation.z = -s * 0.25;
      const pad2 = pad.clone();
      pad2.position.y = 2.68;
      pad2.scale.set(0.9, 1, 0.9);
      this.body.add(pad, pad2);
    }
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), iron);
    helm.position.y = 3.2;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.3), std(0x0a0708));
    face.position.set(0, 3.07, 0.2);
    this.eyeMat = glow(0x40ff9a, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.02), this.eyeMat);
      e.position.set(s * 0.1, 3.1, 0.36);
      this.body.add(e);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.9, 5), glow(0x2ad880, 1.3));
      horn.position.set(s * 0.32, 3.75, 0.05);
      horn.rotation.z = -s * 0.7;
      this.body.add(horn);
    }
    this.body.add(helm, face);
    // tattered cape and belt lanterns
    const capeM = this.track(std(0x3a0f12, { roughness: 0.85 }));
    capeM.side = THREE.DoubleSide;
    const cape = new THREE.Mesh(new THREE.LatheGeometry([[0.62, 2.9], [0.72, 2.2], [0.85, 1.2], [1.0, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)), 16, Math.PI * 0.62, Math.PI * 0.76), capeM);
    this.cape = cape;
    this.body.add(cape);
    this.beltLamps = [-0.45, 0, 0.45].map((x, i) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), glow(0x40ff9a, 1.6));
      lamp.position.set(x, 1.5 - Math.abs(x) * 0.2, 0.55);
      this.body.add(lamp);
      return lamp;
    });
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 4), iron);
      fin.position.set(s * 0.42, 1.35, 0.25);
      fin.rotation.z = s * 0.4;
      this.body.add(fin);
    }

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

  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const tg = s.tg;
    const p = tg ? ease(tg.p) : 0;
    const stagger = s.stagger || 0;
    const sr = s.shieldRatio ?? 1;
    this.shield.visible = sr > 0.001;
    this.paperMat.color.setRGB(0.4 + 0.5 * sr, 0.7 + 1.1 * sr, 0.5 + 0.7 * sr);
    this.shieldGlow.material.opacity = 0.15 + 0.5 * sr;
    this.shield.rotation.z += dt * 0.15;
    // kneeling when staggered
    const kneel = damp(this.body.userData.kneel || 0, stagger ? 1 : 0, 8, dt);
    this.body.userData.kneel = kneel;
    this.body.position.y = -kneel * 0.7 + Math.sin(t * 1.5) * 0.03;
    this.body.rotation.x = kneel * 0.35 + this.kick * 0.25;
    this.root.position.z = this.kick * 1.8;
    let staffX = 0.2, staffZ = -0.1;
    if (tg) {
      switch (tg.key) {
        case 'sweep': staffX = 1.4 * p - 0.2; staffZ = -1.5 * p; this.body.rotation.y = -0.4 * p; break;
        case 'cleave': staffX = -1.2 * p; staffZ = 0; break;
        case 'descent': staffX = -2.4 * p; this.body.position.y += p * 0.6; break;
        case 'rapture': staffZ = -p * 1.2; staffX = p * 0.6; break;
        default: break;
      }
    } else this.body.rotation.y = damp(this.body.rotation.y, 0, 8, dt);
    staffX += this.kick * 2.2;
    this.staff.rotation.x = damp(this.staff.rotation.x, -staffX, 12, dt);
    this.staff.rotation.z = damp(this.staff.rotation.z, staffZ, 12, dt);
    this.shield.rotation.y = this.shieldBaseY + (tg?.key === 'sweep' ? -p * 0.5 : 0);
    this.cape.rotation.y = Math.sin(t * 1.1) * 0.06;
    this.beltLamps.forEach((l, i) => { l.rotation.z = Math.sin(t * 2.2 + i) * 0.25; });
    this.eyeMat.color.setRGB(0.6 + p * 1.5, 3, 1.4 - p * 0.6);
  }
}

// ---------------------------------------------------------------- THE SHRINE WISP
export class Wisp extends Actor {
  constructor() {
    super();
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 14), glow(0xbfe8ff, 2.2));
    this.faceMat = glow(0x120a1c, 1);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), this.faceMat);
      e.scale.y = 1.6;
      e.position.set(s * 0.16, 0.06, 0.4);
      this.core.add(e);
    }
    this.group.add(this.core);
    this.aura = glowSprite(0x9fd8ff, 5, 0.8);
    this.group.add(this.aura);
    this.tail = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3 - i * 0.04, 10, 8), additive(0x9fd8ff, 1.2, { opacity: 0.5 - i * 0.07 }));
      this.group.add(m);
      return m;
    });
  }
  update(dt, s) {
    this.tickCommon(dt);
    const t = this.time;
    const p = s.tg ? ease(s.tg.p) : 0;
    const red = new THREE.Color().setRGB(1, 0.35, 0.3);
    const cool = new THREE.Color().setRGB(0.75, 0.9, 1);
    const c = cool.lerp(red, p);
    this.core.material.color.copy(c).multiplyScalar(2.2);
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
    const cloth = std(0x1b1b34, { roughness: 0.8 });
    const dark = std(0x0e0e1c);
    const red = std(0xb11e2a, { emissive: 0x300508 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.05);
    this.group.add(root);
    const pts = [[0.5, 0], [0.45, 0.7], [0.36, 1.2], [0.3, 1.5], [0.18, 1.62]].map(([x, y]) => new THREE.Vector2(x, y));
    const robe = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), cloth);
    robe.material.side = THREE.DoubleSide;
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), dark);
    hood.position.set(0, 1.75, -0.02);
    hood.scale.set(1, 1.15, 1.05);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 20), red);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.55;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.04), red);
    tail.position.set(0.16, 1.1, -0.3);
    this.tail = tail;
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), glow(0xb68cff, 2.4));
    emblem.position.set(0, 1.15, -0.34);
    this.emblem = emblem;
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), cloth);
      sh.position.set(s * 0.33, 1.45, 0);
      sh.scale.set(1, 0.6, 1);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 16), glow(0xb68cff, 2.4));
      ring.position.set(s * 0.36, 0.85, 0.06);
      root.add(sh, ring);
    }
    root.add(robe, hood, scarf, tail, emblem);
  }
  update(dt) {
    this.tickCommon(dt);
    this.tail.rotation.x = Math.sin(this.time * 2) * 0.15 - 0.15;
    this.emblem.rotation.y += dt * 2;
    this.root.position.y = Math.sin(this.time * 1.4) * 0.015;
  }
}
