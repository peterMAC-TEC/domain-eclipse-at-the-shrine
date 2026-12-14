// Procedural sculpting: describe a body part as soft primitives blended together (signed distance fields, like digital
// clay), then mesh it once with Surface Nets into a single smooth, seamless BufferGeometry with per-vertex colours.
// It replaces stacks of separate spheres/cylinders with organic, continuous silhouettes. Everything is generated at
// load time from code: no downloaded models.
//
//   const g = sculpt((s) => {
//     s.ellipsoid([0, 1, 0], [0.6, 0.8, 0.5], { color: 0x221a20 });
//     s.capsule([0, 1.6, 0], [0, 2.1, 0.1], 0.22, 0.16, { color: 0x221a20, k: 0.15 });   // blends in over k
//     s.sphere([0.12, 2.2, 0.25], 0.05, { color: 0xffffff, k: 0 });                       // hard edge
//     s.sphere([0, 2.0, 0.4], 0.1, { op: 'sub', k: 0.03 });                               // carve
//   }, { res: 64, mirrorX: false });
import * as THREE from 'three';

const _c = new THREE.Color();
const h2 = (a, b) => Math.sqrt(a * a + b * b);
const h3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c); // Math.hypot is several times slower in V8

class Field {
  constructor() { this.prims = []; }
  _push(p, o = {}) {
    p.k = o.k ?? 0.12;
    p.op = o.op || 'add';
    p.mirror = !!o.mirror; // also place a copy mirrored across x = 0
    _c.set(o.color ?? 0x888888);
    p.col = [_c.r, _c.g, _c.b];
    p.emit = o.emissive ? 1 : 0;
    if (o.rot) {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)).invert();
      p.inv = m.elements;
    }
    // bounding sphere for early-out
    if (p.t === 2) { p.bc = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2]; p.br = Math.sqrt(p.l2) / 2 + Math.max(p.ra, p.rb); }
    else if (p.t === 4) { p.bc = [p.c[0], p.c[1] + p.h / 2, p.c[2]]; p.br = h2(p.r, p.h / 2); }
    else { p.bc = p.c; p.br = p.t === 0 ? p.r : p.t === 1 ? Math.max(...p.rad) : p.t === 3 ? Math.hypot(...p.h) : p.R + p.r; }
    this.prims.push(p);
    return this;
  }
  sphere(c, r, o) { return this._push({ t: 0, c, r }, o); }
  /** axis-aligned (or rot-ated) ellipsoid with radii [rx, ry, rz] */
  ellipsoid(c, rad, o) { return this._push({ t: 1, c, rad }, o); }
  /** tapered capsule from a (radius ra) to b (radius rb): limbs, horns, tails */
  capsule(a, b, ra, rb, o) {
    const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l2 = Math.max(1e-8, ba[0] * ba[0] + ba[1] * ba[1] + ba[2] * ba[2]); // a zero-length capsule is a sphere, not a NaN
    return this._push({ t: 2, a, b, ra, rb: rb ?? ra, ba, l2 }, o);
  }
  /** rounded box: half sizes h, corner radius r */
  box(c, h, r = 0.02, o) { return this._push({ t: 3, c, h, r }, o); }
  /** cone along +y from base centre c: base radius r, height h (sharp tip, rounded by `round`) */
  cone(c, r, h, o) { return this._push({ t: 4, c, r, h }, o); }
  /** torus in the xz plane: ring radius R, tube radius r */
  torus(c, R, r, o) { return this._push({ t: 5, c, R, r }, o); }
}

function primDist(p, x, y, z) {
  // into the primitive's frame
  let px, py, pz;
  const c = p.c || p.a;
  if (p.t === 2) { px = x - p.a[0]; py = y - p.a[1]; pz = z - p.a[2]; }
  else { px = x - c[0]; py = y - c[1]; pz = z - c[2]; }
  if (p.inv) {
    const e = p.inv;
    const qx = e[0] * px + e[4] * py + e[8] * pz, qy = e[1] * px + e[5] * py + e[9] * pz, qz = e[2] * px + e[6] * py + e[10] * pz;
    px = qx; py = qy; pz = qz;
  }
  switch (p.t) {
    case 0: return h3(px, py, pz) - p.r;
    case 1: {
      const [a, b, cc] = p.rad;
      const k0 = h3(px / a, py / b, pz / cc);
      const k1 = h3(px / (a * a), py / (b * b), pz / (cc * cc));
      return k1 < 1e-9 ? -Math.min(a, b, cc) : (k0 * (k0 - 1)) / k1;
    }
    case 2: {
      // round cone (capsule with two radii), Inigo Quilez style approximation: lerp radius along the segment
      const ba = p.ba;
      let h = (px * ba[0] + py * ba[1] + pz * ba[2]) / p.l2;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      const dx = px - ba[0] * h, dy = py - ba[1] * h, dz = pz - ba[2] * h;
      return h3(dx, dy, dz) - (p.ra + (p.rb - p.ra) * h);
    }
    case 3: {
      const qx = Math.abs(px) - p.h[0] + p.r, qy = Math.abs(py) - p.h[1] + p.r, qz = Math.abs(pz) - p.h[2] + p.r;
      return h3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - p.r;
    }
    case 4: {
      // cone: base at y=0 radius r, apex at y=h (a negative h points it down)
      const q = h2(px, pz);
      const H = Math.abs(p.h), cy = p.h < 0 ? -py : py;
      const s = p.r / H;
      const yy = Math.max(-cy, cy - H);
      const side = (q - p.r * (1 - cy / H)) / Math.sqrt(1 + s * s);
      return Math.max(side, yy);
    }
    case 5: return h2(Math.hypot(px, pz) - p.R, py) - p.r;
    default: return 1e9;
  }
}

/** evaluate the blended field at (x,y,z); writes colour into out[0..2] when given */
function evalField(prims, x, y, z, out) {
  let d = 1e9, r = 0.5, g = 0.5, b = 0.5, first = true;
  let pr = 0, pg = 0, pb = 0, painted = false;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i];
    // early-out: a primitive whose bounding sphere is further than the current surface (plus its blend) can't change d
    const bx = x - p.bc[0], by = y - p.bc[1], bz = z - p.bc[2];
    let lb = Math.sqrt(bx * bx + by * by + bz * bz) - p.br;
    if (p.mirror) { const mx = -x - p.bc[0]; lb = Math.min(lb, Math.sqrt(mx * mx + by * by + bz * bz) - p.br); }
    if (!first && !out && p.op !== 'sub' && lb > d + p.k) continue;
    if (!first && !out && p.op === 'sub' && lb >= p.k - d) continue; // smooth carve has no effect once di >= k - d
    let di = primDist(p, x, y, z);
    if (p.mirror) di = Math.min(di, primDist(p, -x, y, z));
    if (p.op === 'paint') {
      // colour-only: markings, stripes, masks; never changes the shape
      if (!out) continue;
      let di = primDist(p, x, y, z);
      if (p.mirror) di = Math.min(di, primDist(p, -x, y, z));
      if (di <= 0) { pr = p.col[0]; pg = p.col[1]; pb = p.col[2]; painted = true; }
      continue;
    }
    if (p.op === 'sub') {
      // smooth subtraction: max(d, -di) with a soft crease
      const k = p.k;
      if (k <= 0) d = Math.max(d, -di);
      else { const h = Math.max(0, Math.min(1, 0.5 - (0.5 * (d + di)) / k)); d = d + (-di - d) * h + k * h * (1 - h); }
      continue;
    }
    if (first) { d = di; r = p.col[0]; g = p.col[1]; b = p.col[2]; first = false; continue; }
    const k = p.k;
    if (k <= 0) { if (di < d) { d = di; r = p.col[0]; g = p.col[1]; b = p.col[2]; } continue; }
    // polynomial smooth min, colours blended with the same weight
    const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (d - di)) / k));
    d = d + (di - d) * h - k * h * (1 - h);
    // keep colour edges crisp (cel look): sharpen the blend weight
    const w = h < 0.35 ? 0 : h > 0.65 ? 1 : (h - 0.35) / 0.3;
    r += (p.col[0] - r) * w; g += (p.col[1] - g) * w; b += (p.col[2] - b) * w;
  }
  if (out) { if (painted) { r = pr; g = pg; b = pb; } out[0] = r; out[1] = g; out[2] = b; }
  return d;
}

/** bounds of the field from its primitives (padded) */
function bounds(prims) {
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  const grow = (x, y, z, r) => {
    for (const sx of [1, -1]) {
      mn[0] = Math.min(mn[0], sx * x - r); mx[0] = Math.max(mx[0], sx * x + r);
    }
    mn[1] = Math.min(mn[1], y - r); mx[1] = Math.max(mx[1], y + r);
    mn[2] = Math.min(mn[2], z - r); mx[2] = Math.max(mx[2], z + r);
  };
  for (const p of prims) {
    if (p.op === 'sub' || p.op === 'paint') continue;
    const pad = p.k + 0.02;
    if (p.t === 0) grow(...p.c, p.r + pad);
    else if (p.t === 1) grow(...p.c, Math.max(...p.rad) + pad);
    else if (p.t === 2) { grow(...p.a, p.ra + pad); grow(...p.b, p.rb + pad); }
    else if (p.t === 3) grow(...p.c, Math.hypot(...p.h) + pad);
    else if (p.t === 4) { grow(...p.c, p.r + pad); grow(p.c[0], p.c[1] + p.h, p.c[2], p.r + pad); }
    else if (p.t === 5) grow(...p.c, p.R + p.r + pad);
  }
  return { mn, mx };
}

/**
 * Build a sculpted geometry. opts.res: cells along the longest axis (detail vs load time; 48-80 is typical).
 * Returns a BufferGeometry with position, normal and color attributes (use a material with vertexColors: true).
 */
export function sculpt(build, { res = 64 } = {}) {
  const f = new Field();
  build(f);
  const prims = f.prims;
  const { mn, mx } = bounds(prims);
  const size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
  const cell = Math.max(...size) / res;
  const nx = Math.ceil(size[0] / cell) + 2, ny = Math.ceil(size[1] / cell) + 2, nz = Math.ceil(size[2] / cell) + 2;
  const ox = mn[0] - cell, oy = mn[1] - cell, oz = mn[2] - cell;
  const N = nx * ny * nz;
  const vals = new Float32Array(N);
  const at = (i, j, k) => i + nx * (j + ny * k);
  // coarse-to-fine: sample every S-th lattice point; blocks whose corners are all far from the surface (same sign,
  // |d| beyond the block diagonal) are filled by interpolation, and only blocks near the surface are evaluated exactly
  const S = 4;
  const cx = Math.ceil((nx - 1) / S) + 1, cy = Math.ceil((ny - 1) / S) + 1, cz = Math.ceil((nz - 1) / S) + 1;
  const coarse = new Float32Array(cx * cy * cz);
  const cat = (i, j, k) => i + cx * (j + cy * k);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++)
    coarse[cat(i, j, k)] = evalField(prims, ox + i * S * cell, oy + j * S * cell, oz + k * S * cell);
  const far = S * cell * 1.8;
  for (let bk = 0; bk < cz - 1; bk++) for (let bj = 0; bj < cy - 1; bj++) for (let bi = 0; bi < cx - 1; bi++) {
    const c000 = coarse[cat(bi, bj, bk)], c100 = coarse[cat(bi + 1, bj, bk)], c010 = coarse[cat(bi, bj + 1, bk)], c110 = coarse[cat(bi + 1, bj + 1, bk)];
    const c001 = coarse[cat(bi, bj, bk + 1)], c101 = coarse[cat(bi + 1, bj, bk + 1)], c011 = coarse[cat(bi, bj + 1, bk + 1)], c111 = coarse[cat(bi + 1, bj + 1, bk + 1)];
    const lo = Math.min(c000, c100, c010, c110, c001, c101, c011, c111), hi = Math.max(c000, c100, c010, c110, c001, c101, c011, c111);
    const skip = lo > far || hi < -far;
    for (let k = bk * S; k <= Math.min(nz - 1, bk * S + S); k++) for (let j = bj * S; j <= Math.min(ny - 1, bj * S + S); j++) for (let i = bi * S; i <= Math.min(nx - 1, bi * S + S); i++) {
      if (skip) {
        const u = (i - bi * S) / S, v = (j - bj * S) / S, w = (k - bk * S) / S;
        const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u, x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
        const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
        vals[at(i, j, k)] = y0 + (y1 - y0) * w;
      } else vals[at(i, j, k)] = evalField(prims, ox + i * cell, oy + j * cell, oz + k * cell);
    }
  }

  // surface nets: one vertex per sign-changing cell, at the mean of its edge crossings
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cidx = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8), cp = new Float32Array(24);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) {
      const di = c & 1, dj = (c >> 1) & 1, dk = (c >> 2) & 1;
      cv[c] = vals[at(i + di, j + dj, k + dk)];
      cp[c * 3] = di; cp[c * 3 + 1] = dj; cp[c * 3 + 2] = dk;
      if (cv[c] < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += cp[a * 3] + (cp[b * 3] - cp[a * 3]) * t;
      sy += cp[a * 3 + 1] + (cp[b * 3 + 1] - cp[a * 3 + 1]) * t;
      sz += cp[a * 3 + 2] + (cp[b * 3 + 2] - cp[a * 3 + 2]) * t;
      n++;
    }
    cellVert[cidx(i, j, k)] = pos.length / 3;
    pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
  }
  // one quad per sign-changing grid edge, joining the four cells around it
  const index = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = vals[at(i, j, k)] < 0;
    if (i < nx - 1 && (vals[at(i + 1, j, k)] < 0) !== v0) // x edge -> cells around in y,z
      quad(cellVert[cidx(i, j - 1, k - 1)], cellVert[cidx(i, j, k - 1)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j - 1, k)], !v0);
    if (j < ny - 1 && (vals[at(i, j + 1, k)] < 0) !== v0)
      quad(cellVert[cidx(i - 1, j, k - 1)], cellVert[cidx(i - 1, j, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j, k - 1)], !v0);
    if (k < nz - 1 && (vals[at(i, j, k + 1)] < 0) !== v0)
      quad(cellVert[cidx(i - 1, j - 1, k)], cellVert[cidx(i, j - 1, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i - 1, j, k)], !v0);
  }
  // normals from the field gradient (smooth, exact), colours from the field
  const nv = pos.length / 3;
  const nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  const e = cell * 0.5, rgb = [0, 0, 0];
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const gx = evalField(prims, x + e, y, z) - evalField(prims, x - e, y, z);
    const gy = evalField(prims, x, y + e, z) - evalField(prims, x, y - e, z);
    const gz = evalField(prims, x, y, z + e) - evalField(prims, x, y, z - e);
    const l = h3(gx, gy, gz) || 1;
    nrm[v * 3] = gx / l; nrm[v * 3 + 1] = gy / l; nrm[v * 3 + 2] = gz / l;
    evalField(prims, x, y, z, rgb);
    col[v * 3] = rgb[0]; col[v * 3 + 1] = rgb[1]; col[v * 3 + 2] = rgb[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  geo.userData.sculpted = true;
  return geo;
}

/** a cel-ready material for sculpted geometry (vertex colours, matte) */
export function sculptMat(opts = {}) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, ...opts });
}

// ---------------------------------------------------------------- registry, baking and loading
// Actors ask for sculptGeo('beast.head') while they are built; they get a shared, initially empty geometry that is
// filled when the baked pack (public/assets/sculpts.bin, made by scripts/bake-sculpts.mjs) arrives, or by a live build.
const holders = new Map();
export function sculptGeo(name) {
  let g = holders.get(name);
  if (!g) { g = new THREE.BufferGeometry(); g.name = name; g.userData.sculpted = true; g.userData.shared = true; holders.set(name, g); }
  return g;
}
function fill(name, src) {
  const g = sculptGeo(name);
  for (const k of ['position', 'normal', 'color']) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index);
  g.computeBoundingSphere();
  g.computeBoundingBox();
}

/** pack geometries into one compact binary: quantized positions (int16), normals (int8), colours (uint8) */
export function encodePack(entries) {
  const meta = [], chunks = [];
  let off = 0;
  const push = (arr) => { const pad = (4 - (arr.byteLength % 4)) % 4; chunks.push(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)); if (pad) chunks.push(new Uint8Array(pad)); const o = off; off += arr.byteLength + pad; return o; };
  for (const [name, g] of entries) {
    const P = g.attributes.position.array, Nn = g.attributes.normal.array, C = g.attributes.color.array, I = g.index.array;
    const n = P.length / 3;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[i * 3 + a]); mx[a] = Math.max(mx[a], P[i * 3 + a]); }
    const q = new Int16Array(n * 3), nq = new Int8Array(n * 3), cq = new Uint8Array(n * 3);
    for (let i = 0; i < n * 3; i++) {
      const a = i % 3, span = Math.max(1e-6, mx[a] - mn[a]);
      q[i] = Math.round(((P[i] - mn[a]) / span) * 65535 - 32768);
      nq[i] = Math.round(Math.max(-1, Math.min(1, Nn[i])) * 127);
      cq[i] = Math.round(Math.max(0, Math.min(1, C[i])) * 255);
    }
    const big = n > 65535;
    const idx = big ? Uint32Array.from(I) : Uint16Array.from(I);
    meta.push({ name, n, ni: I.length, big, mn, mx, p: push(q), nn: push(nq), c: push(cq), i: push(idx) });
  }
  const head = new TextEncoder().encode(JSON.stringify(meta));
  const hpad = (4 - ((head.byteLength + 4) % 4)) % 4;
  const out = new Uint8Array(4 + head.byteLength + hpad + off);
  new DataView(out.buffer).setUint32(0, head.byteLength + hpad, true);
  out.set(head, 4);
  out.fill(32, 4 + head.byteLength, 4 + head.byteLength + hpad);
  let o = 4 + head.byteLength + hpad;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return out;
}

export function decodePack(buf) {
  const dv = new DataView(buf);
  const hl = dv.getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = 4 + hl;
  for (const m of meta) {
    const q = new Int16Array(buf, base + m.p, m.n * 3);
    const P = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n * 3; i++) { const a = i % 3; P[i] = m.mn[a] + ((q[i] + 32768) / 65535) * (m.mx[a] - m.mn[a]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, base + m.nn, m.n * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, base + m.c, m.n * 3), 3, true));
    g.setIndex(new THREE.BufferAttribute(m.big ? new Uint32Array(buf, base + m.i, m.ni) : new Uint16Array(buf, base + m.i, m.ni), 1));
    fill(m.name, g);
  }
  return meta.length;
}

/** build some or all definitions live (lab, or when the pack is missing in development) */
export function buildLive(defs, names = Object.keys(defs)) {
  for (const n of names) fill(n, sculpt(defs[n].build, { res: defs[n].res }));
}

/** load the baked pack; if it is missing, sculpt live a part at a time in idle moments so the page stays responsive */
export async function loadSculptPack(url, defs, onProgress) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    // stream it so a loading screen can show real progress (falls back to one read if the size is unknown)
    const total = +r.headers.get('content-length') || 0;
    if (!total || !r.body || !onProgress) { const buf = await r.arrayBuffer(); onProgress?.(1); return decodePack(buf); }
    // chunks are collected, not written into a fixed buffer: with compression the header size can differ from the bytes read
    const chunks = [], reader = r.body.getReader();
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      onProgress(Math.min(0.99, got / total));
    }
    const out = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    onProgress(1);
    return decodePack(out.buffer);
  } catch (e) {
    console.warn('[sculpt] baked pack missing; sculpting live (run `npm run bake`).', e);
    const names = Object.keys(defs);
    await new Promise((done) => {
      const count = names.length;
      const next = () => { const n = names.shift(); if (!n) return done(); buildLive(defs, [n]); onProgress?.(1 - names.length / count); (window.requestIdleCallback || setTimeout)(next); };
      next();
    });
    return -1;
  }
}
