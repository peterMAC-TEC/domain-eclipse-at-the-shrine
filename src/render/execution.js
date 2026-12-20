// Presentation side of lanes, Stormfall and boss executions.
// The rules engine decides *what* happens (beats, timing, success); this module only shows it.
import * as THREE from 'three';
import { terrainY } from './world.js';
import { additive, clamp, damp, lerp } from './util.js';

const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const LANE_W = 1.7;
const GOLD = 0xffd36a;
const BLUE = 0x5ac8ff;

export class ExecFX {
  constructor(stage) {
    this.s = stage;
    this.scene = stage.scene;
    this.props = [];     // persistent pieces (seals, sword, lane strips) with their own update
    this.shot = null;    // current execution camera shot
    this.shotT0 = 0;
    this.freeze = 0;     // 1 = rain and lightning stand still
    this.collapse = null;
    this.laneX = 0;
    // arena rain: streaks that fall around Kagero's clearing (and stop dead during his execution)
    const N = 420;
    const g = new THREE.BufferGeometry();
    this.rainPos = new Float32Array(N * 6);
    this.rainV = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.32, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
    for (let i = 0; i < N; i++) this.seedDrop(i, true);
  }

  seedDrop(i, anyY) {
    const p = this.rainPos, o = i * 6;
    const x = (Math.random() - 0.5) * 22, z = -44 - Math.random() * 20;
    const y = terrainY(z) + (anyY ? Math.random() * 12 : 12);
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
    p[o + 3] = x + 0.05; p[o + 4] = y - 0.55; p[o + 5] = z;
    this.rainV[i] = 16 + Math.random() * 8;
  }

  // ---------------------------------------------------------------- props
  prop(obj, update, { persist = false } = {}) {
    this.scene.add(obj);
    const p = { obj, update, t: 0, persist };
    this.props.push(p);
    return p;
  }

  drop(p) {
    p.obj.removeFromParent();
    p.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    this.props.splice(this.props.indexOf(p), 1);
  }

  clear({ all = true } = {}) {
    [...this.props].forEach((p) => { if (all || !p.persist) this.drop(p); });
    this.shot = null;
    this.freeze = 0;
    this.collapse = null;
    this.anim = null;
  }

  // ---------------------------------------------------------------- Stormfall
  stormMark(lanes, game) {
    const camZ = this.s.camPos.z;
    lanes.forEach((l) => {
      const grp = new THREE.Group();
      const len = 9;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 0.86, len), additive(BLUE, 1.6, { opacity: 0 }));
      strip.rotation.x = -Math.PI / 2;
      const edgeM = additive(0xdff4ff, 2.4, { opacity: 0 });
      const edges = [-1, 1].map((s) => {
        const e = new THREE.Mesh(new THREE.PlaneGeometry(0.06, len), edgeM);
        e.rotation.x = -Math.PI / 2;
        e.position.x = s * LANE_W * 0.43;
        return e;
      });
      grp.add(strip, ...edges);
      const z = camZ - len / 2 + 2.2;
      grp.position.set(l * LANE_W, terrainY(z) + 0.04, z);
      grp.userData.lane = l;
      const tg = game.telegraph;
      this.prop(grp, (p) => {
        const k = tg ? clamp((game.t - tg.start) / Math.max(0.01, tg.end - tg.start)) : 1;
        const flick = 0.75 + Math.sin(this.s.time * (12 + k * 30)) * 0.25;
        strip.material.opacity = (0.12 + k * 0.4) * flick;
        edgeM.opacity = (0.4 + k * 0.6) * flick;
        if (!game.telegraph && p.t > 0.2) return true; // resolved or cancelled
        return false;
      });
    });
  }

  stormStrike(lanes) {
    const camZ = this.s.camPos.z;
    // Bolts frame the struck lane instead of filling the line of sight: the nearest one used to land a metre from the
    // lens and bloom whited the boss out for several frames. Keep them 2 m+ away, beside the sightline, and dimmer.
    lanes.forEach((l) => {
      for (let b = 0; b < 3; b++) {
        const z = camZ - 2.2 - b * 2.4;
        const side = b % 2 ? 1 : -1;
        const x = l * LANE_W + (l === 0 ? side * (0.75 + Math.random() * 0.3) : (Math.random() - 0.5) * 0.6);
        const y0 = terrainY(z);
        const bolt = new THREE.Group();
        let px = 0, py = 14;
        for (let i = 0; i < 9; i++) {
          const nx = px + (Math.random() - 0.5) * 1.1, ny = py - 14 / 9;
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1, 0.09), additive(0xe8f6ff, 2, { opacity: 1 }));
          seg.position.set((px + nx) / 2, (py + ny) / 2, 0);
          seg.scale.y = Math.hypot(nx - px, ny - py);
          seg.rotation.z = Math.atan2(-(nx - px), ny - py);
          bolt.add(seg);
          px = nx; py = ny;
        }
        bolt.position.set(x, y0, z);
        this.prop(bolt, (p) => {
          const k = p.t / 0.35;
          bolt.children.forEach((c) => { c.material.opacity = Math.max(0, 1 - k) * (Math.random() < 0.8 ? 1 : 0.2); });
          return k >= 1;
        });
        this.s.fx.burst(new THREE.Vector3(x, y0 + 0.2, z), BLUE, 14, 5, 0.4, 0.08, 4);
        this.s.fx.ring(new THREE.Vector3(x, y0 + 0.05, z), 0xbfe6ff, 2.2, 0.4);
      }
    });
    this.s.flashScreen(0xcfeaff, 0.16);
    this.s.kickShake(0.5);
  }

  // ---------------------------------------------------------------- execution beats
  start() {
    this.clear({ all: false });
    this.shot = 'catch';
    this.shotT0 = this.s.time;
  }

  beat(b, game) {
    if (b.cam) { this.shot = b.cam; this.shotT0 = this.s.time; if (!this.s.reduced) this.s.whip = Math.max(this.s.whip || 0, b.cam === 'ritual' ? 0 : 0.85); } // every cut is a whip
    if (b.anim) this.anim = b.anim;
    const s = this.s, fx = s.fx;
    const foe = s.foe;
    const aim = s.aimPoint(new THREE.Vector3());
    const blade = foe?.blade ? foe.blade.getWorldPosition(new THREE.Vector3()) : aim.clone();
    const R = s.reduced ? 0.35 : 1;
    switch (b.vfx) {
      case 'seals': {
        // two golden seals close on his blade and hold it
        [-1, 1].forEach((side, i) => {
          const ring = new THREE.Group();
          const m = additive(GOLD, 3, { opacity: 0 });
          const outer = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 6, 48), m);
          const inner = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.015, 6, 6), m);
          const glyph = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.16, 4), m);
          ring.add(outer, inner, glyph);
          this.prop(ring, (p) => {
            const at = foe?.blade ? foe.blade.getWorldPosition(new THREE.Vector3()) : blade;
            const k = ease(p.t / 0.6);
            ring.position.copy(at).add(new THREE.Vector3(side * lerp(1.6, 0.18, k), 0.15 + i * 0.25, 0.2));
            ring.quaternion.copy(s.camera.quaternion);
            inner.rotation.z += 0.02 * side;
            glyph.rotation.z -= 0.03 * side;
            const out = this.sealOut ? clamp((s.time - this.sealOut) / 0.5) : 0;
            m.opacity = Math.min(1, p.t * 3) * (1 - out);
            ring.scale.setScalar(1 + out * 3);
            return out >= 1;
          });
        });
        this.sealOut = 0;
        fx.flash(blade, GOLD, 6, 0.5);
        s.kickShake(0.4 * R);
        s.hitstop = 0.12;
        this.collapse = { k: 0, from: s.time };
        break;
      }
      case 'rainFreeze': this.freeze = 1; s.flashScreen(0xffffff, 0.12); break;
      case 'lightningReverse': {
        // lightning runs backwards: from the ground, up the blade, into Kagero
        const from = new THREE.Vector3(blade.x + 1.5, terrainY(blade.z), blade.z + 0.8);
        const path = [from, blade.clone(), aim.clone()];
        fx.add(1.3, (p) => {
          const seg = p < 0.5 ? 0 : 1;
          const k = seg === 0 ? p * 2 : (p - 0.5) * 2;
          const at = path[seg].clone().lerp(path[seg + 1], ease(k));
          fx.burst(at, Math.random() < 0.5 ? BLUE : 0xffffff, 6, 1.8, 0.4, 0.09, 0);
          if (Math.random() < 0.3) fx.flash(at, BLUE, 2, 0.2);
        });
        s.flashScreen(BLUE, 0.2);
        break;
      }
      case 'afterimagesCollapse': {
        this.collapse = { k: 0, from: s.time, closing: true };
        break;
      }
      case 'goldenPulse': {
        // the title slams on the beat of the golden pulse
        { const d = game?.exec?.def; if (d && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('cine:slam', { detail: { kicker: d.cls === 'elemental' ? 'ELEMENTAL EXECUTION' : 'FINISHER', title: d.name.toUpperCase(), line: 'Kagero is released', hue: '#ffd36a', hold: 3.4 } })); }
        this.sealOut = s.time;
        this.freeze = 0;
        fx.ring(aim, GOLD, 16, 1.1, { faceCamera: true });
        fx.ring(s.foePos.clone().setY(s.foePos.y + 0.08), GOLD, 20, 1.3);
        fx.burst(aim, GOLD, 220, 12, 1.2, 0.22, 0);
        fx.flash(aim, 0xfff0c0, 16, 0.8);
        s.flashScreen(0xffe7a0, 0.6);
        s.kickShake(0.9 * R);
        s.hitstop = 0.25;
        s.slowMo(0.8, 0.25); // freeze-frame, then the reaction plays in slow motion
        s.impact = s.reduced ? 0 : 0.08;
        if (foe) foe.hurt = 1;
        break;
      }
      case 'dissolve': {
        // released into blue light: no gore, he simply comes apart into lightning motes
        const g = foe?.group;
        s.slowMo(1.6, 0.3); // he comes apart in slow motion
        if (!g) break;
        const base = g.scale.x;
        fx.add(2.4, (p) => {
          g.scale.setScalar(base * (1 - ease(p) * 0.25));
          g.position.y = s.foePos.y + p * 0.4;
          foe.hurt = 1;
          const at = s.foePos.clone();
          at.x += (Math.random() - 0.5) * 1.4; at.y += 0.4 + Math.random() * 3.4; at.z += (Math.random() - 0.5);
          fx.burst(at, Math.random() < 0.6 ? BLUE : 0xe8f6ff, 6 + Math.floor(p * 10), 1.2 + p * 2, 1.2, 0.09, -3);
        }, () => { g.visible = false; fx.burst(aim, BLUE, 160, 6, 1.8, 0.14, -2); });
        break;
      }
      case 'swordUpright': {
        // only the sword remains, standing in the stone, with one last spark
        const sword = new THREE.Group();
        const steel = new THREE.MeshStandardMaterial({ color: 0xcfd3e4, metalness: 0.9, roughness: 0.25 });
        const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.6, 0.02), steel);
        blade2.position.y = 0.8;
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 1.6), additive(BLUE, 1.6, { opacity: 0.5 }));
        edge.position.set(0, 0.8, 0.012);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0x2a2a30 }));
        guard.position.y = 1.62;
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a24 }));
        grip.position.y = 1.85;
        sword.add(blade2, edge, guard, grip);
        sword.position.set(s.foePos.x + 0.25, s.foePos.y - 0.45, s.foePos.z + 0.6);
        sword.rotation.set(0.08, 0.4, -0.06);
        const tip = new THREE.Vector3();
        let sparked = false;
        this.prop(sword, (p) => {
          edge.material.opacity = 0.25 + Math.max(0, Math.sin(p.t * 3)) * 0.2 * Math.max(0, 1 - p.t / 6);
          if (!sparked && p.t > 1.3) {
            sparked = true;
            grip.getWorldPosition(tip);
            fx.burst(tip, 0xe8f6ff, 26, 3, 0.5, 0.06, 2);
            fx.flash(tip, BLUE, 2.5, 0.4);
          }
          return false;
        }, { persist: true });
        break;
      }
      case 'cutThrough': {
        fx.spell('slash', aim, aim);
        fx.flash(aim, 0xffa0c8, 8, 0.4);
        s.kickShake(0.5 * R);
        s.hitstop = 0.12;
        break;
      }
      case 'sealPush': {
        fx.ring(aim, GOLD, 7, 0.8, { faceCamera: true });
        fx.burst(aim, 0xff6a4a, 90, 8, 0.8, 0.16, 0);
        s.kickShake(0.5 * R);
        break;
      }
      default: break;
    }
  }

  fail() {
    this.clear({ all: false });
    this.s.fx.burst(this.s.aimPoint(new THREE.Vector3()), BLUE, 120, 10, 0.8, 0.16, 0);
    this.s.flashScreen(0xff4040, 0.3);
    this.s.kickShake(0.6);
  }

  /** Camera for the current execution shot. Returns true if it set pos/look. */
  camera(pos, look, game) {
    if (!this.shot) return false;
    const s = this.s;
    const f = s.foePos;
    const t = s.time - this.shotT0;
    const R = !s.reduced;
    const at = (x, y, z) => pos.set(f.x + x, f.y + y, f.z + z);
    const lk = (x, y, z) => look.set(f.x + x, f.y + y, f.z + z);
    // each shot has its own lens and dutch angle; the ritual shot keeps the gameplay lens so the hands stay in register
    let roll = 0, lens = 0;
    switch (this.shot) {
      case 'catch': { const k = R ? ease(t / 1.2) : 1; at(lerp(1.9, 1.5, k), 2.0, lerp(5.6, 4.8, k)); lk(0, 2.0, 0); roll = lerp(-5, -2, k); lens = lerp(40, 34, k); break; }
      case 'freeze': { const k = R ? ease(t / 1.2) : 0; at(lerp(1.5, 0.9, k), lerp(2.0, 2.2, k), lerp(4.8, 3.7, k)); lk(0, 2.2, 0); roll = lerp(-2, 3, k); lens = lerp(34, 58, k); break; } // rack: the lens tightens as the world stops
      case 'ritual': at(0, 2.0, 7.2); lk(0, 2.1, 0); s.handsVisible = true; break;
      case 'blade': { const k = R ? ease(t / 1.4) : 0.5; at(lerp(-1.6, -1.0, k), 1.3, 3.2); lk(0.3, 2.1, 0); roll = lerp(8, 5, k); lens = 27; break; }
      case 'pullback': { const k = R ? ease(t / 1.4) : 1; at(0, lerp(2.3, 3.0, k), lerp(4.8, 9, k)); lk(0, 2.0, 0); roll = lerp(6, 0, k); lens = lerp(30, 44, k); break; }
      case 'impact': { const k = R ? ease(t / 0.9) : 1; at(lerp(0.3, 0.1, k), 2.1, lerp(5.4, 4.7, k)); lk(0, 2.1, 0); roll = lerp(-9, -3, k); lens = lerp(34, 30, k) + (R ? Math.max(0, 1 - t / 0.35) * 34 : 0); break; } // a zoom punch on the strike
      case 'orbit': { const a = R ? 0.3 + t * 0.3 : 0.4, k = R ? ease(t / 2.4) : 0; at(Math.sin(a) * lerp(6.8, 5.2, k), lerp(2.3, 2.9, k), Math.cos(a) * lerp(6.8, 5.2, k)); lk(0, lerp(1.9, 2.4, k), 0); roll = Math.sin(t * 0.5) * 3; lens = lerp(38, 32, k); break; }
      case 'sword': { const k = R ? ease(t / 3) : 0; at(lerp(2.3, 1.7, k), lerp(1.4, 1.1, k), lerp(3.6, 2.8, k)); lk(0.25, 0.9, 0.6); roll = lerp(0, -2, k); lens = lerp(46, 60, k); break; }
      default: return false;
    }
    // handheld breath so no shot is ever perfectly still
    if (R && this.shot !== 'ritual') {
      pos.x += Math.sin(s.time * 0.9) * 0.012; pos.y += Math.sin(s.time * 1.3 + 1) * 0.008;
      look.x += Math.sin(s.time * 0.7 + 2) * 0.02;
    }
    s.cineRoll = roll * Math.PI / 180;
    s.cineLens = lens ? lens + (s.camera.aspect < 0.9 ? 12 : 0) : null;
    return true;
  }

  update(dt, game) {
    const s = this.s;
    // lane offset for the gameplay camera
    this.laneX = damp(this.laneX, game.status === 'fight' && game.chapter?.kind === 'boss' ? (game.lane || 0) * LANE_W : 0, 16, dt);
    // rain in Kagero's clearing
    const rainOn = game.stage === 'rival' && game.status !== 'idle';
    this.rain.visible = rainOn;
    if (rainOn && !this.freeze) {
      const p = this.rainPos;
      for (let i = 0; i < this.rainV.length; i++) {
        const o = i * 6, d = this.rainV[i] * dt;
        p[o + 1] -= d; p[o + 4] -= d;
        if (p[o + 4] < terrainY(p[o + 2])) {
          // splash: a few drops land close to the camera and kick up tiny bouncing beads
          const cam = s.camera.position;
          if ((i & 3) === 0 && Math.abs(p[o + 3] - cam.x) < 9 && Math.abs(p[o + 5] - cam.z) < 12) {
            const y = terrainY(p[o + 5]) + 0.03;
            for (let k = 0; k < 2; k++) s.fx.parts.emit(p[o + 3], y, p[o + 5], (Math.random() - 0.5) * 1.2, 0.8 + Math.random() * 1.2, (Math.random() - 0.5) * 1.2, 0.35, 0.025, 0x9fc8ff, 9);
          }
          this.seedDrop(i, false);
        }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    this.rain.material.opacity = this.freeze ? 0.55 : 0.32;
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i];
      p.t += dt;
      if (p.update(p) === true) this.drop(p);
    }
    if (this.collapse) {
      const c = this.collapse;
      c.k = c.closing ? Math.min(1, c.k + dt / 1.2) : 0;
    }
  }
}
