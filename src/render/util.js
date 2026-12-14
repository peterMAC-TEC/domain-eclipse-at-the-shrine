import * as THREE from 'three';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur, target, rate, dt) => lerp(cur, target, 1 - Math.exp(-rate * dt));
export const rand = (a, b) => a + Math.random() * (b - a);

/** deterministic rng so the world looks identical each run */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const texCache = new Map();
export function glowTexture(stops = [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']], key = 'glow') {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => grad.addColorStop(o, col));
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

export function slabTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = rng(7);
  g.fillStyle = '#2a2227';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const off = (y % 2) * 32;
      const shade = 34 + Math.floor(r() * 22);
      g.fillStyle = `rgb(${shade + 6},${shade},${shade + 8})`;
      g.fillRect(x * 64 + off + 2, y * 64 + 2, 60, 60);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(0,0,0,${r() * 0.18})`;
        g.fillRect(x * 64 + off + r() * 60, y * 64 + r() * 60, 1 + r() * 3, 1 + r() * 3);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const r = rng(11);
  for (let i = 0; i < 8; i++) {
    const v = 38 + Math.floor(r() * 18);
    g.fillStyle = `rgb(${v + 14},${v + 4},${v})`;
    g.fillRect(0, i * 8, 256, 8);
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(0, i * 8, 256, 1);
    for (let k = 0; k < 18; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.2})`; g.fillRect(r() * 256, i * 8 + r() * 8, 20 + r() * 60, 1); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function paperTexture(tint = '#ffb55a') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 80);
  grad.addColorStop(0, '#fff3c8');
  grad.addColorStop(1, tint);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(80,20,0,.35)';
  g.lineWidth = 2;
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(0, i * 21); g.lineTo(128, i * 21); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.06, ...o });
export const glow = (color, k = 2.4, o = {}) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, ...o });
export const additive = (color, k = 1.8, o = {}) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...o,
  });

export function glowSprite(color, scale = 1, opacity = 1) {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(), color: new THREE.Color(color), transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, opacity, toneMapped: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  return s;
}

export function disposeTree(obj) {
  obj.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material && !o.material.userData?.shared) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    }
  });
}

/** Ink outline (inverted hull) so characters read like anime cels. Skips glows/transparent parts. */
const outlineMats = new Map();
export function addOutline(root, thickness = 0.022, color = 0x07060c) {
  const key = thickness + ':' + color;
  let mat = outlineMats.get(key);
  if (!mat) {
    mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: thickness }, uC: { value: new THREE.Color(color) } },
      // screen-constant ink line: pushed out in view space by an amount that grows with depth, so far bosses keep a crisp edge
      vertexShader: 'uniform float uT; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vec3 n = normalize(normalMatrix * normal); mv.xyz += n * uT * clamp(-mv.z * 0.14, 0.9, 4.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor = vec4(uC,1.); }',
      side: THREE.BackSide, fog: false,
    });
    outlineMats.set(key, mat);
  }
  const targets = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noOutline) return;
    const m = o.material;
    if (!m || Array.isArray(m) || m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial || m.side === THREE.DoubleSide) return;
    if (o.geometry?.parameters?.openEnded || o.geometry?.type === 'LatheGeometry') return; // hulls on open/double-sided shells glitch
    if (o.geometry?.type === 'PlaneGeometry' || o.geometry?.type === 'CircleGeometry' || o.geometry?.type === 'RingGeometry') return;
    targets.push(o);
  });
  for (const o of targets) {
    const hull = new THREE.Mesh(o.geometry, mat);
    hull.userData.noOutline = true;
    hull.userData.isOutline = true;
    hull.renderOrder = -1;
    o.add(hull);
  }
}


/** Fresnel rim light so characters read against the dark scene. Patches standard materials in place. */
export function rimify(root, color = 0xff6a4a, strength = 0.85) {
  const uniforms = { uRimColor: { value: new THREE.Color(color) }, uRimK: { value: strength } };
  const done = new Set();
  root.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m || Array.isArray(m) || !m.isMeshStandardMaterial || done.has(m)) return;
    done.add(m);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRimColor = uniforms.uRimColor;
      sh.uniforms.uRimK = uniforms.uRimK;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor; uniform float uRimK;')
        // crisp cut rim (hard edge, not a soft haze): reads as a graphic highlight line along the silhouette
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float ndv = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); float rimF = smoothstep(0.62, 0.70, ndv) * 0.85 + pow(ndv, 3.0) * 0.25; totalEmissiveRadiance *= 0.28 + 1.1 * pow(ndv, 1.3); totalEmissiveRadiance += uRimColor * rimF * uRimK; }')
        // cel shading: collapse smooth diffuse falloff into three flat tone bands (shadow / mid / lit), keeping each light's hue
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    vec3 dd = reflectedLight.directDiffuse;
    float alb = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 1e-3);
    float k = dot(dd, vec3(0.299, 0.587, 0.114)) / alb;
    float q = 0.22 * k / max(k, 1e-3) * step(1e-4, k);
    q = mix(q, 0.62, smoothstep(0.10, 0.14, k));
    q = mix(q, 1.05, smoothstep(0.42, 0.47, k));
    q = mix(q, k, step(1.6, k) * 0.5);
    reflectedLight.directDiffuse = dd / max(k, 1e-3) * q;
    reflectedLight.directSpecular *= 0.35;
  }`);
    };
    m.customProgramCacheKey = () => 'rim-cel2';
    m.needsUpdate = true;
  });
  return uniforms;
}
