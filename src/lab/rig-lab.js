// DEV-ONLY rig lab (open /rig-lab.html on the dev server). Loads the real GLB rigs through the game's own
// character pipeline and lets automation drive actors with the same state objects stage.js sends them,
// so animation can be inspected deterministically (window.__rl.advance, window.__rl.shot views).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Abbot, Wraith, Beast, Rival, Warden, Pilgrim } from '../render/actors.js';
import { loadAllCharacters } from '../render/characters.js';
import { addOutline, rimify } from '../render/util.js';
import { buildLive } from '../render/sculpt.js';
import { SCULPTS } from '../render/sculpts.js';

const RIM = { abbot: 0xa050ff, rival: 0x4ab8ff, wraith: 0x60d0ff, beast: 0xff4a1a, warden: 0x40ff9a, pilgrim: 0xffd0a0 };
const CLASSES = { pilgrim: Pilgrim, rival: Rival, beast: Beast, warden: Warden, abbot: Abbot, wraith: Wraith };
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2430);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 400);
camera.position.set(0, 2.6, 8);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.8, 0);
scene.add(new THREE.HemisphereLight(0xc8c8ff, 0x302028, 1.6));
const key = new THREE.DirectionalLight(0xfff0e0, 2.6); key.position.set(4, 8, 6); key.castShadow = true;
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -3 }); scene.add(key);
const ground = new THREE.Mesh(new THREE.CircleGeometry(20, 48), new THREE.MeshStandardMaterial({ color: 0x3a3236, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(40, 40, 0x886677, 0x443a40); grid.position.y = 0.003; scene.add(grid);

buildLive(SCULPTS);
const actors = {};
for (const [k, C] of Object.entries(CLASSES)) {
  const a = new C();
  addOutline(a.group, 0.018); rimify(a.group, RIM[k], 0.5);
  a.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  a.group.visible = false; scene.add(a.group); actors[k] = a;
}
actors.pilgrim.group.rotation.y = 0;
const fakeStage = { attachCharacter(replaces, rig, o) { const a = actors[replaces]; if (!a) return; a.attachRig(rig, o); if (RIM[replaces]) rimify(rig.root, RIM[replaces], 0.5); rig.root.traverse((x) => { if (x.isMesh) x.castShadow = true; }); }, hands: { attachRig() {} } };
const loaded = loadAllCharacters(fakeStage);

globalThis.__rigFixed = true; // deterministic stepping: animation envelopes use the dt we pass
const L = { subject: 'rival', state: {}, t: 0, pos: new THREE.Vector3(), driver: null };
function show(k) { L.subject = k; for (const [n, a] of Object.entries(actors)) a.group.visible = n === k; }
function step(dt) {
  const a = actors[L.subject];
  L.t += dt;
  if (L.driver) L.driver(dt, a, L);
  if (a?.group.visible) { if (L.subject === 'pilgrim') a.update(dt); else a.update(dt, L.state); }
}
let last = performance.now(), auto = true;
function frame(now) { requestAnimationFrame(frame); const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; if (auto) step(dt); controls.update(); renderer.render(scene, camera); }
window.__rl = {
  L, actors, camera, controls, THREE, ready: loaded, show,
  auto(v) { auto = v; },
  advance(sec, dt = 1 / 60) { for (let t = 0; t < sec - 1e-9; t += dt) step(dt); controls.update(); renderer.render(scene, camera); },
  view(pos, target) { camera.position.set(...pos); controls.target.set(...target); controls.update(); renderer.render(scene, camera); },
  state(s) { L.state = s; },
  driver(fn) { L.driver = fn; },
  render() { renderer.render(scene, camera); },
  /** contact sheet: advance `every` s between `n` frames, copy the central crop of each into one overlay image */
  sheet({ n = 8, every = 0.1, cols = 4, crop = [0.3, 0.1, 0.4, 0.85], w = 300, onFrame = null, hide = false } = {}) {
    const cv = renderer.domElement, rows = Math.ceil(n / cols);
    const sx = cv.width * crop[0], sy = cv.height * crop[1], sw = cv.width * crop[2], sh = cv.height * crop[3];
    const h = Math.round((w * sh) / sw);
    const sc = document.createElement('canvas'); sc.width = w * cols; sc.height = h * rows;
    const g = sc.getContext('2d');
    for (let i = 0; i < n; i++) {
      if (onFrame) onFrame(i);
      if (i > 0 || every > 0) { const dt = 1 / 60; for (let t = 0; t < every - 1e-9; t += dt) step(dt); }
      controls.update(); renderer.render(scene, camera);
      g.drawImage(cv, sx, sy, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h);
      g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText(String(i), (i % cols) * w + 4, Math.floor(i / cols) * h + 14);
    }
    let ov = document.getElementById('sheet');
    if (!ov) { ov = document.createElement('canvas'); ov.id = 'sheet'; ov.style.cssText = 'position:fixed;left:0;top:0;z-index:9;background:#000'; document.body.appendChild(ov); }
    ov.width = sc.width; ov.height = sc.height; ov.style.display = hide ? 'none' : 'block'; ov.getContext('2d').drawImage(sc, 0, 0);
    return [sc.width, sc.height];
  },
  /** one attack: wind-up at three progress values, then strike/follow-through/recovery in real time */
  atkSheet(key, { subject = 'rival', plan = null, crop = [0.15, 0.05, 0.7, 0.9], w = 300 } = {}) {
    const a = actors[subject]; show(subject); L.driver = null;
    const an = a.rig?.anim;
    if (an) { an.atk = { kind: null, mode: 'none', p: 0, t: 0, w: 0, call: -1, hold: 0 }; an.moves.length = 0; }
    L.state = { phase: 2 }; this.advance(0.6);
    const P = plan || [['w', 0.3], ['w', 0.7], ['w', 1.0], ['s', 0.06], ['s', 0.14], ['s', 0.3], ['s', 0.55], ['s', 1.0]];
    let struck = false, tPrev = 0;
    return this.sheet({ n: P.length, every: 0, cols: 4, crop, w, onFrame: (i) => {
      const [m, v] = P[i];
      if (m === 'w') { L.state = { tg: { key, p: v }, phase: 2 }; this.advance(i === 0 ? 0.5 : 0.25); }
      else { if (!struck) { struck = true; L.state = { phase: 2 }; a.kick = 1; tPrev = 0; } this.advance(v - tPrev); tPrev = v; }
    } });
  },
  closeSheet() { const o = document.getElementById('sheet'); if (o) o.style.display = 'none'; },
  hud(t) { document.getElementById('hud').textContent = t; },
};
show('rival');
requestAnimationFrame(frame);
