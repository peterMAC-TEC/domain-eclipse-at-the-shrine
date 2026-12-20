// A katana built from parts, in rig units (the GLB skeletons are ~1.75 tall; bones are unscaled).
//   held:  the drawn sword, origin at the middle of the grip, +Y toward the tip (blade 0.12 .. 0.86)
//   saya:  the scabbard on the hip with the hilt showing; setDrawn() hides the hilt once the sword is in the hand
// Parts: lacquered saya with kurikata knob, gold koiguchi and kojiri, red sageo cord; tsuka wrapped in diamond ito over
// white same; tsuba with a rim; habaki; a curved blade with a lighter hamon edge band and an angled kissaki.
import * as THREE from 'three';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o });
const MATS = () => ({
  lacquer: mat(0x120d16, { roughness: 0.28, metalness: 0.35 }),
  gold: mat(0xc9a24a, { roughness: 0.35, metalness: 0.85 }),
  cord: mat(0xb01626, { roughness: 0.8 }),
  ito: mat(0x1c2236, { roughness: 0.9 }),
  same: mat(0xe9e2d0, { roughness: 0.7 }),
  steel: mat(0xcfd6e2, { roughness: 0.16, metalness: 0.95 }),
  hamon: mat(0xf4f8ff, { roughness: 0.1, metalness: 0.9, emissive: 0x24304a }),
  iron: mat(0x23232b, { roughness: 0.4, metalness: 0.8 }),
});

const BLADE_LEN = 0.74, TSUBA_Y = 0.12;

function bladeGeometry() {
  // profile in (x = width, y = length): spine on +x, edge on -x, a kissaki tip cut at an angle
  const w0 = 0.017, w1 = 0.012, n = 14;
  const sh = new THREE.Shape();
  sh.moveTo(w0, 0);
  for (let i = 1; i <= n; i++) { const t = i / n; sh.lineTo(w0 + (w1 - w0) * t, BLADE_LEN * t * 0.97); }
  sh.lineTo(-w1 * 0.1, BLADE_LEN);                       // kissaki
  for (let i = n; i >= 0; i--) { const t = i / n; sh.lineTo(-(w0 + (w1 - w0) * t) * 0.95, BLADE_LEN * t * 0.97); }
  sh.lineTo(w0, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.0025, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -0.004);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / BLADE_LEN; p.setZ(i, p.getZ(i) + 0.03 * t * t); } // sori: the curve
  g.computeVertexNormals();
  return g;
}

function tsuka(M) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.26, 10).scale(1.15, 1, 0.82), M.same);
  core.position.y = -0.01; g.add(core);
  // diamond wrap: crossed ito bands
  for (let i = 0; i < 9; i++) {
    for (const s of [1, -1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.007, 0.034), M.ito);
      b.position.y = -0.125 + i * 0.026; b.rotation.y = s * 0.5; b.rotation.z = s * 0.45; g.add(b);
    }
  }
  const kashira = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6).scale(1.15, 0.7, 0.85), M.gold); kashira.position.y = -0.14; g.add(kashira);
  const fuchi = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.02, 10).scale(1.15, 1, 0.85), M.gold); fuchi.position.y = 0.1; g.add(fuchi);
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.009, 18).scale(1, 1, 0.9), M.iron); tsuba.position.y = TSUBA_Y; g.add(tsuba);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.004, 5, 20), M.gold); rim.rotation.x = Math.PI / 2; rim.position.y = TSUBA_Y; rim.scale.set(1, 0.9, 1); g.add(rim);
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.03, 0.016), M.gold); habaki.position.y = TSUBA_Y + 0.02; g.add(habaki);
  return g;
}

export function buildKatana() {
  const M = MATS();
  // ---------------- held sword
  const held = new THREE.Group();
  const hilt = tsuka(M); held.add(hilt);
  const blade = new THREE.Mesh(bladeGeometry(), M.steel); blade.position.y = TSUBA_Y; held.add(blade);
  // hamon: a thin brighter band hugging the edge
  const bandShape = new THREE.Shape();
  const bw = 0.0075, n = 10;
  bandShape.moveTo(-0.0165, 0);
  for (let i = 1; i <= n; i++) { const t = i / n; bandShape.lineTo(-0.0165 + 0.0035 * t, BLADE_LEN * t * 0.95); }
  for (let i = n; i >= 0; i--) { const t = i / n; bandShape.lineTo(-0.0165 + 0.0035 * t + bw * (1 - t * 0.6), BLADE_LEN * t * 0.95); }
  const hg = new THREE.ShapeGeometry(bandShape);
  const hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const t = hp.getY(i) / BLADE_LEN; hp.setZ(i, 0.0066 + 0.03 * t * t); }
  const hamon = new THREE.Mesh(hg, M.hamon); hamon.position.y = TSUBA_Y; hamon.material.side = THREE.DoubleSide; held.add(hamon);
  const hamon2 = hamon.clone(); hamon2.position.z = -0.0132; held.add(hamon2);
  // ---------------- scabbard on the hip: hilt at the origin, body running toward +Y
  const saya = new THREE.Group();
  const sh = tsuka(M); saya.add(sh);
  const L = BLADE_LEN * 1.02;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.029, L, 12).scale(1.05, 1, 0.78), M.lacquer);
  body.position.y = TSUBA_Y + 0.03 + L / 2; saya.add(body);
  const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.028, 12).scale(1.05, 1, 0.8), M.gold); mouth.position.y = TSUBA_Y + 0.036; saya.add(mouth);
  const kojiri = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).scale(1.05, 1.1, 0.78), M.gold); kojiri.position.y = TSUBA_Y + 0.03 + L; saya.add(kojiri);
  const kuri = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.02), M.lacquer); kuri.position.set(0, TSUBA_Y + 0.14, -0.033); saya.add(kuri);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.005, 5, 14), M.cord); cord.position.set(0, TSUBA_Y + 0.14, -0.04); cord.scale.set(0.6, 1.3, 1); saya.add(cord);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.22, 5), M.cord); tail.position.set(0.012, TSUBA_Y + 0.02, -0.04); tail.rotation.z = 0.12; saya.add(tail);
  saya.userData.hilt = sh;
  return { held, saya, hilt: sh, bladeMesh: blade, len: TSUBA_Y + BLADE_LEN };
}

export { BLADE_LEN, TSUBA_Y };
