import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { std, glow, glowSprite, slabTexture, woodTexture, paperTexture, rng, lerp, smooth, clamp } from './util.js';

/** Height of the pilgrim road. The camera and actors stand on this. */
export const terrainY = (z) => {
  if (z > -80) return 0;
  if (z > -122) return 5 * smooth(0, 1, (-80 - z) / 42);
  if (z > -132) return 5;
  if (z > -172) return 5 + 13 * ((-132 - z) / 40);
  return 18;
};
export const groundY = (x, z) => terrainY(z) - 0.35 * smooth(3.2, 9, Math.abs(x));

const MOODS = {
  1: { fog: 0x2b1021, density: 0.012, amb: 0x5a3350, hemiSky: 0xa4466a, hemiGround: 0x1a0d1a, key: 0xff6a4a, horizon: [0.48, 0.1, 0.16], zenith: [0.05, 0.02, 0.1] },
  2: { fog: 0x1f1029, density: 0.0115, amb: 0x4b3a6a, hemiSky: 0x8a4d9a, hemiGround: 0x150b1c, key: 0xff5a5a, horizon: [0.42, 0.09, 0.2], zenith: [0.03, 0.02, 0.11] },
  3: { fog: 0x170d27, density: 0.0098, amb: 0x4a3f80, hemiSky: 0x7d52b0, hemiGround: 0x120a1e, key: 0xff4a62, horizon: [0.36, 0.08, 0.26], zenith: [0.02, 0.015, 0.12] },
};

const SKY_VERT = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const SKY_FRAG = /* glsl */ `
varying vec3 vDir;
uniform float uTime, uEclipse, uDomain, uDawn, uPulse;
uniform vec3 uHorizon, uZenith;
  uniform sampler2D uNightPlate, uDawnPlate; uniform float uPlateReady, uDawnPlateReady;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float cloud(vec2 p){return noise2(p)*.52+noise2(p*2.02)*.25+noise2(p*4.11)*.14+noise2(p*8.03)*.09;}
void main(){
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -0.1, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, h), 0.7));
  vec3 dawnH = vec3(1.0,0.5,0.26), dawnZ = vec3(0.16,0.26,0.55);
  col = mix(col, mix(dawnH, dawnZ, smoothstep(0.,.7,h)), uDawn*0.92);
  vec2 sp = vec2(atan(d.z,d.x)*46., d.y*70.);
  vec2 ip = floor(sp);
  vec2 sf = fract(sp) - .5 - (vec2(hash(ip+7.), hash(ip+9.)) - .5) * .5;
  float st = step(0.984, hash(ip)) * (1. - smoothstep(.04, .2, length(sf)));
  float tw = .55+.45*sin(uTime*2.+hash(ip+3.)*30.);
  col += vec3(.9,.8,1.) * st * tw * smoothstep(.04,.45,h) * (1.-uDawn) * .85;
  vec3 E = normalize(vec3(0.0,0.46,-1.0));
  float ang = acos(clamp(dot(d,E),-1.,1.));
  float R = 0.19;
  float corona = exp(-max(ang-R,0.)*8.5);
  vec2 cp=vec2(atan(d.x,-d.z)*6.5, d.y*5.4) + vec2(uTime*.018, -.1);
  float clouds=cloud(cp+vec2(cloud(cp*.52)*2.2,0.));
  float bands=smoothstep(.39,.73,clouds)*smoothstep(-.04,.24,d.y);
  vec3 storm=mix(vec3(.032,.006,.062),vec3(.56,.09,.045),corona*.78);
  col=mix(col,storm,bands*(1.-uDawn)*.84);
  float rimT=atan(d.y-E.y,d.x);float irregular=.0025*sin(rimT*38.)+.0015*sin(rimT*73.+uTime*.65);
  float ring = exp(-abs(ang-R*1.03-irregular)*125.);
  float body = 1. - smoothstep(R-0.006, R, ang);
  vec3 coronaCol = mix(vec3(1.0,.26,.1), vec3(1.0,.78,.5), ring);
  float flick = 1. + .12*sin(uTime*1.7) + uPulse*.9;
  col += coronaCol * (corona*0.5 + ring*2.4) * uEclipse * flick;
  col = mix(col, vec3(0.0), body*uEclipse);
  col += vec3(1.0,.78,.42) * exp(-ang*4.5) * (1.-uEclipse) * uDawn * 1.3;
  // A distant painted matte adds fine cloud detail while the mountains, actors and FX remain live 3D.
  // A soft angular edge keeps the surrounding procedural sky continuous when looking around.
  vec2 plateUV=vec2(.5+atan(d.x,-d.z)/2.4,.34+asin(clamp(d.y,-1.,1.))/1.3);
  float plateMask=(1.-smoothstep(.37,.5,abs(plateUV.x-.5)))*smoothstep(0.,.075,plateUV.y)*(1.-smoothstep(.92,1.,plateUV.y));
  vec3 night=texture2D(uNightPlate,clamp(plateUV,0.,1.)).rgb;
  vec3 sun=texture2D(uDawnPlate,clamp(plateUV,0.,1.)).rgb;
  col=mix(col,night,plateMask*uPlateReady*uEclipse*(1.-uDawn)*.96);
  col=mix(col,sun,plateMask*uDawnPlateReady*uDawn*.94);
  float swirl = .5+.5*sin(atan(d.z,d.x)*14. + d.y*22. - uTime*2.4);
  vec3 dv = vec3(.025,.0,.06) + vec3(.55,.14,.95)*pow(swirl,7.)*smoothstep(-0.2,.7,d.y)*.55 + vec3(.9,.6,1.)*exp(-ang*3.5)*.35;
  col = mix(col, dv, uDomain);
  gl_FragColor = vec4(col, 1.);
}`;

function makeTorii(scale = 1, tone = 0x8d1b16) {
  const g = new THREE.Group();
  const red = std(tone, { roughness: 0.7 });
  const dark = std(0x16100f, { roughness: 0.9 });
  const pillarGeo = new THREE.CylinderGeometry(0.27, 0.32, 6.6, 10);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(pillarGeo, red);
    p.position.set(s * 2.7, 3.3, 0);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.5, 10), dark);
    base.position.set(s * 2.7, 0.25, 0);
    g.add(p, base);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.32, 0.36), red);
  nuki.position.y = 5.1;
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.46, 0.72), dark);
  kasagi.position.y = 6.85;
  const shimaki = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.22, 0.52), red);
  shimaki.position.y = 6.45;
  const tip = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.14, 0.78), dark);
  tip.position.y = 7.12;
  g.add(nuki, kasagi, shimaki, tip);
  g.scale.setScalar(scale);
  return g;
}

function makeLantern(fireMat) {
  const g = new THREE.Group();
  const stone = std(0x3b3238, { roughness: 0.95 });
  const parts = [
    [new THREE.BoxGeometry(0.9, 0.3, 0.9), 0.15],
    [new THREE.CylinderGeometry(0.16, 0.2, 1.1, 8), 0.85],
    [new THREE.BoxGeometry(0.7, 0.16, 0.7), 1.48],
  ];
  parts.forEach(([geo, y]) => { const m = new THREE.Mesh(geo, stone); m.position.y = y; g.add(m); });
  const fire = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.46), fireMat);
  fire.position.y = 1.8;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 4), stone);
  roof.position.y = 2.28;
  roof.rotation.y = Math.PI / 4;
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), stone);
  gem.position.y = 2.58;
  g.add(fire, roof, gem);
  return g;
}

function makeHall({ w = 14, d = 9, h = 4.6, roofH = 3.2 } = {}) {
  const g = new THREE.Group();
  const wood = std(0x2a1815, { map: woodTexture(), roughness: 0.8 });
  const red = std(0x7e1913, { roughness: 0.65 });
  const roofMat = std(0x1c1618, { roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
  body.position.y = h / 2;
  g.add(body);
  for (let i = 0; i <= 6; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, h + 0.4, 8), red);
    p.position.set(-w / 2 + (i * w) / 6, h / 2, d / 2 + 0.5);
    g.add(p);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.35, 0.5), red);
  beam.position.set(0, h + 0.1, d / 2 + 0.5);
  g.add(beam);
  const roofGeo = new THREE.ConeGeometry(1, roofH, 4);
  roofGeo.rotateY(Math.PI / 4); // square base, edges aligned to the axes (half-side = cos 45°)
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set((w / 2 + 1.5) / 0.7071, 1, (d / 2 + 1.5) / 0.7071);
  roof.position.y = h + roofH / 2 + 0.1;
  g.add(roof);
  const eave = new THREE.Mesh(new THREE.BoxGeometry(w + 3, 0.28, d + 3), roofMat);
  eave.position.y = h + 0.18;
  g.add(eave);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 3, 0.5, d + 3.4), wood);
  floor.position.y = 0.25;
  g.add(floor);
  return g;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.lanterns = [];
    this.fireMat = glow(0xffa24a, 2.6);
    this.root = new THREE.Group();
    scene.add(this.root);
    scene.fog = new THREE.FogExp2(MOODS[1].fog, MOODS[1].density);
    this.mood = { ...MOODS[1] };
    this.level = 1;
    this.fogColor = new THREE.Color(MOODS[1].fog);
    this.dawn = 0;
    this.domain = 0;
    this.pulse = 0;

    this.buildLights();
    this.buildSky();
    this.buildGround();
    this.buildTrees();
    this.buildTorii();
    this.buildShrines();
    this.buildLanterns();
    this.buildMountains();
    this.buildStairs();
    this.buildSummit();
    this.buildEmbers();
    this.buildLeaves();
    this.mergeStatic();
    this.setMood(1, true);
    this.loadArchitecture();
  }

  /**
   * Performance: the scenery is ~900 separate meshes that never move. Merge the ones that share a material into one
   * mesh per 32 m stretch of road, which cuts draw calls by an order of magnitude while keeping off-screen chunks culled.
   * Anything animated (sky, bell, leaves, embers) is left alone.
   */
  mergeStatic() {
    const keep = new Set([this.sky, this.bellPivot, this.leaves, this.embers].filter(Boolean));
    this.root.updateMatrixWorld(true);
    const inv = this.root.matrixWorld.clone().invert();
    const buckets = new Map();
    const wp = new THREE.Vector3();
    this.root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible) return;
      for (let p = o; p; p = p.parent) if (keep.has(p)) return;
      const g = o.geometry;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
      const sig = Object.keys(g.attributes).sort().join(',') + (g.index ? '|i' : '|n');
      wp.setFromMatrixPosition(o.matrixWorld);
      const key = `${o.material.uuid}|${sig}|${Math.floor(wp.z / 32)}|${o.renderOrder}|${o.frustumCulled}`;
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
      list.forEach((o) => o.removeFromParent());
      after++;
    }
    // drop the now-empty groups so the per-frame matrix walk stays short
    const prune = (o) => { [...o.children].forEach(prune); if (o !== this.root && !o.isMesh && !o.isLight && !o.isPoints && !o.isSprite && !keep.has(o) && o.children.length === 0) o.removeFromParent(); };
    prune(this.root);
    // what is left of the scenery never moves either: stop recomputing its matrices every frame
    this.root.traverse((o) => { if (o === this.root) return; for (let p = o; p; p = p.parent) if (keep.has(p)) return; o.updateMatrix(); o.matrixAutoUpdate = false; });
    this.mergeStats = { before, after };
  }

  // Detailed, independently loaded village and summit silhouettes. Existing road, hall,
  // bell and interactive scenery are kept exactly where the game already expects them.
  async loadArchitecture() {
    const loader = new GLTFLoader();
    const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
    const layouts = [
      ['machiya-townhouse.glb', [[-10, 0, -5, Math.PI / 2, 0.85], [10, 0, -10, -Math.PI / 2, 0.85]]],
      ['five-story-pagoda.glb', [[-21, 0, -27, 0, 0.85], [21, 18, -207, 0, 0.8]]],
      ['temple-gate.glb', [[0, 18, -204, 0, 0.72]]],
    ];
    for (const [file, positions] of layouts) {
      try {
        const { scene } = await loader.loadAsync(`${base}/assets/architecture/${file}`);
        for (const [x, y, z, yaw, scale] of positions) {
          const building = scene.clone(true);
          building.position.set(x, y, z);
          building.rotation.y = yaw;
          building.scale.setScalar(scale);
          building.updateMatrixWorld(true);
          building.traverse((node) => {
            if (!node.isMesh) return;
            node.castShadow = true;
            node.receiveShadow = true;
          });
          this.root.add(building);
        }
      } catch (error) {
        console.warn('[world] optional architecture unavailable:', file, error);
      }
    }
  }

  buildLights() {
    this.ambient = new THREE.AmbientLight(0x5a3350, 0.9);
    this.hemi = new THREE.HemisphereLight(0xa4466a, 0x1a0d1a, 0.9);
    this.key = new THREE.DirectionalLight(0xff6a4a, 1.3);
    this.key.position.set(0, 30, -60);
    this.scene.add(this.ambient, this.hemi, this.key);
    this.lampLights = [0, 1, 2].map(() => {
      const l = new THREE.PointLight(0xffad6d, 10, 13, 1.7);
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
        uTime: { value: 0 }, uEclipse: { value: 1 }, uDomain: { value: 0 }, uDawn: { value: 0 }, uPulse: { value: 0 },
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

  buildGround() {
    // terrain grid following the pilgrim road
    const W = 150, Z0 = 40, Z1 = -260, nx = 50, nz = 200;
    const geo = new THREE.PlaneGeometry(W, Z0 - Z1, nx, nz);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) + (Z0 + Z1) / 2;
      pos.setZ(i, z);
      pos.setY(i, groundY(x, z) + (Math.abs(x) > 14 ? Math.sin(x * 0.35 + z * 0.21) * 0.35 : 0));
    }
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, std(0x1c1319, { roughness: 1 }));
    this.root.add(ground);

    // stone path
    const slab = slabTexture();
    slab.repeat.set(2, 60);
    const pathGeo = new THREE.PlaneGeometry(4.8, 230, 2, 230);
    pathGeo.rotateX(-Math.PI / 2);
    const pp = pathGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const z = pp.getZ(i) - 115 + 5;
      pp.setZ(i, z);
      pp.setY(i, terrainY(z) + 0.02);
    }
    pathGeo.computeVertexNormals();
    const path = new THREE.Mesh(pathGeo, std(0xffffff, { map: slab, roughness: 0.52, metalness: 0.16, bumpMap: slab, bumpScale: 0.07 }));
    this.root.add(path);

    // forest clearing + summit arena discs
    const ring = (x, y, z, r, c) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.4, 0.3, 48), std(c, { map: slab, roughness: 0.52, metalness: 0.16, bumpMap: slab, bumpScale: 0.07 }));
      m.position.set(x, y - 0.12, z);
      this.root.add(m);
    };
    ring(0, 0, -78, 10, 0xaaaaaa);
    ring(0, 5, -129, 8, 0xaaaaaa);
  }

  buildTrees() {
    const r = rng(42);
    const layer = (rad, h, y) => { const g = new THREE.ConeGeometry(rad, h, 7); g.translate(0, y, 0); return g; };
    const cedar = mergeGeometries([layer(2.3, 5, 4), layer(1.8, 4.4, 6.4), layer(1.2, 3.6, 8.4)]);
    const trunk = new THREE.CylinderGeometry(0.25, 0.4, 3, 6);
    trunk.translate(0, 1.5, 0);
    const spots = [];
    for (let i = 0; i < 360; i++) {
      const z = 20 - r() * 215;
      const side = r() < 0.5 ? -1 : 1;
      const x = side * (6.5 + Math.pow(r(), 1.4) * 30);
      if (z < -60 && z > -98 && Math.abs(x) < 15) continue; // keep the beast clearing open
      spots.push([x, groundY(x, z), z, 0.8 + r() * 1.1]);
    }
    const foliage = new THREE.InstancedMesh(cedar, std(0xffffff, { roughness: 1 }), spots.length);
    const trunks = new THREE.InstancedMesh(trunk, std(0x1b1114), spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    spots.forEach(([x, y, z, s], i) => {
      q.setFromEuler(new THREE.Euler(0, r() * 6, 0));
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.9 + r() * 0.5), s));
      foliage.setMatrixAt(i, m);
      trunks.setMatrixAt(i, m);
      col.setHSL(0.78 + r() * 0.12, 0.28 + r() * 0.2, 0.06 + r() * 0.05);
      foliage.setColorAt(i, col);
    });
    this.root.add(foliage, trunks);
  }

  buildTorii() {
    const zs = [-12, -24, -36, -48, -60, -96, -108, -118];
    zs.forEach((z, i) => {
      const t = makeTorii(1 + (i > 4 ? 0.2 : 0));
      t.position.set(0, terrainY(z), z);
      this.root.add(t);
    });
    // great gate with the Lantern Warden
    const gate = makeTorii(1.9, 0x701612);
    gate.position.set(0, terrainY(-136), -136);
    this.root.add(gate);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.2, 0.3), std(0x0c0808));
    sign.position.set(0, terrainY(-136) + 10.4, -136);
    this.root.add(sign);
    this.bigGate = gate;
  }

  buildShrines() {
    const hall = makeHall();
    hall.position.set(0, 0, 14);
    hall.rotation.y = Math.PI;
    this.root.add(hall);
    // veranda the pilgrim wakes on
    const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 9), std(0x3a2218, { map: woodTexture(), roughness: 0.7 }));
    deck.material.map.repeat.set(4, 4);
    deck.position.set(0, 0.1, 2.5);
    this.root.add(deck);
    // paper lanterns under the eaves
    const paper = new THREE.MeshBasicMaterial({ map: paperTexture(), color: new THREE.Color(2.2, 1.5, 0.9), toneMapped: false });
    for (let i = -5; i <= 5; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), paper);
      l.scale.y = 1.25;
      l.position.set(i * 1.1, 4.3 + Math.sin(i) * 0.08, 6.4);
      this.root.add(l);
    }
    this.hall = hall;
  }

  buildLanterns() {
    const r = rng(5);
    const place = (x, z) => {
      const l = makeLantern(this.fireMat);
      const y = groundY(x, z);
      l.position.set(x, y, z);
      l.rotation.y = r() * 0.5;
      this.root.add(l);
      const s = glowSprite(0xff8a3a, 5, 0.55);
      s.position.set(x, y + 1.85, z);
      this.root.add(s);
      this.lanterns.push(new THREE.Vector3(x, y + 1.9, z));
    };
    for (let z = 2; z > -176; z -= 8) { place(-3.4, z); place(3.4, z - 4); }
    // beast clearing ring
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      place(Math.cos(a) * 9.5, -78 + Math.sin(a) * 9.5);
    }
  }

  buildMountains() {
    const r = rng(77);
    const mat = std(0x120b16, { roughness: 1, flatShading: true });
    for (let i = 0; i < 40; i++) {
      const h = 40 + r() * 80;
      const m = new THREE.Mesh(new THREE.ConeGeometry(20 + r() * 25, h, 6), mat);
      const side = r() < 0.5 ? -1 : 1;
      m.position.set(side * (80 + r() * 120), h / 2 - 8, 30 - r() * 330);
      m.rotation.y = r() * 3;
      this.root.add(m);
    }
  }

  buildStairs() {
    const stone = std(0x2c242b, { roughness: 0.95 });
    const n = 40;
    const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(5.6, 0.34, 1.05), stone, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const z = -132 - i - 0.5;
      m.makeTranslation(0, terrainY(z) + 0.1, z);
      steps.setMatrixAt(i, m);
    }
    this.root.add(steps);
    // railings of paper talismans
    const tal = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.4, 1.1), toneMapped: false, side: THREE.DoubleSide });
    for (let i = 0; i < 26; i++) {
      const z = -134 - i * 1.5;
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.9), tal);
        t.position.set(s * 3.1, terrainY(z) + 2.2, z);
        t.rotation.y = Math.PI / 2;
        this.root.add(t);
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 4), std(0x331a14));
        rope.rotation.x = Math.PI / 2;
        rope.position.set(s * 3.1, terrainY(z) + 2.7, z);
        this.root.add(rope);
      }
    }
  }

  buildSummit() {
    const y = 18;
    const slab = slabTexture();
    slab.repeat.set(10, 10);
    const arena = new THREE.Mesh(new THREE.CylinderGeometry(16, 17.5, 0.8, 56), std(0xaaaaaa, { map: slab, roughness: 0.52, metalness: 0.16, bumpMap: slab, bumpScale: 0.07 }));
    arena.position.set(0, y - 0.45, -184);
    this.root.add(arena);
    const hall = makeHall({ w: 22, d: 12, h: 6.5, roofH: 5 });
    hall.position.set(0, y - 0.1, -206);
    this.root.add(hall);
    const gate = makeTorii(1.5, 0x8d1b16);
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
    }
    // bell pavilion
    const pav = new THREE.Group();
    const wood = std(0x2a1511);
    for (const [px, pz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 5, 8), std(0x7e1913));
      p.position.set(px, 2.5, pz);
      pav.add(p);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2, 4), std(0x1c1618));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 6;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 0.3), wood);
    beam.position.y = 5;
    pav.add(roof, beam);
    this.bellPivot = new THREE.Group();
    this.bellPivot.position.y = 5;
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 1.9, 20, 1, true),
      std(0x7a5a2a, { metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide }));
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

  /** Wind-blown leaves: gives the forest a Konoha-style drift and sells motion. */
  buildLeaves() {
    const N = 260;
    const base = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const r = rng(1234);
    for (let i = 0; i < N; i++) {
      base[i * 3] = r() * 50; base[i * 3 + 1] = r() * 20; base[i * 3 + 2] = r() * 50; seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.leafMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uDawn: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; varying float vS; varying float vA;
        void main(){
          vec3 p = position + vec3(uTime*(1.4+seed), -uTime*(.7+seed*.6) + sin(uTime*1.6+seed*40.)*.6, sin(uTime*.9+seed*25.)*1.4);
          vec3 size = vec3(50.,20.,50.);
          p = mod(p - uCam + size*.5, size) - size*.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (7. + seed*8.) * (20. / -mv.z);
          vS = seed; vA = smoothstep(.5, 4., -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDawn; varying float vS; varying float vA;
        void main(){
          vec2 q = gl_PointCoord - .5; float a = uTime*(1.5+vS*2.) + vS*20.;
          q = mat2(cos(a),-sin(a),sin(a),cos(a)) * q;
          float d = length(q * vec2(1.0, 2.2));
          float m = 1. - smoothstep(.22, .30, d);
          vec3 col = mix(vec3(.62,.2,.08), vec3(.95,.55,.12), fract(vS*5.));
          col = mix(col, vec3(1.,.7,.8), uDawn*.6);
          gl_FragColor = vec4(col, m * vA * .85);
        }`,
    });
    this.leaves = new THREE.Points(geo, this.leafMat);
    this.leaves.frustumCulled = false;
    this.scene.add(this.leaves);
  }

  buildEmbers() {
    const N = 700;
    const base = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const r = rng(99);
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
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(1.0, 0.45, 0.2) }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; uniform float uScale; varying float vA;
        void main(){
          vec3 p = position + vec3(sin(uTime*.4+seed*30.)*1.2, uTime*(.5+seed*.9), cos(uTime*.3+seed*20.)*1.2);
          vec3 size = vec3(60.,24.,60.);
          p = mod(p - uCam + size*.5, size) - size*.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (3.5 + seed*5.) * uScale * (22. / -mv.z);
          vA = smoothstep(0., 3., -mv.z) * (0.35 + .65*fract(seed*7. + uTime*.2));
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vA;
        void main(){ float d = length(gl_PointCoord-.5); float a = 1. - smoothstep(0., .5, d); gl_FragColor = vec4(uTint*2., a*a*vA); }`,
    });
    this.embers = new THREE.Points(geo, this.emberMat);
    this.embers.frustumCulled = false;
    this.scene.add(this.embers);
  }

  setMood(level, snap = false) {
    this.level = level;
    this.moodTarget = MOODS[level] || MOODS[1];
    if (snap) this.applyMood(1);
  }

  applyMood(k) {
    const t = this.moodTarget;
    const m = this.mood;
    m.density = lerp(m.density, t.density, k);
    const col = new THREE.Color(t.fog);
    this.fogColor.lerp(col, k);
    this.ambient.color.lerp(new THREE.Color(t.amb), k);
    this.hemi.color.lerp(new THREE.Color(t.hemiSky), k);
    this.hemi.groundColor.lerp(new THREE.Color(t.hemiGround), k);
    this.key.color.lerp(new THREE.Color(t.key), k);
    const hz = this.skyMat.uniforms.uHorizon.value;
    const zn = this.skyMat.uniforms.uZenith.value;
    hz.lerp(new THREE.Vector3(...t.horizon), k);
    zn.lerp(new THREE.Vector3(...t.zenith), k);
  }

  swingBell(amount) { this.bellPivot.rotation.z = amount; this.bellGlow.material.opacity = clamp(Math.abs(amount) * 2.5); }

  /** lantern lights follow the camera so a few point lights light the whole road */
  update(dt, time, cam, { dawn = 0, domain = 0, eclipse = 1, pulse = 0, foePos = null, foeColor = 0xff3a3a, foePower = 0 } = {}) {
    this.time = time;
    this.applyMood(Math.min(1, dt * 1.4));
    this.dawn = dawn;
    this.domain = domain;
    const u = this.skyMat.uniforms;
    u.uTime.value = time;
    u.uDawn.value = dawn;
    u.uDomain.value = domain;
    u.uEclipse.value = eclipse;
    u.uPulse.value = pulse;
    this.sky.position.copy(cam);
    this.leafMat.uniforms.uTime.value = time;
    this.leafMat.uniforms.uCam.value.copy(cam);
    this.emberMat.uniforms.uTime.value = time;
    this.emberMat.uniforms.uCam.value.copy(cam);

    const fog = this.scene.fog;
    const dawnCol = new THREE.Color(0.55, 0.3, 0.28);
    const domCol = new THREE.Color(0.03, 0.0, 0.06);
    fog.color.copy(this.fogColor).lerp(dawnCol, dawn * 0.85).lerp(domCol, domain * 0.92);
    fog.density = this.mood.density * (1 - dawn * 0.45) * (1 + domain * 0.5);
    const sky = this.skyFlash || 0; // lightning in the clouds lights the whole scene for a moment
    this.ambient.intensity = 1.12 + dawn * 1.1 + sky * 0.8;
    this.hemi.intensity = 0.9 + dawn * 1.2 - domain * 0.35 + sky * 1.5;
    this.key.intensity = 1.3 + dawn * 1.6 - domain * 0.8;

    // nearest lanterns get real light
    this._lampT = (this._lampT || 0) - dt;
    if (this._lampT <= 0) {
      this._lampT = 0.2;
      const sorted = this.lanterns.map((p) => [p.distanceToSquared(cam), p]).sort((a, b) => a[0] - b[0]);
      this.lampLights.forEach((l, i) => l.position.copy(sorted[i][1]));
    }
    this.lampLights.forEach((l, i) => { l.intensity = (9 + Math.sin(time * 7 + i * 2.1) * 1.4 + Math.sin(time * 13 + i) * 0.8) * (1 - domain * 0.8); });
    if (foePos) {
      // above and slightly in front: it tints the boss's top and edges instead of flooding the whole body in one colour
      // (at 8 + 22x it turned the Warden radioactive green and Kagero into a pale ghost on every wind-up and hit)
      this.foeLight.position.set(foePos.x, foePos.y + 4.2, foePos.z + 1.2);
      this.foeLight.color.set(foeColor);
      this.foeLight.intensity = 5 + Math.min(1.2, foePower) * 8;
    } else this.foeLight.intensity = 0;
  }
}


