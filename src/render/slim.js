import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The stock GLB sleeves and shoulder pads are inflated tubes (reads as padded boxes / puffy armour, especially seen from behind).
 * Pull every cloth vertex that is mostly skinned to an arm bone toward that arm's centre line (bind pose, so skinning keeps
 * it), strongest around the shoulder cap, easing off toward the wrist. Geometry is cloned so shared GLB meshes are untouched.
 * opts.k = remaining fraction of the radius at the shoulder (0.7 = 30% slimmer), opts.kWrist = at the wrist.
 */
export function slimArms(mesh, { k = 0.74, kWrist = 0.7 } = {}) {
  if (!mesh.isSkinnedMesh || mesh.userData.slimmed) return false;
  const sk = mesh.skeleton, names = sk.bones.map((b) => b.name);
  const idx = (n) => names.indexOf(n);
  const pos = (n) => { const i = idx(n); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()); };
  const g = mesh.geometry = mesh.geometry.clone();
  const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  if (!SI) return false;
  mesh.userData.slimmed = true;
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), ab = new THREE.Vector3(), q = new THREE.Vector3();
  for (const side of ['L', 'R']) {
    const sh = pos('UpperArm_' + side), el = pos('LowerArm_' + side), wr = pos('Hand_' + side);
    if (!sh || !el || !wr) continue;
    const ids = new Set([idx('UpperArm_' + side), idx('LowerArm_' + side)]);
    const segs = [[sh, el, 0], [el, wr, 0.5]];
    for (let i = 0; i < P.count; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (ids.has(SI.getComponent(i, c))) w += SW.getComponent(i, c);
      if (w < 0.45) continue;
      v.fromBufferAttribute(P, i);
      // nearest point on the shoulder-elbow-wrist polyline (skip the shoulder cap's far side: only verts on this arm's side)
      let best = 1e9, bp = null, bt = 0, bs = 0;
      for (const [s0, s1, off] of segs) {
        a.copy(s0); b.copy(s1); ab.subVectors(b, a);
        const t = THREE.MathUtils.clamp(v.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
        q.copy(a).addScaledVector(ab, t);
        const d = q.distanceToSquared(v);
        if (d < best) { best = d; bp = q.clone(); bt = t; bs = off; }
      }
      if (Math.sqrt(best) > 0.3) continue; // belongs to something else (torso panel, hakama)
      // fraction along the whole arm 0 (shoulder) .. 1 (wrist); the shoulder cap beyond the joint counts as 0
      const along = bs + bt * 0.5;
      const f = THREE.MathUtils.lerp(k, kWrist, THREE.MathUtils.smoothstep(along, 0, 1));
      const s = THREE.MathUtils.lerp(1, f, Math.min(1, (w - 0.45) / 0.35));
      v.sub(bp).multiplyScalar(s).add(bp);
      P.setXYZ(i, v.x, v.y, v.z);
    }
  }
  P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  return true;
}

/**
 * Runtime "de-blocking" pass for stock GLB armour and cloth (gauntlets, pauldrons, cuffs, kamishimo): welds coincident vertices,
 * relaxes the hard chunky silhouette edges with a few damped Laplacian steps (open-boundary verts are pinned so seams stay shut,
 * bind pose so skinning keeps following), then rebuilds normals with a crease angle so panels read as rounded cloth/lacquer
 * instead of flat facets. Skin attributes are untouched. Geometry is cloned.
 * opts: iter (relax steps), lambda (step size), crease (radians; edges sharper than this stay hard).
 */
export function softenMesh(mesh, { iter = 2, lambda = 0.35, crease = 0.95 } = {}) {
  if (mesh.userData.softened || !mesh.geometry?.attributes?.position) return false;
  mesh.userData.softened = true;
  let g = mesh.geometry.clone();
  const P = g.attributes.position;
  const n = P.count;
  const ix = g.index ? g.index.array : null;
  const triCount = ix ? ix.length / 3 : n / 3;
  const tri = (t, k) => (ix ? ix[t * 3 + k] : t * 3 + k);
  // weld by position
  const key = new Map(), rep = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000);
    let r = key.get(k); if (r === undefined) { r = i; key.set(k, i); }
    rep[i] = r;
  }
  const nb = new Map(), edgeCount = new Map();
  const add = (a, b) => { let s = nb.get(a); if (!s) nb.set(a, s = new Set()); s.add(b); };
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const a = rep[tri(t, k)], b = rep[tri(t, (k + 1) % 3)];
      if (a === b) continue;
      add(a, b); add(b, a);
      const e = a < b ? a + '_' + b : b + '_' + a;
      edgeCount.set(e, (edgeCount.get(e) || 0) + 1);
    }
  }
  const pinned = new Set();
  for (const [e, c] of edgeCount) if (c < 2) { const [a, b] = e.split('_'); pinned.add(+a); pinned.add(+b); }
  const cur = new Map();
  for (const r of nb.keys()) cur.set(r, [P.getX(r), P.getY(r), P.getZ(r)]);
  for (let it = 0; it < iter; it++) {
    const nxt = new Map();
    for (const [r, s] of nb) {
      const p = cur.get(r);
      if (pinned.has(r)) { nxt.set(r, p); continue; }
      let x = 0, y = 0, z = 0;
      for (const o of s) { const q = cur.get(o); x += q[0]; y += q[1]; z += q[2]; }
      const c = s.size;
      nxt.set(r, [p[0] + (x / c - p[0]) * lambda, p[1] + (y / c - p[1]) * lambda, p[2] + (z / c - p[2]) * lambda]);
    }
    for (const [r, p] of nxt) cur.set(r, p);
  }
  for (let i = 0; i < n; i++) { const p = cur.get(rep[i]); if (p) P.setXYZ(i, p[0], p[1], p[2]); }
  P.needsUpdate = true;
  g = toCreasedNormals(g, crease);
  g.computeBoundingSphere();
  mesh.geometry = g;
  return true;
}
