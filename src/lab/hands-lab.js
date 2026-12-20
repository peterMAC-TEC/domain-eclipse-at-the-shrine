// DEV-ONLY first-person hands lab (open /hands-lab.html). Same camera FOV, lights and rim treatment as the stage,
// a dim shrine-ish backdrop, deterministic stepping: window.__hl.pose('red', 1.0) then screenshot.
import * as THREE from 'three';
import { Hands } from '../render/hands.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1424);
scene.fog = new THREE.Fog(0x1a1424, 4, 22);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 100);
scene.add(camera);
scene.add(new THREE.HemisphereLight(0x9a8cff, 0x2a1418, 1.2));
const key = new THREE.DirectionalLight(0xffc8a0, 1.6); key.position.set(2, 3, 2); scene.add(key);
const rimL = new THREE.DirectionalLight(0x6aaeff, 1.1); rimL.position.set(-3, 1, -2); scene.add(rimL);
// a ground and a far target so the hands are judged against something like the arena
const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x4a2f3a, roughness: 1 }));
g.rotation.x = -Math.PI / 2; g.position.y = -1.7; scene.add(g);
const foe = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.4, 4, 12), new THREE.MeshStandardMaterial({ color: 0x2a3aa0 }));
foe.position.set(0, -0.8, -7); scene.add(foe);

const hands = new Hands(camera);
const FIX = 1 / 60;
const api = {
  hands,
  size(w, h) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); },
  step(sec, opts = {}) { const n = Math.round(sec / FIX); for (let i = 0; i < n; i++) hands.update(FIX, { aspect: camera.aspect, ...opts }); renderer.render(scene, camera); },
  /** hold a sign as a hint pose (no cast), settle, render */
  hold(sign, sec = 1.2) { hands.active = null; hands.hint = sign || ''; this.step(sec); },
  /** play a cast and render at the given times (seconds after the cast) */
  cast(sign, times) { hands.active = null; hands.hint = ''; this.step(0.6); hands.play(sign); let t = 0; const out = []; for (const at of times) { this.step(at - t); t = at; out.push(renderer.domElement.toDataURL('image/png')); } return out; },
  render() { renderer.render(scene, camera); },
};
window.__hl = api;
api.step(1.0);
