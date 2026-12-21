import * as THREE from 'three';

/**
 * The stock GLB sleeves and shoulder pads are inflated tubes (reads as padded boxes / puffy armour, especially seen from behind).
 * Pull every cloth vertex that is mostly skinned to an arm bone toward that arm's centre line (bind pose, so skinning keeps
 * it), strongest around the shoulder cap, easing off toward the wrist. Geometry is cloned so shared GLB meshes are untouched.
 * opts.k = remaining fraction of the radius at the shoulder (0.7 = 30% slimmer), opts.kWrist = at the wrist.
 */
export function slimArms(mesh, { k = 0.74, kWrist = 0.9 } = {}) {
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
