import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { std, glow, glowSprite, paperTexture, rng, lerp, smooth, clamp } from './util.js';

// ROUND 4 rim light: one shared fresnel edge-glow injected into every standard material that has no shader hook of its own
// (the procedural Beast / Warden / Sorai, villagers, props). The colour follows the chapter's key light, so the bosses
// separate from the fog with the same cold-moon / red-eclipse edge the painted interlude art carries.
const RIM = { uCol: { value: new THREE.Color(0.35, 0.42, 0.75) }, uAmt: { value: 0.34 } };
THREE.MeshStandardMaterial.prototype.onBeforeCompile = function rimHook(sh) {
  sh.uniforms.uRimCol = RIM.uCol; sh.uniforms.uRimAmt = RIM.uAmt;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimCol; uniform float uRimAmt;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rk = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 2.6); totalEmissiveRadiance += uRimCol * rk * uRimAmt; }');
};
// util's rng is a plain LCG: consecutive x/y/z/seed draws lie on a few planes, which showed up as long diagonal sheets of particles.
// Particle fields use this mulberry32 instead (the rest of the world keeps the old stream so layouts do not shift).
const prng = (seed = 1) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** Height of the pilgrim road. The camera and actors stand on this. */
export const terrainY = (z) => {
  if (z > -80) return 0;
  if (z > -122) return 5 * smooth(0, 1, (-80 - z) / 42);
  if (z > -132) return 5;
  if (z > -172) return 5 + 13 * ((-132 - z) / 40);
  return 18;
};

// ---------------------------------------------------------------------------------------------------------------
// Terrain field: the road is flat and exact; everything off the road rolls into forested hills, then mountain ranges.
// (cheap hash value-noise: groundY is also the floor that sparks bounce on)
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
};
const fbmJS = (x, z, o = 3) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f + i * 11.3, z * f - i * 7.1); a *= 0.5; f *= 2.03; } return s; };
export const groundY = (x, z) => {
  const ax = Math.abs(x);
  let y = terrainY(z) - 0.35 * smooth(3.2, 9, ax);
  if (ax > 10) {
    const rolling = (fbmJS(x * 0.021, z * 0.021) - 0.35) * 16 * smooth(12, 60, ax); // forested hills
    const range = smooth(70, 230, ax) * (28 + 46 * fbmJS(x * 0.012 + 5, z * 0.012, 4)); // side mountain ranges
    y += rolling + range + 0.28 * (fbmJS(x * 0.5, z * 0.5, 2) - 0.4) * smooth(10, 20, ax);
  }
  if (z < -236) y += smooth(236, 330, -z) * (14 + 62 * smooth(18, 150, ax)) * (0.65 + 0.7 * fbmJS(x * 0.014, z * 0.014 + 9, 4)); // far range, a notch in the middle for the eclipse
  return y;
};

// grow: how far the eclipse has progressed (the black moon swells and its corona flares act by act); shaft / rain / ember scale the
// weather layers per act: warm and quiet in the village, cold wet forest, then a hot crimson sky and rising ash on the summit.
const MOODS = {
  1: { fog: 0x261a28, density: 0.0094, amb: 0x2e3558, hemiSky: 0x4b5a8c, hemiGround: 0x2a1519, key: 0xc2433c, fill: 0x7f93d8, horizon: [0.3, 0.07, 0.11], zenith: [0.018, 0.02, 0.06], grow: 0.0, shaft: 0.8, rain: 0.7, ember: 0.9, wisp: [1.0, 0.62, 0.28], wispAmt: 0.5 },
  2: { fog: 0x0f2230, density: 0.0108, amb: 0x243a52, hemiSky: 0x3c5a86, hemiGround: 0x1a1a1c, key: 0xbf3a46, fill: 0x6f9ad0, horizon: [0.25, 0.07, 0.13], zenith: [0.012, 0.022, 0.07], grow: 0.5, shaft: 1.0, rain: 1.0, ember: 0.7, wisp: [0.3, 0.95, 0.85], wispAmt: 1.0 },
  3: { fog: 0x1a0f1f, density: 0.0084, amb: 0x34285a, hemiSky: 0x56449a, hemiGround: 0x2a1018, key: 0xe03a4a, fill: 0x9482e6, horizon: [0.36, 0.06, 0.13], zenith: [0.02, 0.012, 0.08], grow: 1.0, shaft: 0.9, rain: 0.55, ember: 1.3, wisp: [0.75, 0.45, 1.0], wispAmt: 0.8 },
};


// Per-chapter colour grade + atmosphere (ROUND 2 look pass). Layered over the three act MOODS so every chapter has its own palette:
// tint/shade/hi split-tone the grade, rays drives screen-space god rays, expo lifts the scene lights, fogMul thickens or clears the volume.
const GRADE_BASE = { sat: 0.94, tint: [1, 1, 1], shade: [0.86, 0.97, 1.14], hi: [1.06, 0.97, 0.93], lift: 0, contrast: 1, rays: 0.28, rayCol: [1, 0.7, 0.5], bloom: 0, thr: 1.0, vig: 0, expo: 1, fogMul: 1, shaft: 1, domTint: [0.78, 0.55, 1.3], domCol: [0.03, 0, 0.06], fogCol: null };
const GRADE_KEYS = ['tint', 'shade', 'hi', 'rayCol', 'domTint', 'domCol'];
const GRADES = {
  forestGate: { sat: 0.92, tint: [0.96, 1.03, 1.0], shade: [0.72, 1.05, 1.12], lift: 0.004, contrast: 1.05, rays: 0.5, rayCol: [0.55, 0.9, 0.85], bloom: 0.1, thr: 0.9, expo: 1.1, fogMul: 1.3, shaft: 1.6 },
  forestRun: { sat: 0.9, tint: [0.94, 1.05, 1.0], shade: [0.68, 1.06, 1.14], hi: [1.0, 1.0, 0.9], lift: 0.005, contrast: 1.07, rays: 0.62, rayCol: [0.55, 0.92, 0.85], bloom: 0.14, thr: 0.85, expo: 1.12, fogMul: 1.4, shaft: 1.9 },
  rival: { sat: 0.96, tint: [1.08, 0.96, 0.93], shade: [0.9, 0.9, 1.1], contrast: 1.08, rays: 0.45, rayCol: [1, 0.5, 0.35], bloom: 0.12, thr: 0.9, expo: 1.12, fogMul: 1.1, shaft: 1.3 },
  boon0: { tint: [1.05, 1.0, 0.94], rays: 0.4, rayCol: [1, 0.7, 0.45], expo: 1.12 },
  // the Beast used to read as mud: lifted scene lights, a warm haze instead of near-black teal fog, clearer air so the far torii shows
  beast: { sat: 0.98, tint: [1.1, 0.99, 0.9], shade: [0.85, 0.95, 1.2], hi: [1.16, 0.95, 0.84], lift: 0.013, contrast: 1.1, rays: 0.7, rayCol: [1, 0.55, 0.3], bloom: 0.16, thr: 0.8, expo: 1.5, fogMul: 0.78, shaft: 1.4, fogCol: 0x40262e },
  boon1: { tint: [1.04, 1.0, 0.94], rays: 0.45, rayCol: [1, 0.72, 0.45], expo: 1.2, lift: 0.006 },
  stairGate: { sat: 0.98, tint: [1.07, 1.0, 0.9], shade: [0.8, 0.95, 1.15], hi: [1.15, 1.0, 0.85], lift: 0.01, contrast: 1.08, rays: 0.85, rayCol: [1, 0.76, 0.46], bloom: 0.15, thr: 0.85, expo: 1.35, fogMul: 0.9, shaft: 1.5, fogCol: 0x3c2a32 },
  approach: { sat: 0.98, tint: [1.07, 1.0, 0.9], shade: [0.78, 0.95, 1.18], hi: [1.15, 1.0, 0.85], lift: 0.011, contrast: 1.09, rays: 0.9, rayCol: [1, 0.74, 0.44], bloom: 0.16, thr: 0.82, expo: 1.4, fogMul: 0.88, shaft: 1.5, fogCol: 0x3c2a32 },
  reveal: { sat: 1.0, tint: [1.05, 0.98, 0.94], hi: [1.2, 1.0, 0.85], lift: 0.008, contrast: 1.1, rays: 1.0, rayCol: [1, 0.75, 0.5], bloom: 0.18, thr: 0.8, expo: 1.3, fogMul: 0.85, shaft: 1.2 },
  warden: { sat: 0.92, tint: [0.92, 1.07, 0.98], shade: [0.68, 1.1, 1.0], hi: [1.05, 1.1, 0.88], lift: 0.009, contrast: 1.09, rays: 0.5, rayCol: [0.6, 1, 0.75], bloom: 0.13, thr: 0.85, expo: 1.3, fogMul: 0.9, shaft: 1.2, fogCol: 0x1d3a36 },
  boon2: { tint: [1.0, 1.02, 0.96], rays: 0.5, rayCol: [0.8, 1, 0.8], expo: 1.2 },
  stairs: { ovr: { amb: 0x3a4478, hemiSky: 0x6a78b8, hemiGround: 0x3a2030 }, sat: 0.97, tint: [0.96, 1.0, 1.08], shade: [0.7, 0.9, 1.3], hi: [1.15, 0.9, 0.86], lift: 0.02, contrast: 1.1, rays: 1.0, rayCol: [1, 0.6, 0.55], bloom: 0.16, thr: 0.82, expo: 1.4, fogMul: 0.85, shaft: 1.6, fogCol: 0x2a2640 },
  summitWalk: { sat: 0.95, tint: [1.04, 1.0, 0.94], hi: [1.2, 1.05, 0.88], lift: 0.01, rays: 0.9, rayCol: [1, 0.82, 0.55], bloom: 0.16, expo: 1.3, fogMul: 0.8 },
  meditate: { sat: 0.85, tint: [1.0, 1.0, 1.0], shade: [0.8, 1.0, 1.1], hi: [1.25, 1.1, 0.88], lift: 0.01, contrast: 1.06, rays: 0.8, rayCol: [1, 0.86, 0.6], bloom: 0.2, thr: 0.8, expo: 1.25, fogMul: 0.8 },
  // the finale is NOT the neon-purple of the Warden's summit: a bleached gold-white eclipse over charcoal-teal ash and bone-pale shrine stone
  final: { ovr: { amb: 0x4a4c58, hemiSky: 0x9aa2b4, hemiGround: 0x3a2e22, key: 0xffd8a0, fill: 0xc4d2e4, horizon: [0.56, 0.36, 0.17], zenith: [0.008, 0.03, 0.05] }, sat: 0.74, tint: [1.04, 1.02, 0.93], shade: [0.66, 0.98, 1.1], hi: [1.28, 1.12, 0.84], lift: 0.008, contrast: 1.13, rays: 1.15, rayCol: [1, 0.88, 0.6], bloom: 0.22, thr: 0.75, expo: 1.2, fogMul: 0.95, shaft: 0.6, fogCol: 0x2c2b32, domTint: [1.02, 0.93, 0.8], domCol: [0.05, 0.045, 0.04] },
  epilogue: { sat: 1.0, rays: 0.5, rayCol: [1, 0.85, 0.65], bloom: 0.1, lift: 0.006 },
};
const makeGrade = (id) => {
  const g = { ...GRADE_BASE, ...(GRADES[id] || {}) };
  GRADE_KEYS.forEach((k) => { g[k] = new THREE.Color(...g[k]); });
  g.fogColT = g.fogCol != null ? new THREE.Color(g.fogCol) : null;
  return g;
};

// ---------------------------------------------------------------------------------------------------------------
// Height-aware fog: the mist sits in the valley and thins as the pilgrim climbs above it. Patched into three's fog
// chunks so every material (terrain, trees, characters) shares the same atmosphere. Uses only mvPosition/viewMatrix.
function patchFog() {
  if (THREE.ShaderChunk.__domainFog) return;
  THREE.ShaderChunk.__domainFog = true;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth;\nvarying float vFogY;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogY = (transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition).y;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying float vFogY;\n #ifdef FOG_EXP2\n  uniform float fogDensity;\n #else\n  uniform float fogNear; uniform float fogFar;\n #endif\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 #ifdef FOG_EXP2
  float fogHK = mix(1.55, 0.42, smoothstep(-1.0, 22.0, vFogY));
  float fogD = fogDensity * fogHK * vFogDepth;
  float fogFactor = 1.0 - exp(-fogD * fogD);
 #else
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
 #endif
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;
}
patchFog();

// ---------------------------------------------------------------------------------------------------------------
// Sky: deep dusk gradient, a black moon ringed by a thin white-crimson corona, storm bands, painted matte kept dim.
const SKY_VERT = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
uniform float uTime, uEclipse, uDomain, uDawn, uPulse, uGrow;
uniform vec3 uHorizon, uZenith;
  uniform sampler2D uNightPlate, uDawnPlate; uniform float uPlateReady, uDawnPlateReady;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float cloud(vec2 p){return noise2(p)*.52+noise2(p*2.02)*.25+noise2(p*4.11)*.14+noise2(p*8.03)*.09;}
vec3 desat(vec3 c, float k){ float l = dot(c, vec3(.3,.59,.11)); return mix(vec3(l), c, k); }
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.1, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.8, h), 0.62));
  // a thin low haze band where the valley mist meets the sky
  col += vec3(.2,.07,.1) * exp(-abs(d.y-.02)*14.) * .55 * (1.-uDawn);
  vec3 dawnH = vec3(.95,.58,.46), dawnZ = vec3(.2,.27,.5);
  col = mix(col, mix(dawnH, dawnZ, smoothstep(0.,.75,h)), uDawn*0.9);
  vec2 sp = vec2(atan(d.z,d.x)*46., d.y*70.);
  vec2 ip = floor(sp);
  vec2 sf = fract(sp) - .5 - (vec2(hash(ip+7.), hash(ip+9.)) - .5) * .5;
  float st = step(0.986, hash(ip)) * (1. - smoothstep(.03, .17, length(sf)));
  float tw = .55+.45*sin(uTime*2.+hash(ip+3.)*30.);
  col += vec3(.75,.8,1.) * st * tw * smoothstep(.06,.5,h) * (1.-uDawn) * .7;
  vec3 E = normalize(vec3(0.0,0.46,-1.0));
  float ang = acos(clamp(dot(d,E),-1.,1.));
  float R = 0.185 + uGrow * 0.022 + uPulse * 0.006;
  float corona = exp(-max(ang-R,0.)*9.5);
  vec2 cp=vec2(atan(d.x,-d.z)*6.5, d.y*5.4) + vec2(uTime*.014, -.1);
  float clouds=cloud(cp+vec2(cloud(cp*.52)*2.2,0.));
  float bands=smoothstep(.4,.74,clouds)*smoothstep(-.04,.24,d.y);
  vec3 storm=mix(vec3(.026,.012,.05),vec3(.4,.07,.07),corona*.7);
  col=mix(col,storm,bands*(1.-uDawn)*.82);
  // high thin cirrus, cold lit
  float cir = smoothstep(.52,.8, cloud(vec2(atan(d.x,-d.z)*3.2, d.y*14.) + uTime*.01)) * smoothstep(.2,.7,h);
  col += vec3(.1,.1,.2) * cir * (1.-uDawn) * .5;
  float rimT=atan(d.y-E.y,d.x);float irregular=.0025*sin(rimT*38.)+.0015*sin(rimT*73.+uTime*.65);
  float ring = exp(-abs(ang-R*1.03-irregular)*140.);
  float body = 1. - smoothstep(R-0.006, R, ang);
  vec3 coronaCol = mix(vec3(.9,.2,.16), vec3(1.0,.8,.7), ring);
  float flick = 1. + .1*sin(uTime*1.7) + .05*sin(uTime*5.3) + uPulse*.9 + uGrow*.18;
  float rayA = atan(d.y-E.y, d.x);
  float rays = pow(abs(sin(rayA*9. + uTime*.03 + sin(rayA*23.)*.6)), 14.) * exp(-max(ang-R,0.)*4.2) * smoothstep(R, R+.02, ang);
  col += vec3(.75,.22,.2) * rays * (.55 + uGrow*.35 + uPulse*.5) * uEclipse * (1.-uDawn);
  // slow breathing crepuscular fan sweeping out of the corona
  float fan = pow(abs(sin(rayA*5. - uTime*.05)), 6.) * exp(-max(ang-R,0.)*2.4) * smoothstep(R, R+.05, ang);
  col += vec3(.5,.12,.1) * fan * (.18 + uGrow*.2 + uPulse*.25) * uEclipse * (1.-uDawn);
  // slow clouds catch the red rim from below the corona
  col += vec3(.5,.07,.06) * bands * corona * 1.1 * uEclipse * (1.-uDawn);
  col += coronaCol * (corona*0.42 + ring*2.1) * uEclipse * flick;
  col = mix(col, vec3(0.0), body*uEclipse);
  col += vec3(1.0,.8,.55) * exp(-ang*4.5) * (1.-uEclipse) * uDawn * 1.1;
  // painted matte: dimmed and desaturated so it reads as depth, not as a saturated wall
  vec2 plateUV=vec2(.5+atan(d.x,-d.z)/2.4,.34+asin(clamp(d.y,-1.,1.))/1.3);
  float plateMask=(1.-smoothstep(.37,.5,abs(plateUV.x-.5)))*smoothstep(0.,.075,plateUV.y)*(1.-smoothstep(.92,1.,plateUV.y));
  vec3 night=desat(texture2D(uNightPlate,clamp(plateUV,0.,1.)).rgb,.55)*vec3(.62,.55,.72);
  vec3 sun=desat(texture2D(uDawnPlate,clamp(plateUV,0.,1.)).rgb,.75)*.9;
  col=mix(col,max(night,col*.6),plateMask*uPlateReady*uEclipse*(1.-uDawn)*.7);
  col=mix(col,sun,plateMask*uDawnPlateReady*uDawn*.8);
  float swirl = .5+.5*sin(atan(d.z,d.x)*14. + d.y*22. - uTime*2.4);
  vec3 dv = vec3(.025,.0,.06) + vec3(.55,.14,.95)*pow(swirl,7.)*smoothstep(-0.2,.7,d.y)*.55 + vec3(.9,.6,1.)*exp(-ang*3.5)*.35;
  col = mix(col, dv, uDomain);
  gl_FragColor = vec4(col, 1.);
}`;

// ---------------------------------------------------------------------------------------------------------------
// Procedural PBR-ish surfaces. A baked smooth-noise texture (4 channels) drives albedo, bump, wetness and moss; wet
// areas reflect the eclipsed sky analytically (no env map needed). One patch, several "kinds".
let NOISE_TEX = null;
function noiseTexture() {
  if (NOISE_TEX) return NOISE_TEX;
  const S = 256, L = 32, cell = S / L;
  const data = new Uint8Array(S * S * 4);
  for (let ch = 0; ch < 4; ch++) {
    const r = rng(1000 + ch * 77);
    const lat = new Float32Array(L * L);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
      let ux = fx - ix, uy = fy - iy; ux = ux * ux * (3 - 2 * ux); uy = uy * uy * (3 - 2 * uy);
      const a = lat[(iy % L) * L + (ix % L)], b = lat[(iy % L) * L + ((ix + 1) % L)], c = lat[(((iy + 1) % L)) * L + (ix % L)], d = lat[(((iy + 1) % L)) * L + ((ix + 1) % L)];
      data[(y * S + x) * 4 + ch] = Math.round(255 * (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy));
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4; t.needsUpdate = true;
  NOISE_TEX = t;
  return t;
}
const SURF_U = {
  uNoise: { value: null }, uWet: { value: 0.8 }, uSurfTime: { value: 0 }, uSkyH: { value: new THREE.Vector3(0.3, 0.07, 0.11) }, uSkyZ: { value: new THREE.Vector3(0.02, 0.02, 0.06) },
  uEclCol: { value: new THREE.Vector3(1, 0.5, 0.42) }, uEclipseK: { value: 1 },
};

const SURF_FRAG_PARS = /* glsl */ `
uniform sampler2D uNoise; uniform float uWet, uSurfTime, uEclipseK; uniform vec3 uSkyH, uSkyZ, uEclCol;
varying vec3 vWP; varying vec3 vWN;
float N1(vec2 p){ return texture2D(uNoise, p*.03125).r; }
float N2(vec2 p){ return texture2D(uNoise, p*.03125+.37).g; }
float N3(vec2 p){ return texture2D(uNoise, p*.03125+.71).b; }
float N4(vec2 p){ return texture2D(uNoise, p*.03125+.13).a; }
float fbm3(vec2 p){ return N1(p)*.5 + N2(p*2.03+3.1)*.27 + N3(p*4.1+7.7)*.15 + N4(p*8.3+1.3)*.08; }
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 skyRefl(vec3 d){
  float h = clamp(d.y, 0., 1.);
  vec3 col = mix(uSkyH, uSkyZ, pow(h, .55)) * 1.4;
  vec3 E = normalize(vec3(0., .46, -1.));
  float a = acos(clamp(dot(d, E), -1., 1.));
  col += uEclCol * (exp(-abs(a - .196) * 55.) * 2.4 + exp(-max(a - .19, 0.) * 6.) * .4) * uEclipseK;
  return col;
}`;

/** kinds: 0 weathered generic (wood/plaster/roof/stone), 1 forest ground, 2 wet paving, 3 rock/cliff */
function surfMat(color, kind = 0, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.9, metalness: 0, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide });
  m.customProgramCacheKey = () => `domsurf${kind}${o.tint ? 't' : ''}`;
  const tint = o.tint || 0; // 0 none, 1 = vertical wood grain bias
  m.onBeforeCompile = (sh) => {
    SURF_U.uNoise.value = noiseTexture();
    Object.assign(sh.uniforms, SURF_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 sp4 = vec4(transformed, 1.); vec3 sn3 = objectNormal;
        #ifdef USE_INSTANCING
          sp4 = instanceMatrix * sp4; sn3 = mat3(instanceMatrix) * sn3;
        #endif
        vWP = (modelMatrix * sp4).xyz; vWN = normalize(mat3(modelMatrix) * sn3);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n#define SURF ${kind}\n#define TINT ${tint}\n${SURF_FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sH = 0.; float sWet = 0.; float sBump = 1.2;
        { vec3 wn = normalize(vWN); vec2 q = vWP.xz; vec3 c = diffuseColor.rgb;
        #if SURF == 1
          float macro = fbm3(q*.05), mid = fbm3(q*.42+4.), fine = fbm3(q*3.4+9.), grain = N2(q*13.);
          float slope = 1. - clamp(wn.y,0.,1.);
          vec3 dirt = vec3(.07,.06,.058), moss = vec3(.04,.075,.054), leaf = vec3(.095,.052,.05), rock = vec3(.08,.085,.1);
          float mossK = smoothstep(.36,.6, macro*.75 + mid*.45);
          c = mix(dirt, moss, mossK);
          c = mix(c, leaf, smoothstep(.55,.82,mid)*.55*(1.-mossK*.4));
          float alt = smoothstep(3.,16.,vWP.y);
          c = mix(c, rock*(.55+fine*.9), clamp(smoothstep(.1,.32,slope+(fine-.5)*.12)+alt*.5+smoothstep(60.,200.,abs(vWP.x))*.5, 0., 1.));
          c *= .6 + fine*.75 + grain*.25;
          c = mix(c, vec3(.11,.105,.12)*(.6+fine*.8), (1.-smoothstep(2.6,5.4, abs(vWP.x)+(mid-.5)*1.6))*step(vWP.z,40.)); // gravel shoulder
          float petals = step(.985, h21(floor(q*34.+4.))) * smoothstep(-60.,0.,vWP.z) * smoothstep(1.,7.,abs(vWP.x));
          c = mix(c, vec3(.34,.2,.24)*(.5+fine), petals*.55);
          float puddle = smoothstep(.56,.64, macro*.6+mid*.4) * (1.-alt);
          c *= 1. - .35*puddle - .25*uWet*smoothstep(.3,.6,macro);
          float peb = smoothstep(.58,.72, N2(q*6.5+2.)*.6+N3(q*17.)*.5) * (1.-alt);
          c = mix(c, c*1.35 + vec3(.004,.004,.006), peb*.3);
          float rake = N1(vec2(q.x*.7, q.y*5.5))*.5 + N4(vec2(q.x*3., q.y*.8))*.5; c *= .8 + rake*.45 * (1.-smoothstep(5.,9.,abs(vWP.x)));
          sWet = puddle*uWet*.22; sH = macro*.4 + mid*.35 + fine*.35 + grain*.1 + peb*.3 + rake*.1; sBump = 0.9;
          diffuseColor.rgb = c;
        #elif SURF == 2
          vec2 g = q*vec2(1./1.7, 1./1.15); float row = floor(g.y); g.x += mod(row,2.)*.5 + h21(vec2(row,3.))*.7;
          vec2 id = floor(g), f = fract(g); vec2 ed = min(f, 1.-f);
          float e = min(ed.x*1.7, ed.y*1.15) + (N2(q*5.)-.5)*.06; float slab = smoothstep(.025,.09,e);
          float tone = .62 + h21(id)*.75; float fine = fbm3(q*3.1), macro = fbm3(q*.35+2.), mid = fbm3(q*1.2+7.);
          vec3 stone = vec3(.105,.1,.115)*tone*(.6+fine*.8);
          stone = mix(stone, vec3(.075,.1,.082)*(.7+fine*.6), smoothstep(.55,.8, macro*.7+h21(id+4.)*.5)*.75); // moss patches
          vec3 gapc = vec3(.025,.045,.035)*(.6+fine);
          c = mix(gapc, stone, slab) * (1. - .22*smoothstep(.4,.75,N3(q*.8)));
          float puddle = smoothstep(.5,.6, macro*.55+mid*.45)*slab;
          c *= 1. - .45*puddle; sWet = clamp(puddle + (1.-slab)*.5 + uWet*.18, 0., 1.)*uWet; sH = slab*.75 + fine*.3 + h21(id)*.1; sBump = 3.4;
          diffuseColor.rgb = c;
        #elif SURF == 3
          float strata = N2(vec2(vWP.y*1.8 + N1(q*.5)*2., (vWP.x+vWP.z)*.15));
          float fine = fbm3(vWP.xy*1.7+vWP.zy*1.3), macro = fbm3(q*.3);
          vec3 rock = vec3(.075,.078,.098)*(.5+strata*.9+fine*.5);
          float up = smoothstep(.55,.9, wn.y);
          rock = mix(rock, vec3(.04,.07,.05)*(.6+fine), up*smoothstep(.3,.6, macro+fine*.4));
          c = rock * diffuseColor.rgb*3.; sH = fine + strata*.4; sBump = 3.; sWet = .12*uWet;
          diffuseColor.rgb = c;
        #else
          vec3 an = abs(wn); an = an/(an.x+an.y+an.z+1e-4);
          float a1 = fbm3(vWP.zy*1.7), a2 = fbm3(vWP.xz*1.7), a3 = fbm3(vWP.xy*1.7);
          float fine = a1*an.x + a2*an.y + a3*an.z;
          float f2 = N2(vWP.zy*9.)*an.x + N2(vWP.xz*9.)*an.y + N2(vWP.xy*9.)*an.z;
          #if TINT == 1
            float grain = N3(vec2(vWP.x*22. + vWP.z*22., vWP.y*1.4))*(1.-an.y) + N3(vWP.xz*vec2(24.,2.))*an.y;
            c *= .6 + grain*.9;
          #endif
          c *= .55 + fine*.95;
          float streak = N1(vec2((vWP.x+vWP.z)*5., vWP.y*.5));
          c *= 1. - .35*smoothstep(.5,.85,streak)*(1.-an.y);
          float mossU = smoothstep(.45,.9,wn.y) * smoothstep(.35,.65,fine) + (1.-smoothstep(0.,.6,vWP.y-0.))*.35*smoothstep(.45,.7,N4(vWP.xz*2.));
          c = mix(c, vec3(.035,.06,.04)*(.7+f2*.6), clamp(mossU,0.,1.)*.55);
          sH = fine*.7 + f2*.4; sBump = 1.6; sWet = 0.;
          diffuseColor.rgb = c;
        #endif
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(roughnessFactor, .1, sWet), .06, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sPos = -vViewPosition; vec2 dH = vec2(dFdx(sH), dFdy(sH)) * sBump;
          vec3 vSX = normalize(dFdx(sPos)), vSY = normalize(dFdy(sPos)); vec3 vN = normal;
          vec3 R1 = cross(vSY, vN), R2 = cross(vN, vSX); float fDet = dot(vSX, R1) * faceDirection;
          vec3 vGrad = sign(fDet) * (dH.x*R1 + dH.y*R2); normal = normalize(abs(fDet)*vN - vGrad); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #if SURF == 1 || SURF == 2
          { vec3 vd0 = normalize(vViewPosition); float nv = 1. - clamp(dot(normal, vd0), 0., 1.); totalEmissiveRadiance += vec3(.16,.22,.42) * pow(nv, 3.) * .085; }
        #endif
        if (sWet > .02) {
          vec3 vd = normalize(vViewPosition); vec3 rv = inverseTransformDirection(reflect(-vd, normal), viewMatrix);
          float fr = .05 + .95*pow(1. - clamp(dot(normal, vd), 0., 1.), 4.);
          vec3 rf = skyRefl(vec3(rv.x, abs(rv.y)*.9+.02, rv.z)); rf = mix(vec3(dot(rf, vec3(.3,.59,.11))), rf, .55) * vec3(.72,.88,1.2);
          totalEmissiveRadiance += min(rf, vec3(1.6)) * fr * sWet * .26;
        }`);
  };
  return m;
}

// Shared sway (trees, grass, bamboo): top of the model moves, anchored at the root. Works on instanced meshes.
const DAWN_H = new THREE.Vector3(0.9, 0.55, 0.5), DAWN_Z = new THREE.Vector3(0.25, 0.33, 0.5);
const WIND = { uWind: { value: 0 } };
function swayMat(m, amp = 0.02, key = 'sway') {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = WIND.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 ip = vec4(0.,0.,0.,1.);
          #ifdef USE_INSTANCING
            ip = instanceMatrix * ip;
          #endif
          float ph = ip.x*.37 + ip.z*.23;
          float bend = position.y * position.y * ${amp.toFixed(4)};
          transformed.x += (sin(uWind*1.3 + ph) + .5*sin(uWind*2.9 + ph*1.7)) * bend;
          transformed.z += (cos(uWind*1.1 + ph*.8)) * bend * .6; }`);
  };
  return m;
}

// ---------------------------------------------------------------------------------------------------------------
// Geometry builders
const MAT = {};
const mats = () => {
  if (MAT.ready) return MAT;
  MAT.ready = true;
  MAT.ground = surfMat(0xffffff, 1, { rough: 0.95 });
  MAT.paving = surfMat(0xffffff, 2, { rough: 0.7 });
  MAT.rock = surfMat(0x555566, 3, { rough: 0.92 });
  MAT.wood = surfMat(0x2d1e19, 0, { rough: 0.82, tint: 1 });
  MAT.darkWood = surfMat(0x1c1412, 0, { rough: 0.85, tint: 1 });
  MAT.lacquer = surfMat(0x6d1d1a, 0, { rough: 0.5, tint: 1 }); // desaturated vermilion, slightly glossy
  MAT.lacquerDeep = surfMat(0x4e1614, 0, { rough: 0.52, tint: 1 });
  MAT.plaster = surfMat(0x4a443f, 0, { rough: 0.95 });
  MAT.roof = surfMat(0x1f1d22, 0, { rough: 0.62 });
  MAT.thatch = surfMat(0x2c261d, 0, { rough: 1 });
  MAT.stone = surfMat(0x4a464e, 0, { rough: 0.9 });
  MAT.stoneDark = surfMat(0x39353c, 0, { rough: 0.9 });
  MAT.metal = new THREE.MeshStandardMaterial({ color: 0x6a5530, roughness: 0.45, metalness: 0.75 });
  MAT.foliage = swayMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), 0.0009, 'swayF');
  MAT.grass = swayMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 0.06, 'swayG');
  MAT.bamboo = swayMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 0.0014, 'swayB');
  return MAT;
};

const paint = (geo, fn) => {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i), i); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
};
const nonIndexed = (g) => (g.index ? g.toNonIndexed() : g);

/** Roof with a concave sweep and upturned eaves. Ridge along local X. Returns {roof, gable}. */
const roofCache = new Map();
function curvedRoof(len, span, rise, o = {}) {
  const key = [len, span, rise, o.ov, o.thick, o.lift].join('|');
  if (roofCache.has(key)) return roofCache.get(key);
  const ov = o.ov ?? 1.1, thick = o.thick ?? 0.34, lift = o.lift ?? 0.28, hs = span / 2 + ov;
  const top = [];
  const n = 14;
  for (let i = 0; i <= n; i++) { const t = i / n; top.push([-hs * (1 - t), rise * Math.pow(t, 1.55) + lift * Math.pow(1 - t, 5)]); }
  const right = top.slice(0, -1).reverse().map(([x, y]) => [-x, y]);
  const full = [...top, ...right];
  const shape = new THREE.Shape();
  full.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  for (let i = full.length - 1; i >= 0; i--) shape.lineTo(full[i][0] * 0.985, full[i][1] - thick * (1 - 0.35 * Math.abs(full[i][0]) / hs));
  const roof = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 1 });
  roof.translate(0, 0, -len / 2); roof.rotateY(Math.PI / 2);
  // gable infill under the roof, slightly inset
  const gs = new THREE.Shape();
  gs.moveTo(-span / 2, 0);
  const inner = full.filter(([x]) => Math.abs(x) <= span / 2 + 1e-3).map(([x, y]) => [x, y - thick - 0.02]);
  inner.forEach(([x, y]) => gs.lineTo(x, Math.max(0.2, y + 0.05)));
  gs.lineTo(span / 2, 0); gs.lineTo(-span / 2, 0);
  const gable = new THREE.ExtrudeGeometry(gs, { depth: len - 0.5, bevelEnabled: false, curveSegments: 1 });
  gable.translate(0, 0, -(len - 0.5) / 2); gable.rotateY(Math.PI / 2);
  const out = { roof, gable };
  roofCache.set(key, out);
  return out;
}

const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };

/** curved timber (kasagi/shimaki): arched along X, extruded along Z. */
function archBeam(w, h, d, lift) {
  const s = new THREE.Shape(); const n = 10, hw = w / 2;
  const yTop = (x) => h + lift * Math.pow(Math.abs(x) / hw, 2.4);
  const yBot = (x) => lift * 0.55 * Math.pow(Math.abs(x) / hw, 2.4);
  s.moveTo(-hw, yBot(-hw));
  for (let i = 0; i <= n; i++) { const x = -hw + (w * i) / n; s.lineTo(x, yBot(x)); }
  for (let i = n; i >= 0; i--) { const x = -hw + (w * i) / n; s.lineTo(x, yTop(x)); }
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -d / 2);
  return g;
}

function makeTorii(scale = 1, lacquer = 'lacquer') {
  const M = mats();
  const g = new THREE.Group();
  const red = M[lacquer], dark = M.darkWood;
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.36, 6.9, 12), red); p.position.set(s * 2.7, 3.45, 0);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.55, 12), dark); base.position.set(s * 2.7, 0.27, 0);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.3, 10), M.stoneDark); foot.position.set(s * 2.7, 0.1, 0);
    g.add(p, base, foot);
  }
  const nuki = new THREE.Mesh(box(6.9, 0.3, 0.34, 0, 0, 0), red); nuki.position.y = 5.15;
  const kasagi = new THREE.Mesh(archBeam(9.4, 0.44, 0.78, 0.55), dark); kasagi.position.y = 6.78;
  const shimaki = new THREE.Mesh(archBeam(8.2, 0.24, 0.55, 0.22), red); shimaki.position.y = 6.5;
  const strut = new THREE.Mesh(box(0.34, 0.9, 0.3, 0, 0, 0), red); strut.position.y = 5.65;
  g.add(nuki, kasagi, shimaki, strut);
  g.scale.setScalar(scale);
  return g;
}

function makeLantern(fireMat) {
  const M = mats();
  const g = new THREE.Group();
  const geos = [];
  const stone = (geo, y) => { geo.translate(0, y, 0); geos.push(geo); };
  stone(new THREE.CylinderGeometry(0.52, 0.6, 0.22, 6), 0.11);
  stone(new THREE.CylinderGeometry(0.34, 0.38, 0.18, 6), 0.31);
  stone(new THREE.CylinderGeometry(0.13, 0.16, 1.05, 8), 0.93);
  stone(new THREE.CylinderGeometry(0.36, 0.2, 0.2, 6), 1.55);
  const frame = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) frame.push(box(0.07, 0.46, 0.07, x * 0.215, 1.88, z * 0.215));
  frame.push(box(0.5, 0.06, 0.5, 0, 2.14, 0));
  const roof = new THREE.ConeGeometry(0.78, 0.5, 6); roof.translate(0, 2.4, 0);
  const rim = new THREE.CylinderGeometry(0.62, 0.8, 0.1, 6); rim.translate(0, 2.2, 0);
  const gem = new THREE.SphereGeometry(0.11, 8, 6); gem.translate(0, 2.74, 0);
  const stoneMesh = new THREE.Mesh(mergeGeometries([...geos, ...frame, roof, rim, gem].map(nonIndexed)), M.stone);
  const fire = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.34), fireMat);
  fire.position.y = 1.88;
  g.add(stoneMesh, fire);
  return g;
}

function makeHall({ w = 14, d = 9, h = 4.6, roofH = 3.2 } = {}) {
  const M = mats();
  const g = new THREE.Group();
  const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  mk(box(w + 3.4, 0.9, d + 3.8, 0, 0.45, 0), M.stoneDark); // raised stone platform
  mk(box(w, h, d, 0, 0.9 + h / 2, 0), M.plaster);
  // timber frame on the porch side
  const front = d / 2 + 0.55;
  for (let i = 0; i <= 8; i++) mk(new THREE.CylinderGeometry(0.2, 0.24, h + 0.3, 10), M.lacquer, -w / 2 + (i * w) / 8, 0.9 + (h + 0.3) / 2, front);
  mk(box(w + 1.0, 0.34, 0.5, 0, 0, 0), M.lacquerDeep, 0, 0.9 + h + 0.05, front);
  mk(box(w + 1.0, 0.2, 0.4, 0, 0, 0), M.lacquer, 0, 0.9 + h * 0.62, front);
  mk(box(w, 0.22, 1.5, 0, 0, 0), M.wood, 0, 1.0, front - 0.2); // porch deck
  // sliding doors, dim warm paper
  const papers = [0.03, 0.06, 0.1, 0.045].map((k, i) => new THREE.MeshStandardMaterial({ color: 0x120c08, emissive: new THREE.Color(1.0, 0.5 + i * 0.05, 0.25 + i * 0.06), emissiveIntensity: k, roughness: 1 }));
  const dh = h * 0.62, dy = 0.9 + h * 0.3 + 0.2;
  for (let i = 0; i < 8; i++) {
    const cx = -w / 2 + (i + 0.5) * (w / 8);
    mk(box(w / 8 - 0.18, dh, 0.1, 0, 0, 0), papers[(i * 3 + 1) % 4], cx, dy, front - 0.25);
    for (const k of [0.25, 0.5, 0.75]) mk(box(0.04, dh, 0.14, 0, 0, 0), M.darkWood, -w / 2 + (i + k) * (w / 8), dy, front - 0.2);
    for (const k of [-0.3, 0, 0.3]) mk(box(w / 8 - 0.16, 0.035, 0.14, 0, 0, 0), M.darkWood, cx, dy + dh * k, front - 0.2);
    mk(box(w / 8 - 0.14, 0.5, 0.12, 0, 0, 0), M.wood, cx, dy - dh / 2 - 0.2, front - 0.22);
  }
  // temple steps
  for (let i = 0; i < 4; i++) mk(box(4.6 - i * 0.2, 0.22, 0.6, 0, 0, 0), M.stone, 0, 0.11 + i * 0.22, front + 1.0 + (3 - i) * 0.55 + 0.4);
  const { roof, gable } = curvedRoof(w + 3.4, d, roofH * 1.15, { ov: 2.0, thick: 0.5, lift: 0.5 });
  mk(roof, M.roof, 0, 0.9 + h + 0.28);
  mk(gable, M.plaster, 0, 0.9 + h + 0.2);
  mk(box(w + 3.0, 0.3, 0.6, 0, 0, 0), M.roof, 0, 0.9 + h + 0.28 + roofH * 1.15, 0);
  for (const s of [-1, 1]) mk(new THREE.ConeGeometry(0.3, 0.9, 5), M.metal, s * (w / 2 + 1.5), 0.9 + h + 0.28 + roofH * 1.15 + 0.4, 0);
  // lower pent roof over the porch
  const pent = curvedRoof(w + 1.2, 2.4, 0.5, { ov: 0.9, thick: 0.22, lift: 0.18 });
  mk(pent.roof, M.roof, 0, 0.9 + h * 0.8 + 0.1, front + 0.9);
  return g;
}

/** a farmhouse / townhouse for Hinomori: stone footing, plaster and timber walls, thatched sweep roof, dim paper windows */
function makeMinka(w = 7.5, d = 5.6, h = 3.0, seed = 1) {
  const M = mats();
  const r = rng(seed);
  const g = new THREE.Group();
  const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  mk(box(w + 0.5, 0.55, d + 0.5, 0, 0, 0), M.stoneDark, 0, 0.27, 0);
  mk(box(w, h, d, 0, 0, 0), M.plaster, 0, 0.55 + h / 2, 0);
  const fz = d / 2 + 0.02;
  for (let i = 0; i <= 4; i++) mk(box(0.18, h, 0.2, 0, 0, 0), M.wood, -w / 2 + (i * w) / 4, 0.55 + h / 2, fz);
  mk(box(w + 0.2, 0.2, 0.24, 0, 0, 0), M.darkWood, 0, 0.55 + h - 0.08, fz);
  mk(box(w + 0.2, 0.16, 0.24, 0, 0, 0), M.darkWood, 0, 0.55 + h * 0.34, fz);
  const lit = new THREE.MeshStandardMaterial({ color: 0x1a1008, emissive: new THREE.Color(1.0, 0.58, 0.28), emissiveIntensity: 0.3 + r() * 0.15, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x120e10, roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const on = r() < 0.55;
    mk(box(w / 4 - 0.34, h * 0.5, 0.06, 0, 0, 0), on ? lit : dark, -w / 2 + (i + 0.5) * (w / 4), 0.55 + h * 0.62, fz - 0.02);
    for (let k = 1; k < 3; k++) mk(box(0.03, h * 0.5, 0.08, 0, 0, 0), M.darkWood, -w / 2 + (i + 0.5) * (w / 4) - (w / 4 - 0.34) / 2 + (k * (w / 4 - 0.34)) / 3, 0.55 + h * 0.62, fz);
  }
  mk(box(w - 0.3, 0.18, 1.3, 0, 0, 0), M.wood, 0, 0.62, fz + 0.62); // engawa veranda
  const rise = 2.9 + r() * 0.5;
  const { roof, gable } = curvedRoof(w + 1.2, d, rise, { ov: 1.35, thick: 0.55, lift: 0.34 });
  mk(roof, r() < 0.5 ? M.thatch : M.roof, 0, 0.55 + h - 0.1);
  mk(gable, M.plaster, 0, 0.55 + h - 0.1);
  mk(box(w + 0.9, 0.22, 0.5, 0, 0, 0), M.darkWood, 0, 0.55 + h - 0.1 + rise, 0);
  return g;
}

/** low fence of wooden pickets with a rail, running along local X */
function fenceGeo(len, h = 1.0) {
  const parts = [];
  const n = Math.round(len / 0.45);
  for (let i = 0; i <= n; i++) parts.push(box(0.1, h * (0.85 + ((i * 37) % 7) / 40), 0.07, -len / 2 + (i * len) / n, h / 2, 0));
  parts.push(box(len, 0.08, 0.06, 0, h * 0.75, 0.06), box(len, 0.08, 0.06, 0, h * 0.35, 0.06));
  return mergeGeometries(parts.map(nonIndexed));
}

/** noise-displaced boulder with flat facets */
function mkRock() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const f = 0.78 + vnoise(x * 1.7 + 3, z * 1.7 + y * 1.3) * 0.5;
    p.setXYZ(i, x * f, y * f, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** One draw call for any number of camera-facing glow quads. items: {x,y,z,sx,sy,r,g,b}; flick scales a per-instance shimmer. */
function makeBillboards(map, items, { flick = 0.5, depthTest = true } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { map: { value: map }, uTime: { value: 0 }, uFlick: { value: flick } },
    vertexShader: `uniform float uTime, uFlick; varying vec2 vUv; varying vec3 vC;
      void main(){
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
        float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
        float ph = dot(instanceMatrix[3].xz, vec2(.37,.23));
        float fl = 1. + uFlick*(.16*sin(uTime*7.+ph*9.) + .09*sin(uTime*13.+ph*5.));
        gl_Position = projectionMatrix * (c + vec4(position.xy*vec2(sx,sy), 0., 0.));
        vUv = uv; vC = instanceColor * fl; }`,
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec3 vC; void main(){ float a = texture2D(map, vUv).a; gl_FragColor = vec4(vC, a); }',
  });
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  items.forEach((it, i) => { m.makeScale(it.sx, it.sy ?? it.sx, 1).setPosition(it.x, it.y, it.z); im.setMatrixAt(i, m); im.setColorAt(i, c.setRGB(it.r, it.g, it.b)); });
  im.instanceColor.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false; // billboards are screen-space sized: a world sphere would clip big glows at the edge
  return im;
}

let LAMP_MAT = null, LAMP_TEX = null;
function lampGlowMat() {
  if (LAMP_MAT) return LAMP_MAT;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) { const t = i / 8; gr.addColorStop(t, `rgba(255,255,255,${Math.pow(1 - t, 2.6).toFixed(3)})`); }
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  LAMP_TEX = tex;
  LAMP_MAT = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.0, 0.5, 0.2), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  return LAMP_MAT;
}

const detectQuality = () => {
  try {
    const k = Object.keys(localStorage).find((x) => /settings/.test(x));
    const q = k && JSON.parse(localStorage.getItem(k) || '{}').quality;
    if (q === 'low' || q === 'medium' || q === 'high') return q;
  } catch { /* storage blocked */ }
  return 'high';
};

export class World {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.lanterns = [];
    this.fireMat = glow(0xffa24a, 1.9);
    this.root = new THREE.Group();
    scene.add(this.root);
    scene.fog = new THREE.FogExp2(MOODS[1].fog, MOODS[1].density);
    this.mood = { ...MOODS[1] };
    this.grade = makeGrade(null); this.gradeT = this.grade;
    this.level = 1;
    this.fogColor = new THREE.Color(MOODS[1].fog);
    this.dawn = 0;
    this.domain = 0;
    this.pulse = 0;
    this.phaseK = 0; // smoothed boss-phase surge (0..1): drives sky, light and weather reactions
    this.grow = 0;
    this.gust = 0;
    this.quality = detectQuality();
    this.phone = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820));
    this.density = this.phone ? 0.6 : 1; // build once; setQuality() trims instance counts afterwards
    this.scalable = [];
    this.zones = [];
    this.glowItems = [];
    this._t = { c1: new THREE.Color(), c2: new THREE.Color(), c3: new THREE.Color(), v1: new THREE.Vector3(), dawnCol: new THREE.Color(0.42, 0.3, 0.34), domCol: new THREE.Color(0.03, 0, 0.06) };
    this.puffs = [];

    this.buildLights();
    this.buildSky();
    this.buildGround();
    this.buildTrees();
    this.buildGroundCover();
    this.buildTorii();
    this.buildShrines();
    this.buildVillage();
    this.buildLanterns();
    this.buildStairs();
    this.buildSummit();
    this.buildMist();
    this.buildGlows();
    this.buildEmbers();
    this.buildAsh();
    this.buildWisps();
    this.buildRain();
    this.buildLeaves();
    this.mergeStatic();
    this.setMood(1, true);
    this.setQuality(this.quality);
    this.loadArchitecture();
  }

  /**
   * Performance: the scenery is thousands of separate meshes that never move. Merge the ones that share a material into
   * one mesh per 32 m stretch of road, which cuts draw calls by an order of magnitude while keeping off-screen chunks
   * culled. Anything animated (sky, bell, weather) and every InstancedMesh is left alone.
   */
  mergeStatic() {
    const keep = new Set([this.sky, this.bellPivot, this.leaves, this.embers, this.ash, this.rain].filter(Boolean));
    this.root.updateMatrixWorld(true);
    const inv = this.root.matrixWorld.clone().invert();
    const buckets = new Map();
    const wp = new THREE.Vector3();
    this.root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible) return;
      for (let p = o; p; p = p.parent) if (keep.has(p)) return;
      const g = o.geometry;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
      if (g.boundingSphere === null) g.computeBoundingSphere();
      if (g.boundingSphere.radius > 60) return; // terrain tiles stay whole
      const sig = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n');
      wp.setFromMatrixPosition(o.matrixWorld);
      const key = `${o.material.uuid}|${sig}|${Math.floor(wp.z / 64)}|${o.renderOrder}|${o.frustumCulled}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(o);
    });
    let before = 0, after = 0;
    const m = new THREE.Matrix4();
    for (const list of buckets.values()) {
      before += list.length;
      if (list.length < 2) { after += list.length; continue; }
      const geos = list.map((o) => o.geometry.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) { after += list.length; continue; }
      const mesh = new THREE.Mesh(merged, list[0].material);
      mesh.renderOrder = list[0].renderOrder;
      mesh.frustumCulled = list[0].frustumCulled;
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      merged.computeBoundingSphere();
      this.zone(mesh, merged.boundingSphere.center.z - merged.boundingSphere.radius, merged.boundingSphere.center.z + merged.boundingSphere.radius, 170, 80);
      list.forEach((o) => o.removeFromParent());
      after++;
    }
    // drop the now-empty groups so the per-frame matrix walk stays short
    const prune = (o) => { [...o.children].forEach(prune); if (o !== this.root && !o.isMesh && !o.isLight && !o.isPoints && !o.isSprite && !o.isLineSegments && !keep.has(o) && o.children.length === 0) o.removeFromParent(); };
    prune(this.root);
    // what is left of the scenery never moves either: stop recomputing its matrices every frame
    this.root.traverse((o) => { if (o === this.root || o.isSprite) return; for (let p = o; p; p = p.parent) if (keep.has(p)) return; o.updateMatrix(); o.matrixAutoUpdate = false; });
    this.mergeStats = { before, after };
  }

  // Detailed, independently loaded village and summit silhouettes. Existing road, hall,
  // bell and interactive scenery are kept where the game already expects them.
  async loadArchitecture() {
    const loader = new GLTFLoader();
    const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
    const layouts = [
      ['machiya-townhouse.glb', [[-14, 0, -5, Math.PI / 2, 0.85], [14, 0, -12, -Math.PI / 2, 0.85]]],
      ['five-story-pagoda.glb', [[-26, 0, -30, 0, 0.85], [21, 18, -207, 0, 0.8]]],
      ['temple-gate.glb', [[0, 18, -204, 0, 0.72]]],
    ];
    for (const [file, positions] of layouts) {
      try {
        const { scene } = await loader.loadAsync(`${base}/assets/architecture/${file}`);
        // sit the imported models in the same night: darker, slightly cooler, rougher
        scene.traverse((node) => {
          if (!node.isMesh) return;
          const ms = Array.isArray(node.material) ? node.material : [node.material];
          ms.forEach((mm) => {
            if (mm.color) mm.color.multiplyScalar(0.62);
            if (mm.roughness !== undefined) mm.roughness = Math.max(mm.roughness, 0.72);
            if ('metalness' in mm) mm.metalness = Math.min(mm.metalness, 0.2);
            if (mm.emissive) mm.emissive.multiplyScalar(0.5);
            if (mm.color) mm.color.multiply(new THREE.Color(0.82, 0.88, 1.0));
            mm.customProgramCacheKey = () => 'glbrim';
            mm.onBeforeCompile = (sh) => {
              sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.)).y;');
              sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
                .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.55, 1., smoothstep(0., 2.6, fract(vWY*.0)+vWY - floor(vWY/18.)*18.)); // damp-stained footings')
                .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rimK = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.); totalEmissiveRadiance += vec3(.16,.22,.44) * rimK * .32; }');
            };
          });
        });
        for (const [x, y, z, yaw, scale] of positions) {
          const building = scene.clone(true);
          building.position.set(x, y, z);
          building.rotation.y = yaw;
          building.scale.setScalar(scale);
          building.updateMatrixWorld(true);
          this.root.add(building);
          this.zone(building, z - 30, z + 30, 170, 90);
        }
      } catch (error) {
        console.warn('[world] optional architecture unavailable:', file, error);
      }
    }
  }

  buildLights() {
    this.ambient = new THREE.AmbientLight(0x2a3252, 0.8);
    this.hemi = new THREE.HemisphereLight(0x4b5a8c, 0x2a1519, 0.8);
    // red eclipse light rakes in from the horizon behind the pilgrim's goal, cold moonlit fill comes over the shoulder
    this.key = new THREE.DirectionalLight(0xc2433c, 1.2);
    this.key.position.set(0, 26, -70);
    this.fill = new THREE.DirectionalLight(0x7f93d8, 0.9);
    this.fill.position.set(-26, 34, 40);
    this.scene.add(this.ambient, this.hemi, this.key, this.fill);
    this.lampLights = [0, 1, 2].map(() => {
      const l = new THREE.PointLight(0xffb070, 6, 11, 1.8);
      this.scene.add(l);
      return l;
    });
    this.foeLight = new THREE.PointLight(0xff3a3a, 0, 22, 1.6);
    this.scene.add(this.foeLight);
  }

  buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTime: { value: 0 }, uEclipse: { value: 1 }, uDomain: { value: 0 }, uDawn: { value: 0 }, uPulse: { value: 0 }, uGrow: { value: 0 },
        uNightPlate: { value: null }, uDawnPlate: { value: null }, uPlateReady: { value: 0 }, uDawnPlateReady: { value: 0 },
        uHorizon: { value: new THREE.Vector3(...MOODS[1].horizon) }, uZenith: { value: new THREE.Vector3(...MOODS[1].zenith) },
      },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
    const loader = new THREE.TextureLoader();
    const loadPlate = (file, uniform, ready) => loader.load(`${base}/assets/architecture/${file}`, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      this.skyMat.uniforms[uniform].value = texture;
      this.skyMat.uniforms[ready].value = 1;
    });
    loadPlate('eclipsed-horizon.jpg', 'uNightPlate', 'uPlateReady');
    loadPlate('dawn-horizon.png', 'uDawnPlate', 'uDawnPlateReady');
  }

  /** gridded terrain patch following groundY */
  terrainPatch(x0, x1, z0, z1, nx, nz, mat, sink = 0) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z0 - z1, nx, nz);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (x0 + x1) / 2;
      const z = pos.getZ(i) + (z0 + z1) / 2;
      pos.setX(i, x); pos.setZ(i, z);
      pos.setY(i, groundY(x, z) - sink);
    }
    const nrm = geo.attributes.normal; // analytic normals from the height field: seamless across tiles and cheap
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), e = 1.2;
      const gx = (groundY(x + e, z) - groundY(x - e, z)) / (2 * e), gz = (groundY(x, z + e) - groundY(x, z - e)) / (2 * e);
      const l = Math.hypot(gx, 1, gz);
      nrm.setXYZ(i, -gx / l, 1 / l, -gz / l);
    }
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat);
    this.root.add(mesh);
    return mesh;
  }

  buildGround() {
    const M = mats();
    const k = this.density < 0.7 ? 0.7 : 1;
    for (let z0 = 44; z0 > -332; z0 -= 47) { // 8 strips: culled by frustum and zone
      const strip = this.terrainPatch(-80, 80, z0, Math.max(-332, z0 - 47), Math.round(64 * k), Math.round(24 * k), M.ground);
      this.zone(strip, Math.max(-332, z0 - 47), z0, 360, 140);
    }
    // mountain ranges: coarser tiles that share the same height field
    this.terrainPatch(80, 420, 80, -540, 40, 84, M.ground, 0.4);
    this.terrainPatch(-420, -80, 80, -540, 40, 84, M.ground, 0.4);
    this.terrainPatch(-80, 80, -332, -540, 24, 30, M.ground, 0.4);
    this.terrainPatch(-420, 420, 160, 80, 60, 6, M.ground, 0.4); // behind the starting hall

    // flagstone pilgrim road
    const pathGeo = new THREE.PlaneGeometry(4.8, 230, 4, 230);
    pathGeo.rotateX(-Math.PI / 2);
    const pp = pathGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const z = pp.getZ(i) - 115 + 5;
      const edge = Math.abs(pp.getX(i)) / 2.4;
      pp.setZ(i, z);
      pp.setY(i, terrainY(z) + 0.02 - 0.05 * edge * edge);
    }
    pathGeo.computeVertexNormals();
    this.root.add(new THREE.Mesh(pathGeo, M.paving));

    // worn kerb stones along both sides of the road (instanced, irregular)
    const r = rng(21);
    const kerbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), M.rock, 420);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let ki = 0;
    for (let z = 8; z > -126 && ki < 418; z -= 0.9 + r() * 0.5) for (const s of [-1, 1]) {
      const x = s * (2.5 + r() * 0.25), sc = 0.28 + r() * 0.3;
      e.set(r() * 3, r() * 3, r() * 3); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, terrainY(z) - 0.02, z), q, new THREE.Vector3(sc * 1.5, sc * 0.55, sc * 1.1));
      kerbs.setMatrixAt(ki++, m4);
    }
    kerbs.count = ki;
    this.root.add(kerbs);

    // forest clearing + summit arena discs: paved
    const ring = (x, y, z, rad) => {
      const mm = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.5, 0.3, 56), M.paving);
      mm.position.set(x, y - 0.12, z);
      this.root.add(mm);
    };
    ring(0, 0, -78, 10);
    ring(0, 5, -129, 8);
    // flagstone plaza in front of the wake-up veranda, so the first view has a textured, lit floor
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(15, 15, 1, 1), M.paving);
    plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0.035, -4.5);
    this.root.add(plaza);
    this.buildClearing(M);

    // boulders scattered through the forest: gives scale and breaks the repetition of the tree line
    const boulders = new THREE.InstancedMesh(mkRock(), M.rock, Math.round(150 * this.density));
    for (let i = 0; i < boulders.count; i++) {
      let x, z, guard = 0;
      do { z = 30 - r() * 230; x = (r() < 0.5 ? -1 : 1) * (6.5 + Math.pow(r(), 1.7) * 60); } while (this.blocked(x, z, 0.6) && ++guard < 40);
      const sc = 0.5 + Math.pow(r(), 3) * 3.2;
      e.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, groundY(x, z) + sc * 0.2, z), q, new THREE.Vector3(sc * (1 + r() * 0.5), sc * (0.6 + r() * 0.4), sc * (1 + r() * 0.5)));
      boulders.setMatrixAt(i, m4);
    }
    this.root.add(boulders);
  }

  /** beast clearing: scorched earth, glowing cracks, broken standing stones, rising embers */
  buildClearing(M) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'); const rr = rng(2024);
    const soot = g.createRadialGradient(256, 256, 20, 256, 256, 250);
    soot.addColorStop(0, 'rgba(4,3,4,0.92)'); soot.addColorStop(0.6, 'rgba(6,4,5,0.8)'); soot.addColorStop(1, 'rgba(6,4,5,0)');
    g.fillStyle = soot; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) { const a = rr() * 6.28, d = 60 + rr() * 190; g.fillStyle = `rgba(0,0,0,${0.1 + rr() * 0.2})`; g.beginPath(); g.arc(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 4 + rr() * 22, 0, 6.28); g.fill(); }
    this.crackPts = [];
    for (let k = 0; k < 11; k++) {
      let x = 256, y = 256, a = (k / 11) * 6.28 + rr() * 0.5;
      g.lineCap = 'round';
      for (let seg = 0; seg < 9; seg++) {
        a += (rr() - 0.5) * 0.9; const len = 14 + rr() * 22, nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
        const w = Math.max(0.8, 3.2 - seg * 0.3);
        g.strokeStyle = 'rgba(255,90,30,0.28)'; g.lineWidth = w * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        g.strokeStyle = 'rgba(255,150,70,0.9)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        x = nx; y = ny;
        if (seg % 3 === 2) this.crackPts.push([(x - 256) / 512 * 17, (y - 256) / 512 * 17]);
      }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.scorchMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false, color: new THREE.Color(0.9, 0.7, 0.62) });
    const scorch = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), this.scorchMat);
    scorch.rotation.x = -Math.PI / 2; scorch.position.set(0, 0.06, -78); scorch.renderOrder = 1;
    this.root.add(scorch);
    lampGlowMat();
    this.crackGlow = makeBillboards(LAMP_TEX, this.crackPts.map(([x, z], i) => ({ x, y: 0.18, z: -78 + z, sx: 0.9 + (i % 3) * 0.3, r: 0.8, g: 0.34, b: 0.12 })), { flick: 1.6 });
    this.root.add(this.crackGlow);
    const r = rng(909);
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * 6.28 + (r() - 0.5) * 0.15, rad = 8.4 + r() * 1.1, x = Math.cos(a) * rad, z = -78 + Math.sin(a) * rad;
      if (z > -71 && Math.abs(x) < 8.5) continue;
      const h = 0.7 + r() * 1.9, fallen = r() < 0.28;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.7 + r() * 0.4, h, 0.5 + r() * 0.3), M.stone);
      if (fallen) { st.rotation.set((r() - 0.5) * 0.3, r() * 3, Math.PI / 2 - 0.1 + r() * 0.2); st.position.set(x, 0.25, z); } else { st.rotation.set((r() - 0.5) * 0.25, r() * 6, (r() - 0.5) * 0.25); st.position.set(x, h / 2 - 0.1, z); }
      this.root.add(st);
      const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), M.stoneDark); top.position.set(x + (r() - 0.5) * 1.4, 0.2, z + (r() - 0.5) * 1.4); this.root.add(top);
    }
    const N = 140, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 8; pos.set([Math.cos(a) * d, 0, -78 + Math.sin(a) * d], i * 3); seed[i] = r(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.clearEmbers = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uTime: { value: 0 }, uAmt: { value: 1 } },
      vertexShader: 'attribute float seed; uniform float uTime; varying float vA; void main(){ float t = fract(uTime*(.07+seed*.06)+seed*9.); vec3 p = position + vec3(sin(uTime*.7+seed*40.)*.8*t, t*(4.+seed*5.), cos(uTime*.5+seed*30.)*.8*t); vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (2.4+seed*3.)*(20./-mv.z)*(1.-t*.6); vA = (1.-t)*smoothstep(0.,.08,t)*smoothstep(.4,3.,-mv.z); }',
      fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord-.5); float a = 1.-smoothstep(0.,.5,d); gl_FragColor = vec4(vec3(1.,.42,.16)*1.5, a*a*vA*.8); }',
    }));
    this.clearEmbers.frustumCulled = false; this.root.add(this.clearEmbers);
  }

  /** distance/zone culling: hide whole road segments far behind or ahead of the camera (fog hides the edge) */
  zone(obj, zlo, zhi, ahead = 260, behind = 90) { this.zones.push({ obj, zlo, zhi, ahead, behind }); }

  /** instanced scatter, split into 48 m chunks so frustum and zone culling can discard whole stretches of forest */
  chunkInstances(geo, mat, items, { ahead = 200, behind = 80, w = 1 } = {}) {
    const by = new Map();
    for (const it of items) { const k = Math.floor(it.m.elements[14] / 48); if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
    for (const list of by.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.c) im.setColorAt(i, it.c); });
      im.computeBoundingSphere();
      this.root.add(im);
      const bs = im.boundingSphere;
      this.scalable.push({ im, full: list.length, w });
      this.zone(im, bs.center.z - bs.radius, bs.center.z + bs.radius, ahead, behind);
    }
  }

  /** compile every shader and upload every buffer behind the loading screen, so entering a new area never hitches */
  warm(renderer, camera) {
    const rt = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
    const vis = this.zones.map((z) => z.obj.visible), rainVis = this.rain?.visible;
    this.zones.forEach((z) => { z.obj.visible = true; });
    if (this.rain) this.rain.visible = true;
    const keep = camera.position.clone(), keepQ = camera.quaternion.clone();
    try {
      renderer.compile(this.scene, camera);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      for (const z of [10, -40, -80, -120, -150, -176, -200]) {
        camera.position.set(0, terrainY(z) + 2, z + 6); camera.lookAt(0, terrainY(z) + 3, z - 40); camera.updateMatrixWorld(true);
        renderer.render(this.scene, camera);
      }
      renderer.setRenderTarget(prev);
    } catch (e) { console.warn('[world] warm-up skipped', e); }
    camera.position.copy(keep); camera.quaternion.copy(keepQ); camera.updateMatrixWorld(true);
    this.zones.forEach((z, i) => { z.obj.visible = vis[i]; });
    if (this.rain) this.rain.visible = rainVis;
    rt.dispose();
  }

  /** quality tiers: 'low' | 'medium' | 'high'. Call from Stage.setQuality; trims instance counts and weather, no rebuild. */
  setQuality(level) {
    const k = level === 'low' ? 0.4 : level === 'medium' ? 0.72 : 1;
    this.quality = level;
    for (const { im, full, w } of this.scalable) im.count = Math.floor(full * k * (level === 'low' ? w : 1));
    const draw = (pts) => pts && pts.geometry.setDrawRange(0, Math.floor(pts.geometry.attributes.position.count * k));
    draw(this.embers); draw(this.ash); draw(this.leaves);
    if (this.rain) { this.rain.visible = level !== 'low' && !this.phone; this.rain.geometry.setDrawRange(0, Math.floor(this.rain.geometry.attributes.position.count * (level === 'high' ? 1 : 0.6))); }
    this.mistK = level === 'low' ? 0.5 : 1;
    if (this.clearEmbers) this.clearEmbers.geometry.setDrawRange(0, Math.floor(140 * k));
  }

  /** true where scenery must keep clear: the road, clearing, gate, stair, summit arena, halls */
  blocked(x, z, pad = 0) {
    const ax = Math.abs(x);
    if (ax < 7.2 + pad) return z > -178 || z < -228;
    if (z < 26 && z > 4 && ax < 24 + pad) return true; // start hall + deck
    if (Math.hypot(x, z + 78) < 15.5 + pad) return true; // beast clearing
    if (z < -126 && z > -180 && ax < 11 + pad) return true; // stairs
    if (Math.hypot(x, z + 184) < 24 + pad) return true; // summit arena
    if (z < -194 && z > -224 && ax < 30 + pad) return true; // summit hall, pagoda
    return false;
  }

  buildTrees() {
    const M = mats();
    const r = rng(42);
    const d = this.density;
    // --- cedar (sugi): tall straight trunk, ragged drooping tiers
    const crown = (rad, hgt, y, seg, jit, seed) => {
      const g = new THREE.ConeGeometry(rad, hgt, seg, 1, true); g.translate(0, y + hgt / 2, 0);
      const rr = rng(seed), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const dy = p.getY(i) - y; if (dy > 0.01 && dy < hgt - 0.01) { const f = 1 + (rr() - 0.5) * jit; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } }
      g.rotateY(rr() * 6);
      return g;
    };
    const buildCedar = (tiers, withTrunk, seg = 7) => {
      const parts = [];
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1), y = 3.6 + t * 10.2;
        parts.push(paint(nonIndexed(crown(2.9 * (1 - t * 0.82) + 0.25, 3.4 - t * 0.9, y, seg, 0.45, 11 + i)), (c, x, py) => { const k = (py - y) / 3.4; c.setRGB(0.022 + k * 0.026, 0.045 + k * 0.03, 0.04 + k * 0.026); }));
      }
      if (withTrunk) parts.push(paint(nonIndexed(new THREE.CylinderGeometry(0.2, 0.55, 15.5, 5, 1, true).translate(0, 7.75, 0)), (c, x, py) => c.setRGB(0.07 - py * 0.002, 0.05 - py * 0.0015, 0.05)));
      return mergeGeometries(parts);
    };
    // --- maple: crimson canopy blobs (desaturated), near the shrines only
    const buildMaple = () => {
      const parts = [paint(nonIndexed(new THREE.CylinderGeometry(0.16, 0.34, 4.2, 6).translate(0, 2.1, 0)), (c) => c.setRGB(0.05, 0.035, 0.04))];
      const rr = rng(3);
      for (let i = 0; i < 5; i++) {
        const b = new THREE.IcosahedronGeometry(1.6 + rr() * 0.9, 1); const p = b.attributes.position;
        for (let j = 0; j < p.count; j++) { const f = 1 + (rr() - 0.5) * 0.3; p.setXYZ(j, p.getX(j) * f, p.getY(j) * f * 0.78, p.getZ(j) * f); }
        b.translate((rr() - 0.5) * 2.6, 4.3 + rr() * 1.6, (rr() - 0.5) * 2.6);
        parts.push(paint(nonIndexed(b), (c, x, y) => { const k = clamp((y - 3) / 4); c.setRGB(0.1 + k * 0.08, 0.018 + k * 0.012, 0.03 + k * 0.01); }));
      }
      return mergeGeometries(parts);
    };
    // --- gnarled dead tree
    const buildDead = () => {
      const rr = rng(8), parts = [];
      const limb = (x, y, z, len, rad, ax, az, depth) => {
        const g = new THREE.CylinderGeometry(rad * 0.62, rad, len, 5); g.translate(0, len / 2, 0); g.rotateZ(az); g.rotateX(ax); g.translate(x, y, z);
        parts.push(paint(nonIndexed(g), (c) => c.setRGB(0.05, 0.045, 0.055)));
        if (depth > 0) for (let i = 0; i < 2; i++) {
          const nx = ax + (rr() - 0.5) * 1.5, nz = az + (rr() - 0.5) * 1.5;
          limb(x + Math.sin(-az) * len * 0.9, y + Math.cos(az) * Math.cos(ax) * len * 0.9, z + Math.sin(ax) * len * 0.9, len * 0.7, rad * 0.6, nx, nz, depth - 1);
        }
      };
      limb(0, 0, 0, 3.2, 0.3, 0.06, 0.04, 3);
      return mergeGeometries(parts);
    };
    // --- bamboo
    const buildBamboo = () => paint(nonIndexed(new THREE.CylinderGeometry(0.045, 0.07, 10, 5).translate(0, 5, 0)), (c, x, y) => c.setRGB(0.035 + y * 0.002, 0.06 + y * 0.004, 0.035));

    const cedarNear = buildCedar(5, true, 6), cedarFar = buildCedar(3, false, 5), maple = buildMaple(), dead = buildDead(), bamboo = buildBamboo();
    const place = (geo, count, gen, kind, opt) => {
      const items = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const t = gen(); if (!t) continue;
        const [x, z, sx, sy] = t;
        e.set((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06); q.setFromEuler(e);
        const m = new THREE.Matrix4().compose(v.set(x, groundY(x, z) - 0.25, z), q, sc.set(sx, sy, sx));
        items.push({ m, c: new THREE.Color().setHSL(0.45 + r() * 0.22, 0.12 + r() * 0.14, 0.7 + r() * 0.5) });
      }
      this.chunkInstances(geo, kind === 'bamboo' ? M.bamboo : M.foliage, items, { w: kind === 'bamboo' ? 0.8 : 1, ...opt });
    };
    const forest = (minX, maxX, zMin, zMax) => () => {
      for (let tries = 0; tries < 12; tries++) {
        const z = zMax - r() * (zMax - zMin), x = (r() < 0.5 ? -1 : 1) * (minX + Math.pow(r(), 1.3) * (maxX - minX));
        if (this.blocked(x, z, 1.5)) continue;
        // clumps and clearings so the trunks never read as a grid
        const cl = fbmJS(x * 0.05 + 3, z * 0.05, 2);
        if (cl < 0.36 + (Math.abs(x) < 14 ? 0.12 : 0)) continue;
        const h = 0.7 + r() * 0.95;
        return [x, z, h * (0.75 + r() * 0.45), h * (0.9 + r() * 0.5)];
      }
      return null;
    };
    place(cedarNear, Math.round(520 * d), forest(8.5, 48, -240, 40), null, { ahead: 125, behind: 50 });
    place(cedarFar, Math.round(820 * d), forest(40, 150, -300, 60), null, { ahead: 190, behind: 60 });
    place(maple, Math.round(26 * d), () => { for (let i = 0; i < 8; i++) { const z = 12 - r() * 60, x = (r() < 0.5 ? -1 : 1) * (9 + r() * 22); if (!this.blocked(x, z, 1.5)) { const s = 0.9 + r() * 0.6; return [x, z, s, s]; } } return null; });
    place(dead, Math.round(44 * d), () => { for (let i = 0; i < 8; i++) { const a = r() * 6.28, rad = 17 + r() * 30, z = -78 + Math.sin(a) * rad, x = Math.cos(a) * rad; if (!this.blocked(x, z, 1.5) && Math.abs(x) > 8) { const s = 1 + r() * 1.5; return [x, z, s, s * (1 + r() * 0.5)]; } } return null; });
    place(dead, Math.round(30 * d), () => { for (let i = 0; i < 8; i++) { const z = -125 - r() * 70, x = (r() < 0.5 ? -1 : 1) * (11 + r() * 25); if (!this.blocked(x, z, 1.5)) { const s = 1.2 + r() * 1.5; return [x, z, s, s]; } } return null; });
    place(bamboo, Math.round(520 * d), () => { const gx = (r() < 0.5 ? -1 : 1), cz = [-8, -34, 10][Math.floor(r() * 3)], cx = gx * 30; const x = cx + (r() - 0.5) * 20, z = cz + (r() - 0.5) * 16; if (this.blocked(x, z, 1)) return null; const s = 0.9 + r() * 0.8; return [x, z, s, s * (0.8 + r() * 0.6)]; }, 'bamboo', { ahead: 100, behind: 40 });
  }

  buildGroundCover() {
    const M = mats();
    const r = rng(314);
    const blade = (h, w, lean, seed) => {
      const g = new THREE.BufferGeometry();
      const rr = rng(seed);
      const pos = [], idx = [], col = [];
      for (let b = 0; b < 3; b++) {
        const a = rr() * 6.28, ox = (rr() - 0.5) * 0.18, oz = (rr() - 0.5) * 0.18, hh = h * (0.6 + rr() * 0.6), lx = Math.cos(a) * lean * rr(), lz = Math.sin(a) * lean * rr();
        const base = pos.length / 3;
        const cx = Math.cos(a + 1.57) * w, cz = Math.sin(a + 1.57) * w;
        pos.push(ox - cx, 0, oz - cz, ox + cx, 0, oz + cz, ox + lx * 0.5, hh * 0.55, oz + lz * 0.5, ox + lx, hh, oz + lz);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        col.push(0.02, 0.035, 0.025, 0.02, 0.035, 0.025, 0.045, 0.085, 0.05, 0.06, 0.11, 0.06);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const N = Math.round(2600 * this.density);
    const items = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const z = 10 - r() * 172, x = (r() < 0.5 ? -1 : 1) * (4.6 + Math.pow(r(), 1.6) * 15);
      if (Math.hypot(x, z + 78) < 11.5) continue;
      if (z < -126 && z > -180 && Math.abs(x) < 5) continue;
      q.setFromEuler(e.set(0, r() * 6.28, 0));
      const s = 0.8 + r() * 1.3;
      items.push({ m: new THREE.Matrix4().compose(v.set(x, groundY(x, z) - 0.04, z), q, sc.set(s, s * (0.6 + r() * 0.6), s)) });
    }
    this.chunkInstances(blade(0.3, 0.04, 0.1, 4), M.grass, items, { ahead: 55, behind: 20 });
  }

  buildTorii() {
    // pillars at +-2.7 stay clear of every camera path in cinema.js; the posts that used to stand at z=-48/-118 sat on
    // the gate and stair shot lines, so those gates now stand a little off them
    const zs = [-12, -24, -36, -42, -60, -96, -106, -112];
    zs.forEach((z, i) => {
      const t = makeTorii(1 + (i > 4 ? 0.2 : 0));
      t.position.set(0, terrainY(z), z);
      this.root.add(t);
    });
    // great gate with the Lantern Warden
    const gate = makeTorii(1.9, 'lacquerDeep');
    gate.position.set(0, terrainY(-136), -136);
    this.root.add(gate);
    const M = mats();
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.3), M.darkWood);
    sign.position.set(0, terrainY(-136) + 10.4, -136);
    this.root.add(sign);
    this.bigGate = gate;
  }

  buildShrines() {
    const M = mats();
    const hall = makeHall();
    hall.position.set(0, 0, 14);
    hall.rotation.y = Math.PI;
    this.root.add(hall);
    // veranda the pilgrim wakes on
    const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 9), M.wood);
    deck.position.set(0, 0.1, 2.5);
    this.root.add(deck);
    // paper lanterns under the eaves: warm, but kept dim so they glow rather than blaze
    const paper = new THREE.MeshBasicMaterial({ map: paperTexture('#c98a52'), color: new THREE.Color(1.25, 0.82, 0.55), toneMapped: false });
    for (let i = -5; i <= 5; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), paper);
      l.scale.y = 1.3;
      l.position.set(i * 1.1, 4.0 + Math.sin(i) * 0.08, 6.7);
      this.root.add(l);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4), M.darkWood);
      cord.position.set(i * 1.1, 4.6, 6.7);
      this.root.add(cord);
    }
    this.hall = hall;
  }

  /** Hinomori: farmhouses, fences, a well and strings of paper lanterns along the first stretch of the road */
  buildVillage() {
    const M = mats();
    const r = rng(1311);
    const spots = [
      [-12.5, 6.5, 1], [12.8, 4.5, -1], [12.2, -26, -1], [-12.4, -17, 1], [-12.6, -38, 1], [12.4, -40, -1],
    ];
    spots.forEach(([x, z, side], i) => {
      const h = makeMinka(6.8 + r() * 2.2, 5.2 + r() * 1.2, 2.9 + r() * 0.4, i + 3);
      h.position.set(x, groundY(x, z), z);
      h.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(h);
      const f = new THREE.Mesh(fenceGeo(7.2), M.wood);
      f.position.set(x - side * 5.6, groundY(x, z), z - 5.2 * (i % 2 ? 1 : -1));
      f.rotation.y = Math.PI / 2;
      this.root.add(f);
    });
    // well
    const wellG = new THREE.Group();
    const wallM = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.9, 10, 1, true), M.stone);
    const wellWater = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0x050810, roughness: 0.05, metalness: 0.2 }));
    wellWater.position.y = 0.45;
    wellG.add(wallM, wellWater);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(box(0.14, 2.1, 0.14, 0, 1.05, 0), M.darkWood); p.position.set(s * 0.9, 0.4, 0); wellG.add(p); }
    const wr = new THREE.Mesh(archBeam(2.8, 0.18, 0.5, 0.12), M.roof); wr.position.set(0, 2.55, 0); wellG.add(wr);
    wellG.position.set(7.2, 0.45, -18); this.root.add(wellG);
    // jizo statues with red bibs along the verge
    for (const [x, z] of [[-4.6, -8], [4.8, -30], [-5.0, -54], [4.6, -64]]) {
      const j = new THREE.Group();
      j.add(new THREE.Mesh(box(0.7, 0.35, 0.7, 0, 0.18, 0), M.stoneDark));
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.8, 8), M.stone); body.position.y = 0.75; j.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), M.stone); head.position.y = 1.32; j.add(head);
      const bib = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 8), M.lacquer); bib.position.y = 1.02; j.add(bib);
      j.position.set(x, groundY(x, z), z); this.root.add(j);
    }
    // catenary strings of lanterns across the road, high and dim
    const cordMat = new THREE.MeshBasicMaterial({ color: 0x15100e });
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.46, 0.22), toneMapped: false });
    for (const z of [-4, -20, -32]) {
      const pts = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector3(-11.5 + 23 * t, 5.6 - Math.sin(Math.PI * t) * 0.9, z)); }
      this.root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 4), cordMat));
      for (let i = 1; i < 14; i += 1) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), bulbMat); b.scale.y = 1.3; b.position.copy(pts[i]).add(new THREE.Vector3(0, -0.35, 0)); this.root.add(b); }
    }
  }

  buildLanterns() {
    const r = rng(5);
    const place = (x, z) => {
      const l = makeLantern(this.fireMat);
      const y = groundY(x, z);
      l.position.set(x, y, z);
      l.rotation.y = r() * 0.5;
      this.root.add(l);
      this.glowItems.push({ x, y: y + 1.9, z, sx: 3.4, r: 0.55, g: 0.27, b: 0.11 });
      this.lanterns.push(new THREE.Vector3(x, y + 1.9, z));
    };
    // x = +-5.2 keeps the posts well outside every authored camera lane (cinema shots swing out to x = 4.8)
    for (let z = 2; z > -176; z -= 8) { place(-5.2, z); place(5.2, z - 4); }
    // beast clearing ring
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      place(Math.cos(a) * 11.2, -78 + Math.sin(a) * 11.2);
    }
  }

  buildStairs() {
    const M = mats();
    const n = 40;
    const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(5.8, 0.5, 1.08), M.paving, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const z = -132 - i - 0.5;
      m.makeTranslation(0, terrainY(z) - 0.06, z);
      steps.setMatrixAt(i, m);
    }
    this.root.add(steps);
    // a warm lamp-lit nosing on every tread, so the flight reads as steps and pulls the eye up toward the eclipse
    const nose = new THREE.InstancedMesh(new THREE.BoxGeometry(5.5, 0.035, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.55, 0.25), fog: true }), n);
    for (let i = 0; i < n; i++) { const z = -132 - i - 0.05; m.makeTranslation(0, terrainY(z) + 0.2, z); nose.setMatrixAt(i, m); }
    this.root.add(nose);
    // stone retaining walls and posts follow the slope on both sides
    const ang = Math.atan2(13, 40);
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(box(0.7, 1.1, 41.5, 0, 0, 0), M.stoneDark);
      wall.rotation.x = ang; wall.position.set(s * 3.4, terrainY(-152) + 0.35, -152);
      this.root.add(wall);
      for (let i = 0; i < 9; i++) {
        const z = -134 - i * 4.6;
        const post = new THREE.Mesh(box(0.5, 1.5, 0.5, 0, 0, 0), M.stone);
        post.position.set(s * 3.4, terrainY(z) + 1.15, z); this.root.add(post);
        const cap = new THREE.Mesh(box(0.7, 0.16, 0.7, 0, 0, 0), M.stoneDark);
        cap.position.set(s * 3.4, terrainY(z) + 1.98, z); this.root.add(cap);
      }
    }
    // rows of paper talismans on cords above the steps
    const tal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.88, 0.78), side: THREE.DoubleSide });
    const sealRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.06, 0.05), side: THREE.DoubleSide });
    const rope = std(0x261812, { roughness: 1 });
    for (let i = 0; i < 14; i++) {
      const z = -134 - i * 1.5;
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.78), tal);
        t.position.set(s * 3.1, terrainY(z) + 2.2, z);
        t.rotation.y = Math.PI / 2;
        const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.3), sealRed);
        seal.position.set(s * 3.1 + s * 0.005, terrainY(z) + 2.25, z);
        seal.rotation.y = Math.PI / 2;
        this.root.add(t, seal);
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 4), rope);
        cord.rotation.x = Math.PI / 2;
        cord.position.set(s * 3.1, terrainY(z) + 2.7, z);
        this.root.add(cord);
      }
    }
  }

  buildSummit() {
    const M = mats();
    const y = 18;
    const arena = new THREE.Mesh(new THREE.CylinderGeometry(16, 17.5, 0.8, 64), M.paving);
    arena.position.set(0, y - 0.45, -184);
    this.root.add(arena);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(16.6, 0.55, 6, 72), M.rock);
    lip.rotation.x = Math.PI / 2; lip.position.set(0, y - 0.1, -184); lip.scale.set(1, 1, 0.8);
    this.root.add(lip);
    const hall = makeHall({ w: 22, d: 12, h: 6.5, roofH: 5 });
    hall.position.set(0, y - 0.1, -206);
    this.root.add(hall);
    const gate = makeTorii(1.5, 'lacquer');
    gate.position.set(0, y, -174);
    this.root.add(gate);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const l = makeLantern(this.fireMat);
      const x = Math.cos(a) * 14.5;
      const z = -184 + Math.sin(a) * 14.5;
      l.position.set(x, y, z);
      this.root.add(l);
      this.lanterns.push(new THREE.Vector3(x, y + 1.9, z));
      this.glowItems.push({ x, y: y + 1.9, z, sx: 3.4, r: 0.55, g: 0.27, b: 0.11 });
    }
    // bell pavilion
    const pav = new THREE.Group();
    for (const [px, pz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 5, 10), M.lacquer);
      p.position.set(px, 2.5, pz);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.3, 8), M.stoneDark); foot.position.set(px, 0.15, pz);
      pav.add(p, foot);
    }
    const base = new THREE.Mesh(box(5.4, 0.3, 5.4, 0, 0, 0), M.stoneDark); base.position.y = 0.1; pav.add(base);
    const { roof } = curvedRoof(5.6, 4.6, 1.6, { ov: 1.1, thick: 0.3, lift: 0.3 });
    const r1 = new THREE.Mesh(roof, M.roof); r1.position.y = 5.1;
    const beam = new THREE.Mesh(box(4.6, 0.3, 0.3, 0, 0, 0), M.darkWood); beam.position.y = 5;
    pav.add(r1, beam);
    this.bellPivot = new THREE.Group();
    this.bellPivot.position.y = 5;
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 1.9, 24, 1, true),
      std(0x6a5530, { metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide }));
    bell.position.y = -1.3;
    const bellTop = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), bell.material);
    bellTop.position.y = -0.35;
    this.bellGlow = glowSprite(0xffc070, 4, 0);
    this.bellGlow.position.y = -1.6;
    this.bellPivot.add(bell, bellTop, this.bellGlow);
    pav.add(this.bellPivot);
    pav.position.set(9.5, y, -180);
    pav.rotation.y = -0.5;
    this.root.add(pav);
    this.bellPos = new THREE.Vector3(9.5, y + 3.7, -180);
    this.bellPavilion = pav;
  }

  buildGlows() {
    lampGlowMat();
    this.glows = makeBillboards(LAMP_TEX, this.glowItems, { flick: 0.6 });
    this.root.add(this.glows);
    // warm pools of lantern light on the ground and cold moon shafts through the cedars: one draw call each
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: LAMP_TEX, color: new THREE.Color(0.5, 0.25, 0.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, fog: false }), this.glowItems.length);
    const m = new THREE.Matrix4();
    this.glowItems.forEach((g, i) => { const gy = Math.max(groundY(g.x, g.z), terrainY(g.z)); pool.setMatrixAt(i, m.makeScale(8.5, 1, 8.5).setPosition(g.x, gy + 0.07, g.z)); });
    pool.frustumCulled = false; pool.renderOrder = 2;
    this.root.add(pool);
    this.pools = pool;
    const c = document.createElement('canvas'); c.width = 32; c.height = 128;
    const g2 = c.getContext('2d');
    for (let y = 0; y < 128; y++) { const t = y / 127, a = Math.pow(Math.sin(Math.PI * t), 1.4); for (let x = 0; x < 32; x++) { const u = (x - 15.5) / 16, gx = Math.exp(-u * u * 3.2); g2.fillStyle = `rgba(255,255,255,${(a * gx).toFixed(3)})`; g2.fillRect(x, y, 1, 1); } }
    const stex = new THREE.CanvasTexture(c);
    const r = rng(6161), items = [];
    for (let i = 0; i < 26; i++) {
      const z = 20 - (i / 26) * 250 + (r() - 0.5) * 8, side = r() < 0.5 ? -1 : 1, x = side * (9 + r() * 22);
      if (z < -178 || (Math.hypot(x, z + 78) < 13)) continue;
      const w = 5 + r() * 7, h = 34 + r() * 14, gy = Math.max(groundY(x, z), terrainY(z));
      const warm = r() < 0.22;
      items.push({ x, y: gy + h * 0.42, z, w, h, rot: side * (0.12 + r() * 0.22), yaw: (r() - 0.5) * 0.8, c: warm ? [0.34, 0.11, 0.1] : [0.16, 0.22, 0.42] });
    }
    const sm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { map: { value: stex }, uTime: { value: 0 }, uAmt: { value: 1 } },
      vertexShader: 'uniform float uTime; varying vec2 vUv; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix*instanceMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; vUv = uv; vC = instanceColor; float d = -mv.z; float ph = instanceMatrix[3].x*.7 + instanceMatrix[3].z*.31; vA = (.6 + .4*sin(uTime*.35 + ph)) * smoothstep(2., 14., d) * (1. - smoothstep(60., 170., d)); }',
      fragmentShader: 'uniform sampler2D map; uniform float uAmt; varying vec2 vUv; varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, texture2D(map, vUv).a * vA * uAmt); }',
    }), items.length);
    const e = new THREE.Euler(), q = new THREE.Quaternion(), col = new THREE.Color();
    items.forEach((it, i) => { q.setFromEuler(e.set(0, it.yaw, it.rot)); sm.setMatrixAt(i, m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.w, it.h, 1))); sm.setColorAt(i, col.setRGB(...it.c)); });
    sm.frustumCulled = false; sm.renderOrder = 3;
    this.root.add(sm);
    this.shafts = sm;
  }

  /** Low drifting mist banks: lit from behind by the horizon, give the road its depth */
  buildMist() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const rr = rng(77);
    for (let i = 0; i < 26; i++) {
      const x = 30 + rr() * 68, y = 34 + rr() * 60, rad = 22 + rr() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const r = rng(404);
    const N = Math.round(40 * this.density);
    const items = [];
    this.mistBase = [];
    for (let i = 0; i < N; i++) {
      const z = 30 - (i / N) * 270 + (r() - 0.5) * 10;
      const side = r() < 0.55 ? -1 : 1;
      const x = side * (7 + r() * 38) * (r() < 0.25 ? 0.2 : 1);
      const sz = 22 + r() * 30;
      const gy = Math.max(groundY(x, z), terrainY(z));
      items.push({ x, y: gy + sz * 0.22 + 1.2, z, sx: sz * 1.5, sy: sz * 0.7, r: 0, g: 0, b: 0 });
      this.mistBase.push(0.12 + r() * 0.11);
    }
    this.mist = makeBillboards(tex, items, { flick: 0 });
    this.root.add(this.mist);
  }

  /** Wind-blown petals over the village, dull leaves in the forest, grey ash on the climb: gentle motion in the mid-ground */
  buildLeaves() {
    const N = Math.round(220 * this.density);
    const base = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const r = prng(1234);
    for (let i = 0; i < N; i++) {
      base[i * 3] = r() * 50; base[i * 3 + 1] = r() * 20; base[i * 3 + 2] = r() * 50; seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.leafMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uDawn: { value: 0 }, uZone: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; varying float vS; varying float vA;
        void main(){
          vec3 p = position + vec3(uTime*(1.2+seed), -uTime*(.55+seed*.5) + sin(uTime*1.6+seed*40.)*.6, sin(uTime*.9+seed*25.)*1.4);
          vec3 size = vec3(50.,20.,50.);
          p = mod(p - uCam + size*.5, size) - size*.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min((6. + seed*7.) * (20. / -mv.z), 22.);
          vS = seed; vA = smoothstep(1.5, 7., -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDawn, uZone; varying float vS; varying float vA;
        void main(){
          vec2 q = gl_PointCoord - .5; float a = uTime*(1.5+vS*2.) + vS*20.;
          q = mat2(cos(a),-sin(a),sin(a),cos(a)) * q;
          float d = length(q * vec2(1.0, 2.0));
          float m = 1. - smoothstep(.2, .3, d);
          vec3 petal = mix(vec3(.74,.5,.58), vec3(.86,.74,.78), fract(vS*5.));
          vec3 leaf = mix(vec3(.56,.3,.2), vec3(.7,.48,.22), fract(vS*5.));
          vec3 ash = vec3(.78,.76,.86);
          vec3 col = mix(mix(petal, leaf, smoothstep(.2,.6,uZone)), ash, smoothstep(1.2,1.8,uZone));
          col = mix(col, vec3(.95,.76,.78), uDawn*.6);
          gl_FragColor = vec4(col, m * vA * .42); // soft, pale motes: dark opaque discs read as black holes against the bright fog
        }`,
    });
    this.leaves = new THREE.Points(geo, this.leafMat);
    this.leaves.frustumCulled = false;
    this.scene.add(this.leaves);
  }

  buildEmbers() {
    const N = Math.round(210 * this.density);
    const base = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const r = prng(99);
    for (let i = 0; i < N; i++) {
      base[i * 3] = r() * 60;
      base[i * 3 + 1] = r() * 24;
      base[i * 3 + 2] = r() * 60;
      seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.emberMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(0.95, 0.4, 0.2) }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; uniform float uScale; varying float vA;
        void main(){
          vec3 p = position + vec3(sin(uTime*.4+seed*30.)*1.2, uTime*(.5+seed*.9), cos(uTime*.3+seed*20.)*1.2);
          vec3 size = vec3(60.,24.,60.);
          p = mod(p - uCam + size*.5, size) - size*.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min((2.4 + seed*3.4) * uScale * (22. / -mv.z), 11.);
          vA = smoothstep(2.2, 9., -mv.z) * (1. - smoothstep(34., 60., -mv.z)) * (0.3 + .7*fract(seed*7. + uTime*.2)) * step(.38, seed);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vA;
        void main(){ float d = length(gl_PointCoord-.5); float a = 1. - smoothstep(0., .5, d); gl_FragColor = vec4(uTint*1.15, a*a*vA*.55); }`,
    });
    this.embers = new THREE.Points(geo, this.emberMat);
    this.embers.frustumCulled = false;
    this.scene.add(this.embers);
  }

  /** fine cold ash drifting down through the beams of light */
  buildAsh() {
    const N = Math.round(340 * this.density);
    const base = new Float32Array(N * 3), seed = new Float32Array(N), r = prng(555);
    for (let i = 0; i < N; i++) { base[i * 3] = r() * 80; base[i * 3 + 1] = r() * 28; base[i * 3 + 2] = r() * 80; seed[i] = r(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.ashMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; varying float vA;
        void main(){
          vec3 p = position + vec3(uTime*(.35+seed*.4) + sin(uTime*.5+seed*50.)*.8, -uTime*(.28+seed*.3), sin(uTime*.4+seed*33.)*.9);
          vec3 size = vec3(80.,28.,80.);
          p = mod(p - uCam + size*.5, size) - size*.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min((1.8 + seed*2.6) * (26. / -mv.z), 6.);
          vA = smoothstep(2., 8., -mv.z) * (1. - smoothstep(30., 70., -mv.z)) * (.25 + seed*.5);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(.58,.58,.7), (1.-smoothstep(.1,.5,d)) * vA); }`,
    });
    this.ash = new THREE.Points(geo, this.ashMat);
    this.ash.frustumCulled = false;
    this.scene.add(this.ash);
  }


  /** low spirit-lights drifting at knee height: a different colour each act, they give the ground depth and parallax */
  buildWisps() {
    const N = Math.round(150 * this.density);
    const base = new Float32Array(N * 3), seed = new Float32Array(N), r = prng(313);
    for (let i = 0; i < N; i++) { base[i * 3] = r() * 56; base[i * 3 + 1] = r(); base[i * 3 + 2] = r() * 56; seed[i] = r(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.wispMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(0.3, 0.95, 0.85) }, uAmt: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; varying float vA;
        void main(){
          vec3 p = position;
          p.x += sin(uTime*.23 + seed*40.)*2.2 + uTime*.12; p.z += cos(uTime*.19 + seed*27.)*2.2;
          vec3 size = vec3(56.,1.,56.);
          p.xz = mod(p.xz - uCam.xz + size.xz*.5, size.xz) - size.xz*.5 + uCam.xz;
          p.y = uCam.y - 1.5 + 0.2 + seed*3.4 + sin(uTime*.8 + seed*60.)*.35;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min((9. + seed*12.) * (22. / -mv.z), 34.);
          float tw = .55 + .45*sin(uTime*(1.1+seed*1.7) + seed*80.);
          vA = smoothstep(1.5, 5., -mv.z) * (1. - smoothstep(22., 30., -mv.z)) * tw * (.35 + seed*.65);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; uniform float uAmt; varying float vA;
        void main(){ float d = length(gl_PointCoord-.5); float core = 1. - smoothstep(0., .14, d); float halo = 1. - smoothstep(0., .5, d);
          gl_FragColor = vec4(uTint * (halo*halo*1.3 + core*2.2), (halo*halo*.8 + core) * vA * uAmt); }`,
    });
    this.wisps = new THREE.Points(geo, this.wispMat);
    this.wisps.frustumCulled = false;
    this.wisps.visible = this.quality !== 'low';
    this.scene.add(this.wisps);
  }

  /** thin slanting rain-mist streaks around the camera (the soundscape already has rain on stone) */
  buildRain() {
    const N = Math.round(420 * this.density);
    const pos = new Float32Array(N * 6), end = new Float32Array(N * 2), r = rng(808);
    for (let i = 0; i < N; i++) {
      const x = r() * 36, y = r() * 22, z = r() * 36;
      pos.set([x, y, z, x, y, z], i * 6); end[i * 2] = 0; end[i * 2 + 1] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('endk', new THREE.BufferAttribute(end, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float endk; uniform float uTime; uniform vec3 uCam; varying float vA;
        void main(){
          float s = fract(sin(dot(position.xz, vec2(12.9,78.2)))*43758.5);
          vec3 p = position + vec3(uTime*1.6, -uTime*(15.+s*6.), uTime*.4);
          vec3 size = vec3(36.,22.,36.);
          p = mod(p - uCam + size*.5, size) - size*.5 + uCam;
          p += vec3(-.09, .85, -.02) * endk * (.8 + s*.5);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          vA = (1. - endk*.7) * smoothstep(.8, 4., -mv.z) * (1. - smoothstep(14., 34., -mv.z));
        }`,
      fragmentShader: 'uniform float uAmt; varying float vA; void main(){ gl_FragColor = vec4(.62,.68,.88, vA * .26 * uAmt); }',
    });
    this.rain = new THREE.LineSegments(geo, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = this.quality !== 'low' && !this.phone;
    this.scene.add(this.rain);
  }

  setMood(level, snap = false, id = null) {
    this.level = level;
    this.gradeT = makeGrade(id); if (snap) this.grade = makeGrade(id);
    this.moodTarget = MOODS[level] || MOODS[1];
    const t = this.moodTarget;
    this.tgt = { fog: this.gradeT.fogColT || new THREE.Color(t.fog), amb: new THREE.Color(t.amb), hemiSky: new THREE.Color(t.hemiSky), hemiGround: new THREE.Color(t.hemiGround), key: new THREE.Color(t.key), fill: new THREE.Color(t.fill), hz: new THREE.Vector3(...t.horizon), zn: new THREE.Vector3(...t.zenith) };
    const o = this.gradeT.ovr; // chapter-specific light palette over the act mood (the finale is gold/bone, not the Warden's violet)
    if (o) {
      ['amb', 'hemiSky', 'hemiGround', 'key', 'fill'].forEach((n) => { if (o[n] != null) this.tgt[n] = new THREE.Color(o[n]); });
      if (o.horizon) this.tgt.hz = new THREE.Vector3(...o.horizon);
      if (o.zenith) this.tgt.zn = new THREE.Vector3(...o.zenith);
    }
    if (snap) { this.applyMood(1); this.grow = t.grow ?? 0; }
  }

  applyMood(k) {
    const t = this.moodTarget;
    const m = this.mood;
    m.density = lerp(m.density, t.density * this.gradeT.fogMul, k);
    const G = this.grade, GT = this.gradeT;
    ['sat', 'lift', 'contrast', 'rays', 'bloom', 'thr', 'vig', 'expo', 'shaft'].forEach((n) => { G[n] = lerp(G[n], GT[n], k); });
    GRADE_KEYS.forEach((n) => G[n].lerp(GT[n], k));
    const g = this.tgt;
    this.fogColor.lerp(g.fog, k);
    this.ambient.color.lerp(g.amb, k);
    this.hemi.color.lerp(g.hemiSky, k);
    this.hemi.groundColor.lerp(g.hemiGround, k);
    this.key.color.lerp(g.key, k);
    this.fill.color.lerp(g.fill, k);
    this.skyMat.uniforms.uHorizon.value.lerp(g.hz, k);
    this.skyMat.uniforms.uZenith.value.lerp(g.zn, k);
    const tg = t.grow ?? 0;
    this.grow += (tg - this.grow) * Math.min(1, k * 0.5); // the eclipse deepens slowly between chapters
  }

  /** a boss phase change / big beat: weather and light surge, then settle (damped each frame in update) */
  surge(a = 1) { this.phaseK = Math.max(this.phaseK, a); this.gust = Math.max(this.gust, a); }

  swingBell(amount) { this.bellPivot.rotation.z = amount; this.bellGlow.material.opacity = clamp(Math.abs(amount) * 2.5); }

  /** lantern lights follow the camera so a few point lights light the whole road */
  update(dt, time, cam, { dawn = 0, domain = 0, eclipse = 1, pulse = 0, foePos = null, foeColor = 0xff3a3a, foePower = 0 } = {}) {
    this.time = time;
    this.applyMood(Math.min(1, dt * 1.4));
    this.phaseK *= Math.exp(-dt * 0.7); this.gust *= Math.exp(-dt * 1.6);
    const pk = Math.min(1, this.phaseK), mt = this.moodTarget || MOODS[1];
    this.dawn = dawn;
    this.domain = domain;
    const u = this.skyMat.uniforms;
    u.uTime.value = time;
    u.uDawn.value = dawn;
    u.uDomain.value = domain;
    u.uEclipse.value = eclipse;
    u.uPulse.value = pulse + pk * 0.8;
    u.uGrow.value = this.grow;
    this.sky.position.copy(cam);
    const zone = cam.z > -62 ? 0 : cam.z > -126 ? 0.6 : 1.8;
    this.leafMat.uniforms.uTime.value = time;
    this.leafMat.uniforms.uCam.value.copy(cam);
    this.leafMat.uniforms.uDawn.value = dawn;
    this.leafMat.uniforms.uZone.value = lerp(this.leafMat.uniforms.uZone.value, zone, Math.min(1, dt * 0.8));
    this.emberMat.uniforms.uTime.value = time;
    this.emberMat.uniforms.uCam.value.copy(cam);
    this.emberMat.uniforms.uScale.value = lerp(this.emberMat.uniforms.uScale.value, (mt.ember ?? 1) * (1 + pk * 0.6), Math.min(1, dt * 1.5));
    this.ashMat.uniforms.uTime.value = time;
    this.ashMat.uniforms.uCam.value.copy(cam);
    if (this.wispMat) {
      const wu = this.wispMat.uniforms, wc = mt.wisp || [0.3, 0.95, 0.85];
      wu.uTime.value = time; wu.uCam.value.copy(cam);
      wu.uTint.value.lerp(this._t.c2.setRGB(wc[0], wc[1], wc[2]), Math.min(1, dt * 1.2));
      wu.uAmt.value = lerp(wu.uAmt.value, (mt.wispAmt ?? 1) * (1 - dawn * 0.7) * (1 - domain) * (1 + pk * 0.5), Math.min(1, dt * 1.5));
    }
    this.rainMat.uniforms.uTime.value = time;
    this.rainMat.uniforms.uCam.value.copy(cam);
    this.rainMat.uniforms.uAmt.value = (1 - dawn * 0.9) * (1 - domain) * (mt.rain ?? 1) * (1 + pk * 0.5);
    WIND.uWind.value = time;
    if (this.clearEmbers) {
      this.clearEmbers.material.uniforms.uTime.value = time;
      this.clearEmbers.visible = Math.abs(cam.z + 78) < 140;
      this.crackGlow.visible = this.clearEmbers.visible; this.crackGlow.material.uniforms.uTime.value = time;
      this.scorchMat.color.setScalar(0.85 + 0.12 * Math.sin(time * 1.3));
    }
    SURF_U.uSurfTime.value = time;
    SURF_U.uWet.value = 0.85 - dawn * 0.35;
    SURF_U.uSkyH.value.copy(u.uHorizon.value).lerp(DAWN_H, dawn);
    SURF_U.uSkyZ.value.copy(u.uZenith.value).lerp(DAWN_Z, dawn);
    SURF_U.uEclipseK.value = 1 - dawn * 0.4 + pulse * 0.5;

    const fog = this.scene.fog;
    fog.color.copy(this.fogColor).lerp(this._t.dawnCol, dawn * 0.85).lerp(this.grade.domCol, domain * 0.92);
    fog.density = this.mood.density * (1 - dawn * 0.4) * (1 + domain * 0.5) * (1 + pk * 0.18);
    const sky = this.skyFlash || 0; // lightning in the clouds lights the whole scene for a moment
    this.ambient.intensity = this.grade.expo * (0.85 + dawn * 1.0 + sky * 0.8) * (1 + smooth(-100, -176, cam.z) * 0.12);
    this.hemi.intensity = this.grade.expo * (1.0 + dawn * 1.1 - domain * 0.35) + sky * 1.5;
    this.key.intensity = (1.25 + dawn * 1.3 - domain * 0.8) * (0.7 + this.grade.expo * 0.3) * (1 + pk * 0.55 + this.grow * 0.12);
    this.fill.intensity = (0.95 + sky * 0.8) * (1 - domain * 0.7) + dawn * 0.5;
    // rim: mostly the cold fill colour, warmed by the key (eclipse red) as the fight nears the summit; dimmer in the domain
    RIM.uCol.value.copy(this.fill.color).lerp(this.key.color, 0.35 + 0.25 * smooth(-60, -176, cam.z)).multiplyScalar(0.9 + dawn * 0.6);
    RIM.uAmt.value = (this.phone ? 0.3 : 0.4) * (1 - domain * 0.35);

    // mist banks thin out when close, so they never wall the camera in
    const T = this._t, ic = this.mist.instanceColor, ia = ic.array;
    T.c1.copy(this.fogColor).multiplyScalar(2.6);
    const mk = (this.mistK ?? 1) * (1 - dawn * 0.4) * (1 - domain);
    for (let i = 0, n = this.mistBase.length; i < n; i++) {
      const dx = this.mist.instanceMatrix.array[i * 16 + 12] - cam.x, dz = this.mist.instanceMatrix.array[i * 16 + 14] - cam.z;
      const dist = Math.hypot(dx, dz);
      const o = this.mistBase[i] * smooth(10, 34, dist) * (1 - smooth(120, 220, dist)) * mk * (this.mistK < 1 && i % 2 ? 0 : 1);
      ia[i * 3] = (T.c1.r + 0.04) * o; ia[i * 3 + 1] = (T.c1.g + 0.02) * o; ia[i * 3 + 2] = (T.c1.b + 0.03) * o;
    }
    ic.needsUpdate = true;
    this.mist.material.uniforms.uTime.value = time;
    this.glows.material.uniforms.uTime.value = time;
    this.shafts.material.uniforms.uTime.value = time;
    this.shafts.material.uniforms.uAmt.value = 0.7 * this.grade.shaft * (mt.shaft ?? 1) * (1 - dawn * 0.8) * (1 - domain) * (1 + pk * 0.8);
    // zone culling along the road: higher up the mist is thinner, so the view distance grows with altitude
    const rk = (1 + smooth(2, 16, cam.y) * 1.3) * (this.quality === 'low' ? 0.72 : 1);
    for (let i = 0, n = this.zones.length; i < n; i++) {
      const z = this.zones[i], v = z.zhi > cam.z - z.ahead * rk && z.zlo < cam.z + z.behind * rk;
      if (z.obj.visible !== v) z.obj.visible = v;
    }

    // nearest lanterns get real light
    this._lampT = (this._lampT || 0) - dt;
    if (this._lampT <= 0) {
      this._lampT = 0.2;
      const pick = this._pick || (this._pick = [-1, -1, -1]);
      for (let k = 0; k < 3; k++) {
        let best = 0, bd = 1e9;
        for (let i = 0, n = this.lanterns.length; i < n; i++) {
          if ((k > 0 && pick[0] === i) || (k > 1 && pick[1] === i)) continue;
          const d = this.lanterns[i].distanceToSquared(cam);
          if (d < bd) { bd = d; best = i; }
        }
        pick[k] = best;
        this.lampLights[k].position.copy(this.lanterns[best]);
      }
    }
    this.lampLights.forEach((l, i) => { const gut = 1 - this.gust * (0.35 + 0.25 * Math.sin(time * 23 + i * 3.7)); // wind gusts and boss surges gutter the flames
      l.intensity = (6 + Math.sin(time * 7 + i * 2.1) * 0.9 + Math.sin(time * 13 + i) * 0.5 + Math.sin(time * 31 + i * 5.3) * 0.25) * gut * (1 - domain * 0.8);
    });
    if (foePos) {
      // above and slightly in front: it tints the boss's top and edges instead of flooding the whole body in one colour
      // (at 8 + 22x it turned the Warden radioactive green and Kagero into a pale ghost on every wind-up and hit)
      this.foeLight.position.set(foePos.x, foePos.y + 4.2, foePos.z + 1.2);
      this.foeLight.color.set(foeColor);
      // FEEL: the boss light follows its target on a fast damped ease (no one-frame 0 -> 13 pops when a boss appears or a hit lands)
      const tgt = 5 + Math.min(1.2, foePower) * 8;
      this._foeLightI = this._foeLightI == null ? tgt : this._foeLightI + (tgt - this._foeLightI) * (1 - Math.exp(-14 * dt));
      this.foeLight.intensity = this._foeLightI;
    } else { this._foeLightI = this._foeLightI == null ? 0 : this._foeLightI * Math.exp(-10 * dt); this.foeLight.intensity = this._foeLightI < 0.05 ? 0 : this._foeLightI; }
  }
}
