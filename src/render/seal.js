import * as THREE from 'three';
import { additive } from './util.js';

/**
 * The sealing: a portal of light opens around a beaten guardian, the body breaks into hundreds of shards,
 * the shards burst outward, hang for a beat, then stream into the charm slot on Ren's belt (a HUD element,
 * so the target is given in screen space and followed every frame while the camera moves).
 */
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

export class Seal {
  constructor(scene, { phone = false } = {}) {
    this.scene = scene;
    this.max = phone ? 420 : 900;
    this.portals = [];
    this.burst = null;
    this.v = new THREE.Vector3();
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.e = new THREE.Euler();
  }

  // ---------------------------------------------------------------- portal
  /** Opens a sealing circle on the ground and a gate ring behind the guardian. Returns a handle with close(). */
  openPortal(at, color, size = 2.5) {
    const g = new THREE.Group();
    g.position.copy(at);
    const ground = new THREE.Mesh(new THREE.RingGeometry(size * 0.92, size, 72), additive(color, 2.2, { opacity: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0.04;
    const inner = new THREE.Mesh(new THREE.RingGeometry(size * 0.62, size * 0.66, 6, 1), additive(0xffffff, 1.6, { opacity: 0.7 }));
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.05;
    // ticks around the circle, like a seal stamped into the stone
    const ticks = new THREE.Group();
    const tickGeo = new THREE.PlaneGeometry(0.06, size * 0.18);
    const tickMat = additive(color, 2, { opacity: 0.85 });
    for (let i = 0; i < 24; i++) {
      const t = new THREE.Mesh(tickGeo, tickMat);
      const a = (i / 24) * Math.PI * 2;
      t.position.set(Math.cos(a) * size * 0.8, 0.06, Math.sin(a) * size * 0.8);
      t.rotation.set(-Math.PI / 2, 0, -a);
      ticks.add(t);
    }
    // pillars of light that rise from the circle
    const pillars = new THREE.Group();
    const pGeo = new THREE.PlaneGeometry(0.16, 1);
    pGeo.translate(0, 0.5, 0);
    const pMat = additive(color, 1.4, { opacity: 0.45 });
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(pGeo, pMat);
      const a = (i / 8) * Math.PI * 2;
      p.position.set(Math.cos(a) * size, 0, Math.sin(a) * size);
      p.rotation.y = -a;
      pillars.add(p);
    }
    // the gate: two counter-rotating rings standing behind the body
    const gate = new THREE.Group();
    gate.position.y = size * 0.95;
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(size * 0.95, 0.045, 8, 96), additive(color, 2.6, { opacity: 0.95 }));
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(size * 0.8, 0.025, 6, 6), additive(0xffffff, 1.8, { opacity: 0.8 }));
    gate.add(r1, r2);
    g.add(ground, inner, ticks, pillars, gate);
    g.scale.setScalar(0.001);
    this.scene.add(g);
    const P = { g, ground, inner, ticks, pillars, gate, r1, r2, t: 0, open: 0, closing: -1, size, mats: [ground.material, inner.material, tickMat, pMat, r1.material, r2.material] };
    P.base = P.mats.map((m) => m.opacity);
    P.close = () => { if (P.closing < 0) P.closing = 0; };
    this.portals.push(P);
    return P;
  }

  // ---------------------------------------------------------------- shatter
  /** Samples points on the guardian's visible meshes (world space) with their colours. */
  sample(group, tint, n = this.max) {
    const meshes = [];
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh || !o.geometry?.attributes?.position) return;
      for (let p = o; p; p = p.parent) { if (!p.visible) return; if (p === group) break; }
      meshes.push(o);
    });
    const pts = [], cols = [];
    const tc = new THREE.Color(tint), c = new THREE.Color();
    if (!meshes.length) return { pts, cols };
    for (let i = 0; i < n; i++) {
      const o = meshes[(Math.random() * meshes.length) | 0];
      const pos = o.geometry.attributes.position;
      const k = (Math.random() * pos.count) | 0;
      const v = new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) continue;
      pts.push(v);
      const mc = o.material?.color;
      if (mc) c.copy(mc); else c.copy(tc);
      // shards keep a little of the body's colour, but glow in the guardian's element
      c.lerp(tc, 0.45 + Math.random() * 0.4).multiplyScalar(1.3 + Math.random() * 1.2);
      if (Math.random() < 0.15) c.setRGB(1.6, 1.5, 1.35);
      cols.push(c.clone());
    }
    return { pts, cols };
  }

  /**
   * Breaks the body into shards. `target()` returns the belt slot in normalised device coords {x, y} (or null);
   * `onArrive()` fires once, when most of the shards have reached it.
   */
  shatter({ pts, cols }, center, camera, { target, onArrive, reduced = false } = {}) {
    if (this.burst) this.endBurst();
    const n = Math.min(pts.length, reduced ? 160 : this.max);
    if (!n) { onArrive?.(); return; }
    const geo = new THREE.TetrahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const S = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i].clone();
      const out = p.clone().sub(center);
      out.y = Math.max(0.2, out.y * 0.4 + 0.6);
      out.normalize().multiplyScalar(3 + Math.random() * 8);
      out.x += (Math.random() - 0.5) * 3; out.z += (Math.random() - 0.5) * 3;
      S.push({
        p, v: out,
        size: 0.025 + Math.random() * Math.random() * 0.11,
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        spin: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18),
        home: 0.55 + Math.random() * 0.5 + (i / n) * 0.25, // staggered: a stream, not a blob
        swirl: Math.random() * Math.PI * 2,
        done: false,
      });
      mesh.setColorAt(i, cols[i]);
    }
    mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
    this.burst = { mesh, geo, mat, S, t: 0, camera, target, onArrive, arrived: 0, fired: false, n };
  }

  endBurst() {
    const b = this.burst;
    if (!b) return;
    if (!b.fired) { b.fired = true; b.onArrive?.(); }
    this.scene.remove(b.mesh); b.geo.dispose(); b.mat.dispose(); b.mesh.dispose();
    this.burst = null;
  }

  /** Where the belt slot is in the world this frame: just in front of the lens, under the screen point. */
  beltPoint(b, out) {
    const ndc = b.target?.() || { x: -0.6, y: -0.75 };
    out.set(ndc.x, ndc.y, 0.5).unproject(b.camera).sub(b.camera.position).normalize();
    return out.multiplyScalar(0.9).add(b.camera.position);
  }

  update(dt) {
    // portals
    for (let i = this.portals.length - 1; i >= 0; i--) {
      const P = this.portals[i];
      P.t += dt;
      P.open = Math.min(1, P.open + dt / 0.55);
      let k = ease(P.open);
      if (P.closing >= 0) {
        P.closing += dt / 0.5;
        k *= 1 - ease(P.closing);
        if (P.closing >= 1) {
          this.scene.remove(P.g);
          P.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
          P.mats.forEach((m) => m.dispose());
          this.portals.splice(i, 1);
          continue;
        }
      }
      P.g.scale.setScalar(Math.max(0.001, k * (1 + 0.04 * Math.sin(P.t * 7))));
      P.ticks.rotation.y = P.t * 0.6;
      P.inner.rotation.z = -P.t * 1.1;
      P.r1.rotation.z = P.t * 1.6;
      P.r2.rotation.z = -P.t * 2.4;
      P.pillars.scale.y = P.size * 2.2 * ease(P.open) * (1 + 0.15 * Math.sin(P.t * 11));
      const flick = 0.85 + 0.15 * Math.sin(P.t * 23);
      P.mats.forEach((m, j) => { m.opacity = P.base[j] * flick; });
    }
    // shards
    const b = this.burst;
    if (!b) return;
    b.t += dt;
    const belt = this.beltPoint(b, this.v.clone());
    const drag = Math.pow(0.12, dt);
    let alive = 0;
    for (let i = 0; i < b.n; i++) {
      const s = b.S[i];
      let scale = s.size;
      if (!s.done) {
        if (b.t < s.home) {
          // the burst: thrown out, slowing, drifting up as the light lets go of them
          s.p.addScaledVector(s.v, dt);
          s.v.multiplyScalar(drag);
          s.v.y += 1.2 * dt;
          scale *= Math.min(1, b.t * 12);
        } else {
          // the stream: each shard curls in toward the belt, faster the closer it gets
          const k = Math.min(1, (b.t - s.home) / 0.75);
          const to = belt.clone().sub(s.p);
          const d = to.length();
          const side = new THREE.Vector3(-to.z, 0.4, to.x).normalize().multiplyScalar(Math.sin(s.swirl + b.t * 9) * d * 0.35 * (1 - k));
          s.p.addScaledVector(to.add(side), 1 - Math.exp(-dt * (2.5 + k * k * 22)));
          scale *= 1 - k * 0.65;
          if (k >= 1 || d < 0.03) { s.done = true; b.arrived++; }
        }
        s.rot.x += s.spin.x * dt; s.rot.y += s.spin.y * dt; s.rot.z += s.spin.z * dt;
        alive++;
      }
      this.q.setFromEuler(s.rot);
      this.s.setScalar(s.done ? 0 : scale);
      this.m.compose(s.p, this.q, this.s);
      b.mesh.setMatrixAt(i, this.m);
    }
    b.mesh.instanceMatrix.needsUpdate = true;
    if (!b.fired && b.arrived >= b.n * 0.6) { b.fired = true; b.onArrive?.(); }
    if (!alive || b.t > 3.5) this.endBurst();
  }

  /** Clears everything (chapter reset). */
  clear() {
    this.endBurst();
    this.portals.forEach((P) => P.close());
  }
}
