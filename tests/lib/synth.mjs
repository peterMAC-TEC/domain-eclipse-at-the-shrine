// Synthetic MediaPipe-style hand frames with continuous finger extension, landmark noise and thrust motion.
// Shared by tests/gestures-noise.mjs. Units: palm size ~1 (wrist -> middle knuckle ~1.02); image y is flipped by toImage().
export function makeRng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const gauss = (rnd) => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
const BASES = { 5: [-0.36, 1.0], 9: [-0.12, 1.02], 13: [0.12, 1.0], 17: [0.34, 0.9] };
const lerp = (a, b, t) => a + (b - a) * t;
// finger chain: e = 0 fully curled, 1 fully straight
function finger(base, e, spread = 0, j = 0) {
  const [x, y] = base;
  const up = [[x, y, 0], [x, y + 0.45, 0], [x, y + 0.75, 0], [x, y + 1.0, 0]];
  const cu = [[x, y, 0], [x, y + 0.4, -0.05], [x, y + 0.2, -0.25], [x, y + 0.02, -0.2]];
  return up.map((u, i) => [lerp(cu[i][0], u[0], e) + spread * i * 0.08 * e + (i ? spread * 0.0 : 0), lerp(cu[i][1], u[1], e), lerp(cu[i][2], u[2], e)]);
}
const THUMB_OUT = [[-0.3, 0.2, 0], [-0.55, 0.4, 0], [-0.8, 0.55, 0], [-1.05, 0.7, 0]];
const THUMB_IN = [[-0.3, 0.2, 0], [-0.4, 0.45, -0.05], [-0.2, 0.6, -0.1], [0.0, 0.65, -0.1]];
/** spec: { ext: [index, middle, ring, pinky] 0..1, thumb: 0 (tucked) .. 1 (out), spread } */
export function build(spec, { mirror = false, rot = 0, at = [0, 0], k = 1 } = {}) {
  const pts = [[0, 0, 0], ...THUMB_IN.map((a, i) => a.map((v, d) => lerp(v, THUMB_OUT[i][d], spec.thumb ?? 0)))];
  [5, 9, 13, 17].forEach((b, i) => {
    let base = BASES[b];
    if (spec.spread && i < 2) base = [base[0] + (i === 0 ? -spec.spread / 2 : spec.spread / 2), base[1]];
    const f = finger(base, spec.ext[i], i < 2 ? (i === 0 ? -1 : 1) * (spec.spread ? 1 : 0) : 0);
    pts.push(...f);
  });
  const c = Math.cos(rot), s = Math.sin(rot);
  return pts.map(([x, y, z]) => { const mx = mirror ? -x : x; return { x: (mx * c - y * s) * k + at[0], y: (mx * s + y * c) * k + at[1], z: z * k }; });
}
export const toImage = (pts, cx = 0.5, cy = 0.6, k = 0.09) => pts.map((p) => ({ x: cx + p.x * k, y: cy - p.y * k, z: p.z * k }));
/** landmark jitter: sigma in palm-size units, independent per landmark per frame, plus a slowly drifting whole-hand tilt */
export function jitter(pts, sigma, rnd) { return pts.map((p) => ({ x: p.x + gauss(rnd) * sigma, y: p.y + gauss(rnd) * sigma, z: p.z + gauss(rnd) * sigma * 1.6 })); }
/** per-finger spread of a person's "same" sign: ext values are drawn around a centre */
export const vary = (arr, sd, rnd) => arr.map((e) => Math.max(0, Math.min(1, e + gauss(rnd) * sd)));
export const SIGNS = {
  fist:     { ext: [0, 0, 0, 0], thumb: 0 },
  looseFist: { ext: [0.3, 0.3, 0.3, 0.3], thumb: 0 },
  nearFist: { ext: [0.48, 0.2, 0.2, 0.2], thumb: 0.1 },       // index not quite curled
  palm:     { ext: [1, 1, 1, 1], thumb: 1 },
  lazyPalm: { ext: [0.82, 0.85, 0.8, 0.7], thumb: 0.6 },     // relaxed, slightly cupped palm
  v:        { ext: [1, 1, 0, 0], thumb: 0, spread: 0.25 },
  l:        { ext: [1, 0, 0, 0], thumb: 1 },
};
