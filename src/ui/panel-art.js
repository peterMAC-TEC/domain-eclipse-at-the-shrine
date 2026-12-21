// Painted scenes for the story interludes, generated in code (no image files): layered SVG silhouettes with rim light,
// eclipse, torii, lanterns, mist. Every scene is { tall, focus, layers: [{ d, svg }] } in a 1600 x 900 space
// (1600 x 1350 when `tall`, for tilt shots). `d` is the parallax depth: 0 = sky (barely moves), 1 = foreground.
// `focus` is the x (0..1) kept in frame on narrow portrait screens.

import { bustInner } from './portraits.js';

const INK = '#08050a';
let _id = 0; const uid = () => `pa${++_id}`;
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const n1 = (v) => Math.round(v * 10) / 10;

const COL = { gold: '255,200,120', red: '228,80,58', cyan: '90,200,255', violet: '184,120,255', jade: '64,255,154', white: '255,244,226', ember: '255,106,48', warm: '255,170,90' };
const RIM = { gold: '#ffd9a0', red: '#e4503a', cyan: '#5ac8ff', violet: '#b878ff', jade: '#40ff9a', pale: '#9aa4c0', warm: '#ffb060' };

/** shared gradients, injected once into the document */
export const DEFS = (() => {
  const lin = (id, stops, v = true) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const rad = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;
  let s = '';
  s += lin('skyNight', [[0, '#04020a'], [.5, '#150a1d'], [1, '#43182a']]);
  s += lin('skyDusk', [[0, '#09040b'], [.45, '#2a0f1e'], [.8, '#6e2124'], [1, '#b34a2e']]);
  s += lin('skyDawn', [[0, '#231f4a'], [.38, '#94506a'], [.72, '#f59d6c'], [1, '#ffe8b4']]);
  s += lin('skyStorm', [[0, '#04060c'], [.55, '#0f1a2a'], [1, '#27425c']]);
  s += lin('skyAsh', [[0, '#07050b'], [.6, '#1c1226'], [1, '#4b2a3a']]);
  s += lin('wallWarm', [[0, '#120806'], [.6, '#2d150d'], [1, '#4a2412']]);
  s += lin('floorDark', [[0, '#150b0d'], [1, '#050304']]);
  s += lin('fogUp', [[0, 'rgba(120,70,110,0)'], [1, 'rgba(120,70,110,.55)']]);
  s += lin('fogWarm', [[0, 'rgba(255,150,90,0)'], [1, 'rgba(255,150,90,.45)']]);
  s += lin('lacquer', [[0, '#4a1210'], [.5, '#2a0a0a'], [1, '#120405']]);
  s += lin('bronze', [[0, '#6a4a22'], [.5, '#2a1a10'], [1, '#0e0806']], false);
  s += lin('skin', [[0, '#3a2226'], [1, '#150b0e']]);
  s += rad('corona', [[0, '#000'], [.29, '#000'], [.31, 'rgba(255,226,170,.95)'], [.37, 'rgba(255,150,70,.5)'], [.62, 'rgba(228,80,58,.14)'], [1, 'rgba(228,80,58,0)']]);
  s += rad('coronaGold', [[0, '#000'], [.29, '#000'], [.31, 'rgba(255,240,200,1)'], [.42, 'rgba(255,190,100,.6)'], [.7, 'rgba(255,140,60,.18)'], [1, 'rgba(255,140,60,0)']]);
  for (const [k, c] of Object.entries(COL)) {
    s += rad(`glow-${k}`, [[0, `rgba(${c},.95)`], [.35, `rgba(${c},.38)`], [1, `rgba(${c},0)`]]);
    s += rad(`soft-${k}`, [[0, `rgba(${c},.55)`], [1, `rgba(${c},0)`]]);
  }
  s += rad('fog-violet', [[0, 'rgba(120,80,150,.55)'], [1, 'rgba(120,80,150,0)']]);
  s += rad('fog-warm', [[0, 'rgba(255,170,110,.5)'], [1, 'rgba(255,170,110,0)']]);
  s += rad('fog-blue', [[0, 'rgba(110,150,200,.4)'], [1, 'rgba(110,150,200,0)']]);
  s += rad('fog-ash', [[0, 'rgba(160,140,160,.4)'], [1, 'rgba(160,140,160,0)']]);
  s += rad('vig', [[.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.7)']]);
  for (const [k, c] of Object.entries(RIM)) s += lin(`rim-${k}`, [[0, c], [.3, INK], [1, INK]], false);
  for (const [k, c] of Object.entries(RIM)) s += lin(`rimR-${k}`, [[0, INK], [.7, INK], [1, c]], false);
  s += rad('iris-gold', [[0, '#fff2c8'], [.45, '#f0b050'], [1, '#6a3410']]);
  s += rad('iris-cyan', [[0, '#e8fbff'], [.45, '#50c8ff'], [1, '#12405e']]);
  s += rad('bellLip', [[0, '#fff2c8'], [.5, 'rgba(255,190,100,.5)'], [1, 'rgba(255,190,100,0)']]);
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>${s}</defs></svg>`;
})();

// ---------------------------------------------------------------- primitives
const glow = (cx, cy, r, c = 'gold', o = 1) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#glow-${c})" opacity="${o}"/>`;
const soft = (cx, cy, rx, ry, c = 'warm', o = 1) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#soft-${c})" opacity="${o}"/>`;
const fogEl = (cx, cy, rx, ry, c = 'violet', o = 1) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#fog-${c})" opacity="${o}"/>`;
const stars = (seed, n, ymax = 520, o = .8) => { const r = rnd(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${n1(r() * 1600)}" cy="${n1(r() * ymax)}" r="${n1(.5 + r() * 1.4)}" fill="#fff" opacity="${n1(o * (.3 + r() * .7))}"/>`; return s; };
const rect = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
const sky = (id, h = 900) => `<rect width="1600" height="${h}" fill="url(#${id})"/>`;

function eclipse(cx, cy, R, gold = false) {
  return `<circle cx="${cx}" cy="${cy}" r="${R * 3.4}" fill="url(#${gold ? 'coronaGold' : 'corona'})"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#000"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${R + 1.5}" fill="none" stroke="#ffe2b0" stroke-width="2.4" opacity=".9"/>`
    + `<circle cx="${cx + R * .74}" cy="${cy - R * .66}" r="${R * .09}" fill="#fff7e4"/>` + glow(cx + R * .74, cy - R * .66, R * .5, 'white', .55);
}

/** a ridge silhouette; returns { svg, y(x) } so things can stand on it */
function ridge(seed, baseY, amp, fill, { h = 900, rough = 1 } = {}) {
  const r = rnd(seed); const ph = [r() * 6, r() * 6, r() * 6, r() * 6];
  const fy = (x) => baseY - amp * (.5 * Math.sin(x * .0038 + ph[0]) + .3 * Math.sin(x * .0105 + ph[1]) + .15 * Math.sin(x * .026 + ph[2]) + .05 * rough * Math.sin(x * .07 + ph[3]));
  let d = `M-60 ${h}`; for (let x = -60; x <= 1660; x += 20) d += ` L${x} ${n1(fy(x))}`; d += ` L1660 ${h} Z`;
  return { svg: `<path d="${d}" fill="${fill}"/>`, y: fy };
}
const cedar = (x, y, h, fill = INK) => { const w = h * .26; return `<path d="M${x} ${y - h} L${n1(x + w * .5)} ${n1(y - h * .66)} L${n1(x + w * .26)} ${n1(y - h * .66)} L${n1(x + w * .78)} ${n1(y - h * .34)} L${n1(x + w * .42)} ${n1(y - h * .34)} L${n1(x + w)} ${y} L${n1(x - w)} ${y} L${n1(x - w * .42)} ${n1(y - h * .34)} L${n1(x - w * .78)} ${n1(y - h * .34)} L${n1(x - w * .26)} ${n1(y - h * .66)} L${n1(x - w * .5)} ${n1(y - h * .66)}Z" fill="${fill}"/>`; };
function treeline(seed, yf, n, hmin, hmax, fill, x0 = -40, x1 = 1640) { const r = rnd(seed); let s = ''; for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + r() * .8) / n; s += cedar(n1(x), n1(typeof yf === 'function' ? yf(x) + 12 : yf), n1(hmin + r() * (hmax - hmin)), fill); } return s; }

function torii(x, y, s = 1, fill = INK, light = null) {
  const g = `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}">`
    + `<path d="M-104 0 L-96 -250 L-72 -250 L-76 0Z"/><path d="M104 0 L96 -250 L72 -250 L76 0Z"/>`
    + `<rect x="-132" y="-206" width="264" height="22"/><rect x="-6" y="-246" width="12" height="42"/>`
    + `<path d="M-220 -262 Q-110 -258 0 -280 Q110 -258 220 -262 L238 -300 Q110 -296 0 -322 Q-110 -296 -238 -300Z"/><rect x="-186" y="-262" width="372" height="18"/></g>`;
  return (light ? glow(x, y - 150 * s, 240 * s, light, .35) : '') + g;
}
function pagoda(x, y, s = 1, fill = INK, tiers = 5) {
  let g = `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}">`; let yy = 0, w = 150;
  for (let i = 0; i < tiers; i++) { const bh = 44; g += `<rect x="${-w * .62}" y="${yy - bh}" width="${w * 1.24}" height="${bh}"/>`; yy -= bh; g += `<path d="M${-w - 26} ${yy + 2} Q${-w * .5} ${yy - 4} 0 ${yy - 38} Q${w * .5} ${yy - 4} ${w + 26} ${yy + 2} Q${w * .5} ${yy + 12} 0 ${yy + 8} Q${-w * .5} ${yy + 12} ${-w - 26} ${yy + 2}Z"/>`; yy -= 20; w *= .83; }
  return g + `<rect x="-3" y="${yy - 70}" width="6" height="70"/><circle cx="0" cy="${yy - 78}" r="6"/></g>`;
}
/** a hanging paper lantern. lit = warm glow, otherwise a dead dark shell */
function lantern(x, y, s = 1, lit = true, c = 'gold') {
  return `<g transform="translate(${x} ${y}) scale(${s})">` + (lit ? glow(0, 0, 76, c, .95) : '')
    + `<line x1="0" y1="-70" x2="0" y2="-20" stroke="${INK}" stroke-width="2"/>`
    + `<ellipse cx="0" cy="0" rx="15" ry="21" fill="${lit ? '#ffd596' : '#150b10'}" stroke="${INK}" stroke-width="2"/>`
    + (lit ? '<path d="M-12 -9 Q0 -4 12 -9 M-14 0 Q0 5 14 0 M-12 9 Q0 14 12 9" stroke="#e0602a" stroke-width="1.4" fill="none" opacity=".6"/>' : '<path d="M-12 -9 Q0 -4 12 -9 M-14 0 Q0 5 14 0 M-12 9 Q0 14 12 9" stroke="#2a1a22" stroke-width="1.2" fill="none"/>')
    + `<rect x="-9" y="-25" width="18" height="6" fill="${INK}"/><rect x="-9" y="19" width="18" height="6" fill="${INK}"/></g>`;
}
function lanternString(x0, y0, x1, y1, sag, n, lit = true, c = 'gold', s = 1, seed = 3) {
  const r = rnd(seed); const my = (y0 + y1) / 2 + sag; let out = `<path d="M${x0} ${y0} Q${(x0 + x1) / 2} ${my} ${x1} ${y1}" stroke="${INK}" stroke-width="3" fill="none"/>`;
  let lamps = ''; for (let i = 1; i <= n; i++) { const t = i / (n + 1); const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1; lamps += lantern(n1(x), n1(y + 40 * s), s, lit ? (r() > .12) : false, c); }
  return out + lamps;
}
function house(x, y, w, h, fill = INK, win = null) {
  let s = `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${fill}"/>`;
  s += `<path d="M${x - 16} ${y - h + 4} Q${x + w * .28} ${y - h - 6} ${x + w * .5} ${y - h - 40} Q${x + w * .72} ${y - h - 6} ${x + w + 16} ${y - h + 4} L${x + w + 4} ${y - h + 16} L${x - 4} ${y - h + 16}Z" fill="${fill}"/>`;
  if (win) s += glow(x + w * .5, y - h * .45, w * .55, win, .6) + `<rect x="${x + w * .36}" y="${y - h * .62}" width="${w * .28}" height="${h * .3}" fill="${win === 'gold' ? '#ffcf8a' : '#cfe8ff'}" opacity=".9"/>`;
  return s;
}

// ---------------------------------------------------------------- people (unit height 100, feet at 0, facing right)
/** figure(kind, x, y, h, { flip, rim, pose }) kinds: ren kagero sorai aoi tomo hollow. poses: stand reach up kneel bow */
/** a tapered rounded capsule from (x1,y1) r1 to (x2,y2) r2 � the building block of every finger and forearm */
function cap(x1, y1, x2, y2, r1, r2) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, q = (x, y) => `${n1(x)} ${n1(y)}`;
  return `M${q(x1 + nx * r1, y1 + ny * r1)} L${q(x2 + nx * r2, y2 + ny * r2)} A${n1(r2)} ${n1(r2)} 0 0 0 ${q(x2 - nx * r2, y2 - ny * r2)} L${q(x1 - nx * r1, y1 - ny * r1)} A${n1(r1)} ${n1(r1)} 0 0 0 ${q(x1 + nx * r1, y1 + ny * r1)}Z`;
}
/** one jointed finger: two phalanges that bend by `bend` radians, tapering, with round tips. returns a path d string */
function finger(bx, by, ang, len, w, bend = 0) {
  // three phalanges (proximal, middle, distal) that curl a little more at each joint, tapering to a rounded tip, so a hand reads as flesh and not as sticks
  const ls = [.46, .31, .23], ws = [w, w * .9, w * .8, w * .64]; let x = bx, y = by, a = ang, d = '';
  for (let i = 0; i < 3; i++) {
    const nx = x + Math.cos(a) * len * ls[i], ny = y + Math.sin(a) * len * ls[i];
    d += cap(x, y, nx, ny, ws[i], ws[i + 1]); x = nx; y = ny; a += bend * (.45 + i * .3);
  }
  return d;
}
/** a hand: palm + four jointed fingers + thumb, pointing along (ux,uy) from wrist (sx,sy). scale s (1 = about 10 units across). curl 0 open .. 1 loose fist */
function handShape(sx, sy, ux, uy, s = 1, curl = 0) {
  const ang = Math.atan2(uy, ux), nx = -uy, ny = ux, q = (x, y) => `${n1(x)} ${n1(y)}`;
  const P = (f, sd) => [sx + ux * f * s + nx * sd * s, sy + uy * f * s + ny * sd * s];
  const [a1, a2] = P(0, -3), [b1, b2] = P(0, 3), [c1, c2] = P(6.8, 4.5), [d1, d2] = P(6.8, -4.5);
  let d = `M${q(a1, a2)} Q${q(...P(3, -5.6))} ${q(d1, d2)} Q${q(...P(8.4, 0))} ${q(c1, c2)} Q${q(...P(3, 5.6))} ${q(b1, b2)}Z`;
  // little, ring, middle, index (varied lengths, fanned a touch, each curling slightly even when open) and a two-jointed thumb that springs from the heel of the palm
  [[-3.5, -.34, 6.6, .17], [-1.3, -.15, 8.6, .14], [1.0, .02, 9.4, .12], [3.0, .2, 8.4, .15]].forEach(([sd, spread, len, rest], i) => {
    const [fx, fy] = P(6.5, sd); d += finger(fx, fy, ang + spread * (1 - curl * .6), len * s * (1 - curl * .32), 1.12 * s, rest + curl * (.75 + i * .08));
  });
  const [tx, ty] = P(1.4, 4.0), ta = ang + 1.0 - curl * .45, tm = [tx + Math.cos(ta) * 3.6 * s, ty + Math.sin(ta) * 3.6 * s], ta2 = ta - .5 - curl * .3;
  d += cap(tx, ty, tm[0], tm[1], 1.7 * s, 1.35 * s) + cap(tm[0], tm[1], tm[0] + Math.cos(ta2) * 3.1 * s, tm[1] + Math.sin(ta2) * 3.1 * s, 1.35 * s, 1.0 * s);
  return d;
}
/** a reaching arm: tapered forearm + a properly jointed open hand. returns path markup */
function reachArm(sx, sy, ex, ey, fill, spread = 1) {
  const dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  return `<path d="${cap(sx, sy, ex, ey, 3.3, 2.1)}" fill="${fill}"/><path d="${handShape(ex, ey, ux, uy, .62 * spread, 0)}" fill="${fill}"/>`;
}

function fig(kind, x, y, h, { flip = false, rim = 'gold', pose = 'stand', rimSide = 'L' } = {}) {
  const fill = `url(#${rimSide === 'R' ? 'rimR' : 'rim'}-${rim})`; const sc = h / 100;
  const P = (d, f = fill, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
  let b = '';
  const reach = pose === 'reach', up = pose === 'up', kneel = pose === 'kneel', bow = pose === 'bow';
  const top = kneel ? -66 : -80;
  if (kind === 'sorai') {
    b += P(`M-8 ${top - 14} C-15 ${top + 8} -13 ${top + 30} -9 ${top + 44} L9 ${top + 44} C13 ${top + 30} 15 ${top + 8} 8 ${top - 14}Z`, fill); // long hair behind
    b += kneel ? P('M-14 -66 Q0 -70 14 -66 L18 -32 L36 0 L-36 0 L-18 -32Z') : P('M-14 -82 Q0 -86 14 -82 L18 -40 L27 0 L-27 0 L-18 -40Z');
    b += kneel ? P('M-14 -64 L-36 -22 L-26 -14 L-12 -42Z') + P('M14 -64 L36 -22 L26 -14 L12 -42Z') : up ? P('M-14 -80 L-18 -112 L-11 -112 L-9 -82Z') + P('M14 -80 L18 -112 L11 -112 L9 -82Z') : reach ? P('M-14 -80 L-32 -42 L-24 -36 L-13 -58Z') + reachArm(12, -76, 40, -68, fill) : P('M-14 -80 L-32 -42 L-24 -36 L-13 -58Z') + P('M14 -80 L32 -42 L24 -36 L13 -58Z');
    b += `<ellipse cx="${bow ? 3 : 0}" cy="${kneel ? -75 : bow ? -86 : -89}" rx="7.2" ry="8.4" fill="${fill}"/>` + `<circle cx="${bow ? 3 : 0}" cy="${kneel ? -85 : -99}" r="3.6" fill="${fill}"/>` + P(`M-8 ${kneel ? -79 : -92} Q0 ${kneel ? -90 : -104} 8 ${kneel ? -79 : -92} L7 ${kneel ? -75 : -86} L-7 ${kneel ? -75 : -86}Z`);
  } else if (kind === 'kagero') {
    b += P(`M12 -78 C30 -74 46 -78 58 -90 C48 -70 30 -64 10 -68Z`); // scarf tail
    b += P('M-13 -82 Q0 -85 13 -82 L17 -50 L24 0 L-24 0 L-17 -50Z') + P('M-13 -82 L-8 -91 L8 -91 L13 -82 L9 -76 L-9 -76Z');
    b += reach ? P('M-13 -80 L-26 -52 L-19 -47 L-13 -62Z') + reachArm(12, -76, 40, -70, fill) : P('M-13 -80 L-27 -50 L-20 -45 L-13 -62Z') + P('M13 -80 L27 -50 L20 -45 L13 -62Z');
    b += `<ellipse cx="0" cy="-92" rx="6.6" ry="7.6" fill="${fill}"/>` + P('M-8 -94 L-12 -105 L-5 -99 L-3 -110 L1 -100 L6 -108 L7 -98 L12 -101 L9 -90 L5 -94 L-5 -92Z');
  } else if (kind === 'aoi') {
    b += P('M-9 -74 Q0 -77 9 -74 L13 -36 L18 0 L-18 0 L-13 -36Z') + `<circle cx="0" cy="-92" r="3.6" fill="${fill}"/>` + `<ellipse cx="0" cy="-82" rx="6.4" ry="7.4" fill="${fill}"/>`;
    b += P('M-9 -72 L-15 -46 L-10 -43 L-7 -60Z') + P('M9 -72 L15 -46 L10 -43 L7 -60Z') + '<rect x="-7" y="-44" width="14" height="40" fill="rgba(70,64,84,.55)"/>';
  } else if (kind === 'tomo') {
    b += P('M-9 -60 Q0 -63 9 -60 L12 -28 L15 0 L-15 0 L-12 -28Z') + `<ellipse cx="0" cy="-72" rx="7.4" ry="8" fill="${fill}"/>` + P('M-8 -75 Q0 -86 8 -75 L5 -71 L-6 -71Z');
    if (pose === 'give') b += P('M-9 -58 L-14 -36 L-9 -34 L-7 -48Z') + reachArm(9, -56, 38, -58, fill);
    else {
      b += P('M-9 -58 L-14 -36 L-9 -34 L-7 -48Z') + P('M9 -58 L16 -78 L20 -75 L13 -52Z');
      b += `<path d="M18 -76 Q8 -104 22 -132" stroke="#aaa" stroke-width=".8" fill="none"/><path d="M22 -156 L32 -140 L22 -124 L12 -140Z" fill="#b8322c"/>`;
    }
  } else if (kind === 'hollow') {
    b += P('M-9 -76 Q0 -79 9 -76 L12 -40 L16 0 L-16 0 L-12 -40Z') + `<ellipse cx="2" cy="-86" rx="6.6" ry="7.6" fill="${fill}"/>` + P('M-8 -84 Q0 -98 9 -86 L8 -80 L-6 -80Z') + P('M-9 -74 L-12 -46 L-8 -44 L-6 -66Z') + P('M9 -74 L12 -46 L8 -44 L6 -66Z');
  } else { // ren
    b += P(`M-8.5 ${top - 10} C-9 ${top - 21} -2 ${top - 24} 3 ${top - 23} C9 ${top - 22} 10 ${top - 15} 8.5 ${top - 10} L13 ${top - 3} L6 ${top - 8} L2 ${top - 6} L-3 ${top - 9} L-10 ${top - 5}Z`);
    b += kneel ? P('M-12 -64 Q0 -68 12 -64 L16 -32 L32 0 L-32 0 L-16 -32Z') : P('M-12 -80 Q0 -83 12 -80 L15 -48 L21 0 L-21 0 L-15 -48Z');
    b += kneel ? '' : '<rect x="-14.6" y="-50" width="29.2" height="5" fill="#7a1c18"/>';
    b += up ? P('M-12 -78 L-15 -112 L-9 -112 L-8 -80Z') + P('M12 -78 L15 -112 L9 -112 L8 -80Z') + `<circle cx="-12" cy="-114" r="3.4" fill="${fill}"/><circle cx="12" cy="-114" r="3.4" fill="${fill}"/>`
      : reach ? P('M-12 -78 L-24 -52 L-18 -47 L-13 -62Z') + reachArm(11, -75, 38, -68, fill)
      : P(`M-12 ${top} L-24 ${top + 28} L-18 ${top + 33} L-13 ${top + 18}Z`) + P(`M12 ${top} L24 ${top + 28} L18 ${top + 33} L13 ${top + 18}Z`);
    b += `<ellipse cx="0" cy="${kneel ? -76 : -88}" rx="7" ry="8" fill="${fill}"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${flip ? -sc : sc} ${sc})">${b}</g>`;
}

/** eye close-up (the viewer's right eye; flip for the left) */
function eye(cx, cy, w, c, { flip = false, narrow = 1, refl = 'eclipse' } = {}) {
  const id = uid(), h = w * .46 * narrow; const sgn = flip ? -1 : 1;
  const upper = `M${-w} ${h * .15} Q${-w * .35} ${-h * 1.2} ${w * .85} ${-h * .55} Q${w * 1.05} ${-h * .38} ${w * 1.15} ${-h * .05}`;
  const lower = `Q${w * .4} ${h * .85} ${-w} ${h * .15}Z`;
  const irisR = h * .86;
  return `<g transform="translate(${cx} ${cy}) scale(${sgn} 1)"><clipPath id="${id}"><path d="${upper} ${lower}"/></clipPath>`
    + `<path d="${upper} ${lower}" fill="#c9bdb6" opacity=".82"/>`
    + `<g clip-path="url(#${id})"><circle cx="${w * .12}" cy="${-h * .12}" r="${irisR}" fill="url(#iris-${c})"/><circle cx="${w * .12}" cy="${-h * .12}" r="${irisR * .42}" fill="#080406"/>`
    + (refl === 'eclipse' ? `<circle cx="${w * .12 + irisR * .22}" cy="${-h * .12 - irisR * .2}" r="${irisR * .2}" fill="#000" stroke="#ffe2b0" stroke-width="1.6"/>` : `<path d="M${w * .02} ${-h * .9} L${w * .2} ${-h * .1} L${w * .1} ${-h * .1} L${w * .26} ${h * .6}" stroke="#eaffff" stroke-width="3" fill="none"/>`)
    + `<circle cx="${w * .12 - irisR * .34}" cy="${-h * .12 - irisR * .36}" r="${irisR * .13}" fill="#fff"/><path d="M${-w} ${-h * 1.4} H${w * 1.3} V${-h * .02} Q${w * .1} ${-h * .6} ${-w} ${h * .1}Z" fill="#000" opacity=".28"/></g>`
    + `<path d="${upper}" fill="none" stroke="#000" stroke-width="${h * .28}" stroke-linecap="round"/>`
    + `<path d="M${w * 1.15} ${-h * .05} L${w * 1.42} ${-h * .3} M${w * 1.1} ${-h * .22} L${w * 1.32} ${-h * .6}" stroke="#000" stroke-width="${h * .14}" stroke-linecap="round"/>`
    + `<path d="M${-w * 1.05} ${-h * 1.9} Q${w * .3} ${-h * 2.6} ${w * 1.2} ${-h * 2.0} Q${w * .3} ${-h * 2.2} ${-w * 1.05} ${-h * 1.5}Z" fill="#050305"/></g>`;
}
function faceBand(c, seed, { tilt = 0 } = {}) {
  const r = rnd(seed); let hair = '';
  for (let i = 0; i < 16; i++) { const x = 80 + i * 96 + r() * 50, l = 160 + r() * 200; hair += `<path d="M${n1(x)} 0 L${n1(x + 40)} 0 L${n1(x + 14 + (r() - .5) * 60)} ${n1(l)}Z" fill="#050305"/>`; }
  return `<rect width="1600" height="900" fill="#040205"/>` + glow(800, 450, 700, c === 'cyan' ? 'cyan' : 'gold', .22)
    + `<g transform="rotate(${tilt} 800 450)"><path d="M0 250 L1600 250 L1600 640 L0 640Z" fill="url(#skin)"/><path d="M0 250 L1600 250 L1600 280 L0 330Z" fill="rgba(255,200,150,.05)"/>`
    + `<path d="M690 250 L910 250 L880 520 L720 520Z" fill="rgba(0,0,0,.28)"/>${hair}`
    + `<path d="M120 330 Q420 270 640 320 L650 346 Q420 310 150 372Z" fill="#050305"/><path d="M1480 330 Q1180 270 960 320 L950 346 Q1180 310 1450 372Z" fill="#050305"/></g>`;
}

const stairs = (vx, vy, y0, rows, wTop, wBot, c0 = '#251522', c1 = '#0a0609') => {
  let s = ''; for (let i = rows; i >= 0; i--) { const t0 = i / rows, t1 = (i + 1) / rows; const f = (t) => Math.pow(t, 1.7); const ya = vy + (y0 - vy) * f(t0), yb = vy + (y0 - vy) * f(t1); const wa = wTop + (wBot - wTop) * f(t0), wb = wTop + (wBot - wTop) * f(t1);
    s += `<path d="M${n1(vx - wa)} ${n1(ya)} L${n1(vx + wa)} ${n1(ya)} L${n1(vx + wb)} ${n1(yb)} L${n1(vx - wb)} ${n1(yb)}Z" fill="${i % 2 ? c0 : c1}"/>`; }
  return s;
};
const ash = (seed, n, x0 = 0, x1 = 1600, y0 = 0, y1 = 900, col = '#ffe2c0', o = .7) => { const r = rnd(seed); let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${n1(x0 + r() * (x1 - x0))}" cy="${n1(y0 + r() * (y1 - y0))}" r="${n1(1 + r() * 2.6)}" fill="${col}" opacity="${n1(o * (.25 + r() * .75))}"/>`; return s; };
const rain = (seed, n, o = .35) => { const r = rnd(seed); let s = '<g stroke="#9ec4e8" stroke-width="1.4" stroke-linecap="round">'; for (let i = 0; i < n; i++) { const x = r() * 1700, y = r() * 940, l = 40 + r() * 70; s += `<line x1="${n1(x)}" y1="${n1(y)}" x2="${n1(x - l * .22)}" y2="${n1(y + l)}" opacity="${n1(o * (.3 + r() * .7))}"/>`; } return s + '</g>'; };
const bolt = (x0, y0, x1, y1, seed, c = '#dff6ff', w = 5) => { const r = rnd(seed); let d = `M${x0} ${y0}`; const n = 12; for (let i = 1; i < n; i++) { const t = i / n; d += ` L${n1(x0 + (x1 - x0) * t + (r() - .5) * 120)} ${n1(y0 + (y1 - y0) * t)}`; } d += ` L${x1} ${y1}`;
  return `<path d="${d}" stroke="rgba(90,200,255,.45)" stroke-width="${w * 4}" fill="none" stroke-linejoin="round"/><path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linejoin="round"/>`; };
const L = (d, svg) => ({ d, svg });
const ring = (cx, cy, rx, ry, c, o = 1, w = 3) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}"/>`;
const frame = (x, y, w, h, f = INK) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
/** a hand made from fat strokes with a rim edge. pts: [[x0,y0,x1,y1] ...] */
function hand(strokes, rim = '#ffd9a0', w = 30, ox = 3, oy = 3) {
  const draw = (col, ww, tx, ty) => `<g stroke="${col}" stroke-width="${ww}" stroke-linecap="round" fill="none" transform="translate(${tx} ${ty})">${strokes.map(([a, b, c2, d]) => `<path d="M${a} ${b} L${c2} ${d}"/>`).join('')}</g>`;
  return draw(rim, w, 0, 0) + draw('#0b070b', w - 5, ox, oy);
}


/** Ren's paper kite (Tomo's gift): diamond, cross sticks, a ribbon tail. torn = the paper is ripped, the string frayed */
const kite = (x, y, s = 1, rot = -12, torn = false) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${glow(0, 0, 150, 'warm', .25)}<path d="M0 -70 L44 -6 L0 78 L-44 -6Z" fill="#b8322c" stroke="#2a0c0a" stroke-width="3"/><path d="M0 -70 L44 -6 L0 -6Z" fill="#e8b860" opacity=".9"/><path d="M0 -70 L0 78 M-44 -6 L44 -6" stroke="#2a0c0a" stroke-width="2.5"/>`
  + (torn ? '<path d="M-44 -6 L-8 10 L-26 34 L-4 60 L0 78 L-44 -6Z" fill="#12080a"/><path d="M14 20 L32 4 L26 36Z" fill="#12080a"/>' : '')
  + `<path d="M0 78 Q-24 112 -4 144 Q18 176 -6 214" stroke="#e8b860" stroke-width="4" fill="none"/>` + [[-14, 114], [6, 160], [-2, 200]].map(([a, b]) => `<path d="M${a} ${b - 9} L${a + 9} ${b} L${a} ${b + 9} L${a - 9} ${b}Z" fill="#b8322c"/>`).join('') + '</g>';
/** a row of village houses; `dark` lists indices left unlit, `shut` marks a barred door on that house */
const village = (n, x0, step, baseY, dark = [], seed = 3, shut = -1) => [...Array(n)].map((_, i) => { const h = house(x0 + i * step, baseY - (i % 3) * 14, 120 + (i % 2) * 40, 90 + ((i + seed) % 3) * 20, '#0d060b', dark.includes(i) || i % 2 ? (dark.includes(i) ? null : 'gold') : null); return h + (i === shut ? `<rect x="${x0 + i * step + 42}" y="${baseY - (i % 3) * 14 - 52}" width="34" height="52" fill="#050205"/><path d="M${x0 + i * step + 36} ${baseY - (i % 3) * 14 - 28} h46" stroke="#2a1a1a" stroke-width="4"/>` : ''); }).join('');

// ---------------------------------------------------------------- close-ups: a speaker's painted face, lit from one side
function closeUp(who, c, { tear = false, rain = false } = {}) {
  const sky = c === 'gold' ? 'skyDawn' : c === 'cyan' ? 'skyStorm' : 'skyAsh';
  const face = `<rect y="760" width="1600" height="200" fill="#0a0508"/><g transform="translate(430 40) scale(7.4)">${bustInner(who)}</g>`
    + `<rect x="0" y="0" width="1600" height="900" fill="url(#rim-${c === 'gold' ? 'gold' : c})" opacity=".0"/>`
    + `<path d="M800 0 H1600 V900 H700 Z" fill="#05030a" opacity=".42"/>`
    + (tear ? `<path d="M${430 + 7.4 * 38.5} ${40 + 7.4 * 56} q-5 56 0 96 q7 -18 5 -48 q-2 -28 -5 -48Z" fill="#cfe8ff" opacity=".7"/>${glow(430 + 7.4 * 38.5, 40 + 7.4 * 62, 60, 'white', .5)}` : '');
  return { focus: .5, pz: 1, layers: [
    L(.05, sky.length ? `<rect width="1600" height="900" fill="url(#${sky})"/>` + glow(260, 330, 700, c === 'cyan' ? 'cyan' : c === 'violet' ? 'violet' : 'gold', .5) : ''),
    L(.35, face),
    L(.8, ash(9, 34, 0, 1600, 0, 900, c === 'cyan' ? '#bfe8ff' : '#ffe2c0', .6) + (rain ? rain_(9) : '')),
    L(1, `<rect width="1600" height="900" fill="url(#vig)"/><rect y="0" width="1600" height="50" fill="#000"/>`),
  ] };
}
const rain_ = (s) => rain(s, 60, .3);
/** a large open hand reaching right (wrist at 0,0): forearm, palm, four jointed fingers, thumb, rim-lit. curl 0 = open, 1 = loosely curled */
function bigHand(rim = '#ffd9a0', curl = 0, sc = 1) {
  const d = cap(-1100, 26, -10, 4, 96, 52) + handShape(0, 0, 1, 0, 30, curl) + ''; // the forearm runs off the frame, so the hand is never a floating stump
  const g = (col, dx, dy) => `<path d="${d}" fill="${col}"${dx || dy ? '' : ` stroke="${col}" stroke-width="2.5" stroke-linejoin="round"`} transform="translate(${dx} ${dy})"/>`; // the body pass is stroked too, so the joints between capsules close up and the rim never leaks through
  return `<g transform="scale(${sc})">${g(rim, -6, -6)}${g('#0b070b', 0, 0)}<path d="M-1100 -66 L-10 -50" stroke="${rim}" stroke-width="4" opacity=".6"/></g>`;
}

// ---------------------------------------------------------------- scenes
const SCENES = {
  villageNight() {
    const far = ridge(11, 520, 150, '#120a1b'), mid = ridge(23, 640, 110, '#0c0712'), near = ridge(5, 760, 70, '#07040a');
    return { focus: .66, layers: [
      L(.08, sky('skyNight') + stars(3, 90, 480) + eclipse(1090, 240, 96)),
      L(.22, far.svg + torii(360, far.y(360) + 6, .42, '#0a0610') + pagoda(430, far.y(430) + 4, .3, '#0a0610', 4) + glow(430, far.y(430) - 120, 90, 'gold', .5) + fogEl(800, 560, 900, 90, 'violet', .8)),
      L(.4, mid.svg + treeline(8, mid.y, 40, 80, 190, '#09050d') + fogEl(500, 700, 700, 70, 'violet', .7)),
      L(.65, near.svg + house(80, 880, 210, 130, '#06030a') + house(340, 880, 260, 170, '#07040b', 'gold') + house(700, 880, 220, 120, '#06030a') + house(1000, 880, 280, 190, '#07040b') + house(1360, 880, 240, 140, '#06030a', 'gold') + lanternString(40, 700, 1000, 720, 90, 7, false, 'gold', 1, 9) + lanternString(900, 690, 1620, 650, 80, 6, false, 'gold', 1, 4) + fogEl(800, 860, 1000, 80, 'violet', .8)),
      L(1.0, `<path d="M0 760 L1600 900 L0 900Z" fill="${INK}"/>` + fig('ren', 470, 905, 300, { flip: false, rim: 'gold', rimSide: 'R' }) + lantern(900, 640, 1.5, false)),
    ] };
  },
  hollowDoor() {
    const r = rnd(7); let crowd = ''; for (let i = 0; i < 7; i++) crowd += fig('hollow', 1000 + i * 90 + r() * 30, 700 + r() * 24, 190 + r() * 40, { rim: 'pale', flip: i % 2 === 0 });
    return { focus: .42, layers: [
      L(.1, sky('skyAsh') + stars(5, 40, 300, .4) + eclipse(1260, 190, 70) + fogEl(800, 650, 1100, 160, 'ash', .8)),
      L(.35, crowd + fogEl(1300, 690, 600, 80, 'ash', .9)),
      L(.7, frame(260, 130, 760, 690, '#0b0608') + `<path d="M230 160 Q640 60 1050 160 L1020 200 L260 200Z" fill="${INK}"/>`
        + `<path d="M470 420 L930 420 L930 820 L470 820Z" fill="#2a1408"/>` + `<path d="M500 450 L900 450 L900 820 L500 820Z" fill="url(#wallWarm)"/>`
        + soft(700, 640, 360, 300, 'warm', 1) + `<path d="M500 820 L900 820 L1160 900 L240 900Z" fill="rgba(255,170,90,.2)"/>` + frame(440, 410, 24, 420) + frame(936, 410, 24, 420) + frame(440, 396, 520, 26)
        + fig('aoi', 700, 822, 300, { rim: 'warm', rimSide: 'L' }) + lantern(980, 470, 1.4, true, 'warm') + `<rect x="540" y="700" width="120" height="28" fill="#1a0c08"/>`),
      L(1.0, `<path d="M0 810 L1600 840 L1600 900 L0 900Z" fill="#06030a"/>` + fig('hollow', 1380, 880, 470, { rim: 'pale', pose: 'bow', flip: true }) + fogEl(500, 880, 700, 60, 'ash', .8)),
    ] };
  },
  eyesRen() { return { focus: .5, pz: 1, layers: [L(.2, faceBand('gold', 21) + eye(500, 440, 150, 'gold', { flip: true }) + eye(1100, 440, 150, 'gold') + ash(2, 26, 0, 1600, 100, 800, '#ffd9a0', .5)), L(.8, `<rect y="0" width="1600" height="60" fill="#000"/>`)] }; },
  eyesKagero() { return { focus: .5, pz: 1, layers: [L(.2, faceBand('cyan', 33, { tilt: -3 }) + eye(730, 450, 105, 'cyan', { flip: true, narrow: .72, refl: 'bolt' }) + eye(1075, 450, 105, 'cyan', { narrow: .72, refl: 'bolt' }) + bolt(1250, 0, 1120, 160, 4, '#dff6ff', 3))] }; },
  eyesKageroL() { return { focus: .5, pz: 1, layers: [L(.2, faceBand('cyan', 33, { tilt: -3 }) + eye(560, 450, 100, 'cyan', { flip: true, narrow: .72, refl: 'bolt' }) + eye(900, 450, 100, 'cyan', { narrow: .72, refl: 'bolt' }) + bolt(960, 0, 880, 160, 4, '#dff6ff', 3))] }; },
  closeRen() { return closeUp('REN', 'gold', { tear: true }); },
  closeKagero() { return closeUp('KAGERO', 'cyan', { rain: true }); },
  closeSorai() { return closeUp('SORAI', 'violet', {}); },
  // the Warden, lit only by one paper lantern he keeps for a woman a hundred years gone
  closeWarden() { const s = closeUp('WARDEN', 'jade', {}); s.layers.splice(2, 0, L(.5, glow(1180, 470, 340, 'jade', .55) + `<path d="M1120 330 q60 -40 120 0 v140 q-60 30 -120 0Z" fill="#d8ffe6" opacity=".82"/><path d="M1120 330 q60 -40 120 0" fill="none" stroke="#40ff9a" stroke-width="6"/>`)); return s; },
  mountainBell() {
    const H = 1350; const r = rnd(41);
    let path = ''; const pts = [[260, 1250], [900, 1180], [520, 1060], [1000, 960], [640, 860], [980, 760], [760, 660], [920, 560], [800, 470]];
    for (let i = 0; i < pts.length - 1; i++) path += `<path d="M${pts[i][0]} ${pts[i][1]} L${pts[i + 1][0]} ${pts[i + 1][1]}" stroke="rgba(255,190,110,.5)" stroke-width="3" stroke-dasharray="14 10" fill="none"/>`;
    let lamps = ''; pts.forEach(([x, y], i) => { lamps += lantern(x, y - 22, .42 + (i / pts.length) * .05, i > 1 && r() > .2); });
    return { tall: true, focus: .5, layers: [
      L(.05, sky('skyNight', H) + stars(8, 130, 900) + eclipse(1180, 250, 90)),
      L(.2, `<path d="M-60 1350 L-60 900 L280 700 L520 760 L700 540 L800 400 L900 540 L1100 700 L1400 640 L1660 860 L1660 1350Z" fill="#150c1f"/>` + fogEl(800, 700, 800, 70, 'violet', .8)),
      L(.45, `<path d="M-60 1350 L-60 1100 L300 900 L560 940 L800 470 L1040 940 L1300 880 L1660 1100 L1660 1350Z" fill="#0b0612"/>` + path + lamps + torii(800, 900, .55, '#050308', 'gold') + fogEl(800, 1000, 900, 90, 'violet', .8)),
      L(.7, pagoda(800, 480, .3, '#050308', 3) + glow(800, 360, 130, 'gold', .85) + `<path d="M786 350 Q800 320 814 350 L818 372 L782 372Z" fill="#ffd596"/>` + glow(800, 350, 40, 'white', .9)),
      L(1.0, treeline(19, 1360, 14, 340, 560, '#050308', -40, 1640) + fig('ren', 420, 1340, 260, { rim: 'gold', rimSide: 'R' }) + fogEl(800, 1300, 1200, 70, 'violet', .8)),
    ] };
  },
  homeHearth() {
    return { focus: .5, layers: [
      L(.1, rect(0, 0, 1600, 900, 'url(#wallWarm)') + `<g>${[...Array(7)].map((_, i) => `<rect x="${1020 + i * 78}" y="150" width="68" height="360" fill="#9fb4c8" opacity=".5"/>`).join('')}</g><g stroke="#0a0608" stroke-width="8"><path d="M1010 150 H1580 M1010 330 H1580 M1010 510 H1580"/></g>` + rain(2, 80, .4) + frame(0, 0, 1600, 130, '#0a0505') + frame(0, 640, 1600, 260, '#120806')),
      L(.35, `<path d="M0 700 L1600 700 L1600 900 L0 900Z" fill="url(#floorDark)"/>` + glow(260, 700, 420, 'ember', .85) + glow(260, 740, 200, 'gold', .8) + `<path d="M180 760 Q260 650 340 760Z" fill="#ffb050"/><path d="M215 760 Q262 690 305 760Z" fill="#fff0b0"/>` + `<path d="M110 770 L410 770 L410 790 L110 790Z" fill="#050303"/>` + frame(250, 560, 20, 120) + `<path d="M190 560 Q260 590 330 560 L320 600 Q260 640 200 600Z" fill="#0a0606"/>`),
      L(.8, fig('sorai', 800, 740, 400, { pose: 'kneel', rim: 'warm' }) + fig('ren', 560, 750, 220, { pose: 'kneel', rim: 'warm', flip: false }) + fig('kagero', 1090, 750, 240, { pose: 'stand', rim: 'warm', flip: true }) + glow(560, 700, 160, 'warm', .3)),
      L(1.1, `<path d="M0 860 L1600 880 L1600 900 L0 900Z" fill="#050303"/>` + ash(6, 30, 0, 700, 300, 800, '#ffb060', .6)),
    ] };
  },
  kageroRidge() {
    const far = ridge(61, 600, 130, '#0b1522'), mid = ridge(66, 740, 90, '#070d16');
    return { focus: .62, layers: [
      L(.08, sky('skyStorm') + `<path d="M0 0 H1600 V280 Q1200 220 800 300 Q400 240 0 320Z" fill="rgba(6,10,18,.85)"/>` + bolt(1220, 0, 900, 430, 5) + glow(900, 430, 260, 'cyan', .45)),
      L(.25, far.svg + fogEl(600, 620, 800, 90, 'blue', .8)),
      L(.5, mid.svg + `<path d="M900 900 L920 640 L1100 610 L1180 660 L1220 900Z" fill="#05080e"/>` + torii(300, mid.y(300) + 10, .5, '#05080e')),
      L(.9, fig('kagero', 1010, 650, 340, { rim: 'cyan', rimSide: 'R', flip: true }) + glow(1010, 560, 150, 'cyan', .3)),
      L(1.15, rain(9, 110, .5) + `<path d="M0 880 L1600 860 L1600 900 L0 900Z" fill="#030509"/>`),
    ] };
  },
  charmHand() {
    return { focus: .5, layers: [
      L(.1, sky('skyStorm') + `<path d="M0 0 H1600 V260 Q1000 200 0 300Z" fill="rgba(4,8,14,.8)"/>` + glow(800, 560, 520, 'gold', .22) + torii(800, 760, 1.5, '#04070c') + fogEl(800, 780, 1100, 90, 'blue', .7)),
      L(.5, `<path d="M0 820 L1600 800 L1600 900 L0 900Z" fill="#05080e"/>` + rain(3, 70, .3)),
      L(.9, fig('kagero', 470, 840, 360, { pose: 'reach', rim: 'cyan', rimSide: 'R' }) + fig('ren', 1130, 850, 470, { pose: 'reach', rim: 'gold', flip: true }) + glow(800, 600, 230, 'gold', .9) + glow(800, 600, 110, 'white', .9)
        + `<g transform="translate(800 600)"><rect x="-26" y="-36" width="52" height="72" rx="8" fill="#e8b860" stroke="#2a1608" stroke-width="3"/><path d="M-26 -14 H26" stroke="#2a1608" stroke-width="3"/><circle cx="0" cy="8" r="9" fill="#b8322c"/><path d="M0 -36 Q-16 -62 0 -78 Q16 -62 0 -36" fill="none" stroke="#b8322c" stroke-width="4"/></g>`),
      L(1.2, ash(14, 60, 300, 1300, 200, 880, '#ffe2a8', .8)),
    ] };
  },
  sealChest() {
    const r = rnd(5); let cracks = ''; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + r() * .3, l1 = 150 + r() * 60, l2 = l1 + 130 + r() * 240; cracks += `<path d="M${n1(800 + Math.cos(a) * l1)} ${n1(400 + Math.sin(a) * l1)} L${n1(800 + Math.cos(a + .05) * (l1 + l2) / 2)} ${n1(400 + Math.sin(a + .05) * (l1 + l2) / 2 + (r() - .5) * 20)} L${n1(800 + Math.cos(a - .04) * l2)} ${n1(400 + Math.sin(a - .04) * l2)}" stroke="#ffb060" stroke-width="${n1(2 + r() * 3)}" fill="none" opacity=".85"/>`; }
    const runes = [...Array(24)].map((_, i) => { const a = (i / 24) * Math.PI * 2; return `<path d="M${n1(800 + Math.cos(a) * 196)} ${n1(400 + Math.sin(a) * 196)} L${n1(800 + Math.cos(a) * 214)} ${n1(400 + Math.sin(a) * 214)}" stroke="#ffb060" stroke-width="3"/>`; }).join('');
    return { focus: .5, layers: [
      L(.15, `<rect width="1600" height="900" fill="#0c0508"/>` + `<path d="M0 0 L640 0 L820 700 L760 900 L0 900Z" fill="#150a0f"/><path d="M1600 0 L960 0 L780 700 L840 900 L1600 900Z" fill="#110709"/>` + `<path d="M560 0 L1040 0 L800 760Z" fill="url(#skin)"/>` + [...Array(9)].map((_, i) => `<path d="M${40 + i * 70} ${i * 40} L${300 + i * 60} ${380 + i * 40}" stroke="rgba(255,200,150,.05)" stroke-width="5"/>`).join('')),
      L(.6, glow(800, 400, 520, 'ember', .85) + glow(800, 400, 260, 'gold', .8) + cracks),
      L(.9, `<g fill="none" stroke="#ffd596" stroke-width="5"><circle cx="800" cy="400" r="150"/><circle cx="800" cy="400" r="188" stroke-width="2"/><path d="M800 270 L930 400 L800 530 L670 400Z"/></g><circle cx="800" cy="400" r="40" fill="#fff2d0"/>` + glow(800, 400, 90, 'white', .9) + runes),
      L(1.1, ash(33, 50, 300, 1300, 100, 800, '#ffb060', .8)),
    ] };
  },
  doorKnock() {
    const eyes = [[760, 300], [840, 390], [770, 480], [830, 570]].map(([x, y]) => `<path d="M${x - 22} ${y} Q${x - 8} ${y - 12} ${x} ${y} Q${x - 8} ${y + 8} ${x - 22} ${y}Z M${x + 16} ${y} Q${x + 30} ${y - 12} ${x + 38} ${y} Q${x + 30} ${y + 8} ${x + 16} ${y}Z" fill="#2a0600" stroke="#ffd080" stroke-width="2"/>` + glow(x + 8, y, 46, 'ember', .5)).join('');
    const studs = [...Array(8)].map((_, i) => [...Array(5)].map((_, j) => `<circle cx="${500 + i * 36}" cy="${200 + j * 130}" r="7" fill="#8a6a30" opacity=".6"/><circle cx="${1100 - i * 36}" cy="${200 + j * 130}" r="7" fill="#8a6a30" opacity=".6"/>`).join('')).join('');
    return { focus: .5, layers: [
      L(.1, `<rect width="1600" height="900" fill="#07040a"/>` + frame(180, 0, 120, 900, '#120a14') + frame(1300, 0, 120, 900, '#120a14') + soft(800, 460, 600, 500, 'ember', .85)),
      L(.5, `<rect x="772" y="150" width="56" height="620" fill="#ff7a30"/>` + glow(800, 460, 380, 'ember', 1) + eyes + `<path d="M460 770 L1140 770 L1500 900 L100 900Z" fill="rgba(255,120,50,.28)"/>`),
      L(.75, `<rect x="440" y="130" width="332" height="640" fill="url(#lacquer)" stroke="#05030a" stroke-width="8"/><rect x="828" y="130" width="332" height="640" fill="url(#lacquer)" stroke="#05030a" stroke-width="8"/>` + studs
        + `<path d="M440 260 H772 M440 640 H772 M828 260 H1160 M828 640 H1160" stroke="#07040a" stroke-width="22"/>` + frame(420, 100, 760, 40) + `<path d="M380 100 Q800 40 1220 100 L1190 130 L410 130Z" fill="${INK}"/>`
        + [[740, 260], [850, 420], [740, 580]].map(([x, y], i) => `<g transform="translate(${x} ${y}) rotate(${i % 2 ? 7 : -6})"><rect x="-22" y="-62" width="44" height="124" fill="#e6dccb"/><path d="M-9 -44 V40 M-9 -30 H10 M-9 -4 H10" stroke="#b8322c" stroke-width="5" fill="none"/></g>`).join('')),
      L(1.05, fig('ren', 800, 905, 230, { rim: 'ember', rimSide: 'L' }) + ash(4, 36, 380, 1220, 300, 880, '#ff9a4a', .8)),
    ] };
  },
  keyRen() {
    const cols = ['red', 'warm', 'cyan', 'jade', 'violet']; let sig = '';
    cols.forEach((c, i) => { const a = -Math.PI / 2 + (i / 5) * Math.PI * 2, x = 800 + Math.cos(a) * 340, y = 340 + Math.sin(a) * 300; sig += `<path d="M${x} ${y} L800 560" stroke="rgba(255,226,170,.25)" stroke-width="2"/>` + glow(x, y, 90, c, .85) + `<circle cx="${x}" cy="${y}" r="30" fill="#0a0509" stroke="${RIM[c] || '#ffd9a0'}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="9" fill="${RIM[c] || '#ffd9a0'}"/>`; });
    return { focus: .5, layers: [
      L(.1, `<rect width="1600" height="900" fill="#07040a"/>` + stars(2, 60, 900, .3) + [...Array(10)].map((_, i) => `<path d="M${i * 180} 0 L${i * 180 + 90} 900" stroke="rgba(255,255,255,.025)" stroke-width="20"/>`).join('')),
      L(.35, glow(800, 460, 640, 'gold', .5) + `<g><circle cx="800" cy="340" r="210" fill="#fff0cc"/><path d="M690 480 L910 480 L990 900 L610 900Z" fill="#fff0cc"/></g>` + glow(800, 360, 360, 'white', .75)),
      L(.7, sig),
      L(1.0, fig('ren', 800, 905, 480, { rim: 'gold', rimSide: 'R', pose: 'up' }) + ash(52, 44, 400, 1200, 100, 880, '#fff2d0', .8)),
    ] };
  },
  lanternStair() {
    let side = ''; for (let i = 0; i < 9; i++) { const t = i / 9, f = Math.pow(t, 1.5), y = 360 + 540 * f, off = 80 + 560 * f, s = .35 + 1.5 * f; const lit = i % 3 !== 0; side += lantern(800 - off, y - 120 * s, s, lit, 'jade') + lantern(800 + off, y - 120 * s, s, i % 4 !== 1, 'jade'); }
    return { focus: .5, layers: [
      L(.1, sky('skyAsh') + stars(9, 60, 360, .5) + eclipse(800, 190, 80) + `<path d="M0 360 L1600 360 L1600 900 L0 900Z" fill="#0b0710"/>`),
      L(.35, pagoda(800, 372, .34, '#05030a', 3) + glow(800, 330, 110, 'jade', .5) + fogEl(800, 380, 700, 60, 'ash', .8)),
      L(.65, stairs(800, 372, 900, 16, 26, 700, '#2a2236', '#0e0a14') + fogEl(800, 560, 900, 90, 'ash', .6)),
      L(.85, side),
      L(1.1, fig('ren', 560, 930, 360, { rim: 'jade', rimSide: 'R' }) + `<g transform="translate(1180 780)" fill="none" stroke="#40ff9a" stroke-width="5" opacity=".9"><ellipse rx="190" ry="210"/><path d="M-190 0 H190 M0 -210 V210 M-130 -160 L130 160" stroke-width="3"/></g>` + glow(1180, 780, 220, 'jade', .3)),
    ] };
  },
  graveSorai() {
    const ho = ridge(71, 720, 70, '#0c0713');
    return { focus: .42, layers: [
      L(.08, sky('skyAsh') + stars(12, 70, 420, .5) + eclipse(1150, 230, 100)),
      L(.25, ridge(77, 580, 140, '#120a1a').svg + fogEl(900, 660, 900, 80, 'violet', .8)),
      L(.55, ho.svg + `<rect x="0" y="780" width="1600" height="120" fill="#06030a"/>` + fogEl(800, 790, 1100, 60, 'ash', .8)),
      L(.85, [[760, 800], [940, 810], [1120, 800]].map(([x, y]) => `<path d="M${x - 34} ${y} L${x - 28} ${y - 100} Q${x} ${y - 118} ${x + 28} ${y - 100} L${x + 34} ${y}Z" fill="#0b0810" stroke="#2a2036" stroke-width="2"/>` + lantern(x, y - 30, .45, true, 'jade') + glow(x, y - 6, 70, 'jade', .35)).join('')
        + fig('sorai', 430, 880, 400, { pose: 'kneel', rim: 'violet', rimSide: 'R', flip: false })),
      L(1.1, ash(81, 90, 0, 1600, 0, 900, '#b9a0d0', .65)),
    ] };
  },
  hollowStair() {
    let side = ''; for (let i = 0; i < 8; i++) { const t = i / 8, f = Math.pow(t, 1.5), y = 380 + 520 * f, off = 150 + 520 * f, s = (.25 + 1.4 * f); side += fig('hollow', 800 - off, y, 240 * s, { rim: 'pale', pose: 'bow', flip: false }) + fig('hollow', 800 + off, y, 240 * s, { rim: 'pale', flip: true }); }
    return { focus: .5, layers: [
      L(.1, sky('skyAsh') + eclipse(800, 210, 76) + `<path d="M0 380 L1600 380 L1600 900 L0 900Z" fill="#0a0710"/>`),
      L(.4, stairs(800, 384, 900, 15, 24, 640, '#262034', '#0c0912') + fogEl(800, 520, 800, 80, 'ash', .7)),
      L(.75, side),
      L(1.1, fig('ren', 800, 940, 440, { rim: 'gold', rimSide: 'R' }) + glow(800, 700, 220, 'gold', .18)),
    ] };
  },
  bellRope() {
    const H = 1350;
    return { tall: true, focus: .5, layers: [
      L(.05, sky('skyNight', H) + stars(20, 120, 700, .55) + eclipse(1390, 520, 100)),
      L(.35, `<path d="M-60 ${H} L-60 1000 L400 930 L800 990 L1200 920 L1660 1000 L1660 ${H}Z" fill="#0b0712"/>` + fogEl(800, 980, 900, 70, 'violet', .8)),
      L(.65, frame(380, 160, 40, 780) + frame(1180, 160, 40, 780) + frame(340, 140, 920, 44) + `<path d="M300 150 Q800 60 1300 150 L1270 184 L330 184Z" fill="${INK}"/>`
        + `<path d="M690 184 H910 L930 270 C950 330 990 420 1010 560 L1040 640 L560 640 L590 560 C610 420 650 330 670 270Z" fill="url(#bronze)" stroke="#ffd596" stroke-width="3" opacity=".96"/>`
        + `<path d="M560 640 H1040" stroke="#ffd596" stroke-width="5"/>` + glow(800, 400, 280, 'gold', .3)
        + `<path d="M470 760 H1130" stroke="${INK}" stroke-width="30" stroke-linecap="round"/><path d="M560 640 L540 760 M1040 640 L1060 760" stroke="#1a0f08" stroke-width="5"/>`),
      L(.9, `<path d="M1090 764 Q1100 960 1086 1240" stroke="#3a2412" stroke-width="12" fill="none"/>` + [900, 1000, 1100, 1200].map((y) => `<circle cx="${1090 + (y - 900) * -.02}" cy="${y}" r="9" fill="#2a1a0c"/>`).join('') + `<ellipse cx="800" cy="1290" rx="520" ry="58" fill="none" stroke="#b878ff" stroke-width="3" stroke-dasharray="40 24 12 30" opacity=".8"/>` + soft(800, 1290, 540, 70, 'violet', .6)),
      L(1.1, `<path d="M0 ${H} L0 1290 Q800 1250 1600 1290 L1600 ${H}Z" fill="#050308"/>` + fig('ren', 800, 1334, 250, { rim: 'gold', rimSide: 'R' })),
    ] };
  },
  soraiKneel() {
    return { focus: .4, layers: [
      L(.08, sky('skyAsh') + stars(7, 50, 460, .5) + eclipse(1180, 240, 100) + `<path d="M0 640 Q800 590 1600 650" stroke="rgba(255,170,100,.5)" stroke-width="6" fill="none"/>` + glow(800, 640, 600, 'warm', .12)),
      L(.4, ridge(88, 700, 50, '#0a0610').svg + `<path d="M0 730 L1600 730 L1600 900 L0 900Z" fill="#07040a"/>` + fogEl(800, 740, 1100, 60, 'violet', .8)),
      L(.7, `<ellipse cx="650" cy="820" rx="560" ry="86" fill="none" stroke="#b878ff" stroke-width="4" stroke-dasharray="90 40 30 60"/>` + `<ellipse cx="650" cy="820" rx="420" ry="62" fill="none" stroke="#b878ff" stroke-width="2" opacity=".6"/>` + soft(650, 820, 600, 90, 'violet', .6)
        + fig('sorai', 560, 830, 400, { pose: 'kneel', rim: 'violet', rimSide: 'R' })),
      L(1.1, fig('ren', 1190, 940, 560, { rim: 'gold', flip: true, pose: 'reach' }) + glow(1100, 480, 200, 'gold', .12)),
    ] };
  },
  bellStrike() {
    const sparks = ash(90, 60, 500, 1100, 280, 620, '#ffe2a8', .95);
    return { focus: .5, layers: [
      L(.1, sky('skyNight') + eclipse(760, 230, 110)),
      L(.5, `<g transform="translate(130 90) scale(.7)"><path d="M560 80 H1040 L1070 190 C1100 290 1150 450 1180 620 L1220 740 L380 740 L420 620 C450 450 500 290 530 190Z" fill="url(#bronze)" stroke="#ffd596" stroke-width="4"/>` + `<path d="M380 740 H1220" stroke="#ffd596" stroke-width="7"/>` + glow(800, 740, 340, 'gold', .95) + glow(800, 740, 130, 'white', 1) + sparks + '</g>'),
      L(.9, `<path d="M0 700 L${1000 - 600} 700 L360 770 L0 800Z" fill="${INK}"/><rect x="-80" y="690" width="760" height="44" rx="20" fill="${INK}" transform="rotate(-6 400 710)"/>` + [0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-40 + i * 40} ${660 + i * 8} L${300 + i * 40} ${690 + i * 8}" stroke="rgba(255,226,170,.5)" stroke-width="3"/>`).join('')),
    ] };
  },
  handOpen() {
    return { focus: .5, layers: [
      L(.1, sky('skyAsh') + eclipse(1180, 200, 90) + glow(800, 640, 560, 'warm', .24)),
      L(.4, `<path d="M0 760 Q800 720 1600 770 L1600 900 L0 900Z" fill="#07040a"/>` + fogEl(800, 770, 1000, 60, 'violet', .8)),
      L(.6, `<g transform="translate(540 540) rotate(-4) scale(.62)">${bigHand('#ffd9a0', 0, 1)}</g>` + glow(830, 470, 300, 'gold', .6) + glow(860, 470, 110, 'white', .35)),
      L(.9, `<g transform="translate(1120 600) scale(-.5 .5) rotate(6)">${bigHand('#b878ff', .5, 1)}</g>` + ash(15, 50, 300, 1300, 200, 800, '#ffe2a8', .85)),
    ] };
  },
  dawnBell() {
    let rays = ''; for (let i = 0; i < 14; i++) { const a = -Math.PI + (i / 13) * Math.PI; rays += `<path d="M800 620 L${n1(800 + Math.cos(a - .045) * 1800)} ${n1(620 + Math.sin(a - .045) * 1800)} L${n1(800 + Math.cos(a + .045) * 1800)} ${n1(620 + Math.sin(a + .045) * 1800)}Z" fill="rgba(255,226,170,${i % 2 ? .1 : .05})"/>`; }
    const r = rnd(4); let cr = ''; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + .2, l = 120 + r() * 100; cr += `<path d="M${n1(800 + Math.cos(a) * 112)} ${n1(300 + Math.sin(a) * 112)} L${n1(800 + Math.cos(a + .04) * (112 + l / 2))} ${n1(300 + Math.sin(a + .04) * (112 + l / 2))} L${n1(800 + Math.cos(a) * (112 + l))} ${n1(300 + Math.sin(a) * (112 + l))}" stroke="#fff2d0" stroke-width="${n1(2 + r() * 3)}" fill="none"/>`; }
    return { focus: .5, layers: [
      L(.05, sky('skyDawn') + glow(800, 640, 900, 'gold', .85) + rays),
      L(.25, `<circle cx="800" cy="300" r="118" fill="#0a0408"/>` + cr + glow(800, 300, 260, 'white', .4)),
      L(.45, ridge(90, 720, 120, '#2a1424').svg + ridge(91, 800, 70, '#150a14').svg + fogEl(800, 760, 1100, 80, 'warm', .8)),
      L(.7, frame(380, 330, 36, 460) + frame(1184, 330, 36, 460) + frame(340, 316, 920, 36) + `<path d="M310 322 Q800 240 1290 322 L1260 354 L340 354Z" fill="${INK}"/>`
        + `<path d="M690 354 H910 L930 430 C950 490 990 570 1010 650 L1040 720 L560 720 L590 650 C610 570 650 490 670 430Z" fill="#2a1a10" stroke="#fff2d0" stroke-width="4"/>` + glow(800, 600, 360, 'gold', .8)),
      L(1.05, `<path d="M0 900 L0 830 Q800 800 1600 830 L1600 900Z" fill="#0a0508"/>` + `<path d="M1010 722 Q1016 800 1006 870" stroke="#3a2412" stroke-width="10" fill="none"/>` + fig('ren', 960, 900, 360, { rim: 'gold', rimSide: 'R', pose: 'up', flip: true }) + ash(11, 70, 300, 1300, 200, 880, '#fff2d0', .9)),
    ] };
  },
  ashFade() {
    const id = uid();
    return { focus: .38, layers: [
      L(.05, sky('skyDawn') + glow(1100, 620, 900, 'gold', .8)),
      L(.35, ridge(92, 700, 120, '#3a1c2c').svg + ridge(93, 790, 70, '#1a0c16').svg + fogEl(800, 770, 1100, 70, 'warm', .8)),
      L(.65, `<defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="${id}m"><rect width="1600" height="900" fill="url(#${id})"/></mask></defs>`
        + `<g mask="url(#${id}m)">${fig('sorai', 640, 840, 420, { rim: 'violet', rimSide: 'R', pose: 'stand' })}</g>` + glow(640, 520, 240, 'violet', .35)
        + ash(55, 110, 520, 1000, 40, 700, '#cdb2ee', .95) + ash(56, 60, 520, 900, 200, 500, '#ffe2c0', .8)),
      L(1.05, fig('ren', 950, 930, 500, { rim: 'gold', flip: true }) + `<path d="M0 880 L1600 870 L1600 900 L0 900Z" fill="#06030a"/>`),
    ] };
  },
  twoHands() {
    return { focus: .5, layers: [
      L(.05, sky('skyDawn') + glow(800, 520, 900, 'gold', .9)),
      L(.3, ridge(94, 650, 100, '#3a1c2c').svg + `<path d="M0 760 L1600 740 L1600 900 L0 900Z" fill="#1a0c14"/>` + fogEl(800, 700, 1100, 70, 'warm', .8)),
      L(.55, `<path d="M300 900 L430 700 L520 700 L460 900Z M170 900 L290 760 L360 760 L300 900Z" fill="#0b050a"/>` + fig('kagero', 230, 790, 160, { rim: 'cyan', rimSide: 'R', pose: 'stand' })
        + frame(1110, 160, 34, 640) + `<path d="M1080 170 Q1200 120 1320 170 L1300 196 L1100 196Z" fill="${INK}"/>`),
      L(.85, `<path d="M806 0 L806 345" stroke="#3a2412" stroke-width="14"/>` + fig('ren', 744, 900, 500, { rim: 'gold', rimSide: 'R', pose: 'up' }) + fig('sorai', 868, 900, 540, { rim: 'warm', flip: true, pose: 'up', rimSide: 'R' }) + glow(800, 400, 180, 'gold', .3)),
      L(1.1, ash(61, 70, 300, 1300, 100, 880, '#fff2d0', .9)),
    ] };
  },
  dawnNames() {
    const r = rnd(12); let win = ''; for (let i = 0; i < 18; i++) win += `<rect x="${n1(80 + r() * 1440)}" y="${n1(690 + r() * 100)}" width="9" height="11" fill="#ffd596"/>`;
    return { focus: .5, layers: [
      L(.05, sky('skyDawn') + glow(800, 600, 900, 'gold', .95) + `<circle cx="800" cy="610" r="64" fill="#fff4d8"/>`),
      L(.3, ridge(97, 700, 90, '#2a1424').svg + fogEl(800, 740, 1100, 80, 'warm', .9)),
      L(.5, [...Array(8)].map((_, i) => house(20 + i * 210, 850 - (i % 3) * 16, 130 + (i % 2) * 36, 90 + (i % 3) * 18, '#0d060b', i % 2 ? 'gold' : null)).join('') + win),
      L(.8, `<path d="M0 840 Q800 800 1600 850 L1600 900 L0 900Z" fill="#150a10"/>` + glow(800, 700, 260, 'warm', .5) + fig('aoi', 820, 880, 330, { rim: 'gold', rimSide: 'R' }) + lantern(960, 560, 1.5, true, 'warm') + fig('tomo', 1060, 900, 270, { rim: 'gold', rimSide: 'L', flip: true })),
      L(1.1, fig('ren', 330, 940, 520, { rim: 'gold', rimSide: 'R' }) + ash(71, 60, 200, 1400, 200, 900, '#fff2d0', .9)),
    ] };
  },
  /** Ren on a ridge above the sleeping valley; one door still glows far below. n = act (1 forest, 2 pilgrim road, 3 the shrine stair): the glow shrinks, the kite frays */
  farDoor(n) {
    const far = ridge(120 + n, 700, 60, '#150b1c'); const r = rnd(30 + n); let wins = '';
    for (let i = 0; i < 22; i++) wins += `<rect x="${n1(560 + r() * 700)}" y="${n1(724 + r() * 70)}" width="7" height="9" fill="#2a1a2a" opacity=".8"/>`;
    const gr = [0, 90, 54, 34][n], door = `${glow(880, 768, gr * 1.6, 'warm', n === 3 ? .55 : .9)}${glow(880, 768, gr * .6, 'gold', 1)}<rect x="874" y="758" width="12" height="16" fill="#fff0c0"/>`;
    const skyId = n === 1 ? 'skyNight' : 'skyAsh';
    return { focus: .52, layers: [
      L(.06, sky(skyId) + stars(40 + n, 80, 460, .7) + eclipse(1230, 190 - n * 10, 70) + (n === 3 ? glow(800, 760, 700, 'warm', .22) : '')),
      L(.25, far.svg + fogEl(900, 720, 1000, 70, 'violet', .8)),
      L(.45, village(8, 560, 100, 820, [0, 1, 2, 4, 5, 6, 7], n) + wins + door + fogEl(900, 810, 800, 50, 'violet', .8)),
      L(.75, `<path d="M-60 900 L-60 560 Q300 520 620 610 Q760 650 840 720 L880 900Z" fill="#07040a"/>` + treeline(60 + n, 760, 5, 200, 340, '#06030a', 360, 560)),
      L(1, fig('ren', 720, 700, 330, { rim: 'gold', rimSide: 'R' }) + (n === 3 ? kite(850, 330, .62, -26, true) + '<path d="M800 610 Q830 520 846 400" stroke="#e8b860" stroke-width="2" stroke-dasharray="14 8" fill="none"/>' : `<path d="M800 610 Q850 500 ${n === 1 ? 900 : 880} ${n === 1 ? 330 : 360}" stroke="#e8b860" stroke-width="2" fill="none"/>` + kite(n === 1 ? 900 : 880, n === 1 ? 250 : 280, n === 1 ? .8 : .72, n === 1 ? 14 : 22)) + `<path d="M-60 900 L-60 800 Q300 760 880 850 L880 900Z" fill="#030205"/>`),
    ] };
  },
  /** the kite is given: Tomo hands it up to Ren in front of Mrs. Aoi's lit door */
  kiteGift() {
    return { focus: .5, layers: [
      L(.06, sky('skyNight') + stars(44, 90, 420, .7) + eclipse(1300, 170, 66) + fogEl(800, 640, 1100, 90, 'violet', .8)),
      L(.3, village(9, -20, 190, 790, [0, 1, 2, 4, 5, 6, 7, 8]) + fogEl(800, 790, 1000, 60, 'violet', .8)),
      L(.6, house(640, 840, 330, 250, '#0a050d', 'gold') + `<rect x="760" y="730" width="90" height="110" fill="#ffcf8a"/>` + glow(805, 790, 260, 'warm', .9) + lantern(1010, 650, 1.3, true, 'warm') + `<path d="M0 840 Q800 810 1600 850 L1600 900 L0 900Z" fill="#0b0609"/>`),
      L(.9, fig('tomo', 690, 842, 230, { pose: 'give', rim: 'warm', rimSide: 'L' }) + fig('ren', 960, 850, 370, { pose: 'reach', rim: 'warm', flip: true, rimSide: 'R' }) + kite(830, 600, .5, 0) + glow(820, 650, 120, 'gold', .5)),
      L(1.1, ash(70, 40, 500, 1100, 300, 880, '#ffd596', .8)),
    ] };
  },
  /** the bell is rung alone: the village remembers Ren, and Sorai's house stays dark; his staff stands in a heap of ash */
  dawnAlone() {
    const r = rnd(12); let win = ''; for (let i = 0; i < 14; i++) win += `<rect x="${n1(60 + r() * 1480)}" y="${n1(700 + r() * 90)}" width="9" height="11" fill="#ffd596"/>`;
    return { focus: .5, pz: 1.12, layers: [
      L(.05, sky('skyDawn') + glow(1100, 600, 900, 'gold', .95) + `<circle cx="1100" cy="610" r="64" fill="#fff4d8"/>`),
      L(.3, ridge(97, 700, 90, '#2a1424').svg + fogEl(800, 740, 1100, 80, 'warm', .9)),
      L(.5, village(9, 10, 175, 860, [6], 1, 6) + win + `<path d="M1090 700 q40 -26 80 0" stroke="#ffb060" stroke-width="2" opacity=".5" fill="none"/>`),
      L(.8, `<path d="M0 850 Q800 810 1600 860 L1600 900 L0 900Z" fill="#150a10"/>`
        + `<path d="M690 860 L900 860 L1060 900 L560 900Z" fill="rgba(60,30,30,.5)"/>`
        + glow(790, 840, 200, 'warm', .4) + fig('aoi', 850, 885, 300, { rim: 'gold', rimSide: 'R' }) + lantern(950, 610, 1.3, true, 'warm') + fig('tomo', 945, 905, 235, { pose: 'give', rim: 'gold', rimSide: 'L', flip: true }) + kite(890, 650, .42, 8)),
      L(1.1, `<path d="M0 900 L0 860 Q380 836 760 880 L800 900Z" fill="#07040a"/>`
        + `<ellipse cx="752" cy="905" rx="100" ry="22" fill="#241a20"/><path d="M662 905 Q752 846 842 905Z" fill="#3a2e36"/><rect x="747" y="640" width="9" height="290" fill="#1a0f0c"/><circle cx="751" cy="636" r="14" fill="none" stroke="#b8a888" stroke-width="4"/>`
        + `<path d="M752 670 q-30 20 -26 54" stroke="#b9a0d0" stroke-width="2" opacity=".6" fill="none"/>` + ash(81, 50, 660, 880, 400, 880, '#cdb2ee', .8)
        + fig('ren', 610, 935, 470, { rim: 'gold', rimSide: 'R' }) + ash(71, 40, 200, 1400, 200, 900, '#fff2d0', .8)),
    ] };
  },
  /** mercy: Sorai walks down beside Ren and must face the graves; the village sees them both */
  dawnTogether() {
    const r = rnd(12); let win = ''; for (let i = 0; i < 16; i++) win += `<rect x="${n1(60 + r() * 1480)}" y="${n1(700 + r() * 90)}" width="9" height="11" fill="#ffd596"/>`;
    const graves = [470, 540, 610].map((x, i) => `<path d="M${x - 26} ${880 + i * 4} L${x - 21} ${800 + i * 4} Q${x} ${786 + i * 4} ${x + 21} ${800 + i * 4} L${x + 26} ${880 + i * 4}Z" fill="#0b0810" stroke="#2a2036" stroke-width="2"/>` + lantern(x, 786 + i * 4, .4, true, 'jade')).join('');
    return { focus: .52, pz: 1.12, layers: [
      L(.05, sky('skyDawn') + glow(1100, 600, 900, 'gold', .95) + `<circle cx="1100" cy="610" r="64" fill="#fff4d8"/>`),
      L(.3, ridge(97, 700, 90, '#2a1424').svg + fogEl(800, 740, 1100, 80, 'warm', .9)),
      L(.5, village(9, 10, 175, 860, [], 1) + win),
      L(.8, `<path d="M0 850 Q800 810 1600 860 L1600 900 L0 900Z" fill="#150a10"/>` + graves + glow(960, 800, 260, 'warm', .5) + fig('aoi', 985, 885, 290, { rim: 'gold', rimSide: 'R' }) + lantern(1075, 620, 1.3, true, 'warm') + fig('tomo', 1060, 905, 225, { pose: 'give', rim: 'gold', rimSide: 'L', flip: true }) + kite(1005, 670, .38, 8)),
      L(1.1, fig('sorai', 640, 925, 450, { rim: 'violet', rimSide: 'R', pose: 'bow' }) + glow(790, 640, 170, 'warm', .3) + fig('ren', 835, 925, 420, { rim: 'gold', rimSide: 'R', pose: 'reach' }) + ash(71, 40, 300, 1300, 200, 900, '#fff2d0', .8)),
    ] };
  },
  dawnRoad() {
    const v = ridge(95, 640, 110, '#2a1424');
    let win = ''; const r = rnd(8); for (let i = 0; i < 26; i++) win += `<rect x="${n1(60 + r() * 1480)}" y="${n1(700 + r() * 110)}" width="9" height="11" fill="#ffd596"/>`;
    return { focus: .5, layers: [
      L(.05, sky('skyDawn') + glow(1180, 560, 760, 'gold', .9) + `<circle cx="1180" cy="580" r="70" fill="#fff4d8"/>`),
      L(.25, v.svg + ridge(96, 760, 60, '#1a0c16').svg + fogEl(900, 700, 1100, 80, 'warm', .9)),
      L(.45, [...Array(9)].map((_, i) => house(30 + i * 190, 880 - (i % 3) * 18, 120 + (i % 2) * 40, 90 + (i % 3) * 20, '#0d060b', i % 2 ? 'gold' : null)).join('') + win + treeline(35, 800, 12, 160, 280, '#08040a', -20, 1620)),
      L(.8, `<path d="M0 520 Q500 600 760 780 Q900 860 1000 900 L1160 900 Q1040 840 920 740 Q700 560 0 440Z" fill="#241420"/>` + fig('sorai', 540, 680, 250, { rim: 'warm', rimSide: 'R', flip: false }) + glow(540, 560, 110, 'gold', .25)),
      L(1.1, fig('ren', 1300, 900, 300, { rim: 'gold', flip: true, rimSide: 'R' }) + fig('kagero', 1450, 920, 320, { rim: 'cyan', flip: true, rimSide: 'R' }) + `<path d="M1100 900 L1600 880 L1600 900Z" fill="#06030a"/>`),
    ] };
  },
};

SCENES.farDoor1 = () => SCENES.farDoor(1); SCENES.farDoor2 = () => SCENES.farDoor(2); SCENES.farDoor3 = () => SCENES.farDoor(3);
export const sceneKeys = Object.keys(SCENES);
/** build a scene: { tall, focus, layers: [{ d, svg }] } */
export function buildScene(key) {
  const s = (SCENES[key] || SCENES.villageNight)();
  return { tall: !!s.tall, focus: s.focus ?? .5, pz: s.pz ?? 1.25, fy: s.fy ?? .7, layers: s.layers };
}
