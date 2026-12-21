import * as THREE from 'three';
import { World, terrainY, groundY } from './world.js';
import { Abbot, Wraith, Beast, Warden, Wisp, Pilgrim, Rival } from './actors.js';
import { Hands } from './hands.js';
import { Villagers } from './villagers.js';
import { FX } from './fx.js';
import { Seal } from './seal.js';
import { ExecFX } from './execution.js';
import { Post } from './post.js';
import { clamp, damp, lerp, smooth, rand, addOutline, rimify, additive, glowSprite } from './util.js';
import { CHAPTERS } from '../data/content.js';
import { sceneFrame, sceneExists, sceneGround, sceneActors, lineStartT, dueCues, poseOffsets, risePose } from './cinema.js';

const AK = (k) => (k === 'ren' ? 'pilgrim' : k === 'kagero' ? 'rival' : k);
const RAD = Math.PI / 180;

const camY = (z) => terrainY(z) + 1.65;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
// half-width of each guardian's silhouette (world units, incl. arms / tails / spikes) for portrait framing, and the height the entrance dolly frames
const HALFW = { rival: 3.3, beast: 3.4, warden: 3.3, abbot: 3.9 };
const AIM = { wisp: 0, wraith: 1.9, beast: 2.1, warden: 3.0, abbot: 3.6, rival: 2.6 };
// the Abbot is measured while hunched on the dais, but stands over 8 m tall (with the rising aura) once he wakes: never frame him smaller than this
const BODY_MIN = { abbot: 8.2 };
const FOE_TINT = { rival: 0x4ab8ff, abbot: 0xa040ff, beast: 0xff3a1a, warden: 0x40ff9a, wraith: 0x70e0ff, wisp: 0x9fd8ff };

/** Where the camera stands (z) and where the foe stands (z) for the current chapter. */
function station(game) {
  const w = game.wave?.i ?? 0;
  switch (game.stage) {
    case 'train': return { cam: 0, foe: -7 };
    case 'forestGate': return { cam: -12 };
    case 'forestRun': return { cam: -24 - 12 * w, foe: -24 - 12 * w - 9 };
    case 'rival': return { cam: -50, foe: -57.5 };
    case 'boon0': return { cam: -50 };
    case 'beast': return { cam: -72, foe: -84 };
    case 'boon1': return { cam: -72 };
    case 'stairGate': return { cam: -92 };
    case 'approach': return { cam: -104, foe: -113 };
    case 'warden': return { cam: -121, foe: -131 };
    case 'boon2': return { cam: -121 };
    case 'stairs': return { cam: -139 - 8 * w, foe: -139 - 8 * w - 8 };
    case 'final': return { cam: -176, foe: -188 };
    default: return { cam: 0 };
  }
}

export class Stage {
  constructor(parent, { quality = 'high', reduced = false } = {}) {
    this.parent = parent;
    this.quality = quality;
    this.reduced = reduced;
    this.flashScale = 1;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    parent.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.05, 1500);
    this.scene.add(this.camera);
    this.world = new World(this.scene);
    this.fx = new FX(this.scene, this.camera);
    this.seal = new Seal(this.scene, { phone: matchMedia('(pointer: coarse)').matches || innerWidth < 760 });
    this.onCharm = null; // (enemyKey) => void, set by main: the charm lands on the belt
    this.charmTarget = null; // () => {x, y} in NDC: where the belt slot is on screen
    this.fx.parts.floor = groundY; // sparks and embers bounce on the real terrain
    this.hands = new Hands(this.camera);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.exec = new ExecFX(this);

    this.actors = {
      abbot: new Abbot(), rival: new Rival(), wraith: new Wraith(), beast: new Beast(), warden: new Warden(), wisp: new Wisp(), pilgrim: new Pilgrim(),
    };
    Object.entries(this.actors).forEach(([k, a]) => { if (k !== 'wisp') addOutline(a.group, 0.018); this.scene.add(a.group); });
    // BOSS READABILITY RIG: a cold moonlit rim light behind/above the boss plus a soft backlight halo, both driven by
    // bossLook(): the boss always separates from the dark scene (they fade out on death / outside duels).
    this.bossRim = new THREE.PointLight(0x9cc0ff, 0, 18, 1.4);
    this.bossHalo = glowSprite(0x7fa8ff, 1, 0);
    this.bossHalo.renderOrder = -1; this.bossHalo.visible = false;
    this.scene.add(this.bossRim, this.bossHalo);
    this._bossLook = 0;
    this.RIM = { abbot: 0xa050ff, rival: 0x4ab8ff, wraith: 0x60d0ff, beast: 0xff4a1a, warden: 0x40ff9a, pilgrim: 0xffd0a0 };
    const HURT = { rival: [0.3, 0.8, 1.6], beast: [1.6, 0.5, 0.15], warden: [0.25, 1.4, 0.7], abbot: [1.0, 0.35, 1.6] };
    Object.entries(HURT).forEach(([k, c]) => { if (this.actors[k]) this.actors[k].hurtColor = c; });
    Object.entries(this.RIM).forEach(([k, c]) => rimify(this.actors[k].group, c, k === 'beast' || k === 'abbot' ? 0.45 : 0.7));
    this.actors.pilgrim.group.rotation.y = Math.PI;
    this.sceneTouched = {}; this.cineState = {};
    this.bars = null;
    // streak-shaped slash arcs thrown at the camera when a strike lands
    this.arcs = [];
    this.foeKey = null;
    this.foe = null;
    this.foePos = new THREE.Vector3();

    this.time = 0;
    this.camPos = new THREE.Vector3(0, 1.65, 0);
    this.camLook = new THREE.Vector3(0, 1.65, -10);
    this.yawOff = 0; this.pitchOff = 0; this.lookIdle = 0;
    this.punch = 0; this.punchV = 0; this.slowT = 0; this.slowLen = 1; this.slowK = 1;
    this.shake = 0; this.hit = 0; this.flash = 0; this.flashColor = new THREE.Color(1, 1, 1);
    this.domainK = 0; this.dawn = 0; this.dawnTarget = 0; this.eclipse = 1; this.pulse = 0;
    this.fovKick = 0; this.hitstop = 0; this.bobPhase = 0; this.speed = 0; this.lastCamZ = 0;
    this.later = [];
    this.lastDelay = 0.1;
    this.warn = 0;
    this.dim = 0;
    this.sprinting = false;
    this.v = new THREE.Vector3();
    this.v2 = new THREE.Vector3();

    this.resize();
    addEventListener('resize', () => this.resize());
    this.precompile();
  }

  /** A loaded GLB character takes over from a TEMPORARY procedural actor (see render/characters.js). */
  attachCharacter(replaces, rig, { weapon = null } = {}) {
    if (replaces === 'hands') { this.hands.attachRig(rig); return; }
    const actor = this.actors[replaces];
    if (!actor) return;
    actor.attachRig(rig, { weapon });
    if (this.RIM[replaces]) rimify(rig.root, this.RIM[replaces], replaces === 'beast' || replaces === 'abbot' ? 0.45 : 0.7);
    this.precompile();
  }

  /** Hollowed villagers along the early road (render/villagers.js); built once the Ren GLB is available. */
  async addVillagers(manifest) {
    if (this.villagers || this._villagersLoading) return;
    this._villagersLoading = true;
    try {
      const v = await Villagers.create(manifest);
      if (!v) return;
      this.villagers = v; v.setQuality(this.quality); this.scene.add(v.group); this.precompile();
    } catch (e) { console.warn('[villagers]', e?.message || e); }
  }

  /** Compile every actor's shaders up front: otherwise a boss's first frame can stall (black flash). */
  precompile() {
    // renderer.compile only visits visible objects: force every actor part visible (incl. rig meshes hidden until first use)
    const saved = [];
    this.scene.traverse((o) => { if (o.isLight) return; saved.push([o, o.visible]); o.visible = true; }); // camera-attached hands, villagers, zones, actors
    // compile against the composer's HDR target: colour space / tone mapping are part of the program key, and the scene is drawn into it
    const prevRT = this.renderer.getRenderTarget();
    try { this.renderer.setRenderTarget(this.post.composer.renderTarget1); this.renderer.compile(this.scene, this.camera); } catch { /* best effort */ }
    this.renderer.setRenderTarget(prevRT);
    saved.forEach(([o, v]) => { o.visible = v; });
  }

  /**
   * Warm first-use costs behind the loading screen: world shaders/buffers, each spell and impact effect, every actor and the
   * post chain, so the first boss spawn, fireball, hit and execution do not hitch. State is restored; fx fast-forwarded.
   */
  warmUp() {
    if (this._warmed) return; this._warmed = true;
    const fx = this.fx, at = new THREE.Vector3(0, 1.4, -4);
    try {
      this.world.warm?.(this.renderer, this.camera);
      this.precompile();
      const saved = [];
      this.scene.traverse((o) => { if (o.isLight) return; saved.push([o, o.visible]); o.visible = true; });
      const to = at.clone(), from = new THREE.Vector3(0, 1.2, -0.6);
      ['red', 'blue', 'slash', 'guard'].forEach((k) => { try { fx.spell(k, from, to, 1); } catch { /* best effort */ } });
      try { fx.guardHit?.(true); } catch { /* best effort */ }
      fx.flash(at, 0xffffff); fx.ring(at, 0xffffff, 4, 0.5, { faceCamera: true }); fx.sparks(at, 0xffd36a, 8); fx.shards(at, 0xffffff, 6, true); fx.burst(at, 0xff6a1a, 8);
      ['red', 'blue', 'guard', 'slash', 'domain'].forEach((k) => fx.chargeOrb(at, 1, 0.016, k, this.camera.quaternion));
      fx.update(0.016);
      this.post.render(); this.post.render();
      fx.chargeOrb(at, 0, 0.016, 'red');
      fx.update(8); fx.update(8);
      saved.forEach(([o, v]) => { o.visible = v; });
    } catch (e) { console.warn('[stage] warm-up skipped', e); }
  }

  // ------------------------------------------------------------------ settings
  setQuality(q) {
    this.quality = q;
    this.post.bloom.enabled = true; // bloom is cheap at these resolutions and the look depends on it
    this.post.bloom.strength = this.bloomBase = q === 'high' ? 0.42 : 0.32; // restrained glow: crisp silhouettes, only lights and FX bloom
    this.post.setSamples(q === 'high' ? 2 : 0);
    this.world.setQuality?.(q);
    this.villagers?.setQuality(q);
    // ink outlines stay on at every tier: they are what keeps the characters crisp
    if (this.world.leaves) this.world.leaves.visible = q === 'high';
    this.resize();
  }
  resize() {
    const w = this.parent.clientWidth || innerWidth;
    const h = this.parent.clientHeight || innerHeight;
    // render at the display's real density (capped) so edges stay sharp on laptop / retina screens
    // sharp on dense screens, but within a pixel budget: big windows at 1.5-2x were spending most of the frame on fill
    // phones share the GPU with the hand-tracking model and heat up fast: a tighter budget keeps 60 fps there
    const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820);
    const budget = (this.quality === 'low' ? 1.1e6 : this.quality === 'medium' ? 2.1e6 : 3.6e6) * (phone ? 0.45 : 1);
    const cap = (this.quality === 'low' ? 1 : this.quality === 'medium' ? 1.5 : 2) * (phone ? 0.85 : 1);
    const pr = Math.max(0.5, Math.min(devicePixelRatio || 1, cap, Math.sqrt(budget / Math.max(1, w * h))) * (this.dynRes || 1));
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.9 ? 80 : 62;
    this.baseFov = this.camera.fov;
    this.camera.updateProjectionMatrix();
    this.post.setSize(w, h, pr);
    this.renderer.getDrawingBufferSize(this.fx.guardMat.uniforms.uRes.value); // shield fades by screen position
  }

  // ------------------------------------------------------------------ helpers the game loop needs
  /** hitstop freezes; after it, slow-motion eases back to full speed (boss kills, perfect blocks) */
  timeScale() {
    // FEEL: hit-stop is an envelope, not a hard drop: ~20 ms attack into the hold, then an ~80 ms release back to speed
    if (this.hitstop > 0) { const el = Math.max(0, (this.hsPeak || 0) - this.hitstop), k = Math.min(1, el / 0.02); return lerp(1, 0.06, k * k * (3 - 2 * k)); }
    if (this.hsRel > 0) { const k = 1 - this.hsRel / 0.08; return lerp(0.06, 1, k * k * (3 - 2 * k)); }
    if (this.slowT > 0) { const k = 1 - this.slowT / this.slowLen; return lerp(this.slowK, 1, k * k); }
    return 1;
  }
  slowMo(len, k) { if (this.reduced) { len *= 0.5; k = Math.max(k, 0.6); } if (len >= (this.slowT || 0)) { this.slowT = this.slowLen = len; this.slowK = k; } }
  look(dx, dy) {
    this.yawOff = clamp(this.yawOff + dx, -1.22, 1.22);
    this.pitchOff = clamp(this.pitchOff + dy, -0.62, 0.62);
    this.lookIdle = 0;
  }
  setHint(sign) { this.hands.setHint(sign); }
  doLater(delay, fn) { this.later.push({ t: delay, fn }); }
  kickShake(a) { this.shake = Math.max(this.shake, a * (this.reduced ? 0.25 : 1)); }
  flashScreen(color, amt) { this.flashColor.set(color); this.flash = Math.max(this.flash, amt * this.flashScale); }

  // ------------------------------------------------------------------ title screen interactions
  /** pointer position over the title, -1..1 each way: the orbit camera leans toward it (parallax) */
  setTitlePointer(x, y) { this.titlePtr = { x, y }; }
  /** A preview cast on the title: the real hands and effects, aimed at the Abbot, who flinches. */
  titleCast(key) {
    const abbot = this.actors.abbot;
    const at = new THREE.Vector3(0, 18 + 3.1, -188);
    this.hands.play(key);
    this.fx.handFlare(this.chargePoint(key), key);
    if (key === 'guard') { this.fx.guardUp(); return; }
    if (key === 'domain') {
      this.titleDomainUntil = this.time + 2.6;
      this.fx.domainOpen(at.clone().sub(this.camera.position), 2.6);
      this.flashScreen(0xb06aff, 0.3);
      this.kickShake(0.35);
      this.fovKick = 10;
      return;
    }
    const from = this.hands.R.root.getWorldPosition(new THREE.Vector3());
    const d = this.fx.spell(key, from, at, key === 'red' ? 0.4 : 0) || 0.1;
    if (key === 'red') this.fovKick = 5;
    this.doLater(d, () => {
      abbot.hurt = 1;
      abbot.knock?.(key === 'red' ? 0.8 : key === 'blue' ? 0.3 : 0.5);
      const hc = key === 'red' ? 0xffa040 : key === 'blue' ? 0x8ab8ff : 0xffc8f0;
      this.fx.sparks(at, hc, 16);
      if (key !== 'blue') this.fx.shards(at, hc, 8, false);
      this.kickShake(key === 'red' ? 0.35 : 0.2);
    });
  }
  /** tapping the eclipse rings the summit bell: a light wave across the sky */
  titleBell() {
    this.fx.bellWave(new THREE.Vector3(-2.4, 18 + 9, -196));
    this.world.swingBell?.(0.35);
    this.flashScreen(0xffe0b0, 0.18);
    this.kickShake(0.12);
  }

  /** Fade the cold rim light + backlight halo in behind the boss for the whole duel (and out otherwise). */
  bossLook(game, dt) {
    const on = !!this.foe && this.foe.group.visible && game.chapter?.kind === 'boss' && (game.status === 'fight' || game.status === 'execution');
    this._bossLook = damp(this._bossLook, on ? 1 : 0, 3, dt);
    const k = this._bossLook, h = AIM[this.foeKey] || 2, p = this.foePos;
    this.bossRim.intensity = 40 * k;
    this.bossHalo.visible = k > 0.01;
    if (!this.bossHalo.visible) return;
    this.bossRim.position.set(p.x - 2.5, p.y + h * 1.9, p.z - 3.2);
    this.bossHalo.position.set(p.x, p.y + h * 0.95, p.z - 2.2);
    this.bossHalo.scale.setScalar(h * 5.2);
    this.bossHalo.material.color.set(FOE_TINT[this.foeKey] || 0x7fa8ff).lerp(this._haloCold ||= new THREE.Color(0x8fb4ff), 0.8);
    this.bossHalo.material.opacity = 0.62 * k * (this.reduced ? 0.7 : 1);
  }

  /**
   * Permanent invariant: a boss that is alive and in a live duel is visible, has a finite transform and is inside a
   * clamped on-screen region. If anything violates that, self-heal and warn once with details (console.warn).
   */
  guardBoss(game) {
    const f = this.foe;
    if (!f || game.chapter?.kind !== 'boss' || game.status !== 'fight' || !game.foe || game.foe.hp <= 0 || (game.stageTime ?? 9) < 0.4 || this.sceneNow || this.cine || (game.introUntil || 0) > game.t - 1.2 || this.cutBlend || this.handoff) return; // framing is not a fault: only judge settled gameplay camera
    const g = f.group, why = [];
    const fin = (v) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
    if (!g.visible) { g.visible = true; why.push('group hidden'); }
    if (!fin(g.position) || !fin(g.scale) || !fin(g.rotation)) {
      g.position.copy(this.foePos); g.scale.setScalar(1); g.rotation.set(0, 0, 0);
      for (const o of [f.root, f.rig?.root, f.body]) if (o) { o.position.set(0, 0, 0); if (o.rotation) o.rotation.set(0, 0, 0); }
      f._recoilApplied = null; f.recoil = 0; f._rv = 0; f.kick = 0; f._kv = 0;
      why.push('non-finite transform');
    }
    if (g.scale.x < 0.2 || g.scale.x > 5) { g.scale.setScalar(1); why.push('bad scale'); }
    // the actor must sit on its station and in front of the camera, inside the frame
    if (g.position.distanceTo(this.foePos) > 6) { g.position.copy(this.foePos); why.push('drifted from station'); }
    const p = this.v.copy(g.position).setY(g.position.y + (AIM[this.foeKey] || 2) * 0.9).project(this.camera);
    if (!(p.z < 1) || !(Math.abs(p.x) < 0.9) || !(Math.abs(p.y) < 0.9)) {
      this.yawOff = this.pitchOff = 0; this.lookIdle = 99; why.push(`off-screen (ndc ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`);
    }
    if (why.length && !this._bossGuardWarned?.[why[0]]) {
      (this._bossGuardWarned ||= {})[why[0]] = true;
      console.warn('[boss-guard] healed', this.foeKey, why.join('; '), 'hp', Math.round(game.foe.hp), 'phase', game.phase);
    }
  }

  /** Foe position on screen for floating UI. */
  projectFoe() {
    if (!this.foe || !this.foe.group.visible) return null;
    const p = this.v.copy(this.foePos).add(this.v2.set(0, (AIM[this.foeKey] || 2) * 1.35, 0)).project(this.camera);
    if (p.z > 1) return null;
    return { x: (p.x * 0.5 + 0.5) * this.parent.clientWidth, y: (-p.y * 0.5 + 0.5) * this.parent.clientHeight };
  }

  aimPoint(out = new THREE.Vector3()) {
    return out.copy(this.foePos).add(this.v2.set(0, AIM[this.foeKey] ?? 2, 0));
  }

  // ------------------------------------------------------------------ events from the rules engine
  on(type, payload, game) {
    const aim = this.aimPoint(new THREE.Vector3());
    switch (type) {
      case 'chapter': this.enterChapter(payload, game); break;
      case 'cast': {
        this.hands.play(payload);
        this.fx.handFlare(this.chargePoint(payload), payload);
        if (payload === 'domain') {
          const dir = aim.clone().sub(this.camera.position);
          this.fx.domainOpen(dir, game.chapter?.id === 'final' ? 7.4 : Math.max(1, game.domainUntil - game.t));
          this.flashScreen(0xb06aff, 0.35);
          this.kickShake(0.5);
          this.fovKick = 14;
          this.pulse = 1;
          break;
        }
        const from = this.hands.R.root.getWorldPosition(new THREE.Vector3());
        if (payload === 'guard') { this.fx.guardUp(Math.max(0.5, (game.guardUntil ?? 0) - game.t) || 1.45); break; }
        const ck = payload === 'red' ? game.castCharge || 0 : 0;
        this.lastDelay = this.fx.spell(payload, from, aim, ck) || 0.1;
        if (payload === 'red') { this.fovKick = 4 + ck * 6; this.kickShake(0.15 + ck * 0.3); }
        break;
      }
      case 'damage': {
        const d = this.lastDelay;
        this.doLater(d, () => {
          if (this.foe) { this.foe.hurt = 1; this.foe.hitSide = -(this.foe.hitSide || 1); this.foe.knock?.(payload.key === 'red' ? 0.7 + (game.castCharge || 0) * 0.6 : payload.key === 'blue' ? 0.25 : payload.combo ? 1.1 : 0.45); }
          // sparks that fall and bounce on the ground
          const hc = payload.key === 'red' ? 0xffa040 : payload.key === 'blue' ? 0x8ab8ff : 0xffc8f0;
          this.fx.sparks(this.fx.surface(aim), hc, payload.key === 'slash' ? 16 : 11);
          if (payload.key !== 'blue') this.fx.shards(aim, payload.crit ? 0xffe27a : hc, payload.combo || payload.crit ? 10 : 7, !!(payload.combo || payload.crit));
          this.onImpact?.(payload);
          this.kickShake(payload.key === 'blue' ? 0.35 : payload.key === 'red' ? 0.5 : 0.2);
          // weight scales with the blow: a chip is a tick, a charged Fireball / crit / combo finisher bites and lingers
          const heavy = Math.min(1, (payload.amount || 20) / 60) + (payload.crit ? 0.35 : 0) + (payload.combo || payload.counter ? 0.3 : 0);
          this.hitstop = Math.max(this.hitstop, (payload.key === 'slash' ? 0.025 : 0.04) + 0.07 * Math.min(1, heavy));
          if (heavy > 0.8) { this.flashScreen(payload.key === 'blue' ? 0xbcd4ff : 0xffe2b0, 0.1 + 0.08 * Math.min(1, heavy - 0.8)); this.kickShake(0.15 * heavy); }
          if (payload.counter) { this.fx.burst(aim, 0xffe27a, 50, 7, 0.6, 0.16, 0); this.fx.flash(aim, 0xffe27a, 6, 0.4); }
        });
        break;
      }
      case 'telegraph': {
        this.pulse = 0.6;
        if (payload === 'stormfall' && game.telegraph?.lanes) this.exec.stormMark(game.telegraph.lanes, game);
        if (this.foe) this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.05), FOE_TINT[this.foeKey] || 0xff3a3a, 7, 0.7);
        break;
      }
      case 'hit': {
        this.hands.flinch(Math.min(1.3, 0.6 + payload.dmg * 0.03), Math.random() < 0.5 ? -1 : 1);
        if (this.foe) this.foe.kick = 1;
        this.hit = Math.min(0.8, 0.45 + payload.dmg * 0.015);
        this.kickShake(0.5 + payload.dmg * 0.02);
        this.hitstop = 0.07;
        this.punchV += 3 + payload.dmg * 0.12; // camera thrown back by the blow
        this.flashScreen(0xff2030, 0.05);
        // a slash arc and a few sparks thrown at the camera (it was 70 particles a metre from the lens: the whole view turned red)
        const fwd = this.v.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const near = this.camera.position.clone().addScaledVector(fwd, 1.3);
        this.spawnArc(near, 0xff3a4a, 2.4);
        this.fx.burst(near, 0xff2a3a, 10, 6, 0.35, 0.05, 0);
        this.fx.burst(near, 0x14060c, 40, 5, 0.7, 0.16, 1);
        this.fx.flash(near, 0xff5060, 3, 0.25);
        this.impact = Math.max(this.impact || 0, payload.dmg > 24 ? 0.04 : 0);
        this.fovKick = Math.max(this.fovKick, -5 - payload.dmg * 0.1);
        break;
      }
      case 'lastStand': {
        // time stalls on the sliver of life: a white-gold flash, a long slow-motion breath, the lens pulling back open
        this.flashScreen(0xfff1c0, 0.5); this.kickShake(0.35); this.hitstop = Math.max(this.hitstop, 0.14);
        this.slowMo(0.9, 0.35); this.fovKick = 9; this.impact = Math.max(this.impact || 0, 0.07);
        this.fx.ring(this.camera.position.clone().addScaledVector(this.v.set(0, 0, -1).applyQuaternion(this.camera.quaternion), 1.5), 0xffd36a, 3, 0.8, { faceCamera: true });
        break;
      }
      case 'strikeNear': {
        // 0.4 s wind-up cue: a white-hot flash + a ring snapping inward on the boss. White/gold on purpose, so it never
        // hides in the Abbot's neon reds and purples (the red vignette is the slow danger build, this is the "now" cue).
        if (!this.foe) break;
        const wp = this.foePos.clone().setY(this.foePos.y + 1.3);
        this.fx.ring(wp, 0xffffff, 3.2, 0.4);
        this.fx.flash?.(wp, 0xffffff, 3.2, 0.3);
        this.flashScreen(0xfff6dc, 0.14);
        this.kickShake(0.12);
        this.pulse = 0.8;
        break;
      }
      case 'block': {
        if (this.foe) this.foe.kick = payload.perfect ? 0.2 : 0.7;
        this.fx.guardHit(payload.perfect);
        this.spawnArc(this.camera.position.clone().addScaledVector(this.v.set(0, 0, -1).applyQuaternion(this.camera.quaternion), 1.6), payload.perfect ? 0xffe9a0 : 0x91e3e3, 1.6);
        this.kickShake(payload.perfect ? 0.45 : 0.22);
        this.hitstop = payload.perfect ? 0.12 : 0.04;
        if (payload.perfect) this.fx.sparks(this.camera.position.clone().addScaledVector(this.v.set(0, -0.2, -1.6).applyQuaternion(this.camera.quaternion), 1), 0xffe27a, 34);
        this.punchV += payload.perfect ? 1.2 : 2.2;
        if (this.foe && payload.perfect) this.foe.knock?.(0.9);
        if (payload.perfect) { this.flashScreen(0xfff0a0, 0.18); this.fovKick = 6; this.impact = 0.06; this.slowMo(0.4, 0.4); }
        break;
      }
      case 'substitute': {
        const at = this.foePos.clone().setY(this.foePos.y + 1.6);
        if (this.foe?.swap) this.foe.swap();
        this.fx.burst(at, 0xd8d0c8, 90, 5, 0.9, 0.3, 0);
        this.fx.flash(at, 0xffffff, 5, 0.3);
        this.kickShake(0.2);
        break;
      }
      case 'cloneDispel': {
        this.fx.burst(aim, 0xff4060, 120, 9, 0.9, 0.2, 0);
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.05), 0xff4060, 9, 0.8);
        this.fx.flash(aim, 0xff8090, 9, 0.5);
        this.kickShake(0.5);
        this.impact = 0.07;
        this.hitstop = Math.max(this.hitstop, 0.1);
        if (this.foe) this.foe.hurt = 1;
        break;
      }
      case 'combo': {
        const col = new THREE.Color(payload.color).getHex();
        this.fx.burst(aim, col, 150, 11, 1.0, 0.24, 0);
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 1.5), col, 10, 0.8, { faceCamera: true });
        this.fx.flash(aim, col, 12, 0.5);
        this.flashScreen(col, 0.16);
        this.kickShake(0.55);
        this.impact = 0.06;
        this.pulse = 1;
        break;
      }
      case 'biteWarn': break;
      case 'wraithSpawn': {
        const a = this.actors.wraith;
        a.configure(payload);
        a.group.visible = true;
        a.spawn = 0;
        this.setFoe('wraith', game);
        this.fx.burst(this.foePos.clone().setY(this.foePos.y + 2), 0x70e0ff, 40, 4, 0.8, 0.15, 0);
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.05), 0x70e0ff, 6, 0.7);
        break;
      }
      case 'wraithDown': {
        this.doLater(this.lastDelay, () => {
          this.fx.burst(aim, 0xb8f0ff, 90, 8, 1.0, 0.2, -1);
          this.fx.flash(aim, 0xb8f0ff, 7, 0.5);
          this.actors.wraith.group.visible = false;
        });
        break;
      }
      case 'shieldBreak': {
        this.doLater(this.lastDelay, () => {
          const p = aim.clone().add(new THREE.Vector3(-1.4, -0.2, 1.1));
          this.fx.burst(p, 0xffb060, 140, 12, 1.1, 0.24, 6);
          this.fx.flash(p, 0xffc070, 12, 0.6);
          this.fx.ring(p, 0xffc070, 9, 0.7, { faceCamera: true });
          this.kickShake(0.7);
          this.hitstop = 0.12;
          this.flashScreen(0xffc070, 0.22);
        });
        break;
      }
      case 'phase': {
        this.pulse = 1;
        this.world.surge(1);
        this.kickShake(0.8);
        this.flashScreen(0xff3a5a, 0.18);
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.1), 0xff4a6a, 18, 0.9);
        if (this.actors.abbot.group.visible) this.fx.burst(aim, 0xff4a6a, 80, 9, 1.0, 0.22, 0);
        break;
      }
      case 'ruleBeat': {
        this.pulse = 1; this.world.surge(1); this.kickShake(0.6); this.hitstop = Math.max(this.hitstop, 0.1);
        this.flashScreen(payload.id === 'relight' ? 0x40ff9a : 0xffd36a, 0.22); this.fovKick = 8;
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.1), 0xffd36a, 16, 1.0);
        break;
      }
      case 'hollowed': this.fx.ring(aim, 0xc27aff, 10, 1.0, { faceCamera: true }); this.flashScreen(0xc27aff, 0.2); break;
      case 'bossDown': {
        this.world.surge(0.7);
        if (payload === 'final') break;
        this.charmed = false; this.portal = null; this.charmKey = this.foeKey;
        if (game.executedBoss) { this.deathDone = true; this.charmSample = this.foe ? this.seal.sample(this.foe.group, FOE_TINT[this.foeKey] || 0xffffff) : null; break; } // the execution already played the death
        // the killing blow: white-out, ink-inversion frame, then the boss staggers and falls (see update())
        this.deathDone = false;
        this.deathDir = Math.random() < 0.5 ? -1 : 1;
        this.impact = 0.1;
        this.flashScreen(0xffffff, 0.45);
        this.kickShake(1);
        this.hitstop = 0.3;
        this.slowMo(1.1, 0.22); // the killing blow lingers
        this.fx.burst(aim, 0xffffff, 160, 14, 1.4, 0.22, 1);
        this.fx.sparks(aim, FOE_TINT[this.foeKey] || 0xffb070, 40);
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 1), 0xffffff, 14, 0.9, { faceCamera: true });
        this.fx.flash(aim, 0xffffff, 9, 0.6);
        break;
      }
      case 'finisher': {
        this.hands.play('finisher');
        this.fx.crossedSeal(aim);
        this.pulse = 1;
        this.fovKick = -8;
        this.kickShake(0.55); this.hitstop = Math.max(this.hitstop, 0.12); // the finisher lands with weight
        this.fx.sparks(aim, 0xffd36a, 40);
        break;
      }
      case 'shatter': {
        this.fx.shatter(aim);
        this.impact = 0.09;
        this.flashScreen(0xffffff, 0.95);
        this.kickShake(1);
        this.hitstop = 0.2;
        this.fx.sparks(aim, 0xffffff, 60);
        this.fx.domainClose();
        this.charmed = false; this.charmKey = this.foeKey; // the final guardian is sealed by the Domain, not by bossDown
        if (this.foe && this.foe.group.visible) this.sealAway(this.seal.sample(this.foe.group, FOE_TINT[this.foeKey] || 0xa040ff), this.foeKey);
        if (this.foe) this.foe.group.visible = false;
        break;
      }
      case 'landing': {
        this.fx.landing(new THREE.Vector3(0, 18, -176));
        this.kickShake(1);
        this.flashScreen(0xff8d59, 0.3);
        break;
      }
      case 'bell': {
        this.world.swingBell(0.5);
        this.bellSwing = 1;
        this.fx.bellWave(this.world.bellPos);
        this.dawnTarget = 1;
        this.flashScreen(0xffe0b0, 0.5);
        break;
      }
      case 'stormStrike': this.exec.stormStrike(payload.lanes); break;
      case 'dodge': this.hands.lean(typeof payload === 'number' ? payload : payload?.dir ?? (game.lane >= 0 ? 1 : -1)); this.fovKick = Math.max(this.fovKick, 5); this.kickShake(0.08); break;
      case 'evade': {
        if (payload.perfect) { this.flashScreen(0xe8f6ff, 0.22); this.hitstop = 0.08; this.fovKick = 8; }
        break;
      }
      case 'poiseBreak': {
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.08), 0xffd36a, 12, 0.9);
        this.fx.ring(aim, 0xffd36a, 8, 0.7, { faceCamera: true });
        this.fx.burst(aim, 0xffd36a, 120, 9, 0.9, 0.18, 2);
        this.flashScreen(0xffe7a0, 0.3);
        this.kickShake(0.6);
        this.hitstop = Math.max(this.hitstop, 0.15);
        this.pulse = 1;
        break;
      }
      case 'execReady': this.fx.ring(aim, 0xffd36a, 6, 0.8, { faceCamera: true }); this.pulse = 1; break;
      case 'read': this.fx.burst(aim, 0x5ac8ff, 60, 8, 0.5, 0.12, 0); this.flashScreen(0x5ac8ff, 0.18); break;
      case 'domainBind': {
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.1), 0xb060ff, 10, 1.0);
        this.fx.ring(aim, 0xb060ff, 7, 0.9, { faceCamera: true });
        this.fx.burst(aim, 0xb060ff, 140, 8, 1.0, 0.2, 0);
        this.kickShake(0.6);
        break;
      }
      case 'domainBroken': this.flashScreen(0xff3040, 0.35); this.kickShake(0.5); break;
      case 'execStart': this.exec.start(); this.snapCamera = true; this.hitstop = 0.1; break;
      case 'beat': this.exec.beat(payload.beat, game); break;
      case 'execInput': {
        this.flashScreen(payload.quality === 'perfect' ? 0xffe7a0 : 0xffffff, 0.3);
        if (payload.quality === 'perfect') { this.fx.ring(aim, 0xffd36a, 9, 0.7, { faceCamera: true }); this.fx.sparks(aim, 0xffd36a, 30); this.kickShake(0.4); this.hitstop = Math.max(this.hitstop, 0.09); }
        break;
      }
      case 'execFail': this.exec.fail(); break;
      case 'retry': this.flashScreen(0xff2030, 0.3); this.hit = 0.8; break;
      case 'defeat': this.dim = 1; break;
      case 'start': this.abbotGone = false; this.dim = 0; this.dawn = 0; this.dawnTarget = 0; this.domainK = 0; this.bellSwing = 0; this.world.swingBell(0); break;
      default: break;
    }
  }

  setFoe(key, game) {
    this.foeKey = key;
    this.foe = this.actors[key] || null;
    this.updateFoePlacement(game);
  }

  updateFoePlacement(game) {
    const st = station(game);
    if (!this.foe || st.foe === undefined) return;
    const y = terrainY(st.foe) + (this.foeKey === 'wisp' ? 1.9 : 0);
    this.foePos.set(0, y, st.foe);
    this.foe.group.position.copy(this.foePos);
  }

  enterChapter(id, game) {
    const ch = CHAPTERS.find((c) => c.id === id);
    Object.entries(this.actors).forEach(([, a]) => { a.group.visible = false; a.group.rotation.x = 0; a.group.rotation.z = 0; a.group.scale.setScalar(1); a._poseOff = null; });
    this.actors.pilgrim.group.rotation.y = Math.PI; this.actors.pilgrim.cineMotion = null;
    this.sceneTouched = {};
    this.deathDone = true;
    this.foe = null; this.foeKey = null;
    this.world.setMood(ch.level, false, ch.id);
    this.fx.items.forEach((i) => i.end?.());
    this.fx.items.length = 0;
    this.later.length = 0;
    this.seal.clear(); this.portal = null; this.charmed = true;
    this.yawOff = this.pitchOff = 0;
    const show = (key) => { this.actors[key].group.visible = true; this.setFoe(key, game); };
    if (id === 'wake') { this.actors.pilgrim.group.visible = true; this.actors.pilgrim.group.position.set(0, 0.35, -0.2); }
    else if (id === 'train') show('wisp');
    else if (ch.kind === 'boss') show(ch.enemy);
    else if (id === 'meditate') { show('abbot'); this.abbotAwake = 0; }
    if (ch.kind === 'boss' && ch.enemy === 'abbot') this.abbotAwake = 1;
    if (id === 'epilogue') { this.actors.abbot.group.visible = true; this.foe = null; this.foeKey = null; this.epilogueAt = this.time; }
    if (this.domainK > 0 || this.fx.domain.on) this.fx.domainClose();
    this.exec.clear();
    const snap = ['wake', 'reveal', 'summitWalk', 'meditate', 'epilogue'].includes(id) || game.status === 'idle';
    this.snapCamera = snap;
    this.chapterId = id;
    this.chapterT0 = this.time;
  }

  /** A glowing crescent that faces the camera and fades fast: the visible 'swing' of an incoming strike. */
  /** The shatter: white beat, shards fly out, then stream into the belt charm (see render/seal.js). */
  sealAway(sample, key) {
    if (this.charmed) return;
    this.charmed = true;
    const center = this.foePos.clone().setY(this.foePos.y + (AIM[key] || 2) * 0.7);
    const tint = FOE_TINT[key] || 0xffffff;
    this.fx.flash(center, 0xffffff, 22, 0.7);
    this.fx.burst(center, tint, 120, 9, 1.0, 0.12, -1);
    this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.1), 0xffe9c8, 18, 0.9);
    this.flashScreen(0xffffff, 0.55);
    this.kickShake(0.8);
    this.hitstop = Math.max(this.hitstop, 0.12);
    this.portal?.close();
    this.seal.shatter(sample || { pts: [], cols: [] }, center, this.camera, {
      target: () => this.charmTarget?.(),
      reduced: this.reduced,
      onArrive: () => { this.flashScreen(new THREE.Color(tint).getHex(), 0.12); this.onCharm?.(key); },
    });
    this.onShatter?.(key);
  }

  spawnArc(pos, color, size = 2) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.1, 24, 1, 0, 2.2), additive(color, 2.2, { opacity: 0.9 }));
    m.position.copy(pos);
    m.quaternion.copy(this.camera.quaternion);
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.setScalar(size * 0.6);
    m.renderOrder = 20;
    this.scene.add(m);
    this.arcs.push({ m, t: 0, size });
  }

  // ------------------------------------------------------------------ camera director
  director(dt, game) {
    const status = game.status;
    const id = game.stage;
    const st = game.stageTime;
    const pos = this.v2.set(0, 1.65, 0);
    let look = new THREE.Vector3(0, 1.65, -10);
    let rate = 3.2;
    let fp = true;
    this.handsVisible = true;
    this.cineState = {}; this.cineRoll = 0; this.cineLens = null; this.lensBase = 0; this.lid = 0; this.sceneNow = false;

    if (status === 'idle' || !id) {
      // title screen: slow orbit round the Abbot on the summit
      const a = this.time * 0.07;
      // the camera leans toward the pointer, smoothed so it drifts rather than snaps
      const tp = this.titlePtr || { x: 0, y: 0 }, sp = (this.titleSm ||= { x: 0, y: 0 }), k = 1 - Math.exp(-dt * 2.5);
      sp.x += (tp.x - sp.x) * k; sp.y += (tp.y - sp.y) * k;
      const m = this.reduced ? 0.3 : 1;
      pos.set(Math.sin(a) * 2.6 + 1.2 + sp.x * 1.6 * m, 18 + 2.4 + Math.sin(this.time * 0.4) * 0.15 - sp.y * 0.7 * m, -176 + Math.cos(a) * 1.4);
      look.set(-2.4 + sp.x * 0.7 * m, 18 + 3.4 - sp.y * 0.4 * m, -188);
      rate = 99;
      this.eclipseBoost = 1;
    } else if (status === 'fight' && game.chapter?.kind === 'boss' && this.foe && (game.introUntil || 0) > game.t && this.bossIntroShot(pos, look, game)) {
      // BOSS ENTRANCE: a low dolly round the guardian under the name card, then a close-up, then the duel camera eases back in
      rate = 99; fp = false; this.handsVisible = false;
    } else if ((status === 'execution' || (status === 'down' && game.executedBoss)) && this.foe && this.exec.camera(pos, look, game)) {
      // execution cinematography (see render/execution.js); hands only show for the ritual beat
      this.handsVisible = this.handsVisible && status === 'execution' && this.exec.shot === 'ritual';
      rate = 99;
    } else if (status === 'finisher' && this.runScene('finisher', Math.max(0, game.t - game.finisherAt), pos, look, game)) {
      // the cross-seal fatality: anticipation, freeze-frame impact, whip, reaction (see SCENES.finisher in cinema.js)
      rate = 99;
    } else if (status === 'down' && this.foe && !game.executedBoss && ['rival', 'beast', 'warden'].includes(this.foeKey)
      && game.chapter?.defeatLines && this.runScene('down_' + this.foeKey, Math.max(0, game.t - game.downAt), pos, look, game)) {
      // the aftermath beat: the story shot by shot (see SCENES.down_* in cinema.js)
      rate = 99;
      this.handsVisible = false;
    } else if (status === 'down' && this.foe) {
      // death cinematic: the camera swings round the falling boss
      const k = clamp((game.t - game.downAt) / game.downLen);
      const a = lerp(0.12, 0.95, ease(k)) * (this.deathDir || 1);
      const d = lerp(9.5, 5.4, ease(k));
      const ay = this.foePos.y + (AIM[this.foeKey] || 2) * 0.8;
      pos.set(this.foePos.x + Math.sin(a) * d, ay + lerp(0.1, 1.1, k), this.foePos.z + Math.cos(a) * d);
      look.set(this.foePos.x, ay + k * 0.25, this.foePos.z); // he is lifted by the seal, not falling
      rate = 99;
      this.handsVisible = false;
    } else switch (id) {
      case 'wake': {
        if (this.runScene('wake', st, pos, look, game)) { rate = 99; break; }
        pos.set(0, 1.65, -0.2); look.set(0, 1.9, -10); rate = 99; break;
      }
      case 'reveal': {
        if (this.runScene('reveal', st, pos, look, game)) { rate = 99; break; }
        pos.set(0, camY(-108), -108);
        look.set(0, lerp(camY(-108), 42, ease(st / 4.2)), lerp(-130, -200, ease(st / 4.2)));
        rate = 99;
        break;
      }
      case 'summitWalk': {
        const z = lerp(-168, -176, ease(st / 2.1));
        pos.set(1.6, camY(z), z);
        look.set(0.4, 21, -190);
        rate = 99;
        break;
      }
      case 'meditate': {
        if (this.runScene('meditate', st, pos, look, game)) { rate = 99; break; }
        pos.set(0, camY(-176), -176); look.set(0, 21, -188); rate = 99; break;
      }
      case 'epilogue': {
        // the Abbot fades from the altar (or, if spared, kneels there), the camera leaves Ren's eyes for the first time
        this.dawnTarget = 1;
        if (this.runScene('epilogue', st, pos, look, game)) { rate = 99; this.handsVisible = false; break; }
        const up = ease((st - 1.2) / 4.6);
        pos.set(0, camY(-176) - up * 0.4, -176 + up * 1.5);
        look.set(0, 18 + 3 + up * 2.5, -188);
        rate = 99;
        this.handsVisible = false;
        break;
      }
      default: {
        const s = station(game);
        const z = s.cam;
        const sp = this.sprinting && game.status !== 'idle' ? 1 : 0;
        pos.set(this.exec.laneX, camY(z), z);
        if (s.foe !== undefined) look.set(0, terrainY(s.foe) + (this.foeKey === 'wisp' ? 1.9 : AIM[this.foeKey] ?? 2) * 0.9 + 0.1, s.foe);
        else look.set(0, camY(z) + 0.15, z - 30);
        rate = sp ? 3.8 : 2.6;
        if (status === 'choice' && !this.reduced) {
          // THE FINAL CHOICE: a slow 7 s push toward the kneeling Abbot, the lens tightening and a faint dutch tilt, under the slam and the cards
          const u = ease(clamp((game.t - (game.choiceAt || 0)) / 7));
          pos.z -= u * 2.6; pos.y -= u * 0.12; look.y += u * 0.2;
          this.cineLens = lerp(46, 27, u); this.cineRoll = lerp(0, -2.5, u) * Math.PI / 180; rate = 99;
        }
      }
    }
    if (this.cine) {
      const c = this.cine;
      const f = this.runScene(c.name, c.t, pos, look, game, c);
      if (f) { rate = 99; fp = false; this.handsVisible = false; }
    }
    if (this.sceneNow) fp = false;
    this.fpCam = fp;
    // CINEMATICS: every change of shot (first person -> scene, scene -> scene, scene -> execution ...) is an eased blend
    // of position, aim, lens and roll instead of a one-frame pop. Very long jumps (title -> summit) stay as cuts.
    const camKey = status + '|' + id + '|' + (this.cine ? this.cine.name : '') + '|' + (this.sceneNow ? this.sceneName : '') + '|' + (this.exec?.shot || '') + (status === 'fight' && (game.introUntil || 0) > game.t && game.chapter?.kind === 'boss' ? '|intro' : '');
    const leavingIntro = typeof this._camKey === 'string' && this._camKey.endsWith('|intro') && !camKey.endsWith('|intro');
    if (this._camKey !== undefined && camKey !== this._camKey && !this.reduced && this._prevPose && status !== 'idle' && !(this.handoff && this.handoff.t < 0.05)) {
      const pp = this._prevPose;
      if (pp.pos.distanceTo(pos) < 60) this.cutBlend = { t: 0, dur: leavingIntro ? 0.95 : this.cine || this.sceneNow || status === 'execution' || status === 'finisher' ? 0.45 : 0.6, pos: pp.pos.clone(), look: pp.look.clone(), fov: pp.fov, roll: pp.roll };
    }
    this._camKey = camKey;
    // smoothing (cinematics set the position directly)
    if (this.snapCamera || rate >= 99) { this.camPos.copy(pos); this.camLook.copy(look); this.snapCamera = false; }
    else {
      const k = 1 - Math.exp(-rate * dt);
      this.camPos.lerp(pos, k);
      this.camLook.lerp(look, 1 - Math.exp(-6 * dt));
    }
    // FEEL: cinematic -> gameplay hand-off blend (smoothstep from the last cine pose to the live gameplay camera)
    if (this.handoff) {
      const h = this.handoff; h.t += dt;
      const u = Math.min(1, h.t / h.dur), w = u * u * (3 - 2 * u);
      this.camPos.lerpVectors(h.pos, this.camPos, w); this.camLook.lerpVectors(h.look, this.camLook, w);
      this._hoFov = h.fov * (1 - w); this._hoW = w;
      if (u >= 1) { this.handoff = null; this._hoFov = 0; }
    }
    if (this.cutBlend) {
      const b = this.cutBlend; b.t += Math.min(dt, 0.05);
      const u = Math.min(1, b.t / b.dur), w = u * u * u * (u * (u * 6 - 15) + 10); // smootherstep
      this.camPos.lerpVectors(b.pos, this.camPos, w); this.camLook.lerpVectors(b.look, this.camLook, w);
      this._cutW = w;
      if (u >= 1) this.cutBlend = null;
    }
    this._prevPose = this._prevPose || { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 62, roll: 0 };
    this._prevPose.pos.copy(this.camPos); this._prevPose.look.copy(this.camLook);
    // speed for head bob
    const dz = Math.abs(this.camPos.z - this.lastCamZ);
    this.lastCamZ = this.camPos.z;
    this.speed = damp(this.speed, dz / Math.max(dt, 1e-4), 6, dt);
  }

  // ------------------------------------------------------------------ per frame
  /** Charge-up level 0..1 and which technique is forming (camera hold progress, the 1 key, the Fireball card). */
  setCharge(level, key = 'red') {
    this.chargeLevel = level;
    this.chargeKey = key;
  }

  /** Where the charge-up sits: Ren's right palm, or inside the ring of the circle sign for the Forbidden Seal. */
  chargePoint(key) {
    const up = new THREE.Vector3(0, 0.06, 0).applyQuaternion(this.camera.quaternion);
    if (key === 'domain') return this.hands.R.root.getWorldPosition(new THREE.Vector3()).add(up.multiplyScalar(1.6));
    return this.hands.R.root.getWorldPosition(new THREE.Vector3()).add(up);
  }

  // ------------------------------------------------------------------ story direction (scenes are authored in cinema.js)
  /** Start an act scene behind the narrator (interlude). The narrator owns the duration; the shots are pinned to its lines. */
  playCine(name, dur = 14) {
    if (!sceneExists(name)) return;
    if (this.cine) this.stopCine();
    const saved = Object.fromEntries(Object.entries(this.actors).map(([key, actor]) => [key, {
      visible: actor.group.visible, position: actor.group.position.clone(), rotation: actor.group.quaternion.clone(),
    }]));
    const used = new Set(sceneActors(name).map(AK));
    for (const [key, actor] of Object.entries(this.actors)) if (!used.has(key)) actor.group.visible = false;
    this.cine = { name, t: 0, dur, saved, fired: new Set(), line: -1, text: '' };
    this.kiteOn = false;
    this.snapCamera = true;
    if (name === 'dawn') this.abbotGone = true;
  }

  /** Tutorial demonstration (see data/demo.js): play the same hands + spell the real cast uses, without touching game state. */
  demoCast(id, game) {
    const mv = { red: 'sign_red', blue: 'sign_blue', guard: 'sign_guard', slash: 'sign_slash', domain: 'sign_domain', finisher: 'domain', dodge: 'dodge' }[id];
    const an = this.actors.pilgrim?.rig?.anim;
    if (mv && an?.has?.(mv)) an.play(mv);
    if (id === 'dodge') { this.on('dodge', 1, game); return; }
    if (id === 'finisher') { this.on('finisher', null, game); return; }
    this.on('cast', id, game);
  }

  setBars(target, dt) {
    if (!this.bars) {
      const mk = (top) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;left:0;right:0;${top ? 'top' : 'bottom'}:0;height:0;background:#000;pointer-events:none;z-index:2`; this.parent.appendChild(d); return d; };
      this.bars = { k: 0, top: mk(true), bottom: mk(false) };
    }
    const b = this.bars;
    const was = b.k;
    b.k = damp(b.k, target, 9, dt);
    if (Math.abs(b.k - was) > 1e-4 || b.k > 0.001) { const full = innerHeight > innerWidth && innerWidth <= 560 ? 3.6 : 10.5; /* R4: phones keep the world on screen */ const h = `${(b.k * full).toFixed(2)}%`; b.top.style.height = h; b.bottom.style.height = h; }
  }

  /** Real world-space bounds of the foe (cached per boss): { h, w, cy } measured from its meshes, falling back to the AIM table. */
  foeBounds() {
    const key = this.foeKey, g = this.foe?.group;
    if (!g) return { h: 2, w: 2, cy: 1 };
    this._fb ||= {};
    const c = this._fb[key];
    if (c && c.g === g) return c;
    g.updateMatrixWorld(true);
    const b = new THREE.Box3(), mb = new THREE.Box3();
    g.traverse((o) => { if (!o.isMesh || !o.visible || o.isSprite) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && (m.transparent || m.depthWrite === false || m.blending === THREE.AdditiveBlending)) return; mb.setFromObject(o); if (isFinite(mb.min.y)) b.union(mb); });
    const fb = { g, h: AIM[key] || 2, w: (AIM[key] || 2) * 0.9, cy: (AIM[key] || 2) * 0.5, measured: false };
    if (isFinite(b.min.y) && isFinite(b.max.y) && b.max.y - b.min.y > 0.5) {
      fb.h = Math.max(b.max.y - b.min.y, BODY_MIN[key] || 0); fb.w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); fb.cy = (b.max.y + b.min.y) / 2 - this.foePos.y; fb.cy = Math.max(fb.cy, fb.h * (BODY_MIN[key] ? 0.5 : 0)); fb.measured = true;
    }
    return (this._fb[key] = fb);
  }

  /** Test helper: the first solid scenery mesh between the camera and the foe's chest (null = clear line of sight). */
  sightBlocked() {
    if (!this.foe) return null;
    const from = this.camera.position, to = this.foe.group.position.clone(); to.y += this.foeBounds().h * 0.55;
    const dir = to.clone().sub(from), dist = dir.length(); dir.normalize();
    const rc = new THREE.Raycaster(from, dir, 0.2, dist - 0.5);
    const solids = [];
    this.scene.traverse((o) => {
      if (!o.isMesh || !o.visible || o.isSprite || o.isPoints || o.isLine) return;
      for (let q = o.parent; q; q = q.parent) if (!q.visible) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.transparent || mat.depthWrite === false || mat.colorWrite === false) return;
      for (let q = o; q; q = q.parent) if (q === this.foe.group) return;
      solids.push(o);
    });
    const hit = rc.intersectObjects(solids, false)[0];
    return hit ? { name: hit.object.name || hit.object.parent?.name || hit.object.type, d: +hit.distance.toFixed(1), of: +dist.toFixed(1) } : null;
  }

  /** Boss entrance shot (runs while game.introUntil is in the future). Sets pos/look/lens/roll; false if it cannot be framed. */
  bossIntroShot(pos, look, game) {
    const dur = Math.max(0.5, game.bossIntro || 2.3), t = clamp(game.t - (game.introUntil - dur), 0, dur), k = t / dur;
    const fb = this.foeBounds(), fp = this.foePos, H = Math.max(1.5, fb.h), W = Math.min(fb.w, H * 0.95);
    const cz = station(game).cam, flat = this.v.set(0 - fp.x, 0, cz - fp.z);
    if (flat.lengthSq() < 0.01) return false;
    flat.normalize();
    // FRAME FROM THE REAL BODY: D is the distance at which the whole creature (with a margin) fits the lens both ways, so no boss
    // can fill the frame with a belly or a pair of legs; the dolly starts wide and low (full silhouette, heroic angle), then
    // drifts up and in to the head and shoulders - never closer than a bust shot.
    const lens = lerp(32, 38, ease(clamp((k - 0.35) / 0.65))), tv = Math.tan(lens * RAD / 2), asp = this.camera.aspect || 1.78;
    const D = Math.max(H * 1.22 / 2 / tv, W * 1.12 / 2 / (tv * asp));
    const e = ease(k), e2 = ease(clamp((k - 0.3) / 0.7));
    // the Abbot's court is walled by the torii gate at z -174: his dolly starts wide on the left INSIDE the arena (never through the gate pillars)
    const abbot = this.foeKey === 'abbot';
    const a = lerp(abbot ? -1.1 : -0.62, 0.3, e) * (this.foeKey === 'beast' ? 1.15 : 1), d = lerp(D * (abbot ? 1.0 : 1.28), D * 0.9, e2);
    const base = Math.atan2(flat.x, flat.z);
    const gy = fp.y;
    pos.set(fp.x + Math.sin(base + a) * d, gy + lerp(H * 0.16, H * 0.6, e2), fp.z + Math.cos(base + a) * d);
    look.set(fp.x, gy + lerp(fb.cy * 0.95, H * 0.66, e2), fp.z);
    // keep the Abbot's camera inside his arena, behind the torii gate (z -174), however tall and narrow the screen
    if (abbot && pos.z > -177.5) { const f = (-177.5 - fp.z) / (pos.z - fp.z); pos.x = fp.x + (pos.x - fp.x) * f; pos.z = -177.5; }
    // STINGER: as the dolly lands on the face the name card hits - a lens punch, a white-gold flash, a beat of slow-motion and a thud
    const ik = game.introUntil;
    if (this._stingK !== ik) { this._stingK = ik; this._stung = false; }
    if (!this._stung && k >= 0.52) { this._stung = true; this.flashScreen(0xfff0c8, 0.22); this.kickShake(0.35 * (this.reduced ? 0.3 : 1)); this.slowMo(0.45, 0.3); this.fovKick = Math.max(this.fovKick || 0, 7); }
    const punch = this.reduced ? 0 : Math.max(0, 1 - Math.abs(k - 0.55) / 0.12) * 5;
    this.cineLens = lens + punch; this.lensBase = 0;
    this.cineRoll = lerp(-3.5, 0, e) * Math.PI / 180 + (k > 0.5 && k < 0.7 ? Math.sin((k - 0.5) * 15.7) * 0.012 : 0);
    return true;
  }

  /** One frame of a scene: camera, lens, roll, eyelids, actors and cues. Returns the frame, or null if there is no such scene. */
  runScene(name, t, pos, look, game, owner = null) {
    const f = sceneFrame(name, t);
    if (!f) return null;
    this.sceneNow = true;
    this._game = game;
    this.sceneTimed = !owner;
    this.sceneName = name;
    if (f.fp) {
      const s = station(game);
      pos.set(this.exec.laneX, camY(s.cam), s.cam);
      if (s.foe !== undefined) look.set(0, terrainY(s.foe) + (AIM[this.foeKey] ?? 2) * 0.9 + 0.1, s.foe); else look.set(0, camY(s.cam), s.cam - 30);
      this.handsVisible = true;
    } else {
      const abs = name === 'meditate';
      pos.set(f.pos[0], (abs ? 0 : terrainY(f.pos[2])) + f.pos[1], f.pos[2]);
      look.set(f.look[0], (abs ? 0 : terrainY(f.look[2])) + f.look[1], f.look[2]);
      this.handsVisible = f.hands != null && t >= f.hands;
    }
    this.cineRoll = f.roll;
    this.cineLens = f.lens ? (this.camera.aspect < 0.9 ? Math.min(100, 2 * Math.atan(Math.tan(f.lens * RAD / 2) * (1 + (1 / this.camera.aspect - 1) * 0.4)) / RAD) : f.lens) : null;
    this.lensBase = f.lensBase;
    this.lid = f.lid || 0;
    if (f.whip) this.whip = Math.max(this.whip || 0, f.whip);
    if (f.rumble) this.shake = Math.max(this.shake, f.rumble * (this.reduced ? 0.3 : 1));
    this.stageSceneActors(f, name, t);
    if (owner) {
      for (const [id, cue] of dueCues(f)) if (!owner.fired.has(id)) { owner.fired.add(id); this.fireCue(cue); }
    } else {
      this.sceneFired ||= new Set();
      if (this.sceneFiredName !== name) { this.sceneFired.clear(); this.sceneFiredName = name; }
      for (const [id, cue] of dueCues(f)) if (!this.sceneFired.has(id)) { this.sceneFired.add(id); this.fireCue(cue); }
    }
    return f;
  }

  stageSceneActors(f, name, t) {
    const ground = sceneGround(name);
    this.sceneTouched ||= {};
    const yawOf = (a, self) => {
      const one = (v) => {
        if (typeof v === 'number') return v * RAD;
        const o = this.actors[AK(v)];
        return o ? Math.atan2(o.group.position.x - self.x, o.group.position.z - self.z) : 0;
      };
      const y0 = one(a.f0), y1 = one(a.f1);
      let d = y1 - y0; d = Math.atan2(Math.sin(d), Math.cos(d));
      return y0 + d * a.fk;
    };
    for (const [k, a] of Object.entries(f.actors)) {
      const key = AK(k), actor = this.actors[key];
      if (!actor) continue;
      if (!this.sceneTouched[key]) this.sceneTouched[key] = { visible: actor.group.visible, position: actor.group.position.clone(), quaternion: actor.group.quaternion.clone() };
      let vis = a.vis;
      if (key === 'pilgrim' && f.hideRen != null && t >= f.hideRen) vis = false;
      actor.group.visible = vis;
      if (!vis) continue;
      const yaw = yawOf(a, a);
      let y = terrainY(a.z) + a.y + (key === 'pilgrim' ? ground : 0), tilt = 0, dz = 0;
      let off = null;
      if (key === 'pilgrim') {
        if (a.pose === 'rise') { const p = risePose(a.u); tilt = p.tilt; y += p.hip - 0.95 * Math.cos(p.tilt); dz = -0.95 * Math.sin(p.tilt); }
        if (a.pose) off = poseOffsets(a.pose, a.u, this.time); else off = poseOffsets(null, 0, this.time);
        actor.cineMotion = a.m === 'idle' ? null : a.m;
      }
      actor.group.position.set(a.x + Math.sin(yaw) * dz, y, a.z + Math.cos(yaw) * dz);
      actor.group.rotation.set(tilt, yaw, 0, 'YXZ');
      actor._poseOff = off;
      this.cineState[key] = { tg: a.tg, awake: a.awake, phase: a.ph, shieldRatio: 1, frozen: false, stagger: false, warn: 0 };
    }
  }

  /** After an actor's own update: layer the story pose on its skeleton (undone before the next mixer step). */
  applyBonePose(actor) {
    const rig = actor.rig;
    if (!rig) return;
    if (actor._boneApplied) { for (const [bone, q] of actor._boneApplied) bone.quaternion.multiply(q.clone().invert()); actor._boneApplied = null; }
  }
  layerBonePose(actor) {
    const rig = actor.rig, off = actor._poseOff;
    if (!rig || !off) return;
    actor._boneApplied = [];
    const e = new THREE.Euler();
    for (const [name, v] of Object.entries(off)) {
      const bone = (actor._bones ||= {})[name] ||= rig.scene.getObjectByName(name);
      if (!bone) continue;
      const q = new THREE.Quaternion().setFromEuler(e.set(v[0], v[1], v[2]));
      bone.quaternion.multiply(q);
      actor._boneApplied.push([bone, q]);
    }
  }

  /** One-shot effects fired from inside a shot (see `cues` in cinema.js). */
  fireCue(c) {
    const at = (key = 'ren') => { const a = this.actors[AK(key)]; return a ? a.group.position.clone() : new THREE.Vector3(0, 0, -10); };
    const mid = (key) => { const p = at(key); p.y += (AIM[AK(key)] ?? 1.7) * 0.7 + (key === 'ren' ? 0 : 0); return p; };
    const fx = this.fx;
    switch (c.do) {
      case 'bassHit': this.onThunder?.(); this.kickShake(0.35); this.flashScreen(0xffffff, 0.1); break;
      case 'shake': this.kickShake(c.v ?? 0.5); break;
      case 'move': { const an = this.actors[AK(c.a || 'ren')]?.rig?.anim; if (an?.has?.(c.name)) an.play(c.name, { speed: c.speed || 1 }); break; }
      case 'flash': this.flashScreen(c.color ?? 0xffffff, c.v ?? 0.3); break;
      case 'lightning': this.skyFlash = 1; this.skyFlicker = 0.12; this.doLater(0.6, () => this.onThunder?.()); break;
      case 'thunderFar': this.onThunder?.(); break;
      case 'bellGlint': fx.flash(this.world.bellPos, 0xffc070, 9, 1.3); fx.sparks(this.world.bellPos, 0xffd9a0, 14); break;
      case 'wakeBell': fx.bellWave(this.v.set(0, 6, -40)); this.kickShake(0.2); break;
      case 'bell': this.world.swingBell(0.5); this.bellSwing = 1; fx.bellWave(this.world.bellPos); this.dawnTarget = 1; this.flashScreen(0xffe0b0, 0.5); break;
      case 'landing': { const p = at(c.at); fx.landing(p); fx.ring(p.clone().setY(p.y + 0.08), 0x7ad8ff, 9, 0.7); this.kickShake(0.9); this.flashScreen(0x9fe0ff, 0.25); this.skyFlash = 1; break; }
      case 'dust': { const p = at(c.at); fx.burst(p.clone().setY(p.y + 0.15), 0x9a8870, 46, 3.4, 1.1, 0.22, -1); fx.ring(p.clone().setY(p.y + 0.06), 0xb8a888, 5, 0.9); break; }
      case 'ring': { const p = at(c.at); fx.ring(p.clone().setY(p.y + 0.08), c.color ?? 0xffffff, c.size ?? 8, 0.9); fx.burst(p.clone().setY(p.y + 0.3), c.color ?? 0xffffff, 50, 6, 0.8, 0.16, -1); break; }
      case 'sparks': fx.sparks(mid(c.at), c.color ?? 0xffffff, 26); fx.flash(mid(c.at), c.color ?? 0xffffff, 4, 0.4); break;
      case 'kick': { const a = this.actors[AK(c.at)]; if (a) a.kick = c.v ?? 1; break; }
      case 'bladeGlint': { const a = this.actors[AK(c.at)]; const p = a?.blade ? a.blade.getWorldPosition(new THREE.Vector3()) : mid(c.at); fx.flash(p, 0xcfe8ff, 5, 0.5); fx.sparks(p, 0xcfe8ff, 22); this.skyFlash = 1; this.kickShake(0.2); break; }
      case 'tailFire': { const tl = this.actors.beast.tails?.[c.n]; const p = tl ? tl.getWorldPosition(new THREE.Vector3()) : mid('beast'); fx.burst(p, 0xff7a2a, 50, 4.5, 0.9, 0.22, -3); fx.flash(p, 0xffa040, 6, 0.6); this.kickShake(0.35); break; }
      case 'sealGlow': { const p = at('ren'); p.y += 1.3; fx.flash(p, 0xb68cff, 4, 0.9); fx.ring(p, 0xb68cff, 3, 0.7, { faceCamera: true }); this.kickShake(0.2); break; }
      case 'charm': { // Kagero's charm leaves his hand and arcs to Ren
        const a = mid('rival'), b = mid('ren'); a.y -= 0.3; b.y += 0.1;
        fx.flash(a, 0x9fe0ff, 5, 0.6);
        fx.add(1.15, (q) => {
          const e = q * q * (3 - 2 * q), at = this.v.copy(a).lerp(b, e); at.y += Math.sin(q * Math.PI) * 0.9;
          fx.burst(at, q < 0.5 ? 0x9fe0ff : 0xe8f6ff, 3, 0.5, 0.45, 0.1, -0.4);
        }, () => { fx.flash(b, 0xcfeeff, 5, 0.7); fx.ring(b, 0x9fe0ff, 3, 0.6, { faceCamera: true }); this.kickShake(0.15); });
        break;
      }
      case 'souls': { // four souls rise out of the beast, one after another, into the eclipse
        const base = this.foePos.clone();
        [0xff7a2a, 0xffd06a, 0xfff0d0, 0xff5030].forEach((col, i) => this.doLater(i * 0.55, () => {
          const ox = (i - 1.5) * 0.9, oz = Math.sin(i * 2.1) * 0.6;
          fx.flash(this.v.set(base.x + ox, base.y + 2 + i * 0.4, base.z + oz), col, 6, 0.8);
          fx.add(4.2, (q) => {
            const y = base.y + 1.6 + q * q * 17 + i * 0.4, a = q * 6 + i * 1.7, r = 0.7 + q * 1.4;
            this.v.set(base.x + ox + Math.sin(a) * r, y, base.z + oz + Math.cos(a) * r * 0.6);
            fx.burst(this.v, col, 3, 0.5, 0.9, 0.16 * (1 - q * 0.5), -0.6);
          });
          this.kickShake(0.12);
        }));
        break;
      }
      case 'lanternsDark': { // the lanterns of the stair go out one at a time
        const cam = this.camPos, near = this.world.lanterns.map((p) => [p.distanceToSquared(cam), p]).sort((x, y) => x[0] - y[0]).slice(0, 12);
        near.forEach(([, p], i) => this.doLater(i * 0.3, () => { fx.burst(p, 0x40ff9a, 14, 1.2, 1.0, 0.12, -1.5); fx.flash(p, 0x40ff9a, 3, 0.5); }));
        this.lampDarkAt = this.time;
        break;
      }
      case 'kite': this.kiteOn = true; this.kiteT = 0; break;
      case 'reunion': { // Mrs. Aoi and Tomo are two of the hollowed villagers: borrow them for the dawn
        const vs = this.villagers?.list;
        if (!vs || vs.length < 14 || this.reunion) break;
        const mk = (v, x, z, sc, rot) => {
          const sv = { v, pos: v.root.position.clone(), rot: v.root.rotation.y, sc: v.root.scale.x, vis: v.root.visible, hollow: v.rig.anim?.hollow ?? 1, walks: v.walks };
          v.walks = false; v.root.visible = true; v.root.scale.setScalar(sc); v.root.position.set(x, terrainY(z), z); v.root.rotation.y = rot;
          v.eyes.forEach((e) => { e.visible = false; });
          return sv;
        };
        this.reunion = { t: 0, aoi: mk(vs[12], -1.3, -3.2, 1.0, 0), tomo: mk(vs[13], 0.8, -3.6, 0.62, Math.PI), sky: new THREE.Object3D() };
        this.reunion.sky.position.set(-1.3, 20, -9); this.scene.add(this.reunion.sky);
        break;
      }
      default: break;
    }
  }

  /** Dawn payoff in the square: Aoi straightens and looks up, Tomo turns to the camera and says "Ren". */
  updateReunion(dt) {
    const r = this.reunion;
    if (!r) return;
    if (this.cine?.name !== 'dawn') { this.endReunion(); return; }
    r.t += dt;
    const k = Math.min(1, r.t / 1.8);
    r.aoi.v.rig.anim && (r.aoi.v.rig.anim.hollow = 1 - k);
    r.tomo.v.rig.anim && (r.tomo.v.rig.anim.hollow = 1 - Math.min(1, Math.max(0, (r.t - 1.2) / 1.5)));
    if (r.t > 0.6) r.aoi.v.rig.face(r.sky);
    const tk = Math.min(1, Math.max(0, (r.t - 1.8) / 1.4));
    r.tomo.v.root.rotation.y = Math.PI * (1 - tk * tk * (3 - 2 * tk));
    if (r.t > 3.0 && !r.said) { r.said = true; r.tomo.v.rig.say?.(0.9, { gesture: 'none' }); }
  }
  endReunion() {
    const r = this.reunion; if (!r) return;
    for (const s of [r.aoi, r.tomo]) {
      const { v } = s; v.root.position.copy(s.pos); v.root.rotation.y = s.rot; v.root.scale.setScalar(s.sc); v.root.visible = s.vis; v.walks = s.walks;
      v.eyes.forEach((e) => { e.visible = true; }); if (v.rig.anim) v.rig.anim.hollow = s.hollow; v.rig.face(null);
    }
    r.sky.removeFromParent(); this.reunion = null;
  }

  /** Tomo's paper kite over the square at dawn (the epilogue's last shot). */
  updateKite(dt) {
    const on = !!this.kiteOn && this.cine?.name === 'dawn';
    if (!this.kite) {
      if (!on) return;
      const g = new THREE.Group();
      const sh = new THREE.Shape(); sh.moveTo(0, 0.55); sh.lineTo(0.34, 0); sh.lineTo(0, -0.7); sh.lineTo(-0.34, 0); sh.closePath();
      const body = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xe0452a, side: THREE.DoubleSide, fog: false }));
      const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 1.25), new THREE.MeshBasicMaterial({ color: 0xf6ead0, side: THREE.DoubleSide, fog: false }));
      cross.position.z = 0.002;
      g.add(body, cross);
      this.kiteTail = [];
      for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xf6ead0 : 0xe0452a, side: THREE.DoubleSide, fog: false })); this.kiteTail.push(b); g.add(b); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xf6ead0, transparent: true, opacity: 0.7, fog: false }));
      line.frustumCulled = false; this.kiteLine = line;
      this.scene.add(g, line);
      this.kite = g;
    }
    this.kite.visible = on; this.kiteLine.visible = on;
    if (!on) return;
    this.kiteT = (this.kiteT || 0) + dt;
    const t = this.kiteT, rise = 1 - Math.exp(-t * 0.5), hand = this.v.set(0.8, 1.0, -3.5);
    const x = 0.2 + Math.sin(t * 0.9) * 0.35, y = 2.4 + rise * 3.0 + Math.sin(t * 1.3) * 0.18, z = -5.6 + Math.sin(t * 0.7) * 0.3;
    this.kite.position.set(x, y, z);
    this.kite.rotation.set(0.35, Math.sin(t * 0.8) * 0.4, Math.sin(t * 1.4) * 0.25 - 0.15);
    this.kiteTail.forEach((b, i) => { b.position.set(Math.sin(t * 3 + i * 0.9) * 0.1 * (i + 1) * 0.4, -0.85 - i * 0.2, 0); b.rotation.z = Math.sin(t * 3 + i) * 0.5; });
    const pa = this.kiteLine.geometry.attributes.position;
    pa.setXYZ(0, hand.x, hand.y, hand.z); pa.setXYZ(1, x, y - 0.1, z); pa.needsUpdate = true;
  }

  /** Leave a story scene: every actor it moved goes back to where the chapter had it. */
  endScene() {
    for (const [key, saved] of Object.entries(this.sceneTouched || {})) {
      const actor = this.actors[key];
      actor.group.visible = saved.visible;
      actor.group.position.copy(saved.position);
      actor.group.quaternion.copy(saved.quaternion);
      actor._poseOff = null;
      if (key === 'pilgrim') { actor.cineMotion = null; actor.rig?.anim?.release?.(); }
    }
    this.sceneTouched = {};
    this.sceneFired?.clear(); this.sceneFiredName = null;
  }

  stopCine() {
    if (!this.cine) return;
    for (const [key, saved] of Object.entries(this.cine.saved)) {
      const actor = this.actors[key];
      actor.group.visible = saved.visible;
      actor.group.position.copy(saved.position);
      actor.group.quaternion.copy(saved.rotation);
      actor._poseOff = null;
    }
    this.actors.pilgrim.cineMotion = null; this.actors.pilgrim.rig?.anim?.release?.();
    this.sceneTouched = {};
    // FEEL: remember the last cinematic camera so the hand-off to gameplay is an eased blend, not a one-frame cut
    if (!this.reduced) this.handoff = { t: 0, dur: 0.75, pos: this.camPos.clone(), look: this.camLook.clone(), fov: this.camera.fov };
    this.cine = null;
    this.cineLens = null;
    this.cineRoll = 0;
    this.lid = 0;
    this.snapCamera = true;
  }

  update(dt, game) {
    if (this.cine) {
      this.cine.t += dt;
      // keep the shots locked to the real narration: when the storyteller moves to the next line, jump to that line's start
      const el = typeof document !== 'undefined' ? document.getElementById('il-text') : null;
      const txt = el ? el.textContent.trim() : '';
      if (txt && txt !== this.cine.text) {
        this.cine.text = txt; this.cine.line++;
        const st = lineStartT(this.cine.name, this.cine.line);
        if (st != null) this.cine.t = st;
      }
      else if (el && !document.getElementById('interlude')?.hidden) {
        // never run ahead of the narrator: hold the end of this line's shots until the next line is actually spoken
        const nx = lineStartT(this.cine.name, this.cine.line + 1);
        if (nx != null && this.cine.t > nx - 0.03) this.cine.t = nx - 0.03;
      }
    }
    if (this.chargeLevel || this.fx.charge) {
      const key = this.chargeKey || 'red';
      this.fx.chargeOrb(this.chargePoint(key), this.chargeLevel || 0, dt, key, this.camera.quaternion);
    }
    this.time += dt;
    if (this.hitstop > (this.hsPeak || 0)) this.hsPeak = this.hitstop;
    { const was = this.hitstop; this.hitstop = Math.max(0, this.hitstop - dt);
      if (was > 0 && this.hitstop <= 0) { this.hsRel = 0.08; this.hsPeak = 0; } else if (this.hitstop <= 0 && this.hsRel > 0) this.hsRel = Math.max(0, this.hsRel - dt); }
    if (this.hitstop <= 0 && !(this.hsRel > 0) && this.slowT > 0) this.slowT = Math.max(0, this.slowT - dt);
    for (let i = this.later.length - 1; i >= 0; i--) {
      this.later[i].t -= dt;
      if (this.later[i].t <= 0) { this.later[i].fn(); this.later.splice(i, 1); }
    }
    this.lookIdle += dt;
    if (this.lookIdle > 1.6) { this.yawOff = damp(this.yawOff, 0, 1.4, dt); this.pitchOff = damp(this.pitchOff, 0, 1.4, dt); }

    this.exec.update(dt, game);
    this.director(dt, game);
    if (!this.sceneNow && !this.cine && this.sceneTouched && Object.keys(this.sceneTouched).length) this.endScene();
    this.whip = damp(this.whip || 0, 0, 5, dt);
    // letterbox for the fatality (story chapters get theirs from the page's cinematic classes)
    const intro = game.status === 'fight' && game.chapter?.kind === 'boss' && (game.introUntil || 0) > game.t;
    this.setBars(intro || (this.sceneNow && (this.sceneName === 'finisher' || String(this.sceneName).startsWith('down_'))) ? 1 : 0, dt);
    if (this._intro !== intro) { this._intro = intro; document.body.classList.toggle('bossintro', intro); }
    if (this.foe && game.stage) this.updateFoePlacement(game);

    // ---- camera transform
    const cam = this.camera;
    const dir = this.v.copy(this.camLook).sub(this.camPos);
    // BOSS-ON-SCREEN GUARD: while a boss duel is live, drag/touch-look may only nudge the view; it can never swing the
    // camera far enough to carry the boss out of frame (that read as "he disappears whenever I attack").
    if (game.chapter?.kind === 'boss' && game.status === 'fight') {
      const halfV = (this.camera.fov * Math.PI) / 360, halfH = Math.atan(Math.tan(halfV) * this.camera.aspect);
      // soft limit: ease back toward the bound instead of hard-clamping (no visible stop or snap)
      const yl = Math.max(0.1, halfH * 0.5), pl = Math.max(0.08, halfV * 0.45);
      if (Math.abs(this.yawOff) > yl) this.yawOff = damp(this.yawOff, Math.sign(this.yawOff) * yl, 14, dt);
      if (Math.abs(this.pitchOff) > pl) this.pitchOff = damp(this.pitchOff, Math.sign(this.pitchOff) * pl, 14, dt);
      this.yawOff = clamp(this.yawOff, -yl * 1.6, yl * 1.6); this.pitchOff = clamp(this.pitchOff, -pl * 1.6, pl * 1.6);
    }
    const yaw = Math.atan2(-dir.x, -dir.z) + (game.canLook ? this.yawOff : 0);
    const pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z)) + (game.canLook ? this.pitchOff : 0);
    this.bobPhase += this.speed * dt * 1.35;
    const bobAmp = (this.cine ? 0 : clamp(this.speed / 4)) * (this.reduced ? 0.25 : 1);
    // trauma-style shake: smooth layered noise (not per-frame jitter), scaled by trauma^1.5
    const sh = Math.pow(Math.min(1, this.shake), 1.5) * 1.35;
    const T = this.time * 26;
    const nz = (a, o) => Math.sin(T * a + o) * 0.6 + Math.sin(T * a * 2.37 + o * 1.7) * 0.3 + Math.sin(T * a * 5.1 + o * 2.3) * 0.1;
    // camera punch: a spring that throws the view back when Ren takes a blow
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) { const h = dt / steps; this.punchV += (-160 * this.punch - 20 * this.punchV) * h; this.punch += this.punchV * h; }
    cam.position.copy(this.camPos);
    cam.position.y += Math.abs(Math.sin(this.bobPhase)) * 0.06 * bobAmp + Math.sin(this.time * 1.3) * 0.006;
    cam.position.x += Math.cos(this.bobPhase * 0.5) * 0.03 * bobAmp + nz(1, 0) * sh * 0.1;
    cam.position.y += nz(1.13, 4) * sh * 0.1;
    cam.rotation.set(pitch + nz(0.93, 8) * sh * 0.012 + this.punch * 0.05, yaw + nz(0.81, 15) * sh * 0.008, Math.sin(this.bobPhase * 0.5) * 0.008 * bobAmp + nz(0.77, 11) * sh * 0.03 + (this.reduced ? (this.cineRoll || 0) * 0.4 : (this.cutBlend ? (this.cineRoll || 0) * this._cutW + this.cutBlend.roll * (1 - this._cutW) : (this.cineRoll || 0))), 'YXZ');
    cam.translateZ(this.punch * 0.12 - (this.antic || 0) * 0.14);
    this.shake = damp(this.shake, 0, 7, dt);
    this.fovKick = damp(this.fovKick, 0, 6, dt);
    // FEEL: the lens follows the kick on a fast ease so a 10-14 degree impulse never lands in a single frame
    this.fovShown = damp(this.fovShown ?? 0, this.fovKick, 30, dt);
    this.antic = damp(this.antic || 0, this.anticT || 0, 5, dt); // telegraph anticipation push-in
    const lensNow = this.cineLens != null && this.lensBase ? lerp(this.cineLens, this.baseFov, this.lensBase) : (this.cineLens ?? this.baseFov);
    let lensOut = this.handoff ? lensNow * this._hoW + this._hoFov : lensNow;
    if (this.cutBlend) lensOut = lensOut * this._cutW + this.cutBlend.fov * (1 - this._cutW);
    cam.fov = lensOut + this.fovShown - this.antic * 2.4 + (this.sprinting ? 3 : 0) * clamp(this.speed) + (this.whip || 0) * 6;
    if (this._prevPose) { this._prevPose.fov = cam.fov - this.fovShown + this.antic * 2.4; this._prevPose.roll = this.cineRoll || 0; }
    cam.updateProjectionMatrix();
    // PORTRAIT FRAMING: on a narrow screen the horizontal field of view is small, so a wide guardian spills out of the
    // frame. Pull the camera straight back (never the boss, never the rules) just far enough to fit his whole width.
    {
      const hw = HALFW[this.foeKey];
      let want = 0;
      if (hw && this.foe && game.chapter?.kind === 'boss' && cam.aspect < 1.2 && (game.status === 'fight' || game.status === 'down')) {
        const tanH = Math.tan((cam.fov - this.fovShown) * Math.PI / 360) * cam.aspect;
        const dist = Math.hypot(cam.position.x - this.foePos.x, cam.position.z - this.foePos.z);
        if (dist > 0.5) want = clamp(hw * 1.12 / Math.max(0.2, tanH) - dist, 0, 11);
      }
      this._pull = this.snapCamera ? want : damp(this._pull || 0, want, 5, dt);
      if (this._pull > 0.01) {
        const away = this.v.set(cam.position.x - this.foePos.x, 0, cam.position.z - this.foePos.z).normalize();
        cam.position.addScaledVector(away, this._pull);
      }
    }

    // ---- actors
    const tg = game.telegraph;
    const p = tg ? clamp((game.t - tg.start) / Math.max(0.01, tg.end - tg.start)) : 0;
    const foeData = game.foe;
    const waveWr = game.wave?.wr;
    const warn = waveWr && game.wave.warned ? clamp(1 - (game.wave.biteAt - game.t) / 0.55) : 0;
    const frozen = (game.domainActive && (game.domainBound || game.chapter?.id === 'final')) || game.status === 'finisher';
    const state = {
      tg: tg ? { key: tg.key, p } : null, phase: game.phase, frozen, awake: this.abbotAwake ?? 1,
      stagger: foeData ? foeData.staggerUntil > game.t : false,
      shieldRatio: foeData?.shieldMax ? foeData.shield / foeData.shieldMax : waveWr?.shieldMax ? waveWr.shield / waveWr.shieldMax : 0,
      shield: waveWr?.shield ?? 0, warn,
      execClones: game.status === 'execution' && this.exec.collapse ? this.exec.collapse.k : null,
      execAnim: game.status === 'execution' || (game.status === 'down' && game.executedBoss) ? this.exec.anim : null,
    };
    if (game.stage === 'meditate') this.abbotAwake = smooth(0, 1, (game.stageTime - 3.65) / 4.5);
    else if (game.stage === 'epilogue' && game.ending === 'mercy') {
      // "Offer your hand": the Abbot stays at the altar, the void gone out of him, to face the dawn
      this.abbotAwake = Math.max(0.12, 1 - game.stageTime / 1.6);
      this.actors.abbot.group.visible = true;
    }
    else if (game.stage === 'epilogue') {
      this.abbotAwake = Math.max(0, 1 - game.stageTime / 1.2);
      const a = this.actors.abbot;
      a.group.visible = this.abbotAwake > 0.02 && !this.abbotGone;
      if (a.group.visible && Math.random() < 0.5) this.fx.burst(this.v.set(0, 18 + 3, -188), 0xff6a4a, 4, 3, 0.8, 0.2, -1);
    }
    else if (game.status === 'idle') this.abbotAwake = 1;
    state.awake = this.abbotAwake ?? 1;
    // how far left/right of the enemy is still on screen, so dodges and swaps never carry him out of view
    { const fd = Math.max(2, this.camera.position.distanceTo(this.foePos)); state.foeHalfW = fd * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect; }

    this.anticT = 0; // set again below by the live boss duel
    for (const [key, a] of Object.entries(this.actors)) {
      if (!a.group.visible) continue;
      const cs = this.cineState?.[key];
      if (cs) {
        // directed by a story scene: it supplies the pose state (wind-up, awakening, phase) instead of the rules engine
        if (this.sceneTimed && key === 'abbot') cs.awake = this.abbotAwake ?? cs.awake;
        this.applyBonePose(a);
        key === 'pilgrim' ? a.update(dt) : a.update(dt, cs);
        this.layerBonePose(a);
        continue;
      }
      if (a === this.foe || key === 'abbot') {
        if (key === 'abbot') { this.actors.abbot.group.position.set(0, terrainY(-188) + 0.01, -188); if (a !== this.foe) a.group.position.set(0, 18, -188); }
        const slow = game.status === 'down' && a === this.foe ? 0.12 : this.exec.freeze ? 0.05 : 1;
        const body = a.rig?.root || a.root || a.group;
        const ap = a._recoilApplied;
        if (ap) { body.position.z -= ap.z; body.position.x -= ap.x || 0; body.position.y -= ap.py || 0; body.rotation.x -= ap.r; body.rotation.y -= ap.y; body.rotation.z -= ap.rzr || 0; body.scale.x /= ap.sx; body.scale.y /= ap.sy; body.scale.z /= ap.sx; }
        a.update(dt * slow, state);
        // knockback from your hits: pushed back, rocked and twisted away from the side you struck, on a spring
        const rz = a.recoil * 1.1, rr = a.recoil * 0.22, ry = a.recoil * 0.3 * (a.hitSide || 1);
        // weight: breathing, a crouch that gathers through the wind-up, a stretch on the strike, a squash when hit
        let sx = 1, sy = 1, rr2 = 0, rz2 = 0;
        if (game.status === 'fight' && !this.reduced) {
          // FEEL: low-passed telegraph progress (rises with the wind-up, relaxes after the strike instead of stepping 1 -> 0)
          const tpRaw = state.tg ? state.tg.p : 0;
          a._tpS = tpRaw >= (a._tpS ?? 0) ? tpRaw : damp(a._tpS ?? 0, tpRaw, 9, dt);
          this.anticT = a === this.foe && game.chapter?.kind === 'boss' ? a._tpS * a._tpS : this.anticT;
          const tp = a._tpS, gather = tp * tp * (3 - 2 * tp);
          sy = 1 + Math.sin(a.time * 1.9) * 0.012 - gather * 0.05 + Math.max(0, a.kick) * 0.07 + Math.min(0, a.recoil) * 0.08;
          sx = 1 / Math.sqrt(Math.max(0.5, sy)); // keep the volume
          // follow-through: when a wind-up releases, the body overshoots forward (committed to the blow), then drags
          // back to guard. A short vulnerable beat you can read, instead of the pose snapping home.
          if ((a._tpPrev ?? 0) > 0.55 && tpRaw < 0.05) a._recov = 1;
          a._tpPrev = tpRaw;
          a._recov = Math.max(0, (a._recov || 0) - dt * 1.9);
          const rv = a._recov * a._recov;
          if (rv > 0) { rr2 = 0.16 * rv; rz2 = 0.22 * rv; sy -= 0.035 * rv; sx = 1 / Math.sqrt(Math.max(0.5, sy)); }
        }
        // footwork: between attacks a guardian circles and steps, planting its feet as it winds up; it keeps its eyes on Ren
        let mx = 0, my = 0, yaw = 0;
        if (game.status === 'fight' && !this.reduced && key !== 'abbot') {
          const tp = a._tpS ?? (state.tg ? state.tg.p : 0);
          const free = 1 - Math.min(1, tp * 3);
          a._stride = (a._stride || 0) + dt * (0.5 + 0.25 * free);
          const range = key === 'rival' ? 0.55 : key === 'beast' ? 0.4 : 0.28;
          mx = Math.sin(a._stride) * range * free;
          my = Math.abs(Math.sin(a._stride * 4)) * 0.035 * free * Math.abs(Math.cos(a._stride));
          const cam = this.camera.position;
          const toCam = Math.atan2(cam.x - (this.foePos.x + mx), cam.z - this.foePos.z);
          yaw = clamp(toCam, -0.6, 0.6) + Math.sin(a.time * 0.37) * 0.06 * free - Math.cos(a._stride) * 0.12 * free;
        }
        body.position.z += rz + rz2; body.position.x += mx; body.position.y += my; body.rotation.x += rr + rr2; body.rotation.y += ry + yaw; body.rotation.z += a.recoil * 0.14 * (a.hitSide || 1); // hit roll: the torso whips sideways away from the blow
        body.scale.x *= sx; body.scale.y *= sy; body.scale.z *= sx;
        a._recoilApplied = { z: rz + rz2, x: mx, py: my, r: rr + rr2, y: ry + yaw, sx, sy, rzr: a.recoil * 0.14 * (a.hitSide || 1) };
      } else a.update(dt, {});
    }
    this.guardBoss(game);
    this.bossLook(game, dt);
    if (game.status === 'idle' && !this.sceneTouched?.abbot) { const a = this.actors.abbot; a.group.visible = true; a.group.position.set(0, 18, -188); }

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.t += dt;
      const k = a.t / 0.32;
      a.m.scale.setScalar(a.size * (0.6 + k * 0.9));
      a.m.material.opacity = Math.max(0, 0.9 * (1 - k));
      if (k >= 1) { this.scene.remove(a.m); a.m.geometry.dispose(); a.m.material.dispose(); this.arcs.splice(i, 1); }
    }

    // ---- boss death: stagger, the sealing circle opens, the body lifts and cracks, then shatters into the belt charm
    if (game.status === 'down' && !game.executedBoss && this.foe && this.foe.group.visible && !this.deathDone) {
      const g = this.foe.group;
      const td = game.t - game.downAt, L = game.downLen;
      const breakAt = Math.max(1.8, L - 3.0);
      const tint = FOE_TINT[this.foeKey] || 0xff5a3a;
      const h = AIM[this.foeKey] || 2;
      if (!this.portal && td > 0.45) {
        this.portal = this.seal.openPortal(this.foePos.clone().setY(this.foePos.y), tint, Math.max(1.8, h * 0.85));
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.08), tint, 10, 0.6);
      }
      const lift = ease(clamp((td - 0.5) / Math.max(0.4, breakAt - 0.5)));
      const strain = clamp((td - 0.5) / Math.max(0.4, breakAt - 0.5));
      g.rotation.x = -0.12 * lift;
      // the knees go: a sideways reel and a sag in the first beats, before the seal lifts him
      { const reel = Math.exp(-td * 2.6); g.rotation.z = (this.deathDir || 1) * (0.2 * reel * Math.sin(Math.min(td, 0.9) * 3.5) + 0.05 * lift); g.scale.y = 1 - 0.05 * reel * clamp(td / 0.25); }
      g.position.y = this.foePos.y + lift * 0.45;
      g.position.x = this.foePos.x + Math.sin(td * 61) * (0.03 + strain * 0.09);
      g.position.z = this.foePos.z + Math.cos(td * 47) * strain * 0.05;
      // the killing blow flashes, then light builds up inside the body until it can't hold
      this.foe.hurt = Math.max(this.foe.hurt, td < 0.22 ? 0.85 : 0.2 + strain * strain * 0.8 + Math.sin(td * (9 + strain * 30)) * 0.08);
      this.deathT = (this.deathT || 0) - dt;
      if (this.deathT <= 0) {
        this.deathT = 0.05;
        const at = this.foePos.clone();
        at.x += (Math.random() - 0.5) * 1.8; at.y += 0.4 + lift * 0.45 + Math.random() * h * 1.5; at.z += (Math.random() - 0.5) * 1.2;
        // each guardian strains in its own element
        if (this.foeKey === 'rival' && Math.random() < 0.45) { this.spawnArc(at, 0x7ad8ff, 1.2 + Math.random() * 1.4); if (Math.random() < 0.3) this.flashScreen(0x9fe0ff, 0.05); }
        else if (this.foeKey === 'beast') this.fx.burst(at, Math.random() < 0.5 ? 0xff7a2a : 0xffd06a, 6, 2.6, 1.1, 0.16, -6);
        else if (this.foeKey === 'warden' && Math.random() < 0.5) this.fx.sparks(at, 0x5affb0, 8);
        // motes drawn inward to the core: the seal is pulling him apart
        this.fx.burst(at, Math.random() < 0.5 ? 0xffe9c8 : tint, 2 + Math.floor(strain * 6), 1 + strain * 2.5, 0.6, 0.08, 1.5);
      }
      if (td >= breakAt) {
        this.deathDone = true;
        this.sealAway(this.seal.sample(g, tint), this.foeKey);
        g.visible = false;
      }
    }
    // executions: once the ritual is over, whatever is left of him gathers into the charm too
    if (game.status === 'down' && game.executedBoss && !this.charmed && this.charmSample) {
      const td = game.t - game.downAt, L = game.downLen;
      if (!this.portal && td > L - 3) this.portal = this.seal.openPortal(this.foePos.clone(), FOE_TINT[this.foeKey] || 0xffffff, Math.max(1.8, (AIM[this.foeKey] || 2) * 0.85));
      if (td >= L - 2) {
        if (this.foe?.group.visible) this.charmSample = this.seal.sample(this.foe.group, FOE_TINT[this.foeKey] || 0xffffff);
        this.sealAway(this.charmSample, this.foeKey);
        if (this.foe) this.foe.group.visible = false;
      }
    }

    // each boss sheds its element constantly: sparks, embers, spirit motes, void dust
    if (game.chapter?.kind === 'boss' && game.status === 'fight' && this.foe?.group.visible) {
      this.elemT = (this.elemT || 0) - dt;
      if (this.elemT <= 0) {
        this.elemT = 0.09;
        const at = this.foePos.clone();
        at.x += (Math.random() - 0.5) * 2.4; at.y += Math.random() * (AIM[this.foeKey] || 2) * 1.6; at.z += (Math.random() - 0.5) * 1.5;
        const fast = this.foeKey === 'rival';
        this.fx.burst(at, FOE_TINT[this.foeKey], fast ? 4 : 2, fast ? 4 : 1.2, fast ? 0.25 : 1.2, fast ? 0.05 : 0.09, this.foeKey === 'beast' ? -2.5 : this.foeKey === 'abbot' ? 0.3 : -0.8);
      }
    }

    // wind-up: energy gathers on the attacker and ground rings pulse faster as the strike nears
    if (tg && this.foe && this.foe.group.visible) {
      this.chargeT = (this.chargeT || 0) - dt;
      if (this.chargeT <= 0) {
        this.chargeT = 0.07 - p * 0.04;
        const ap = this.aimPoint(this.v.clone());
        ap.x += (Math.random() - 0.5) * 1.6; ap.y += (Math.random() - 0.3) * 1.2;
        this.fx.burst(ap, FOE_TINT[this.foeKey] || 0xff3a3a, 3 + Math.floor(p * 6), 1.5 + p * 3, 0.45, 0.07 + p * 0.05, -1.5);
      }
      this.ringT = (this.ringT || 0) - dt;
      if (this.ringT <= 0) {
        this.ringT = 0.55 - p * 0.3;
        this.fx.ring(this.foePos.clone().setY(this.foePos.y + 0.05), FOE_TINT[this.foeKey] || 0xff3a3a, 5 + p * 4, 0.45);
      }
    }

    // hands
    this.hands.setVisible(this.handsVisible && game.status !== 'idle' || game.status === 'idle');
    // turn rate for weighted hand sway
    const yawNow = this.camera.rotation.y, pitchNow = this.camera.rotation.x;
    const tx = this._lastYaw == null || dt <= 0 ? 0 : clamp(Math.atan2(Math.sin(yawNow - this._lastYaw), Math.cos(yawNow - this._lastYaw)) / dt, -6, 6);
    const ty = this._lastPitch == null || dt <= 0 ? 0 : clamp((pitchNow - this._lastPitch) / dt, -6, 6);
    this._lastYaw = yawNow; this._lastPitch = pitchNow;
    this.hands.update(dt, { bob: this.bobPhase, speed: bobAmp, reduced: this.reduced, turnX: -tx, turnY: ty, aspect: this.camera.aspect });

    // ---- sky / world / post
    const titleDomain = game.status === 'idle' && (this.titleDomainUntil || 0) > this.time;
    this.domainK = damp(this.domainK, game.domainActive || game.status === 'finisher' || titleDomain ? 1 : 0, 3.2, dt);
    this.dawn = damp(this.dawn, this.dawnTarget, 0.7, dt);
    this.pulse = damp(this.pulse, 0, 3, dt);
    if (this.fx.domain.on && !game.domainActive && game.status !== 'finisher' && !titleDomain && !this.fx.domain.collapse) this.fx.domainClose();
    if (this.bellSwing) {
      this.bellSwing = Math.max(0, this.bellSwing - dt * 0.25);
      this.world.swingBell(Math.sin(this.time * 2.4) * 0.5 * this.bellSwing);
    }
    // storm over Kagero's clearing: sheet lightning lights the scene, thunder follows a beat later
    if (game.stage === 'rival' && game.status === 'fight' && !this.exec.freeze) {
      this.boltIn = (this.boltIn ?? 3) - dt;
      if (this.boltIn <= 0) {
        this.boltIn = 4 + Math.random() * 6;
        this.skyFlash = 1;
        this.skyFlicker = Math.random() < 0.6 ? 0.12 : 0; // a double flicker, sometimes
        this.doLater(0.5 + Math.random() * 0.9, () => this.onThunder?.());
      }
    }
    if (this.skyFlicker > 0) { this.skyFlicker -= dt; if (this.skyFlicker <= 0) this.skyFlash = 0.8; }
    this.skyFlash = damp(this.skyFlash || 0, 0, 9, dt);
    this.world.skyFlash = this.reduced || this.flashScale === 0 ? this.skyFlash * 0.25 : this.skyFlash;
    const tint = FOE_TINT[this.foeKey] || 0xff3a3a;
    if (this.villagers) { const vz = this.camPos.z; this.villagers.group.visible = vz > -85 && vz < 40; if (this.villagers.group.visible) this.villagers.update(dt, this.actors.pilgrim.group); }
    this.world.update(dt, this.time, this.camPos, {
      dawn: this.dawn, domain: this.domainK, eclipse: 1 - this.dawn * 0.98, pulse: this.pulse,
      foePos: this.foe && this.foe.group.visible ? this.foePos : null, foeColor: tint,
      foePower: (tg ? p : 0) + this.pulse * 0.5 + (this.foe ? this.foe.hurt * 0.35 : 0),
    });
    // the Warden's lanterns die with him: the lamp lights fade out over the aftermath beat, and come back after it
    const ld = this.sceneNow && this.sceneName === 'down_warden' && this.lampDarkAt != null ? clamp((this.time - this.lampDarkAt) / 3.5) : 0;
    this.lampDark = damp(this.lampDark || 0, ld, ld > 0 ? 3 : 1.2, dt);
    if (this.lampDark > 0.01) this.world.lampLights?.forEach((l) => { l.intensity *= 1 - this.lampDark * 0.92; });
    this.updateKite(dt); this.updateReunion(dt);
    this.fx.update(dt);
    this.seal.update(dt);

    const u = this.post.u;
    const cine = this.sceneNow || ['wake', 'reveal', 'meditate', 'epilogue'].includes(game.stage);
    this.hit = damp(this.hit, 0, 2.8, dt);
    this.flash = damp(this.flash, 0, 5, dt);
    u.uTime.value = this.time;
    u.uHit.value = this.hit * (this.reduced ? 0.6 : 1);
    u.uFlash.value = this.flash;
    u.uFlashColor.value.copy(this.flashColor);
    u.uDomain.value = this.domainK;
    this._speedSm = damp(this._speedSm || 0, tg && p > 0.55 ? (p - 0.55) * 2.2 : 0, 8, dt);
    u.uSpeed.value = this.reduced ? 0 : Math.max(this._speedSm, (this.whip || 0) * 1.4);
    this.impact = Math.max(0, (this.impact || 0) - dt);
    u.uInvert.value = this.impact > 0 && !this.reduced && this.flashScale > 0 ? 1 : 0;
    u.uInk.value = (this.reduced ? 0.15 : 1) * this.domainK * 0.9;
    u.uVignette.value = (cine ? 0.85 : 0.6) + this.world.grade.vig;
    { // per-chapter grade (world.js GRADES): split-tone, contrast, lift, and the god-ray strength (off on low quality)
      const G = this.world.grade;
      u.uSat.value = G.sat; u.uTint.value.copy(G.tint); u.uShade.value.copy(G.shade); u.uHiTint.value.copy(G.hi);
      u.uLift.value = G.lift; u.uContrast.value = G.contrast; u.uDomTint.value.copy(G.domTint); u.uRayCol.value.copy(G.rayCol);
      u.uRays.value = this.quality === 'low' ? 0 : G.rays * (1 - this.dawn * 0.6) * (this.reduced ? 0.6 : 1);
      this.post.bloom.threshold = G.thr;
    }
    u.uChroma.value = this.reduced ? 0.0004 : 0.0016 + this.shake * 0.0015;
    u.uGrain.value = this.reduced ? 0.004 : 0.01; // clean image: grain only as a whisper against banding
    this._dimSm = damp(this._dimSm || 0, this.dim, 3, dt);
    u.uDim.value = Math.max(this._dimSm, (this.lid || 0) * 1.55); // eyelids: the waking blink darkens the whole frame
    // screen flashes no longer pump bloom over everything (that is what washed the boss out on hits)
    this.post.bloom.strength = (this.bloomBase ?? 0.5) + this.world.grade.bloom + this.pulse * 0.18 + this.flash * 0.22 + (this.chargeLevel || 0) * 0.08 + (this.skyFlash || 0) * 0.3 + this.hit * 0.08;
    this.post.render();
  }
}


