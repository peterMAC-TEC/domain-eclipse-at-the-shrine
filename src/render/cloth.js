// Secondary motion for the GLB characters: verlet ribbons (scarf, headband tails, sash) and dangling charms.
// Each chain is pinned to a bone, simulated in world space (so a lunge, a dash or a knockback whips it behind the body),
// and drawn in the rig root's local space so it stays glued to the bone whatever the stage does to the actor afterwards.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _a = new THREE.Vector3();

export class Chain {
  /**
   * @param rig      CharacterRig (needs .root, .scene)
   * @param o.bone   bone name the chain is pinned to
   * @param o.offset [x,y,z] anchor offset in the rig root's frame, metres (+z = the way the character faces)
   * @param o.rest   [x,y,z] direction the chain wants to hang in, in the same frame (a little stiffness)
   * @param o.n      segments, o.len total length (m), o.width root width (m), o.taper end/root width ratio
   */
  constructor(rig, o) {
    this.rig = rig;
    this.bone = rig.scene.getObjectByName(o.bone);
    this.ok = !!this.bone;
    if (!this.ok) return;
    this.n = o.n ?? 7;
    this.len = o.len ?? 0.5;
    this.width = o.width ?? 0.06;
    this.taper = o.taper ?? 0.7;
    this.gravity = o.gravity ?? 7;
    this.drag = o.drag ?? 0.93;
    this.stiff = o.stiff ?? 0.05;
    this.flutter = o.flutter ?? 0.5;
    this.phase = o.phase ?? Math.random() * 6;
    this.cord = !!o.cord;
    // frame change: the scene may be turned to face +Z, so convert root-frame vectors into bone-local ones
    const inv = rig.scene.quaternion.clone().invert();
    this.off = new THREE.Vector3(...(o.offset || [0, 0, 0])).applyQuaternion(inv);
    this.restLocal = new THREE.Vector3(...(o.rest || [0, -1, -0.3])).normalize().applyQuaternion(inv);
    this.sideLocal = new THREE.Vector3(1, 0, 0).applyQuaternion(inv);
    this.fwdLocal = new THREE.Vector3(0, 0, 1).applyQuaternion(inv);
    this.p = Array.from({ length: this.n + 1 }, () => new THREE.Vector3());
    this.q = this.p.map((v) => v.clone());
    this.fresh = true;
    const nv = (this.n + 1) * 2;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2));
    const col = new Float32Array(nv * 3);
    const c = new THREE.Color(o.color ?? 0xd8a24a), c2 = new THREE.Color(o.color2 ?? o.color ?? 0xd8a24a);
    for (let i = 0; i <= this.n; i++) { _w.set(c.r, c.g, c.b).lerp(_v.set(c2.r, c2.g, c2.b), i / this.n); for (let k = 0; k < 2; k++) col.set([_w.x, _w.y, _w.z], (i * 2 + k) * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = [];
    for (let i = 0; i < this.n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.0, side: THREE.DoubleSide, emissive: new THREE.Color(o.color ?? 0xd8a24a), emissiveIntensity: o.glow ?? 0.12 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.name = 'cloth';
    rig.root.add(this.mesh);
    this.tip = null; // optional object hung from the last point (a charm)
  }

  /** hang an object (charm) from the free end */
  hang(obj) { this.tip = obj; this.mesh.add(obj); return obj; }

  update(dt, t) {
    if (!this.ok) return;
    const root = this.rig.root;
    let vis = true; for (let o = root; o; o = o.parent) if (!o.visible) { vis = false; break; }
    this.mesh.visible = vis;
    if (!vis) { this.fresh = true; return; }
    dt = Math.min(dt, 1 / 30);
    if (dt < 1e-5) return;
    root.updateWorldMatrix(true, false);
    this.bone.updateWorldMatrix(true, false);
    this.bone.matrixWorld.decompose(_v, _q, _s);
    const ws = _s.y; // metres -> world (the actor / stage may scale the rig)
    const anchor = this.p[0];
    const prevA = _w.copy(anchor);
    anchor.copy(this.off).applyMatrix4(this.bone.matrixWorld);
    // sides: lateral axis and rest direction in world space
    const side = this._side || (this._side = new THREE.Vector3());
    side.copy(this.sideLocal).applyQuaternion(_q);
    const fwd = this._fwd || (this._fwd = new THREE.Vector3());
    fwd.copy(this.fwdLocal).applyQuaternion(_q);
    const rest = this._rest || (this._rest = new THREE.Vector3());
    rest.copy(this.restLocal).applyQuaternion(_q);
    const seg = (this.len / this.n) * ws;
    if (this.fresh || prevA.distanceTo(anchor) > 2.2 * ws) {
      for (let i = 0; i <= this.n; i++) { this.p[i].copy(anchor).addScaledVector(rest, seg * i); this.q[i].copy(this.p[i]); }
      this.fresh = false;
    }
    const g = this.gravity * ws, h2 = dt * dt;
    for (let i = 1; i <= this.n; i++) {
      const p = this.p[i], q = this.q[i];
      _v.copy(p).sub(q).multiplyScalar(this.drag);
      q.copy(p);
      p.add(_v);
      p.y -= g * h2;
      // a breath of air: lets a motionless ribbon still stir
      const f = Math.sin(t * 2.1 + this.phase + i * 0.9) * this.flutter * 0.6 * ws * h2;
      p.x += f; p.z += Math.cos(t * 1.7 + this.phase + i * 0.7) * this.flutter * 0.5 * ws * h2;
      // soft pull toward the hanging pose (keeps the cloth from collapsing into the body)
      _w.copy(anchor).addScaledVector(rest, seg * i);
      p.lerp(_w, this.stiff * (1 - i / (this.n + 1) * 0.5));
    }
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i <= this.n; i++) {
        const a = this.p[i - 1], b = this.p[i];
        _v.copy(b).sub(a); const d = Math.max(1e-6, _v.length());
        const k = (d - seg) / d;
        if (i === 1) b.addScaledVector(_v, -k); else { a.addScaledVector(_v, k * 0.5); b.addScaledVector(_v, -k * 0.5); }
      }
      anchor.copy(this.off).applyMatrix4(this.bone.matrixWorld);
    }
    // mesh in root-local space
    const inv = _m.copy(root.matrixWorld).invert();
    const pos = this.mesh.geometry.attributes.position, uv = this.mesh.geometry.attributes.uv;
    for (let i = 0; i <= this.n; i++) {
      const u = i / this.n;
      const w = this.width * (1 + (this.taper - 1) * u) * 0.5 * ws;
      // the ribbon's width runs along the body's lateral axis, rolled a little by the segment direction so it twists as it flies
      const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(this.n, i + 1)];
      _v.copy(b).sub(a).normalize();
      // width axis: the body's lateral axis, handing over to its forward axis as the chain swings sideways so it never corkscrews
      const par = Math.abs(side.dot(_v)), sw = Math.min(1, Math.max(0, (par - 0.45) / 0.4));
      _w.copy(side).multiplyScalar(1 - sw).addScaledVector(fwd, sw);
      _w.addScaledVector(_v, -_w.dot(_v));
      if (_w.lengthSq() < 1e-4) _w.copy(side); else _w.normalize();
      if (this.cord) { _w.set(0, 0, 1).addScaledVector(_v, -_v.z).normalize(); }
      const L = _s.copy(this.p[i]).addScaledVector(_w, -w).applyMatrix4(inv), R = _a.copy(this.p[i]).addScaledVector(_w, w).applyMatrix4(inv);
      pos.setXYZ(i * 2, L.x, L.y, L.z); pos.setXYZ(i * 2 + 1, R.x, R.y, R.z);
      uv.setXY(i * 2, 0, u); uv.setXY(i * 2 + 1, 1, u);
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.boundingSphere = null;
    if (this.tip) {
      const e = this.p[this.n], f = this.p[this.n - 1];
      this.tip.position.copy(e).applyMatrix4(inv);
      _w.copy(e).applyMatrix4(inv); _s.copy(f).applyMatrix4(inv); _w.sub(_s).normalize(); // continues down the cord
      this.tip.quaternion.setFromUnitVectors(_down, _w);
      // swing speed lights the bell
      this._spd = (this._spd || 0) * 0.85 + this.p[this.n].distanceTo(this.q[this.n]) / Math.max(dt, 1e-4) * 0.15;
    }
  }
}
const _down = new THREE.Vector3(0, -1, 0);

/** Omamori charm on a cord: brocade pouch, gold ties and a small bell. Local -y points down the cord (hung end). */
export function buildCharm(colour = 0x8a1a2a, scale = 1) {
  const g = new THREE.Group();
  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.075, 0.016), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55, emissive: colour, emissiveIntensity: 0.25 }));
  pouch.position.y = -0.05;
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: 0xe0b050, metalness: 0.8, roughness: 0.3, emissive: 0x6a4a10, emissiveIntensity: 0.5 }));
  tie.position.y = -0.022;
  const bellMat = new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 0.95, roughness: 0.25, emissive: 0xffa020, emissiveIntensity: 0.6 });
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), bellMat);
  bell.position.y = -0.105;
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 6), new THREE.MeshStandardMaterial({ color: 0xc02838, roughness: 0.7 }));
  tassel.position.set(0, -0.13, 0); tassel.rotation.x = Math.PI;
  g.add(pouch, tie, bell, tassel);
  g.scale.setScalar(scale);
  g.userData.bell = bellMat;
  return g;
}
