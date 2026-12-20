import * as THREE from 'three';
import { std, glow, additive, glowSprite, paperTexture, damp, lerp, clamp, smooth, rng } from './util.js';
import { sculptGeo, sculptMat } from './sculpt.js';

const ease = (t) => t * t * (3 - 2 * t);
/**
 * Telegraph pose curve: the boss snaps most of the way into its wind-up early (so the threat reads at once), then
 * creeps the last stretch under tension until the strike releases. Pair with `tremble` for the held beat.
 */
const windup = (t) => (t < 0.55 ? 0.82 * (1 - (1 - t / 0.55) ** 3) : 0.82 + 0.18 * ease((t - 0.55) / 0.45));
/** a small shiver while a strike is held back, growing toward release */
const tremble = (tg, t) => (tg ? Math.sin(t * 47) * 0.018 * Math.max(0, (tg.p - 0.6) / 0.4) : 0);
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
    if (!this.manualRig) this.rig?.update(dt);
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
      pivot.add(sleeve);
      root.add(pivot);
      return { pivot, s };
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
    let lean = 0, spreadL = 0.22, spreadR = 0.22, fwdL = 0, fwdR = 0, headX = 0, rise = 0;
    const p = tg ? windup(tg.p) : 0;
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
    this.root.rotation.z = tremble(tg, t) * 0.6;
    this.root.position.z = k * 1.3;
    this.head.rotation.x = damp(this.head.rotation.x, headX, 9, dt);
    this.head.rotation.y = Math.sin(t * 0.7) * 0.08 * (1 - (frozen ? 1 : 0));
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
    const fur = this.track(std(0x1d1012, { roughness: 0.85 }));
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.5);
    this.group.add(root);
    this.torso = new THREE.Group();
    this.torso.position.y = 1.35;
    // sculpted body (src/render/sculpts.js): one seamless torso with mane, spine ridge and painted ember stripes
    const body = this.track(sculptMat({ roughness: 0.82 }));
    const part = (name) => new THREE.Mesh(sculptGeo(name), body);
    this.torso.add(part('beast.torso'));
    // legs: front and hind shapes, each hanging from its shoulder/hip pivot
    this.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
      const pv = new THREE.Group();
      pv.position.set(sx * 0.82, 0.1, sz > 0 ? 0.95 : -1.35);
      const leg = part(sz > 0 ? 'beast.legF' : 'beast.legB');
      leg.scale.x = sx; // mirror the left side
      pv.add(leg);
      pv.userData = { sx, sz };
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
      for (let k = 0; k < 6; k++) {
        const seg = new THREE.Group();
        seg.position.set(0, k ? 0.42 : 0, 0);
        const r = 0.24 - k * 0.032;
        const ball = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.34, 4, 10), k < 3 ? fur : flame(1.1 + k * 0.25));
        ball.position.y = 0.2;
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
    const p = tg ? windup(tg.p) : 0;
    const rear = tg ? (tg.key === 'roar' ? p * 0.95 : tg.key === 'descent' ? p * 0.6 : p * 0.35) : 0;
    this.torso.rotation.x = damp(this.torso.rotation.x, -rear * 0.7 + this.kick * 0.3, 10, dt);
    this.torso.rotation.z = tremble(tg, t) * 1.5;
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
    this.manualRig = true;
    const metal = std(0xcfd3e4, { metalness: 0.9, roughness: 0.25 });
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.6);
    this.group.add(root);
    this.body = new THREE.Group();
    root.add(this.body);
    // sculpted body (src/render/sculpts.js): legs, open haori coat, sash, pauldrons, masked face and swept hair in one mesh
    const bodyMat = this.track(sculptMat({ roughness: 0.7 }));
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
    const busy = tg || this.kick > 0.05 || stagger || s.execAnim;
    an.setVelocity(busy ? 0 : this._vz || 0, busy ? 0 : this._vx || 0);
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
  }
}

// ---------------------------------------------------------------- THE LANTERN WARDEN
export class Warden extends Actor {
  constructor() {
    super();
    const iron = this.track(std(0x251d24, { roughness: 0.45, metalness: 0.7 }));
    const root = (this.root = new THREE.Group());
    root.scale.setScalar(1.55);
    this.group.add(root);
    this.body = new THREE.Group();
    root.add(this.body);
    // sculpted armour (src/render/sculpts.js): kabuto, menpo, layered sode, laced cuirass, kusazuri, greaves, and arms
    // that hold the glaive and the lantern shield
    this.body.add(new THREE.Mesh(sculptGeo('warden.body'), this.track(sculptMat({ roughness: 0.5, metalness: 0.35 }))));
    this.eyeMat = glow(0x40ff9a, 3);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.02), this.eyeMat);
      e.position.set(s * 0.09, 3.1, 0.35);
      this.body.add(e);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.9, 5), glow(0x2ad880, 1.3));
      horn.position.set(s * 0.3, 3.75, 0.2);
      horn.rotation.z = -s * 0.7;
      this.body.add(horn);
    }
    // tattered cape and belt lanterns
    const capeM = this.track(std(0x3a0f12, { roughness: 0.85 }));
    capeM.side = THREE.DoubleSide;
    const cape = new THREE.Mesh(new THREE.LatheGeometry([[0.62, 2.9], [0.72, 2.2], [0.85, 1.2], [1.0, 0.25]].map(([x, y]) => new THREE.Vector2(x, y)), 16, Math.PI * 0.62, Math.PI * 0.76), capeM);
    this.cape = cape;
    this.body.add(cape);
    this.beltLamps = [-0.45, 0, 0.45].map((x, i) => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), glow(0x40ff9a, 1.6));
      lamp.position.set(x, 1.45 - Math.abs(x) * 0.2, 0.62);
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
    const p = tg ? windup(tg.p) : 0;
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
    this.body.rotation.z = tremble(tg, t) * 0.7;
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
    // sculpted teardrop flame with paper streamers; unlit, tinted each frame, shaded by its vertex colours
    this.core = new THREE.Mesh(sculptGeo('wisp.body'), glow(0xbfe8ff, 2.2, { vertexColors: true }));
    this.faceMat = glow(0x120a1c, 1);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), this.faceMat);
      e.scale.y = 1.6;
      e.position.set(s * 0.15, 0.06, 0.39);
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
    const p = s.tg ? windup(s.tg.p) : 0;
    const red = new THREE.Color().setRGB(1, 0.35, 0.3);
    const cool = new THREE.Color().setRGB(0.75, 0.9, 1);
    const c = cool.lerp(red, p);
    this.core.material.color.copy(c).multiplyScalar(1.45); // bright, but low enough that the flame shading survives bloom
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
      const want = this.cineMotion === 'walk' ? 1.45 : 0;
      this.rig.anim.setVelocity(meas ? this._pv : want, meas ? this._pl : 0);
      this.rig.update(dt);
    } else this.rig?.play(this.cineMotion || 'idle');
    this.tail.rotation.x = Math.sin(this.time * 2) * 0.15 - 0.15;
    this.emblem.rotation.y += dt * 2;
    this.root.position.y = Math.sin(this.time * 1.4) * 0.015;
  }
}

