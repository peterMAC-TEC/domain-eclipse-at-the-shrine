import * as THREE from 'three';
import { additive, glowSprite, glowTexture, clamp, smooth, lerp, rand } from './util.js';

const COLORS = { red: 0xff6a1a, blue: 0x5aa8ff, slash: 0xffb8ff, guard: 0x6fe8ff, domain: 0xb06aff, finisher: 0xffffff };

const _pc = new THREE.Color();
class Particles {
  constructor(N = 1800) {
    this.N = N;
    this.pos = new Float32Array(N * 3);
    this.col = new Float32Array(N * 3);
    this.size = new Float32Array(N);
    this.alpha = new Float32Array(N);
    this.vel = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.max = new Float32Array(N).fill(1);
    this.grav = new Float32Array(N);
    this.size0 = new Float32Array(N);
    this.head = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA;
        void main(){ vC=aColor; vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=aSize*(300./max(.5,-mv.z)); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main(){ float d=length(gl_PointCoord-.5); float a=1.-smoothstep(.05,.5,d); gl_FragColor=vec4(vC*2.2, a*vA); }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    for (let i = 0; i < N; i++) this.life[i] = 0;
  }

  emit(x, y, z, vx, vy, vz, life, size, color, grav = 0) {
    const i = this.head;
    this.head = (this.head + 1) % this.N;
    const c = color instanceof THREE.Color ? color : _pc.set(color); // scratch colour: no allocation per spark
    const j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = c.r; this.col[j + 1] = c.g; this.col[j + 2] = c.b;
    this.life[i] = life;
    this.max[i] = life;
    this.size0[i] = size;
    this.grav[i] = grav;
  }

  update(dt) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = clamp(this.life[i] / this.max[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      const drag = 1 - dt * 1.2;
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      // falling particles bounce off the ground and skid (restitution .38, friction .65)
      if (this.grav[i] > 0 && this.floor) {
        const fy = this.floor(this.pos[i * 3], this.pos[i * 3 + 2]) + 0.02;
        if (this.pos[i * 3 + 1] < fy && this.vel[i * 3 + 1] < 0) {
          this.pos[i * 3 + 1] = fy;
          this.vel[i * 3 + 1] *= -0.38;
          this.vel[i * 3] *= 0.65; this.vel[i * 3 + 2] *= 0.65;
        }
      }
      this.alpha[i] = Math.min(1, k * 2.2);
      this.size[i] = this.size0[i] * (0.4 + 0.6 * k);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
  }
}

const HEX_FRAG = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  uniform float uA; uniform float uT; uniform vec3 uC; uniform vec2 uRes;
  float hexd(vec2 p){ p=abs(p); return max(dot(p,normalize(vec2(1.,1.73))), p.x); }
  void main(){
    float fres = pow(1.-abs(dot(normalize(vN), normalize(vV))), 2.2);
    vec2 p = vUv*vec2(14.,9.);
    vec2 r = vec2(1.,1.73), h = r*.5;
    vec2 a = mod(p, r)-h, b = mod(p-h, r)-h;
    vec2 gv = dot(a,a)<dot(b,b)? a : b;
    float edge = smoothstep(.43,.5,hexd(gv));
    float scan = .5+.5*sin(vUv.y*20.-uT*8.);
    float col = fres*.9 + edge*.55 + scan*.08;
    // see-through middle: the barrier frames the enemy instead of painting over it (it used to white out the boss)
    // in screen space, so it behaves the same on a wide monitor and a portrait phone
    vec2 sp = gl_FragCoord.xy / uRes;             // 0..1
    // measured against the shorter side, so on a portrait phone the clear middle fits the enemy and the hex wall shows around it
    vec2 c = (sp - vec2(.5, .54)) * vec2(uRes.x / uRes.y, 1.) / min(1., uRes.x / uRes.y);
    float off = length(c);
    float clear = mix(.08, 1., smoothstep(.14, .34, off));
    // ...and it never reaches the screen edges or the top band, where the HUD and the boss bar live
    float side = min(sp.x, 1. - sp.x);
    float rim = smoothstep(.02, mix(.07, .16, clamp(uRes.x / uRes.y, 0., 1.)), side) * smoothstep(.0, .14, sp.y);
    float top = 1. - smoothstep(.56, .72, sp.y);
    gl_FragColor = vec4(uC*(.55+col*1.2), (fres*.5+edge*.32+.04)*uA*clear*rim*top);
  }`;

export class FX {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.items = [];
    this.time = 0;
    this.parts = new Particles();
    scene.add(this.parts.points);
    this.ringGeo = new THREE.RingGeometry(0.86, 1, 64);
    this.orbGeo = new THREE.SphereGeometry(1, 16, 12);
    this.crescentGeo = new THREE.RingGeometry(0.82, 1, 48, 1, 0.25, 2.3);
    this.torusGeo = new THREE.TorusGeometry(1, 0.035, 8, 64);
    this.v1 = new THREE.Vector3();
    this.v2 = new THREE.Vector3();

    // guard dome
    this.guardMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uA: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(0.35, 0.9, 1) }, uRes: { value: new THREE.Vector2(1280, 720) } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: HEX_FRAG,
    });
    this.guard = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), this.guardMat);
    this.guard.rotation.x = -Math.PI / 2; // pole points away from the camera, rim opens toward it
    // far enough that the rim never crosses the near plane (it used to clip through the camera)
    this.guard.position.set(0, -0.18, -1.3);
    this.guard.scale.set(1.05, 0.85, 0.85);
    this.guard.visible = false;
    camera.add(this.guard);
    this.guardT = 99;
    this.guardDur = 1.45;

    // domain shell
    this.domainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false,
      uniforms: { uProg: { value: 0 }, uA: { value: 0 }, uT: { value: 0 }, uDir: { value: new THREE.Vector3(0, 0, -1) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform float uProg, uA, uT; uniform vec3 uDir;
        void main(){
          vec3 d = normalize(vP);
          float a = acos(clamp(dot(d, uDir), -1., 1.));
          float front = uProg * 3.6;
          float inside = 1. - smoothstep(front - .06, front, a);
          float edge = exp(-abs(a - front) * 16.) * step(uProg, .999);
          float sw = .5 + .5 * sin(a * 38. - uT * 4. + atan(d.x, d.z) * 5.);
          vec3 col = mix(vec3(.25,.05,.5), vec3(.8,.4,1.), pow(sw, 4.));
          float al = inside * (.12 + .3 * pow(sw, 5.)) + edge * .85;
          gl_FragColor = vec4(col * (1. + edge * 3.), al * uA);
        }`,
    });
    this.domainShell = new THREE.Mesh(new THREE.SphereGeometry(95, 48, 32), this.domainMat);
    this.domainShell.visible = false;
    this.domainShell.renderOrder = 3;
    this.domainShell.frustumCulled = false;
    scene.add(this.domainShell);
    this.domain = { on: false, t: 0, dir: new THREE.Vector3(0, 0, -1), collapse: 0 };
  }

  // ------------------------------------------------------------- helpers
  add(dur, update, end) {
    const it = { t: 0, dur, update, end };
    this.items.push(it);
    return it;
  }

  burst(pos, color, n = 40, speed = 5, life = 0.7, size = 0.18, grav = 3) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(rand(-1, 1));
      const s = speed * (0.3 + Math.random() * 0.9);
      this.parts.emit(pos.x, pos.y, pos.z, Math.sin(ph) * Math.cos(th) * s, Math.sin(ph) * Math.sin(th) * s, Math.cos(ph) * s,
        life * rand(0.6, 1.1), size * rand(0.6, 1.4), c, grav);
    }
  }

  /** Factor (<=1) that keeps an effect of world `radius` at `pos` within `frac` of the screen's half-height.
   *  Effects born in Ren's hands sit ~0.5 m from the lens, where a "1.3 unit" glow is bigger than the screen. */
  capNear(pos, radius, frac = 0.4) {
    const d = pos.distanceTo(this.camera.position);
    if (d > 4) return 1;
    return Math.min(1, (d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * frac) / Math.max(1e-4, radius));
  }

  flash(pos, color, scale = 4, dur = 0.35, k = 1) {
    // kept smaller and dimmer than before: big white blooms used to swallow the boss on every hit
    scale *= 0.55; k *= 0.6;
    // a flash born at the hand stays a soft glow on the hand, never a screen wash
    { const cap = this.capNear(pos, scale * 1.05, 0.28); scale *= cap; if (cap < 1) k *= 0.8; }
    const s = glowSprite(color, scale, 1);
    s.position.copy(pos);
    this.scene.add(s);
    this.add(dur, (p) => { s.scale.setScalar(scale * (0.5 + p * 1.6)); s.material.opacity = (1 - p) * (1 - p) * k; }, () => { s.removeFromParent(); s.material.dispose(); });
  }

  ring(pos, color, size = 6, dur = 0.6, { vertical = false, faceCamera = false, k = 1.6 } = {}) {
    const m = new THREE.Mesh(this.ringGeo, additive(color, k, { opacity: 1 }));
    m.position.copy(pos);
    if (faceCamera) m.quaternion.copy(this.camera.quaternion);
    else if (!vertical) m.rotation.x = -Math.PI / 2;
    this.scene.add(m);
    this.add(dur, (p) => { m.scale.setScalar(0.2 + size * (1 - (1 - p) ** 2.4)); m.material.opacity = (1 - p) ** 1.5; }, () => { m.removeFromParent(); m.material.dispose(); });
  }

  // ------------------------------------------------------------- spells
  /** returns the contact delay (seconds) so the caller can sync damage feedback */
  spell(key, from, to, charge = 0) {
    const color = COLORS[key];
    if (key === 'red') return this.red(from, to, color, charge);
    if (key === 'blue') return this.blue(to, color);
    if (key === 'slash') return this.slash(to, color);
    if (key === 'guard') { this.guardUp(); return 0; }
    return 0;
  }

  /**
   * Charge-up in Ren's hand while a sign is held (every technique, in its own colour and motion).
   * level 0..1, call every frame (0 hides it). quat: camera orientation so the seal rings face the player.
   *   red    fire gathering in the palm, embers rising
   *   blue   a dark core, blue motes spiralling inward (gravity)
   *   guard  a cyan ward ring widening around the fist
   *   slash  a thin pink edge forming along the fingers, sparks flicking off
   *   domain a violet ritual seal between both hands, growing and turning
   */
  chargeOrb(pos, level, dt, key = 'red', quat = null) {
    if (!this.charge) {
      const core = new THREE.Mesh(this.orbGeo, additive(0xffffff, 3, { opacity: 1 }));
      const halo = glowSprite(0xffffff, 1, 0.9);
      const ring = new THREE.Mesh(this.ringGeo, additive(0xffffff, 2.2, { opacity: 1, side: THREE.DoubleSide }));
      const ring2 = new THREE.Mesh(this.ringGeo, additive(0xffffff, 1.6, { opacity: 1, side: THREE.DoubleSide }));
      this.charge = { core, halo, ring, ring2, spin: 0, key: '' };
      this.scene.add(core, halo, ring, ring2);
    }
    const c = this.charge;
    const { core, halo, ring, ring2 } = c;
    const show = level > 0;
    core.visible = halo.visible = show;
    ring.visible = ring2.visible = show && (key === 'guard' || key === 'domain' || key === 'blue');
    if (!show) { c.key = ''; return; }
    const LOOK = {
      red: { core: 0xffb050, glow: 0xff6a1a, part: 0xff7a2a, hot: 0xffe0a0 },
      blue: { core: 0x0a0a20, glow: 0x3a7aff, part: 0x7ab0ff, hot: 0xd0e4ff },
      guard: { core: 0xa0fff0, glow: 0x30c8d8, part: 0x6fe8ff, hot: 0xe0fffa },
      slash: { core: 0xffd0f0, glow: 0xff70c0, part: 0xffb8ff, hot: 0xffffff },
      domain: { core: 0xe0b0ff, glow: 0x9040ff, part: 0xb070ff, hot: 0xffe8ff },
    }[key] || { core: 0xffffff, glow: 0xffffff, part: 0xffffff, hot: 0xffffff };
    if (c.key !== key) {
      c.key = key;
      core.material.color.setHex(LOOK.core); halo.material.color.setHex(LOOK.glow);
      ring.material.color.setHex(LOOK.glow); ring2.material.color.setHex(LOOK.part);
      core.material.blending = key === 'blue' ? THREE.NormalBlending : THREE.AdditiveBlending;
      core.material.needsUpdate = true;
    }
    const now = performance.now();
    const flick = 1 + Math.sin(now * 0.03) * 0.08;
    c.spin += dt * (1.5 + level * 6) * (key === 'blue' ? -1 : 1);
    const big = key === 'domain' ? 1.5 : 1; // was 2.6: the Seal orb used to flood the screen and ghost the boss
    for (const o of [core, halo, ring, ring2]) o.position.copy(pos);
    if (quat) { ring.quaternion.copy(quat); ring2.quaternion.copy(quat); }
    ring.rotateZ(c.spin); ring2.rotateZ(-c.spin * 1.4);
    // the orb sits in the hand ~0.5 m from the lens: keep the whole thing small and soft, hand-sized, with the enemy in the clear
    const hhN = this.capNear(pos, 1, 1); // half-height of the view at the hand, in world units (capNear with radius 1)
    core.scale.setScalar(Math.min((key === 'slash' ? 0.015 : 0.02 + 0.035 * level) * flick * (key === 'domain' ? 1.2 : 1), hhN * 0.14));
    if (key === 'slash') core.scale.set(0.01, Math.min(0.04 + 0.08 * level, hhN * 0.3), 0.01);
    halo.scale.setScalar(Math.min((0.14 + 0.2 * level) * flick * big * (key === 'slash' ? 0.6 : 1), hhN * 0.6));
    halo.material.opacity = 0.42 + 0.1 * level; // soft glow in the palm, never a screen-wide wash
    const rs = Math.min(key === 'guard' ? 0.05 + 0.1 * level : key === 'domain' ? 0.05 + 0.12 * level : 0.04 + 0.05 * level, hhN * 0.5);
    ring.scale.setScalar(rs); ring2.scale.setScalar(rs * 0.72);
    ring.material.opacity = 0.35 + 0.65 * level; ring2.material.opacity = 0.25 + 0.5 * level;
    const col = level > 0.95 ? LOOK.hot : LOOK.part;
    const n = Math.random() < 0.4 + level ? (key === 'domain' ? 3 : 1) : 0;
    for (let i = 0; i < n; i++) {
      if (key === 'red') this.parts.emit(pos.x + rand(-0.03, 0.03), pos.y, pos.z + rand(-0.03, 0.03), rand(-0.15, 0.15), rand(0.3, 0.9), rand(-0.15, 0.15), 0.35, 0.05 + 0.05 * level, col, 0);
      else if (key === 'slash') this.parts.emit(pos.x + rand(-0.02, 0.02), pos.y + rand(-0.04, 0.1), pos.z, rand(-0.8, 0.8), rand(-0.2, 0.6), rand(-0.3, 0.3), 0.18, 0.03 + 0.03 * level, col, 0);
      else {
        // motes start on a circle and fly inward (blue, domain) or outward (guard)
        const r = (key === 'domain' ? 0.35 : 0.16) * (1.2 - level * 0.4);
        const ang = Math.random() * Math.PI * 2;
        const off = new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, 0);
        if (quat) off.applyQuaternion(quat);
        const sgn = key === 'guard' ? 0.6 : -2.2;
        const start = key === 'guard' ? off.clone().multiplyScalar(0.4) : off;
        this.parts.emit(pos.x + start.x, pos.y + start.y, pos.z + start.z, off.x * sgn, off.y * sgn, off.z * sgn, 0.35, 0.04 + 0.04 * level, col, 0);
      }
    }
  }

  /** Hot sparks thrown from an impact: they arc, fall under gravity and bounce on the ground. */
  sparks(at, color, n = 18) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(2, 6.5);
      this.parts.emit(at.x, at.y, at.z, Math.cos(a) * s, rand(1.5, 6), Math.sin(a) * s * 0.6 + rand(0, 2), rand(0.7, 1.4), rand(0.04, 0.09), i % 4 ? color : 0xffffff, 14);
    }
  }

  /**
   * Graphic impact: knife-thin geometric shards fan out in the screen plane, plus a diamond frame that snaps
   * open and a hard white core. Clean, readable, angular: the hit reads as a shape, not a cloud.
   */
  shards(at, color, n = 7, big = false) {
    if (!this.shardGeo) {
      const g = new THREE.BufferGeometry();
      // long thin diamond pointing +X
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.5, 0.07, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0.5, -0.07, 0], 3));
      g.userData.shared = true;
      this.shardGeo = g;
      this.diamondGeo = new THREE.RingGeometry(0.86, 1, 4, 1); this.diamondGeo.userData.shared = true;
    }
    const sc = this.fit(at, big ? 2.4 : 1.6, big ? 0.5 : 0.34);
    const group = new THREE.Group();
    group.position.copy(at);
    group.quaternion.copy(this.camera.quaternion);
    this.scene.add(group);
    const mats = [];
    const base = Math.random() * Math.PI * 2;
    const items = [];
    for (let i = 0; i < n; i++) {
      const m = additive(i % 3 === 0 ? 0xffffff : color, i % 3 === 0 ? 2.2 : 2.6, { opacity: 1 });
      mats.push(m);
      const s = new THREE.Mesh(this.shardGeo, m);
      const a = base + (i / n) * Math.PI * 2 + rand(-0.25, 0.25);
      s.rotation.z = a;
      group.add(s);
      items.push({ s, a, len: rand(0.7, 1.25) * sc * (big ? 1.4 : 1), off: rand(0.05, 0.2) * sc });
    }
    const dm = additive(color, 2.4, { opacity: 1 }); mats.push(dm);
    const d = new THREE.Mesh(this.diamondGeo, dm); d.rotation.z = Math.PI / 4 + (big ? 0 : rand(-0.2, 0.2)); group.add(d);
    const cm = additive(0xffffff, 2.8, { opacity: 1 }); mats.push(cm);
    const c = new THREE.Mesh(this.diamondGeo, cm); c.rotation.z = Math.PI / 4; group.add(c);
    this.add(big ? 0.42 : 0.3, (p) => {
      const e = 1 - (1 - p) ** 3;
      for (const it of items) {
        const r = it.off + e * it.len * 0.9;
        it.s.position.set(Math.cos(it.a) * r, Math.sin(it.a) * r, 0);
        it.s.scale.set(it.len * (1 - p) * 0.9 + 0.05, (1 - p) * sc * 1.6 + 0.05, 1);
      }
      d.scale.setScalar(sc * (0.25 + e * 0.75));
      dm.opacity = (1 - p) ** 1.5;
      c.scale.setScalar(sc * 0.22 * (1 - p) + 0.01);
      cm.opacity = p < 0.15 ? 1 : (1 - p) ** 2;
      for (const m of mats) if (m !== dm && m !== cm) m.opacity = (1 - p) ** 1.2;
    }, () => { group.removeFromParent(); mats.forEach((m) => m.dispose()); });
  }

  /** The moment a sign fires: a quick flare in the hand, so taps and keys get the same wind-up beat. */
  handFlare(pos, key) {
    const color = { red: 0xff7a2a, blue: 0x5aa8ff, guard: 0x6fe8ff, slash: 0xffb8ff, domain: 0xb06aff }[key];
    if (!color) return;
    // 80 ms, soft and centred on the hand (the old 250 ms bloom whited out the middle of the screen for ~3 frames)
    this.flash(pos, color, key === 'domain' ? 1.6 : 0.8, 0.08, 0.9);
    this.burst(pos, color, key === 'domain' ? 22 : 12, key === 'domain' ? 0.9 : 0.6, 0.35, 0.014, 0);
  }

  red(from, to, color, charge = 0) {
    const big = 1 + charge * 1.1;
    const orb = new THREE.Mesh(this.orbGeo, additive(color, 3.2, { opacity: 1 }));
    const core = new THREE.Mesh(this.orbGeo, additive(0xfff2d0, 3.6, { opacity: 1 })); // white-hot centre
    orb.add(core);
    core.scale.setScalar(0.55);
    // comet streak: a stretched glow pointing back along the flight path
    const streak = new THREE.Mesh(this.orbGeo, additive(0xff8a3a, 2.2, { opacity: 0.75 }));
    const halo = glowSprite(color, 2.4, 0.9);
    this.scene.add(orb, halo, streak);
    const dir = to.clone().sub(from).normalize();
    streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const start = from.clone();
    const end = to.clone();
    const flight = 0.26;
    const delay = 0.12;
    // the fireball shrinks as it nears the target so it never swallows the enemy on arrival
    const fEnd = this.fit(end, 1.8 * big, 0.45);
    this.add(delay + flight + 0.05, (p, dt, it) => {
      const k = clamp((it.t - delay) / flight);
      const e = k * k * (2 - k);
      const sc = lerp(1, fEnd, e);
      orb.visible = halo.visible = streak.visible = it.t >= delay && k < 1;
      orb.position.lerpVectors(start, end, e);
      halo.position.copy(orb.position);
      // born in the hand 0.5 m from the lens: cap every part's apparent size, so the ball grows out of the palm as it flies away
      const nc = this.capNear(orb.position, (1.3 + e * 1.6) * big * sc * 0.5, 0.34);
      orb.scale.setScalar((0.12 + 0.2 * e) * big * sc * nc);
      const os = orb.scale.x, sl = os * (2.5 + 3 * (1 - e)); // long while it is fast, shorter as it arrives
      streak.scale.set(os * 0.7, os * 0.7, sl);
      streak.position.copy(orb.position).addScaledVector(dir, -sl * 0.8);
      halo.scale.setScalar((1.3 + e * 1.6) * big * sc * nc);
      halo.material.opacity = (0.9 - e * 0.35) * (0.45 + 0.55 * nc);
      // fire trail: embers rise as the ball flies
      if (orb.visible) for (let i = 0; i < 3 + charge * 4; i++) this.parts.emit(orb.position.x + rand(-0.05, 0.05) * big * nc, orb.position.y + rand(-0.05, 0.05) * big * nc, orb.position.z, rand(-0.5, 0.5) * nc, rand(0.2, 1.2) * nc, rand(-0.5, 0.5), 0.45, 0.13 * big * nc, i % 2 ? color : 0xffc060, 0);
      if (!it.hit && k >= 1) {
        it.hit = true;
        const f = this.fit(end, 4.5 * big, 0.75);
        // crisp, graphic contact: shards and a ring read as a shape, a few embers add heat
        const at = this.surface(end);
        this.shards(at, 0xff8a3a, charge > 0.5 ? 9 : 6, charge > 0.5);
        this.burst(at, 0xff7a3a, 12 + charge * 16, 5 * big * f, 0.5, 0.12);
        this.burst(at, 0xffe0a0, 6, 2.5 * f, 0.3, 0.09, 0);
        this.flash(at, 0xff5a2a, 2.6 * f, 0.22);
        this.ring(at, 0xff6a3a, 2.6 * big * f, 0.38, { faceCamera: true, k: 0.9 });
      }
    }, () => { orb.removeFromParent(); halo.removeFromParent(); streak.removeFromParent(); [orb, core, streak].forEach((m) => m.material.dispose()); halo.material.dispose(); });
    return delay + flight;
  }

  /** World size that keeps an effect at `to` within `frac` of the screen's half-height (close enemies get smaller FX). */
  /** a point just in front of the target's surface (toward the camera): contact effects read as a hit on him, not a fog over him */
  surface(to, d = 1.1) {
    const v = this.camera.position.clone().sub(to);
    const len = v.length();
    return len > d * 2 ? to.clone().addScaledVector(v, d / len) : to.clone();
  }

  fit(to, worldRadius, frac = 0.6) {
    const d = to.distanceTo(this.camera.position);
    const hh = d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return Math.min(1, (hh * frac) / worldRadius);
  }

  blue(to, color) {
    // Singularity: a dark gravity well that drags light inward. It must never hide the enemy:
    // a black core, thin violet rings, and everything scaled to the camera distance.
    const f = this.fit(to, 3.1, 0.62);
    const grp = new THREE.Group();
    grp.position.copy(to);
    grp.quaternion.copy(this.camera.quaternion);
    grp.scale.setScalar(f);
    this.scene.add(grp);
    const rings = [0, 1, 2].map((i) => {
      const r = new THREE.Mesh(this.torusGeo, additive(i === 1 ? 0xc6a8ff : color, 1.5, { opacity: 0.7 }));
      r.rotation.set(i * 1.05, i * 0.7, 0);
      grp.add(r);
      return r;
    });
    // a soft dark lens (not a solid disc): darkest at the centre, fading to nothing at the rim
    const hole = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture([[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']], 'lens'), color: 0x000000, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.NormalBlending }));
    grp.add(hole);
    const halo = glowSprite(0x7a5cff, 1, 0.35);
    grp.add(halo);
    this.add(1.0, (p, dt, it) => {
      const pull = smooth(0, 0.55, p);
      const out = 1 - smooth(0.72, 1, p);
      rings.forEach((r, i) => {
        r.scale.setScalar(lerp(3.1 - i * 0.35, 0.3, pull));
        r.rotation.z += dt * (6 + i * 3);
        r.rotation.x += dt * 2;
        r.material.opacity = 0.7 * out;
      });
      const hs = 0.15 + Math.sin(Math.min(1, p * 1.6) * Math.PI) * 0.85;
      hole.scale.setScalar(hs * 1.1);
      hole.material.opacity = 0.55 * out;
      halo.scale.setScalar(0.6 + hs * 1.6);
      halo.material.opacity = 0.35 * out;
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = ((1 - pull) * 3.2 + 0.4) * f;
        this.parts.emit(to.x + Math.cos(a) * r, to.y + Math.sin(a) * r, to.z, -Math.cos(a) * 4 * f, -Math.sin(a) * 4 * f, 0, 0.3, 0.11, i ? color : 0xe8dcff, 0);
      }
      if (!it.hit && p > 0.6) {
        it.hit = true;
        const at = this.surface(to);
        this.shards(at, 0xa898ff, 7, false);
        this.burst(at, 0x9fb8ff, 16, 5 * f, 0.6, 0.1, 1);
        this.flash(at, 0x6a7cff, 2.4 * f, 0.3);
        this.ring(at, 0x9a86ff, 2.8 * f, 0.45, { faceCamera: true, k: 0.8 });
      }
    }, () => { grp.removeFromParent(); rings.forEach((r) => r.material.dispose()); hole.material.dispose(); halo.material.dispose(); });
    return 0.34;
  }

  slash(to, color) {
    const m = new THREE.Mesh(this.crescentGeo, additive(color, 2.2, { opacity: 1 }));
    m.position.copy(to);
    m.quaternion.copy(this.camera.quaternion);
    m.rotateZ(-0.5);
    this.scene.add(m);
    const m2 = m.clone();
    m2.material = additive(0xffffff, 1.3, { opacity: 1 });
    m2.scale.setScalar(0.9);
    this.scene.add(m2);
    const f = this.fit(to, 5.1, 0.6); // the crescent frames the target instead of covering half the screen
    // the cut itself: a hair-thin white line that snaps across the target, then thins away
    const cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(0xffffff, 3.2, { opacity: 1 }));
    cut.position.copy(to);
    cut.quaternion.copy(this.camera.quaternion);
    cut.rotateZ(0.42);
    this.scene.add(cut);
    const glowCut = cut.clone();
    glowCut.material = additive(color, 2, { opacity: 0.6 });
    this.scene.add(glowCut);
    this.add(0.4, (p) => {
      const snap = clamp(p / 0.12);
      const len = 7.5 * f * (1 - (1 - snap) ** 4);
      cut.scale.set(len, 0.035 * f * (1 - p) + 0.004, 1);
      glowCut.scale.set(len * 1.04, 0.16 * f * (1 - p), 1);
      cut.material.opacity = (1 - p) ** 1.5;
      glowCut.material.opacity = 0.6 * (1 - p) ** 2;
    }, () => { cut.removeFromParent(); glowCut.removeFromParent(); cut.geometry.dispose(); cut.material.dispose(); glowCut.material.dispose(); });
    this.add(0.42, (p, dt, it) => {
      const e = 1 - (1 - clamp(p * 2.4)) ** 3;
      m.scale.setScalar((1.3 + e * 2.5) * f);
      m2.scale.setScalar((1.15 + e * 2.7) * f);
      m.material.opacity = m2.material.opacity = 0.8 * (1 - p) ** 2.4;
      if (!it.hit && p > 0.1) {
        it.hit = true;
        for (let i = 0; i < 16; i++) {
          const a = 0.42 + (i % 2 ? 0 : Math.PI) + rand(-0.25, 0.25); // sparks fly along the cut, both ways
          const s = rand(6, 13);
          this.parts.emit(to.x, to.y, to.z, Math.cos(a) * s, Math.sin(a) * s * 0.7, rand(-1, 1), rand(0.25, 0.5), 0.1, i % 3 ? color : 0xffffff, 0);
        }
        this.flash(this.surface(to), 0xffc8ff, 2.6 * f, 0.2);
      }
    }, () => { m.removeFromParent(); m2.removeFromParent(); m.material.dispose(); m2.material.dispose(); });
    return 0.1;
  }

  /** Raise the shield for exactly as long as the engine says it protects (assist mode holds it longer). */
  guardUp(duration = 1.45) {
    this.guardT = 0;
    this.guardDur = Math.max(0.5, duration);
    this.guard.visible = true;
  }

  guardHit(perfect) {
    // low in the frame, below the enemy's body, so a block never covers who you are fighting
    const p = this.v1.set(0, -0.42, -1.4).applyMatrix4(this.camera.matrixWorld);
    this.flash(p.clone(), perfect ? 0xfff2a0 : 0x7fe6ff, perfect ? 3.2 : 2.2, perfect ? 0.45 : 0.3);
    this.burst(p, perfect ? 0xffe27a : 0x7fe6ff, perfect ? 40 : 18, perfect ? 5 : 3, 0.5, 0.12, 0);
    this.ring(p, perfect ? 0xffe27a : 0x7fe6ff, perfect ? 4 : 2.4, 0.5, { faceCamera: true });
    this.guardMat.uniforms.uA.value = perfect ? 3 : 1.8;
    // a block always shows the dome taking the hit, even in the last instant of the guard
    if (!this.guard.visible || this.guardDur - this.guardT < 0.35) { this.guard.visible = true; this.guardDur = this.guardT + 0.35; }
    this.guardHitT = 0;
  }

  // ------------------------------------------------------------- big moments
  domainOpen(dir, duration = 7.4) {
    this.domain = { on: true, t: 0, dir: dir.clone().normalize(), dur: duration, collapse: 0 };
    this.domainShell.visible = true;
    this.domainMat.uniforms.uDir.value.copy(this.domain.dir);
  }
  domainClose() { if (this.domain.on) this.domain.collapse = 1e-3; }

  crossedSeal(pos) {
    const grp = new THREE.Group();
    grp.position.copy(pos);
    grp.quaternion.copy(this.camera.quaternion);
    this.scene.add(grp);
    const beams = [0.62, -0.62].map((r) => {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.22), additive(0xffffff, 3, { opacity: 0 }));
      b.rotation.z = r;
      grp.add(b);
      return b;
    });
    this.add(1.65, (p) => {
      const k = smooth(0, 0.18, p);
      beams.forEach((b) => { b.scale.set(k, 1 + Math.sin(p * 40) * 0.2, 1); b.material.opacity = k * (1 - smooth(0.85, 1, p)); });
    }, () => { grp.removeFromParent(); beams.forEach((b) => b.material.dispose()); });
  }

  shatter(pos) {
    this.burst(pos, 0xffffff, 260, 22, 1.5, 0.28, 2);
    this.burst(pos, 0xc27aff, 220, 16, 1.6, 0.3, 1);
    this.flash(pos, 0xffffff, 26, 0.9, 1);
    this.ring(pos, 0xd7a8ff, 26, 1.1, { faceCamera: true });
    this.ring(pos, 0xffffff, 40, 1.4, { faceCamera: true });
  }

  landing(pos) {
    this.ring(pos, 0xff8d59, 16, 0.9);
    this.ring(pos, 0xffd0a0, 9, 0.6);
    this.burst(pos.clone().setY(pos.y + 0.2), 0xff9a60, 120, 10, 1.1, 0.25, 6);
    this.flash(pos.clone().setY(pos.y + 0.6), 0xff8d59, 12, 0.6);
  }

  bellWave(pos) {
    this.ring(pos, 0xffd9a0, 40, 2.2, { faceCamera: true });
    this.ring(pos, 0xffffff, 26, 1.6, { faceCamera: true });
    this.flash(pos, 0xffd9a0, 14, 1.2);
  }

  // ------------------------------------------------------------- per frame
  update(dt) {
    this.time += dt;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const p = clamp(it.t / it.dur);
      it.update(p, dt, it);
      if (it.t >= it.dur) { it.end?.(); this.items.splice(i, 1); }
    }
    this.parts.update(dt);

    // guard dome
    if (this.guard.visible) {
      this.guardT += dt;
      // full strength for the whole time it actually protects; it only fades in the last 0.16s (it used to fade
      // from 78%, so blocks near the end looked as if they went through a shield that was already going)
      const left = this.guardDur - this.guardT;
      const target = this.guardT < 0.09 ? this.guardT / 0.09 : left < 0.16 ? Math.max(0, left / 0.16) : 1;
      const u = this.guardMat.uniforms;
      u.uA.value += (target * 0.95 - u.uA.value) * Math.min(1, dt * 24);
      u.uT.value = this.time;
      // it snaps up from below with a small overshoot, and flinches when something hits it
      const r = Math.min(1, this.guardT / 0.16);
      const rise = 1 + 2.2 * Math.pow(r - 1, 3) + 1.2 * Math.pow(r - 1, 2); // ease-out-back
      this.guardHitT = (this.guardHitT ?? 9) + dt;
      const flinch = this.guardHitT < 0.25 ? Math.sin((this.guardHitT / 0.25) * Math.PI) * 0.06 : 0;
      const sc = (0.7 + 0.3 * rise) * (1 - flinch);
      // on a narrow (portrait) screen the dome is narrowed to the view, so its glowing rim stays on screen
      const halfW = Math.abs(this.guard.position.z) * Math.tan((this.camera.fov * Math.PI) / 360) * (this.camera.aspect || 1);
      const wide = Math.min(1.05, halfW * 1.08);
      this.guard.scale.set(wide * sc, 0.85 * sc, 0.85 * sc);
      this.guard.position.y = -0.18 - 0.3 * (1 - Math.min(1, rise));
      if (left <= 0) { this.guard.visible = false; this.guard.scale.set(1.05, 0.85, 0.85); this.guard.position.y = -0.18; }
    }

    // domain shell
    const d = this.domain;
    if (d.on) {
      d.t += dt;
      const u = this.domainMat.uniforms;
      u.uT.value = this.time;
      if (d.collapse) {
        d.collapse += dt * 1.8;
        u.uA.value = Math.max(0, 1 - d.collapse);
        if (d.collapse >= 1) { d.on = false; this.domainShell.visible = false; }
      } else {
        u.uProg.value = smooth(0, 1, d.t / 0.9);
        u.uA.value = Math.min(1, d.t * 3);
      }
      this.domainShell.position.copy(this.camera.position);
    }
  }
}
