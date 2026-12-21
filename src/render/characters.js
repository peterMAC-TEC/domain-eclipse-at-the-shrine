// GLB character pipeline: registry, loading with fallbacks, clip mapping, weapon sockets.
//
// public/assets/characters/character-manifest.json lists every character with its exact GLB path, expected
// AnimationClip names (logical name -> clip name), bone sockets, scale and forward axis. When a GLB is not
// supplied (status "missing") or fails to load, the procedural actor stays in place — labelled TEMPORARY —
// and a development warning names the exact file that is still needed.
import { gradeFaceTexture } from './face.js';
import { slimArms, softenMesh } from './slim.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Animator } from './animator.js';
import { buildKatana } from './katana.js';
import { Chain, buildCharm } from './cloth.js';

const BASE = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');

export async function loadCharacterManifest() {
  try {
    const r = await fetch(`${BASE}/assets/characters/character-manifest.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn('[characters] character-manifest.json could not be loaded — all characters are TEMPORARY procedural models.', e);
    return null;
  }
}

/** An animated, normalised GLB character. */
export class CharacterRig {
  constructor(gltf, def, key) {
    this.key = key;
    this.def = def;
    this.scene = gltf.scene;
    this.root = new THREE.Group();
    this.root.name = `${def.id}_root`;
    this.root.add(this.scene);
    this.normalise();
    this.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    this.polishMaterials();
    this.mixer = new THREE.AnimationMixer(this.scene);
    this.clips = new Map(gltf.animations.map((c) => [c.name, c]));
    this.actions = new Map();
    this.current = null;
    this.poseBones = new Map();
    if (def.motionProfile === 'samurai') {
      for (const name of ['Chest', 'Head', 'UpperArm_L', 'UpperArm_R', 'LowerArm_L', 'LowerArm_R', 'UpperLeg_L', 'UpperLeg_R']) {
        const bone = this.scene.getObjectByName(name);
        if (bone) this.poseBones.set(name, { bone, rest: bone.quaternion.clone() });
      }
    }
    // procedural animation layer (IK, gait, attack/hit/kneel moves): replaces the three stock clips as the body driver
    this.anim = null;
    if (def.motionProfile === 'samurai' && !/[?&]legacyMotion/.test(globalThis.location?.search || '')) {
      const a = new Animator(this, key === 'ren' ? 'ren' : 'kagero');
      if (a.ok) this.anim = a;
    }
    if (def.motionProfile === 'samurai') { const hb = this.scene.getObjectByName('Head'); if (hb?.isBone) hb.scale.multiplyScalar(1.07); } // head read small at fight distance; slight up-scale (children: face, headband follow)
    (globalThis.__rigs ||= {})[key] = this;
    this.chains = [];
    this.clock = 0;
    if (def.motionProfile === 'samurai') { try { this.addSecondary(key === 'ren' ? 'ren' : 'kagero'); } catch (e) { console.warn('[characters] secondary motion skipped', e?.message || e); } }
    this.missingClips = Object.entries(def.clips || {}).filter(([k, name]) => !this.anim && !this.clips.has(name)).map(([k, name]) => `${k} -> ${name}`);
    if (this.missingClips.length) console.warn(`[characters] ${def.file}: ${this.missingClips.length} expected clips missing (${this.missingClips.join(', ')}). Those moves keep the procedural pose.`);
  }

  /** Scale to targetHeight, stand on y=0, face +Z (the camera). */
  normalise() {
    const d = this.def;
    if (d.forward === '-Z' && d.replaces !== 'hands') this.scene.rotation.y = Math.PI;
    if (d.forward === '+X') this.scene.rotation.y = -Math.PI / 2;
    if (d.forward === '-X') this.scene.rotation.y = Math.PI / 2;
    if (!d.targetHeight) return;
    this.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.scene);
    const h = Math.max(1e-3, box.max.y - box.min.y);
    const k = d.targetHeight / h;
    this.scene.scale.multiplyScalar(k);
    this.scene.position.y -= box.min.y * k;
  }

  /**
   * Grade the stock GLB materials for the game's lighting: the pale skin and white tabi/kimono blew out to flat paper under the
   * eclipse key, so tone them down and give skin a warm subsurface tint; lacquer and iron get a little sheen so armour reads as armour.
   */
  polishMaterials() {
    const seen = new Set();
    const kag = this.def.id === 'CHR_002';
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const n = m.name || '';
        if (/^Skin/.test(n)) { m.color.multiplyScalar(kag ? 0.62 : 0.85); m.roughness = 0.62; m.emissive = new THREE.Color(kag ? 0x3a1410 : 0x2a0e08); m.emissiveIntensity = 0.5; }
        else if (/^Face/.test(n)) { gradeFaceTexture(m, kag); m.color.setScalar(kag ? 0.8 : 0.9); m.roughness = 0.7; m.emissive = new THREE.Color(0x1c0806); m.emissiveIntensity = 0.4; } // faces were blowing out to a pale mask under the rim lights: eyes and brows have to survive
        else if (/Tabi|Kimono_White|Wrap_Light/.test(n)) m.color.multiplyScalar(0.7);
        else if (/Lacquer|Iron/.test(n)) { m.metalness = Math.max(m.metalness, 0.5); m.roughness = 0.38; }
        else if (/Gilt/.test(n)) { m.metalness = 0.9; m.roughness = 0.3; m.emissive = new THREE.Color(0x4a2a06); m.emissiveIntensity = 0.5; }
        else if (/Kamishimo|Hakama|Kimono_(Blue|Brown|Black|Grey)/.test(n)) {
          // dark cloth sank into one silhouette blob at fight distance: lift it a touch and give the torso layer a faint sheen so sleeve / torso / hakama separate
          m.roughness = /Hakama/.test(n) ? 0.84 : 0.72;
          if (/Black|Kamishimo/.test(n)) m.color.multiplyScalar(kag ? 1.35 : 1.2);
          else m.color.multiplyScalar(1.1);
          if (m.emissive && !/Hakama/.test(n)) { m.emissive.copy(m.color).multiplyScalar(0.06); m.emissiveIntensity = 1; }
        }
        else if (/Hair/.test(n)) { m.roughness = 0.35; m.color.multiplyScalar(1.6); }
        m.needsUpdate = true;
      }
      if (kag && o.isSkinnedMesh && /Kamishimo/.test([].concat(o.material)[0]?.name || '')) this.droopWings(o);
      if (o.isSkinnedMesh && !/Skin|Face|Hair|Tabi|Sole|Cord|Hakama|Obi/.test([].concat(o.material)[0]?.name || '')) slimArms(o, { k: kag ? 0.76 : 0.74 }); // inflated sleeve / shoulder tubes read as padded boxes
      if (o.isSkinnedMesh && !/Skin|Face|Hair|Tabi|Sole|Cord|Obi/.test([].concat(o.material)[0]?.name || '') && !/[?&]noSoften/.test(globalThis.location?.search || '')) {
        const hak = /Hakama/.test([].concat(o.material)[0]?.name || '');
        softenMesh(o, hak ? { iter: 0, crease: 0.7 } : { iter: 2, lambda: 0.35, crease: 0.95 }); // de-block gauntlets / pauldrons / cuffs
      }
    });
  }

  /**
   * Kagero's stock kamishimo has stiff horizontal "wings" at the shoulders that read as planks glued to a T-pose. Rotate each wing
   * down about its shoulder point (in the bind pose, so skinning keeps them following the arms) so they hang like a real
   * samurai vest, with a slight curl.
   */
  droopWings(mesh) {
    if (mesh.userData.drooped) return;
    mesh.userData.drooped = true;
    const g = mesh.geometry = mesh.geometry.clone();
    const p = g.attributes.position;
    const px = 0.13, py = 1.43, ang = 1.0; // pivot at the shoulder, ~57 degrees down
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const ax = Math.abs(x);
      if (ax <= px || y < 1.15) continue;
      const w = Math.min(1, (ax - px) / 0.1); // blend in so the seam at the collar stays closed
      const a = ang * w, s = Math.sin(a), c = Math.cos(a), dx = ax - px, dy = y - py;
      const nx = dx * c + dy * s, ny = -dx * s + dy * c;
      p.setX(i, Math.sign(x) * (px + nx)); p.setY(i, py + ny);
    }
    // volume: the stock wing is a paper-thin plane. Inflate it along position-welded normals (so split verts move together and
    // no seam opens), cup it across the span so it wraps the shoulder, and add a soft fold running down the hang.
    g.computeVertexNormals();
    const nrm = g.attributes.normal, acc = new Map(), kf = (i) => Math.round(p.getX(i) * 400) + ',' + Math.round(p.getY(i) * 400) + ',' + Math.round(p.getZ(i) * 400);
    for (let i = 0; i < p.count; i++) { const k = kf(i); const a = acc.get(k) || [0, 0, 0]; a[0] += nrm.getX(i); a[1] += nrm.getY(i); a[2] += nrm.getZ(i); acc.set(k, a); }
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(x);
      if (ax <= px + 0.01 || y < 0.9) continue;
      const w = Math.min(1, (ax - px) / 0.08), span = Math.min(1, (ax - px) / 0.3);
      const a = acc.get(kf(i)), l = Math.hypot(a[0], a[1], a[2]) || 1;
      const th = 0.016 * w * (0.6 + 0.4 * Math.sin(span * Math.PI)); // thickest mid-span, tapering at the edge
      const cup = 0.03 * w * Math.sin(span * Math.PI * 0.9); // front/back cup so it wraps the arm instead of a flat blade
      const fold = 0.007 * w * Math.sin((y - py) * 38 + ax * 14);
      p.setXYZ(i, x + (a[0] / l) * th, y + (a[1] / l) * th - 0.012 * w * span, z + (a[2] / l) * th + fold - cup * 0.4);
    }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }

  /**
   * Secondary motion: what makes each of them read as a person in silhouette. Ren trails a saffron travelling scarf;
   * Kagero ties a crimson hachimaki (two flying tails) and wears his mother's omamori charm and bell on a cord at the hip.
   */
  addSecondary(who) {
    const add = (o) => { const c = new Chain(this, o); if (c.ok) this.chains.push(c); return c; };
    const band = (bone, y, r, h, color, em) => {
      const b = this.scene.getObjectByName(bone); if (!b) return null;
      const inv = this.scene.quaternion.clone().invert();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 18, 1, true), new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide, emissive: color, emissiveIntensity: em }));
      m.position.set(0, y, 0); m.castShadow = false; b.add(m); return m;
    };
    if (who === 'ren') {
      band('Neck', 0.035, 0.066, 0.07, 0xd89a3c, 0.1);
      add({ bone: 'Neck', offset: [0.03, 0.02, -0.07], rest: [0.15, -1, -0.5], n: 9, len: 0.62, width: 0.095, taper: 0.8, color: 0xe0a844, color2: 0x9a5a1c, gravity: 6, drag: 0.94, stiff: 0.03, flutter: 0.9, phase: 0.4 });
      add({ bone: 'Neck', offset: [-0.02, 0.02, -0.07], rest: [-0.2, -1, -0.6], n: 8, len: 0.46, width: 0.08, taper: 0.75, color: 0xcf8f34, color2: 0x8a4c18, gravity: 6, drag: 0.94, stiff: 0.03, flutter: 0.9, phase: 2.2 });
    } else {
      band('Head', 0.115, 0.103, 0.045, 0xb41f2f, 0.3);
      add({ bone: 'Head', offset: [0.015, 0.115, -0.1], rest: [0.2, -0.8, -1], n: 8, len: 0.46, width: 0.05, taper: 0.9, color: 0xc4202f, color2: 0x6a0e1a, gravity: 3.5, drag: 0.95, stiff: 0.04, flutter: 1.0, phase: 1.1 });
      add({ bone: 'Head', offset: [-0.015, 0.11, -0.1], rest: [-0.25, -0.9, -1], n: 8, len: 0.36, width: 0.045, taper: 0.9, color: 0xc4202f, color2: 0x6a0e1a, gravity: 3.5, drag: 0.95, stiff: 0.04, flutter: 1.0, phase: 3.4 });
      const c = add({ bone: 'Hips', offset: [-0.2, -0.02, 0.1], rest: [0, -1, 0.15], n: 5, len: 0.26, width: 0.008, taper: 1, color: 0xe0b050, gravity: 16, drag: 0.9, stiff: 0.0, flutter: 0.1, cord: true, glow: 0.4 });
      if (c.ok) { c.charm = c.hang(buildCharm(0xa01a30, 2.1)); this.charm = c.charm; }
    }
  }

  has(name) { return this.clips.has(this.def.clips?.[name]) || !!this.anim?.has(name); }

  /** Play a logical clip ('idle', 'dash', ...). once=true holds the last frame (clampWhenFinished). */
  play(name, { fade = 0.18, once = false, speed = 1 } = {}) {
    const clipName = this.def.clips?.[name];
    const clip = clipName && this.clips.get(clipName);
    if (this.anim) {
      // procedural body: idle/walk/run are speed-driven locomotion, everything else is a move
      if (name === 'idle' || name === 'wake') { this.anim.setVelocity(0, 0); this.anim.release(); this.current = { name, action: null }; return true; }
      if (name === 'walk') { this.anim.setVelocity(1.4, 0); this.current = { name, action: null }; return true; }
      if (name === 'run' || name === 'dash') { this.anim.setVelocity(4.2, 0); this.current = { name, action: null }; return true; }
      if (this.anim.has(name)) { if (this.current?.name !== name) this.anim.play(name, { speed }); this.current = { name, action: null }; return true; }
    }
    if (!clip) return false;
    if (this.current?.name === name) return true;
    let action = this.actions.get(name);
    if (!action) { action = this.mixer.clipAction(clip); this.actions.set(name, action); }
    action.reset();
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = once;
    action.timeScale = speed;
    action.enabled = true;
    if (this.current) action.crossFadeFrom(this.current.action, fade, true);
    action.play();
    this.current = { name, action };
    return true;
  }

  /** A bone or node by socket name (see manifest `sockets`). */
  socket(name) {
    const node = this.def.sockets?.[name] || name;
    return this.scene.getObjectByName(node) || null;
  }

  /** Attach an object to a socket; returns false (and leaves it where it was) if the bone is missing. */
  attach(obj, socketName) {
    const s = this.socket(socketName);
    if (!s) { console.warn(`[characters] ${this.def.file}: socket "${socketName}" (${this.def.sockets?.[socketName]}) not found.`); return false; }
    s.add(obj);
    return true;
  }

  /**
   * A real katana pair: the GLB's own sheathed sword (a flat, rigid slab skinned to the hip) is hidden and replaced by a
   * scabbard on the Hips bone plus a drawn sword in the right hand. `draw`/`sheathe` move events swap them.
   */
  attachKatana({ drawn = true } = {}) {
    if (this.kat) return this.kat;
    const names = this.def.id === 'CHR_001' ? ['Ronin_5', 'Ronin_6', 'Ronin_16'] : ['Samurai_Retainer_5', 'Samurai_Retainer_6', 'Samurai_Retainer_7', 'Samurai_Retainer_16', 'Samurai_Retainer_17'];
    this.scene.traverse((o) => { if (o.isMesh && names.includes(o.name)) o.visible = false; });
    const hips = this.scene.getObjectByName('Hips'), hand = this.scene.getObjectByName('Hand_R');
    if (!hips || !hand) return null;
    const k = buildKatana();
    k.saya.position.set(0.2, 0.05, 0.2);
    k.saya.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.06, -0.34, -0.94).normalize());
    hips.add(k.saya);
    k.held.rotation.x = Math.PI / 2;
    hand.add(k.held);
    this.kat = { ...k, drawn };
    this.setDrawn(drawn);
    if (this.anim) this.anim.onEvent = (n) => { if (n === 'draw') this.setDrawn(true); else if (n === 'sheathe') this.setDrawn(false); };
    return this.kat;
  }
  setDrawn(d) {
    const k = this.kat; if (!k) return;
    k.drawn = d; k.held.visible = d; k.hilt.visible = !d;
  }

  /** Translucent copy for afterimages (shares the skeleton pose at creation; animates on its own mixer). */
  ghost(material) {
    const g = cloneSkinned(this.scene);
    g.traverse((o) => { if (o.isMesh) { o.material = material; o.castShadow = false; } });
    const mixer = new THREE.AnimationMixer(g);
    // afterimages mirror the live pose (bones copied each frame) so the copies move with him instead of looping idle
    const src = []; const dst = [];
    this.scene.traverse((o) => { if (o.isBone) src.push(o); });
    g.traverse((o) => { if (o.isBone) dst.push(o); });
    const sync = () => { for (let i = 0; i < src.length && i < dst.length; i++) { dst[i].position.copy(src[i].position); dst[i].quaternion.copy(src[i].quaternion); } };
    return { object: g, mixer, sync: this.anim ? sync : null };
  }

  // The imported locomotion clips remain the base. Combat poses are layered over them
  // using the same attack progress and kick that drive the existing VFX.
  swordPose({ wind = 0, strike = 0, kind = '', kneel = 0, dt = 0 }) {
    if (this.anim) return; // the animator owns the pose
    if (!this.poseBones.size) return;
    const amount = Math.max(wind, strike);
    const wide = kind === 'splitter' || kind === 'rapture';
    const lift = kind === 'stormfall' ? 1.2 : wide ? 0.75 : 1.45;
    const target = new THREE.Quaternion();
    const e = new THREE.Euler(0, 0, 0, 'XYZ');
    const poses = {
      Chest: [-0.16 * wind + 0.28 * strike + kneel * 0.35, (wide ? -0.48 : 0.24) * wind - 0.5 * strike, 0],
      Head: [-0.18 * kneel, -0.12 * wind, 0],
      UpperArm_R: [-lift * wind + 0.85 * strike, 0.25 * amount, -0.75 * amount],
      LowerArm_R: [-0.65 * wind + 0.35 * strike, 0, 0.25 * amount],
      UpperArm_L: [-0.45 * wind, -0.12 * amount, 0.55 * amount],
      LowerArm_L: [-0.55 * wind, 0, -0.22 * amount],
      UpperLeg_L: [-0.26 * wind - 0.45 * kneel, 0, 0.05 * wind],
      UpperLeg_R: [0.18 * wind + 0.35 * kneel, 0, -0.05 * wind],
    };
    for (const [name, a] of Object.entries(poses)) {
      const entry = this.poseBones.get(name);
      if (!entry) continue;
      e.set(...a);
      target.copy(entry.rest).multiply(new THREE.Quaternion().setFromEuler(e));
      entry.pose ||= entry.rest.clone();
      entry.pose.slerp(target, 1 - Math.exp(-Math.max(dt, 0.001) * 20));
      entry.bone.quaternion.slerp(entry.pose, Math.min(1, amount + kneel));
    }
  }

  // ---- dialogue acting API (see NOTES-B.md)
  say(dur, o) { return this.anim?.say(dur, o); }
  stopSay() { this.anim?.stopSay(); }
  /** listen(true | target): listening pose, and with an Object3D (or another rig) the head turns to it */
  listen(on = true) {
    this._faceTarget = on && typeof on === 'object' ? on.root || on.group || on : null;
    this.anim?.listen(!!on);
    if (!on) this.anim?.setLook(0, 0);
  }
  /** head turn toward a world object (or null to stop); also used by the speaker */
  face(target) {
    this._faceTarget = target ? target.root || target.group || target : null;
    if (!target) this.anim?.setLook(0, 0);
  }
  emote(name, o) { return this.play(name, o); }
  update(dt) {
    if (this._faceTarget && this.anim) {
      const me = this.scene.getWorldPosition(this._p1 || (this._p1 = new THREE.Vector3()));
      const to = this._faceTarget.getWorldPosition(this._p2 || (this._p2 = new THREE.Vector3()));
      const q = this.scene.getWorldQuaternion(this._q1 || (this._q1 = new THREE.Quaternion())).invert();
      const d = to.sub(me).applyQuaternion(q);
      // the rig faces +Z with +x as its left, so a target on its left gives a positive yaw
      const yaw = Math.max(-1.0, Math.min(1.0, Math.atan2(d.x, d.z)));
      this.anim.setLook(yaw, Math.max(-0.3, Math.min(0.3, -Math.atan2(d.y - 1.5, Math.hypot(d.x, d.z)) * 0.5)));
    }
    if (this.anim) this.anim.update(dt); else this.mixer.update(dt);
    if (this.chains.length) { this.clock += dt; for (const c of this.chains) c.update(dt, this.clock); }
  }
}

const loader = new GLTFLoader();

/** Load one character. Returns a CharacterRig, or null (with a warning) so callers keep the TEMPORARY fallback. */
export async function loadCharacter(manifest, key, { url = null } = {}) {
  const def = manifest?.characters?.[key];
  if (!def) return null;
  const href = url || `${BASE}/${manifest.base}${def.file}`;
  try {
    if (!href.startsWith('blob:') && !href.startsWith('data:')) {
      // a dev server or SPA host answers a missing file with index.html: report that as "not found", clearly
      const head = await fetch(href, { method: 'HEAD' });
      if (!head.ok || (head.headers.get('content-type') || '').includes('text/html')) throw new Error('file not found');
    }
    const gltf = await loader.loadAsync(href);
    return new CharacterRig(gltf, def, key);
  } catch (e) {
    console.warn(`[characters] could not load ${href} for ${def.id} (${e?.message || e}). Keeping the TEMPORARY procedural model.`);
    return null;
  }
}

/** Load a character's raw GLTF once (for cloned crowds such as render/villagers.js). Returns { gltf, def } or null. */
export async function loadCharacterGltf(manifest, key) {
  const def = manifest?.characters?.[key];
  if (!def) return null;
  try { return { gltf: await loader.loadAsync(`${BASE}/${manifest.base}${def.file}`), def }; } catch (e) { console.warn(`[villagers] could not load ${def.file} (${e?.message || e})`); return null; }
}

/** Load a separate weapon GLB (e.g. Kagero's katana). */
export async function loadProp(manifest, file, { url = null } = {}) {
  try {
    const gltf = await loader.loadAsync(url || `${BASE}/${manifest.base}${file}`);
    return gltf.scene;
  } catch (e) {
    console.warn(`[characters] could not load prop ${file} (${e?.message || e}).`);
    return null;
  }
}

/**
 * Load every supplied character and hand each rig to the stage. Missing ones are reported once, by exact path.
 * Returns a status summary for the settings screen.
 */
export async function loadAllCharacters(stage, { probe = false } = {}) {
  const manifest = await loadCharacterManifest();
  if (!manifest) return { manifest: null, loaded: [], missing: [] };
  const loaded = [], missing = [];
  for (const [key, def] of Object.entries(manifest.characters)) {
    if (def.status === 'missing' && !probe) { missing.push(def); continue; }
    const rig = await loadCharacter(manifest, key);
    if (!rig) { missing.push(def); continue; }
    let weapon = null;
    if (def.weapon && (def.weapon.status !== 'missing' || probe)) weapon = await loadProp(manifest, def.weapon.file);
    stage.attachCharacter?.(def.replaces, rig, { weapon });
    loaded.push(def);
  }
  if (missing.length && import.meta.env?.DEV) {
    console.warn(`[characters] ${missing.length} character models not supplied; TEMPORARY procedural models are in use:\n${missing.map((d) => `  ${d.id} ${d.name}: public/${manifest.base}${d.file}`).join('\n')}\nSee ASSET_MANIFEST.md`);
  }
  stage.addVillagers?.(manifest);
  return { manifest, loaded, missing };
}

