import * as THREE from 'three';

/**
 * The stock GLB faces are a flat light-peach texture with tiny faint features, which reads as a blank pale mask at fight distance.
 * Repaint a graded copy: tint the skin toward the body tone, add eye-socket / nose / cheek shading, weighty brows, darker lids and
 * irises, and a firm mouth line. Features sit at fixed UV positions shared by all the stock faces.
 * `kag`: sterner brows, deeper sockets, a hollower cheek. The original image is kept so this can be re-run when tuning.
 */
export function gradeFaceTexture(m, kag = false) {
  const src = m.userData.faceSrc || (m.userData.faceSrc = m.map?.image);
  if (!src) return;
  const S = 1024;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0, S, S);
  const P = (u, v) => [u * S, v * S];
  // 1. tint the whole face toward a warmer, darker body skin tone
  x.globalCompositeOperation = 'multiply';
  x.fillStyle = kag ? '#c79d82' : '#d6a889';
  x.fillRect(0, 0, S, S);
  // 2. soft form shadows
  const blob = (u, v, rx, ry, a, col = '70,36,28') => {
    const [px, py] = P(u, v);
    x.save(); x.translate(px, py); x.scale(rx * S, ry * S);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore();
  };
  const sk = kag ? 1.25 : 1;
  for (const s of [-1, 1]) {
    blob(0.5 + s * 0.058, 0.49, 0.062, 0.04, 0.5 * sk); // eye sockets
    blob(0.5 + s * 0.04, 0.58, 0.03, 0.09, 0.28 * sk); // either side of the nose bridge
    blob(0.5 + s * 0.13, 0.66, 0.09, 0.13, (kag ? 0.24 : 0.14)); // cheek hollows
    blob(0.5 + s * 0.22, 0.52, 0.1, 0.26, 0.2); // face edge
  }
  blob(0.5, 0.682, 0.05, 0.03, 0.4); // under the nose
  blob(0.5, 0.775, 0.06, 0.03, 0.14); // under the lip
  blob(0.5, 0.9, 0.17, 0.06, 0.18); // jaw / chin
  blob(0.5, 0.36, 0.2, 0.08, 0.2); // under the hairline
  // 3. hard features, drawn opaque
  x.globalCompositeOperation = 'source-over';
  x.lineCap = 'round'; x.lineJoin = 'round';
  const ink = kag ? '#120a09' : '#1a100c';
  for (const s of [-1, 1]) {
    const ex = 0.5 + s * 0.058, ey = 0.499;
    // brow: thick, angled in and down (Kagero) or level and calm (Ren)
    const [bx0, by0] = P(0.5 + s * 0.1, kag ? 0.425 : 0.432), [bx1, by1] = P(0.5 + s * 0.028, kag ? 0.452 : 0.442), [bxm, bym] = P(0.5 + s * 0.065, kag ? 0.424 : 0.426);
    x.strokeStyle = ink; x.lineWidth = kag ? 15 : 12;
    x.beginPath(); x.moveTo(bx0, by0); x.quadraticCurveTo(bxm, bym, bx1, by1); x.stroke();
    // eye: dark lid lines and a firm iris
    const [px, py] = P(ex, ey);
    x.lineWidth = 7; x.strokeStyle = ink;
    x.beginPath(); x.moveTo(px - 24, py + (kag ? s * 3 : 1)); x.quadraticCurveTo(px, py - 15, px + 24, py + (kag ? -s * 3 : 1)); x.stroke();
    x.lineWidth = 3.5; x.beginPath(); x.moveTo(px - 21, py + 7); x.quadraticCurveTo(px, py + 13, px + 21, py + 6); x.stroke();
    x.fillStyle = kag ? '#1c0c0a' : '#241410';
    x.beginPath(); x.ellipse(px, py - 1, 8.5, 10, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(px + 3, py - 5, 2.2, 0, Math.PI * 2); x.fill();
  }
  // nostrils and a firm mouth line
  const [nx, ny] = P(0.5, 0.664);
  x.fillStyle = 'rgba(60,24,18,0.75)';
  for (const s of [-1, 1]) { x.beginPath(); x.ellipse(nx + s * 11, ny, 6, 4, 0, 0, Math.PI * 2); x.fill(); }
  const [mx, my] = P(0.5, 0.735);
  x.strokeStyle = kag ? '#4a1a18' : '#6a2c26'; x.lineWidth = kag ? 7 : 6;
  x.beginPath(); x.moveTo(mx - 30, my + (kag ? 3 : 0)); x.quadraticCurveTo(mx, my + (kag ? -1 : 3), mx + 30, my + (kag ? 3 : 0)); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.flipY = m.map.flipY; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = m.map.anisotropy || 4; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT;
  m.map = t; m.needsUpdate = true;
}
