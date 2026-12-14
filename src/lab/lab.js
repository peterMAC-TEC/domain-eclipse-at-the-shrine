// DEV-ONLY asset lab (open /lab.html on the dev server). Shows one character, one move, one attack effect or one
// first-person hand cast at a time, using the game's own modules, so anything refined here is what the game renders.
// Not part of the production build (vite builds index.html only).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Abbot, Wraith, Beast, Rival, Warden, Wisp, Pilgrim } from '../render/actors.js';
import { FX } from '../render/fx.js';
import { Hands } from '../render/hands.js';
import { Post } from '../render/post.js';
import { addOutline, rimify } from '../render/util.js';
import { ATTACKS } from '../data/content.js';
import { buildLive } from '../render/sculpt.js';
import { SCULPTS } from '../render/sculpts.js';

const RIM = { abbot: 0xa050ff, rival: 0x4ab8ff, wraith: 0x60d0ff, beast: 0xff4a1a, warden: 0x40ff9a, pilgrim: 0xffd0a0 };
const HURT = { rival: [0.3, 0.8, 1.6], beast: [1.6, 0.5, 0.15], warden: [0.25, 1.4, 0.7], abbot: [1.0, 0.35, 1.6] };
const CLASSES = { beast: Beast, rival: Rival, warden: Warden, abbot: Abbot, wraith: Wraith, wisp: Wisp, pilgrim: Pilgrim };
// each boss's move list (its pattern plus the specials it uses in later phases)
const MOVES = {
  beast: ['rapture', 'descent', 'roar'],
  rival: ['dash', 'rapture', 'cleave', 'mirage', 'splitter', 'stormfall'],
  warden: ['sweep', 'cleave', 'descent', 'ward'],
  abbot: ['descent', 'cleave', 'toll', 'rapture', 'ward', 'sweep'],
  wraith: ['bite'], wisp: ['idle'], pilgrim: ['idle'],
};
const FX_ITEMS = ['red', 'red-charged', 'blue', 'slash', 'guard', 'guard-perfect', 'impact', 'impact-crit', 'shatter', 'seal'];
const HAND_ITEMS = ['red', 'blue', 'guard', 'slash', 'domain', 'finisher'];

// ---------------------------------------------------------------- scene
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1020);
scene.fog = new THREE.FogExp2(0x2b1021, 0.012);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 400);
scene.add(camera);
camera.position.set(0, 3.2, 9);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 2, 0);
controls.enableDamping = true;

// the game's dusk mood: magenta sky light, warm key, cool fill from behind
scene.add(new THREE.HemisphereLight(0xa4466a, 0x1a0d1a, 1.3));
scene.add(new THREE.AmbientLight(0x5a3350, 0.6));
const key = new THREE.DirectionalLight(0xff6a4a, 2.4);
key.position.set(4, 8, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 8, bottom: -2 });
scene.add(key);
const back = new THREE.DirectionalLight(0x6a8aff, 1.2);
back.position.set(-5, 6, -8);
scene.add(back);
const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: 0x241820, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(20, 20, 0x5a3a4a, 0x33222c);
grid.position.y = 0.002; grid.material.transparent = true; grid.material.opacity = 0.35;
scene.add(grid);

const post = new Post(renderer, scene, camera);
post.setSize(innerWidth, innerHeight, renderer.getPixelRatio());
post.bloom.strength = 0.42;
const fx = new FX(scene, camera);
const hands = new Hands(camera);
hands.setVisible(false);

const actors = {};
for (const [k, C] of Object.entries(CLASSES)) {
  const a = new C();
  if (k !== 'wisp') addOutline(a.group, 0.018);
  if (RIM[k]) rimify(a.group, RIM[k], k === 'beast' || k === 'abbot' ? 0.45 : 0.7);
  if (HURT[k]) a.hurtColor = HURT[k];
  a.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(a.group);
  actors[k] = a;
}
actors.pilgrim.group.rotation.y = Math.PI;
// sculpt every body part live (the game loads the baked pack instead)
const t0 = performance.now();
buildLive(SCULPTS);
console.info(`[lab] sculpted ${Object.keys(SCULPTS).length} parts in ${(performance.now() - t0).toFixed(0)} ms`);

// ---------------------------------------------------------------- state
const S = { mode: 'character', subject: 'beast', item: '', speed: 1, spin: true, t: 0, cycle: 0 };
const $ = (id) => document.getElementById(id);

function options(sel, list) { sel.innerHTML = list.map((v) => `<option>${v}</option>`).join(''); }
function refreshUI() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.m === S.mode));
  const subjects = S.mode === 'hands' ? ['ren'] : S.mode === 'fx' ? ['beast', 'rival', 'warden', 'abbot', 'wraith'] : Object.keys(CLASSES);
  if (!subjects.includes(S.subject)) S.subject = subjects[0];
  options($('subject'), subjects); $('subject').value = S.subject;
  const items = S.mode === 'move' ? MOVES[S.subject] : S.mode === 'fx' ? FX_ITEMS : S.mode === 'hands' ? HAND_ITEMS : [];
  $('itemRow').style.display = items.length ? '' : 'none';
  options($('item'), items);
  if (!items.includes(S.item)) S.item = items[0] || '';
  $('item').value = S.item;
  apply();
}
document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => { S.mode = b.dataset.m; refreshUI(); }));
$('subject').addEventListener('change', (e) => { S.subject = e.target.value; refreshUI(); });
$('item').addEventListener('change', (e) => { S.item = e.target.value; apply(); });
$('speed').addEventListener('input', (e) => { S.speed = +e.target.value; });
$('spin').addEventListener('change', (e) => { S.spin = e.target.checked; });
$('replay').addEventListener('click', () => apply());

/** set the scene up for the current mode/subject/item and restart its loop */
function apply() {
  S.t = 0; S.cycle = 0; S.fired = false;
  for (const [k, a] of Object.entries(actors)) { a.group.visible = k === S.subject && S.mode !== 'hands'; a.group.rotation.y = k === 'pilgrim' ? Math.PI : 0; a.group.position.set(0, 0, 0); }
  hands.setVisible(S.mode === 'hands');
  ground.visible = grid.visible = S.mode !== 'hands';
  controls.enabled = S.mode !== 'hands';
  if (S.mode === 'hands') { camera.position.set(0, 1.7, 0); camera.rotation.set(0, 0, 0); }
  else if (S.mode === 'fx') { camera.position.set(0, 1.8, 9); controls.target.set(0, 2.2, 0); }
  else { const tall = S.subject === 'abbot' ? 1.6 : 1; camera.position.set(0, 3 * tall, 9.5 * tall); controls.target.set(0, 2.2 * tall, 0); }
  const a = ATTACKS[S.item];
  $('info').innerHTML = S.mode === 'move' && a ? `<b>${a.name}</b><br>wind-up ${a.lead}s${a.followUp ? ` · follow-up ${a.followUp}s` : ''}<br>${a.hint}` :
    S.mode === 'fx' ? `Player technique effect fired at the ${S.subject}` : S.mode === 'hands' ? 'First-person cast, as the player sees it' : 'Idle body. Drag to orbit, wheel to zoom.';
}

const tgt = new THREE.Vector3();
function fireFx(item) {
  const foe = actors[S.subject];
  tgt.set(0, S.subject === 'wraith' ? 1.6 : 2.3, 0);
  const from = new THREE.Vector3(0.4, 1.4, 7.5);
  const hit = (crit) => { foe.hurt = 1; foe.knock(crit ? 1 : 0.5); fx.sparks(tgt, 0xffc070, crit ? 26 : 16); fx.shards(tgt, crit ? 0xffe27a : 0xff8a4a, crit ? 10 : 7, crit); };
  switch (item) {
    case 'red': fx.spell('red', from, tgt, 0); setTimeout(() => hit(false), 380 / S.speed); break;
    case 'red-charged': fx.spell('red', from, tgt, 1); setTimeout(() => hit(true), 380 / S.speed); break;
    case 'blue': fx.spell('blue', from, tgt); setTimeout(() => hit(false), 500 / S.speed); break;
    case 'slash': fx.spell('slash', from, tgt); hit(false); break;
    case 'guard': fx.guardUp(); break;
    case 'guard-perfect': fx.guardUp(); setTimeout(() => fx.guardHit(true), 300 / S.speed); break;
    case 'impact': hit(false); break;
    case 'impact-crit': hit(true); break;
    case 'shatter': fx.shatter(tgt); break;
    case 'seal': fx.crossedSeal(tgt); break;
    default: break;
  }
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function step(dt) {
  S.t += dt;
  const foe = actors[S.subject];
  let state = {};
  if (S.mode === 'move') {
    const a = ATTACKS[S.item];
    const lead = a?.lead ?? 1.6;
    const total = lead + 1.6 + (a?.followUp || 0);
    if (S.t > total) { S.t = 0; S.fired = false; S.follow = false; }
    if (S.t < lead) state = { tg: { key: S.item, p: S.t / lead }, phase: 2 };
    else {
      if (!S.fired) { S.fired = true; foe.kick = 1; }
      if (a?.followUp && !S.follow && S.t > lead + a.followUp) { S.follow = true; foe.kick = 1; }
      state = { phase: 2 };
    }
    if (S.subject === 'wraith') state = { warn: Math.min(1, S.t / 1.2), shield: 0 };
  } else if (S.mode === 'fx') {
    if (S.t > 2.4) { S.t = 0; S.fired = false; }
    if (!S.fired) { S.fired = true; fireFx(S.item); }
    state = { phase: 2 };
  } else if (S.mode === 'hands') {
    if (S.t > 1.8) { S.t = 0; S.fired = false; }
    if (!S.fired) { S.fired = true; hands.play(S.item); if (S.item !== 'guard' && S.item !== 'domain') fx.handFlare?.(camera.localToWorld(new THREE.Vector3(0.25, -0.2, -0.8)), S.item); }
    hands.update(dt, {});
  }
  if (foe && foe.group.visible) {
    if (S.subject === 'pilgrim') foe.update(dt); else foe.update(dt, state);
    if (S.spin && S.mode === 'character') foe.group.rotation.y += dt * 0.5;
  }
  fx.update(dt);
  post.u.uTime.value += dt;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000) * S.speed;
  last = now;
  step(dt);
  controls.update();
  post.render();
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight, renderer.getPixelRatio());
});

// automation hook for screenshots / checks
window.__lab = {
  S, actors, fx, hands, camera, controls,
  set(o) { Object.assign(S, o); refreshUI(); },
  /** advance the loop by `sec` seconds in fixed steps, then render once */
  advance(sec, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) step(dt * S.speed); controls.update(); post.render(); },
  /** 'game' = the game's red dusk light; 'neutral' = white light to judge true colours */
  light(mode) { const n = mode === 'neutral'; key.color.set(n ? 0xfff4ea : 0xff6a4a); back.color.set(n ? 0xbfd0ff : 0x6a8aff); scene.children.forEach((o) => { if (o.isHemisphereLight) { o.color.set(n ? 0xdde4ff : 0xa4466a); o.groundColor.set(n ? 0x403a38 : 0x1a0d1a); } }); scene.background.set(n ? 0x2a2c34 : 0x1a1020); scene.fog.color.set(n ? 0x2a2c34 : 0x2b1021); },
  view(pos, target) { camera.position.set(...pos); controls.target.set(...target); controls.update(); },
};
refreshUI();
requestAnimationFrame(frame);
