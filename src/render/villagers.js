// Hollowed villagers: the eclipse has emptied them. They stand and shuffle along the road verges in Hinomori and the
// first stretch of the road, bowed, swaying, with a vacant head tilt that slowly turns to follow Ren as he passes and
// faint, cold eyes. They are clones of the Ren GLB rig (one fetch, SkeletonUtils clones), re-tinted per villager from a
// few shared materials, so draw calls stay low.
//
// Hook for stage.js (see Stage.addVillagers / update / setQuality):
//   const v = await Villagers.create(manifest);  scene.add(v.group);
//   v.update(dt, renObject3D)     every frame
//   v.setQuality('low'|'medium'|'high')
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadCharacterGltf, CharacterRig } from './characters.js';
import { glowSprite } from './util.js';
import { terrainY } from './world.js';

// (x, z, facing, walks?) kept on the verges: never inside the middle lane |x| < 3.4 where the cameras run, and clear of
// the farmhouses (|x| >= 12) and the beast clearing (z < -63).
const SPOTS = [
  [-4.6, -2, 0.5, 0], [4.9, -6, -0.5, 1], [-5.4, -12, 0.2, 1], [5.6, -16, -0.3, 0], [-4.2, -22, -0.6, 0], [4.4, -27, 0.4, 1],
  [-6.0, -33, 0.3, 0], [5.9, -38, -0.2, 0], [-4.8, -44, 0.7, 1], [4.6, -49, -0.6, 0], [-5.6, -55, 0.1, 0], [5.2, -60, -0.4, 1],
  [-3.9, 5, 0.3, 0], [5.0, 9, -0.2, 0],
];
const TONES = [[0.55, 0.5, 0.46], [0.42, 0.44, 0.5], [0.5, 0.42, 0.38], [0.4, 0.46, 0.42]];
const HIDE = ['Ronin_5', 'Ronin_6', 'Ronin_16']; // the sheathed sword: villagers carry none

export class Villagers {
  constructor() {
    this.group = new THREE.Group();
    this.list = [];
    this.t = 0;
    this.quality = 'high';
  }

  static async create(manifest) {
    const v = new Villagers();
    const loaded = await loadCharacterGltf(manifest, 'ren');
    if (!loaded) return null;
    const { gltf, def } = loaded;
    const mats = new Map();
    const tinted = (m, i) => {
      const key = `${m.uuid}:${i % TONES.length}`;
      if (!mats.has(key)) {
        const c = m.clone();
        const k = TONES[i % TONES.length];
        c.color.multiply(new THREE.Color(k[0], k[1], k[2]));
        if (c.emissive) c.emissive.setRGB(0.01, 0.015, 0.03);
        mats.set(key, c);
      }
      return mats.get(key);
    };
    SPOTS.forEach(([x, z, face, walks], i) => {
      const g = { scene: cloneSkinned(gltf.scene), animations: gltf.animations };
      const rig = new CharacterRig(g, { ...def, id: `VILLAGER_${i}` }, `villager${i}`);
      rig.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (HIDE.includes(o.name)) { o.visible = false; return; }
        o.castShadow = false;
        o.material = Array.isArray(o.material) ? o.material.map((m) => tinted(m, i)) : tinted(o.material, i);
      });
      const a = rig.anim;
      if (a) { a.hollow = 1; a.setArmed(false, true); a.time += i * 7.3; }
      const root = rig.root;
      const s = 0.9 + ((i * 37) % 17) / 100; // 0.90 .. 1.06
      root.scale.setScalar(s);
      root.position.set(x, terrainY(z), z);
      root.rotation.y = (x < 0 ? Math.PI / 2 : -Math.PI / 2) + face; // stand facing the road
      // faint cold eyes
      const head = rig.scene.getObjectByName('Head');
      const eyes = [];
      if (head) for (const e of [-1, 1]) {
        const sp = glowSprite(0x9ad8ff, 0.07, 0.65);
        sp.position.set(e * 0.035, 0.06, 0.1);
        head.add(sp); eyes.push(sp);
      }
      v.group.add(root);
      v.list.push({ rig, root, home: [x, z], face, walks: !!walks, dir: 1, span: 3 + (i % 3), off: 0, eyes, turn: 0, seed: i * 1.7 });
      if (walks) { rig.root.rotation.y = 0; }
    });
    return v;
  }

  setQuality(q) {
    this.quality = q;
    const n = q === 'high' ? this.list.length : q === 'medium' ? 10 : 6;
    this.list.forEach((v, i) => { v.root.visible = i < n; });
  }

  /** ren: an Object3D whose world position is the player (the pilgrim group) */
  update(dt, ren = null) {
    this.t += dt;
    const rp = ren ? ren.getWorldPosition(this._rp || (this._rp = new THREE.Vector3())) : null;
    for (const v of this.list) {
      if (!v.root.visible) continue;
      const wx = v.home[0], wz = v.home[1] + v.off;
      const near = rp ? Math.hypot(rp.x - wx, rp.z - wz) : 99;
      // slow shuffle along the verge, turning at each end
      if (v.walks) {
        const sp = 0.38;
        v.off += v.dir * sp * dt;
        if (Math.abs(v.off) > v.span) { v.dir *= -1; v.off = Math.sign(v.off) * v.span; }
        const want = v.dir > 0 ? 0 : Math.PI; // +z is rotation 0
        const diff = Math.atan2(Math.sin(want - v.turn), Math.cos(want - v.turn));
        v.turn += diff * Math.min(1, dt * 1.4);
        v.root.rotation.y = v.turn;
        v.rig.anim?.setVelocity(sp * 0.9 * (Math.abs(diff) > 0.6 ? 0 : 1), 0);
        v.root.position.set(wx, terrainY(wz), wz);
      } else v.rig.anim?.setVelocity(0, 0);
      // the vacant head tilt turns to follow Ren as he passes (slowly, as if on a string)
      if (ren && near < 15) v.rig.face(ren); else if (v.rig._faceTarget) v.rig.face(null);
      for (const e of v.eyes) e.material.opacity = 0.45 + 0.25 * Math.sin(this.t * 1.3 + v.seed) + (near < 8 ? 0.2 : 0);
      v.rig.update(dt);
    }
  }
}
