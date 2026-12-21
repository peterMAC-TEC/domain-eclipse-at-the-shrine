// Sculpt definitions for every character body part (see sculpt.js). Each entry is name -> { res, build(s) }, in the
// local space of the joint the part hangs from in actors.js, so existing animations drive the new bodies unchanged.
// Bake with `npm run bake` (writes public/assets/sculpts.bin); the lab (/lab.html) sculpts them live.
const PI = Math.PI;

// ---- palette
const FUR = 0x7a4430, FUR_D = 0x3c1e1e, EMBER = 0xd8541e, EMBER_D = 0x8a2a12, BONE = 0xeee2cf, CLAW = 0x0c0709, BELLY = 0x4a2418;

export const SCULPTS = {
  // ================================================================ THE FOURFOLD BEAST
  'beast.torso': {
    res: 60,
    build(s) {
      // chest, ribcage and haunches flow into one body
      s.ellipsoid([0, 0.12, 0.75], [0.85, 0.98, 0.9], { color: FUR }); // deep chest
      s.ellipsoid([0, 0.1, -0.42], [0.52, 0.55, 1.15], { color: FUR, k: 0.45 }); // tucked waist (leaner: a hunter, not a hog)
      s.ellipsoid([0, 0.18, -1.35], [0.74, 0.74, 0.72], { color: FUR_D, k: 0.35 });
      s.sphere([0.5, 0.5, 0.92], 0.48, { color: FUR, k: 0.3, mirror: true }); // shoulder humps
      s.sphere([0.5, 0.2, -1.32], 0.48, { color: FUR_D, k: 0.3, mirror: true }); // haunches
      s.capsule([0, 0.72, 0.95], [0, 0.66, -1.25], 0.4, 0.3, { color: FUR, k: 0.3 }); // spine line
      // mane: a ruff of swept-back fur blades around the neck, ember-tipped
      for (let i = 0; i < 20; i++) {
        const a = -PI * 0.1 + (i / 19) * PI * 1.2; // upper arc and sides
        const ca = Math.cos(a), sa = Math.sin(a);
        const len = 0.95 + (i % 3) * 0.32;
        s.capsule([ca * 0.78, 0.28 + sa * 0.78, 1.28], [ca * (0.95 + len * 0.55), 0.28 + sa * (0.9 + len * 0.5), 1.28 - len * 0.7], 0.2, 0.035, { color: i % 2 ? FUR_D : FUR, k: 0.1 });
        s.sphere([ca * (0.95 + len * 0.55), 0.28 + sa * (0.9 + len * 0.5), 1.28 - len * 0.7], 0.16, { op: 'paint', color: EMBER });
      }
      // fur tufts: swept flank and haunch clumps so the coat has texture instead of a smooth blob
      for (let i = 0; i < 7; i++) {
        const z = 0.7 - i * 0.38, y = 0.05 + (i % 2) * 0.16, x = 0.8 - Math.abs(i - 2) * 0.03;
        s.capsule([x, y, z], [x + 0.2, y - 0.38, z - 0.36], 0.11, 0.015, { color: i % 2 ? FUR_D : FUR, k: 0.06, mirror: true });
        s.capsule([x * 0.7, y + 0.5, z], [x * 0.78 + 0.1, y + 0.22, z - 0.4], 0.09, 0.012, { color: FUR, k: 0.05, mirror: true });
      }
      for (let i = 0; i < 5; i++) s.capsule([-0.25 + i * 0.125, -0.28, 1.5 - (i % 2) * 0.1], [-0.28 + i * 0.14, -0.78, 1.38], 0.07, 0.01, { color: FUR_D, k: 0.04 }); // chest-ruff drip
      // shoulder spines and ember-lit rib plates so the front view reads as armoured predator, not a round body
      for (let i = 0; i < 4; i++) s.cone([0.62 + i * 0.1, 0.78 - i * 0.14, 1.0 - i * 0.24], 0.1 - i * 0.012, 0.62 - i * 0.07, { color: BONE, k: 0.04, mirror: true, rot: [-0.3, 0, -0.9 - i * 0.12] });
      for (let i = 0; i < 5; i++) s.ellipsoid([0.84, 0.28, 0.75 - i * 0.34], [0.07, 0.42, 0.09], { color: BONE, k: 0.03, mirror: true, rot: [0.15, 0, 0.25] });
      s.ellipsoid([0, 0.2, 1.55], [0.42, 0.55, 0.2], { op: 'paint', color: EMBER_D }); // glowing chest fur
      // bone ridge down the spine
      for (let i = 0; i < 6; i++) s.cone([0, 1.0 - i * 0.04, 0.35 - i * 0.42], 0.14 - i * 0.012, 0.62 - i * 0.05, { color: BONE, k: 0.05, rot: [-0.55, 0, 0] });
      // markings: ember flame stripes along the flanks, a darker belly
      for (let i = 0; i < 4; i++) s.ellipsoid([0.78, 0.2, 0.1 - i * 0.48], [0.3, 0.55, 0.07], { op: 'paint', color: i % 2 ? EMBER_D : EMBER, mirror: true, rot: [0.5, 0, 0] });
      s.ellipsoid([0, -0.62, -0.3], [0.55, 0.22, 1.25], { op: 'paint', color: BELLY });
    },
  },
  'beast.legF': {
    res: 56,
    build(s) {
      s.capsule([0, 0.05, 0], [0, -0.62, 0.06], 0.38, 0.25, { color: FUR });
      s.capsule([0, -0.62, 0.06], [0, -1.18, 0.02], 0.23, 0.17, { color: FUR_D, k: 0.14 });
      s.ellipsoid([0, -1.3, 0.13], [0.28, 0.15, 0.34], { color: FUR_D, k: 0.12 });
      for (const c of [-1, 0, 1]) {
        s.sphere([c * 0.13, -1.34, 0.36], 0.085, { color: FUR_D, k: 0.06 });
        s.cone([c * 0.13, -1.36, 0.42], 0.05, 0.22, { color: CLAW, k: 0, rot: [PI / 2 + 0.35, 0, 0] });
      }
      s.torus([0, -1.0, 0.03], 0.2, 0.035, { op: 'paint', color: EMBER }); // ember band at the wrist
    },
  },
  'beast.legB': {
    res: 56,
    build(s) {
      s.ellipsoid([0, -0.18, -0.02], [0.42, 0.6, 0.5], { color: FUR_D });
      s.capsule([0, -0.45, -0.05], [0, -0.88, -0.26], 0.27, 0.18, { color: FUR_D, k: 0.16 }); // thigh to hock
      s.capsule([0, -0.88, -0.26], [0, -1.24, 0.0], 0.17, 0.15, { color: FUR_D, k: 0.1 }); // hock to paw
      s.ellipsoid([0, -1.3, 0.12], [0.26, 0.14, 0.32], { color: FUR_D, k: 0.1 });
      for (const c of [-1, 0, 1]) {
        s.sphere([c * 0.12, -1.33, 0.33], 0.08, { color: FUR_D, k: 0.05 });
        s.cone([c * 0.12, -1.35, 0.39], 0.045, 0.2, { color: CLAW, k: 0, rot: [PI / 2 + 0.35, 0, 0] });
      }
      s.ellipsoid([0.3, -0.25, -0.05], [0.12, 0.4, 0.3], { op: 'paint', color: EMBER, mirror: true });
    },
  },
  // jointed legs: the upper part hangs from the shoulder/hip pivot, the lower part from the elbow / hock (see Beast in actors.js)
  'beast.legFu': {
    res: 48,
    build(s) {
      s.capsule([0, 0.05, 0], [0, -0.62, 0.06], 0.38, 0.25, { color: FUR });
      s.ellipsoid([0, -0.2, 0.12], [0.3, 0.38, 0.28], { color: FUR, k: 0.2 }); // forearm muscle
      s.sphere([0, -0.62, 0.06], 0.26, { color: FUR_D, k: 0.1 }); // elbow
    },
  },
  'beast.legFl': { // origin: elbow
    res: 48,
    build(s) {
      s.capsule([0, 0, 0], [0, -0.52, -0.02], 0.23, 0.17, { color: FUR_D, k: 0.14 });
      s.ellipsoid([0, -0.68, 0.07], [0.28, 0.15, 0.34], { color: FUR_D, k: 0.12 });
      for (const c of [-1, 0, 1]) {
        s.sphere([c * 0.13, -0.72, 0.3], 0.085, { color: FUR_D, k: 0.06 });
        s.cone([c * 0.13, -0.74, 0.36], 0.05, 0.22, { color: CLAW, k: 0, rot: [PI / 2 + 0.35, 0, 0] });
      }
      s.torus([0, -0.38, -0.03], 0.2, 0.035, { op: 'paint', color: EMBER });
    },
  },
  'beast.legBu': {
    res: 52,
    build(s) {
      s.ellipsoid([0, -0.18, -0.02], [0.42, 0.6, 0.5], { color: FUR_D });
      s.capsule([0, -0.45, -0.05], [0, -0.88, -0.26], 0.27, 0.18, { color: FUR_D, k: 0.16 });
      s.sphere([0, -0.88, -0.26], 0.2, { color: FUR_D, k: 0.1 }); // hock
      s.ellipsoid([0.3, -0.25, -0.05], [0.12, 0.4, 0.3], { op: 'paint', color: EMBER, mirror: true });
    },
  },
  'beast.legBl': { // origin: hock
    res: 44,
    build(s) {
      s.capsule([0, 0, 0], [0, -0.36, 0.26], 0.17, 0.15, { color: FUR_D, k: 0.1 });
      s.ellipsoid([0, -0.42, 0.38], [0.26, 0.14, 0.32], { color: FUR_D, k: 0.1 });
      for (const c of [-1, 0, 1]) {
        s.sphere([c * 0.12, -0.45, 0.59], 0.08, { color: FUR_D, k: 0.05 });
        s.cone([c * 0.12, -0.47, 0.65], 0.045, 0.2, { color: CLAW, k: 0, rot: [PI / 2 + 0.35, 0, 0] });
      }
    },
  },
  'beast.head': {
    res: 56,
    build(s) {
      s.ellipsoid([0, 0.02, 0], [0.58, 0.5, 0.58], { color: FUR });
      s.ellipsoid([0, -0.12, 0.78], [0.3, 0.22, 0.56], { color: FUR, k: 0.25 }); // long wedge muzzle
      s.capsule([0, 0.12, 0.45], [0, 0.0, 1.18], 0.16, 0.1, { color: FUR, k: 0.2 }); // bridge of the nose
      s.capsule([0.12, 0.27, 0.48], [0.46, 0.33, 0.3], 0.13, 0.08, { color: FUR_D, k: 0.1, mirror: true }); // heavy brow ridges
      s.box([0, 0.42, 0.5], [0.6, 0.18, 0.35], 0.02, { op: 'sub', k: 0.12, rot: [0.45, 0, 0] }); // brow overhangs the eyes
      s.capsule([0.48, -0.08, 0.15], [0.86, -0.22, -0.3], 0.2, 0.04, { color: FUR_D, k: 0.12, mirror: true }); // cheek ruffs
      s.capsule([0.5, 0.15, 0.0], [0.82, 0.12, -0.42], 0.14, 0.03, { color: FUR, k: 0.1, mirror: true });
      s.cone([0.38, 0.42, -0.05], 0.22, 0.72, { color: FUR_D, k: 0.08, mirror: true, rot: [-0.25, 0, -0.35] }); // ears
      s.sphere([0, -0.03, 1.3], 0.1, { color: CLAW, k: 0.04 }); // nose
      s.sphere([0.05, -0.06, 1.39], 0.03, { op: 'sub', k: 0.01, mirror: true }); // nostrils
      s.sphere([0.28, 0.12, 0.56], 0.11, { op: 'sub', k: 0.05, mirror: true }); // eye sockets (the glowing eyes sit inside)
      for (const x of [0.2, 0.08]) s.cone([x, -0.26, 1.08 - x * 0.6], 0.05, 0.3, { color: BONE, k: 0, mirror: true, rot: [PI, 0, 0] }); // upper fangs
      // swept antlers of fused bone, ember at the tines: the head now has a crown silhouette
      for (const sx of [1, -1]) {
        const X = (v) => v * sx;
        s.capsule([X(0.3), 0.42, 0.0], [X(0.5), 0.98, -0.18], 0.12, 0.08, { color: BONE, k: 0.05 });
        s.capsule([X(0.5), 0.98, -0.18], [X(0.78), 1.42, -0.5], 0.08, 0.05, { color: BONE, k: 0.04 });
        s.capsule([X(0.78), 1.42, -0.5], [X(0.74), 1.9, -0.9], 0.05, 0.015, { color: BONE, k: 0.03 });
        s.capsule([X(0.58), 1.1, -0.24], [X(0.98), 1.2, 0.0], 0.06, 0.015, { color: BONE, k: 0.03 }); // forward tine
        s.capsule([X(0.7), 1.3, -0.4], [X(1.12), 1.62, -0.52], 0.05, 0.012, { color: BONE, k: 0.03 });
        s.sphere([X(0.76), 1.62, -0.7], 0.2, { op: 'paint', color: EMBER });
        s.sphere([X(0.98), 1.2, 0.0], 0.14, { op: 'paint', color: EMBER });
      }
      s.capsule([0.18, -0.2, 0.85], [0.3, -0.6, 1.02], 0.06, 0.02, { color: BONE, k: 0.02, mirror: true }); // lower tusks
      s.ellipsoid([0, -0.26, 0.82], [0.32, 0.06, 0.5], { op: 'paint', color: FUR_D }); // dark lip line
      s.capsule([0.12, 0.42, 0.4], [0.05, 0.1, 0.62], 0.05, 0.03, { op: 'paint', color: EMBER, mirror: true }); // war marks over the eyes
    },
  },
  'beast.jaw': {
    res: 44,
    build(s) {
      s.capsule([0, 0, 0.05], [0, -0.04, 0.98], 0.25, 0.14, { color: FUR_D });
      for (const x of [0.15, 0.06]) s.cone([x, 0.05, 0.92 - x * 0.5], 0.045, 0.22, { color: BONE, k: 0, mirror: true });
      s.ellipsoid([0, 0.14, 0.45], [0.16, 0.05, 0.36], { op: 'paint', color: 0x6a1410 });
    },
  },
  'beast.mask': {
    res: 40,
    build(s) {
      s.ellipsoid([0, 0, 0], [0.27, 0.34, 0.14], { color: BONE });
      s.cone([0.12, 0.2, -0.02], 0.06, 0.22, { color: BONE, k: 0.04, mirror: true, rot: [0, 0, -0.5] }); // little horns
      s.box([0.09, 0.06, 0.13], [0.06, 0.016, 0.05], 0.01, { op: 'sub', k: 0.01, mirror: true, rot: [0, 0, -0.3] }); // eye slits
      s.capsule([0, 0.25, 0.12], [0, -0.25, 0.12], 0.025, 0.025, { op: 'paint', color: 0xb02a1a });
    },
  },

  // ================================================================ KAGERO, THE SHADOW HEIR
  'rival.body': {
    res: 88,
    build(s) {
      const NAVY = 0x1c2846, INNER = 0x111726, TRIM = 0x3a8ad8, SKIN = 0xd9ab8c, HAIR = 0x14121c, RED = 0xc3281e, STEEL = 0x2b2f3d;
      // haori coat: flares to the knees, open at the front so the legs show
      s.capsule([0, 1.66, -0.03], [0, 0.9, -0.08], 0.235, 0.33, { color: NAVY, k: 0.05 });
      s.box([0, 0.45, 0], [1, 0.42, 1], 0, { op: 'sub', k: 0.02 }); // flat hem at the knee
      s.box([0, 1.0, 0.3], [0.2, 0.42, 0.22], 0.03, { op: 'sub', k: 0.04, rot: [0.15, 0, 0] }); // open front
      s.box([0, 1.5, 0.33], [0.13, 0.32, 0.2], 0.03, { op: 'sub', k: 0.04 }); // V neckline down the chest
      // (added after the coat's carves, so the cuts don't remove them)
      // torso: chest wider than the waist
      s.ellipsoid([0, 1.45, 0.0], [0.27, 0.34, 0.18], { color: INNER, k: 0.1 });
      s.capsule([0, 1.12, 0], [0, 1.35, 0], 0.19, 0.22, { color: INNER, k: 0.1 });
      // legs and tabi wraps
      s.capsule([0.14, 1.0, 0], [0.15, 0.55, 0.02], 0.13, 0.1, { color: INNER, mirror: true });
      s.capsule([0.15, 0.55, 0.02], [0.14, 0.1, 0.0], 0.1, 0.075, { color: INNER, k: 0.06, mirror: true });
      s.ellipsoid([0.14, 0.05, 0.06], [0.08, 0.06, 0.14], { color: HAIR, k: 0.04, mirror: true });
      s.capsule([0.15, 0.42, 0.02], [0.145, 0.18, 0.0], 0.095, 0.085, { op: 'paint', color: 0xd8d2c4, mirror: true });
      s.box([0, 0.9, -0.05], [0.6, 0.035, 0.6], 0.0, { op: 'paint', color: TRIM }); // lightning-blue hem trim
      s.capsule([0.22, 1.75, 0.2], [0.12, 0.95, 0.27], 0.035, 0.035, { op: 'paint', color: TRIM, mirror: true }); // lapels
      // sash
      s.torus([0, 1.02, 0], 0.235, 0.055, { color: RED, k: 0.03 });
      s.capsule([0.12, 1.0, 0.2], [0.18, 0.72, 0.24], 0.045, 0.03, { color: RED, k: 0.03 }); // knot tail
      // pauldrons
      s.ellipsoid([0.32, 1.74, 0], [0.12, 0.075, 0.12], { color: STEEL, k: 0.05, mirror: true, rot: [0, 0, -0.4] });
      // neck, scarf collar
      s.capsule([0, 1.72, 0], [0, 1.85, 0.01], 0.085, 0.08, { color: SKIN, k: 0.05 });
      s.torus([0, 1.77, 0], 0.15, 0.06, { color: RED, k: 0.04 });
      // head: slightly long, small chin; a cloth mask over nose and mouth
      s.ellipsoid([0, 1.99, 0], [0.195, 0.235, 0.2], { color: SKIN, k: 0.06 });
      s.ellipsoid([0, 1.9, 0.08], [0.17, 0.1, 0.12], { color: HAIR, k: 0.03 }); // mask fills the lower face
      s.sphere([0.075, 1.98, 0.2], 0.046, { op: 'sub', k: 0.02, mirror: true }); // eye sockets (glowing eyes sit inside)
      // hair: spikes swept back and up, with bangs over the headband
      // a full swept-back mane of spikes over a hair cap (each cone tilts back and fans sideways)
      s.ellipsoid([0, 2.1, -0.04], [0.215, 0.15, 0.22], { color: HAIR, k: 0.05 });
      for (let i = 0; i < 7; i++) {
        const a = -0.9 + (i / 6) * 1.8;
        s.cone([Math.sin(a) * 0.1, 2.12 - Math.abs(a) * 0.04, -0.05], 0.11, 0.5 - Math.abs(a) * 0.12, { color: HAIR, k: 0.04, rot: [-1.15 + Math.abs(a) * 0.15, 0, -a * 0.7] });
      }
      s.cone([0, 2.0, -0.12], 0.1, 0.42, { color: HAIR, k: 0.04, rot: [-1.75, 0, 0] }); // low spike at the nape
      s.cone([0.06, 2.12, 0.15], 0.05, 0.2, { color: HAIR, k: 0.03, mirror: true, rot: [2.4, 0, 0.3] }); // bangs
      s.torus([0, 2.04, 0], 0.192, 0.03, { color: 0x2a3550, k: 0.02 }); // headband
      s.box([0, 2.04, 0.2], [0.075, 0.035, 0.015], 0.008, { color: 0xcfd3e4, k: 0.01 }); // steel plate
    },
  },
  'rival.arm': {
    res: 56,
    build(s) {
      const NAVY = 0x1c2846, STEEL = 0x2b2f3d, SKIN = 0xd9ab8c;
      s.capsule([0, 0, 0], [0, -0.37, 0.02], 0.1, 0.08, { color: NAVY });
      s.capsule([0, -0.37, 0.02], [0, -0.68, 0.06], 0.08, 0.068, { color: NAVY, k: 0.04 });
      s.capsule([0, -0.5, 0.04], [0, -0.66, 0.06], 0.092, 0.084, { color: STEEL, k: 0.02 }); // bracer
      s.ellipsoid([0, -0.74, 0.06], [0.065, 0.075, 0.07], { color: SKIN, k: 0.03 }); // fist
      s.capsule([0, -0.47, 0.06], [0, -0.69, 0.11], 0.02, 0.02, { op: 'paint', color: 0x4ab8ff }); // a cyan stripe down the bracer
    },
  },
  'rival.scarf': {
    res: 56,
    build(s) {
      // two continuous ribbon tails: overlapping flattened ellipsoids along a wavy path, tapering and darkening
      for (const side of [-1, 1]) {
        for (let i = 0; i < 12; i++) {
          const t = i / 11;
          const z = -t * 1.35, y = -t * 0.3 + Math.sin(t * 5 + side) * 0.05, x = side * (0.06 + t * 0.1);
          s.ellipsoid([x, y, z], [0.085 - t * 0.04, 0.03, 0.1], { color: t > 0.7 ? 0x7a1610 : 0xc3281e, k: 0.05, rot: [0.2, 0, Math.sin(t * 3 + side) * 0.12] });
        }
      }
    },
  },


  // ================================================================ THE LANTERN WARDEN
  'warden.body': {
    res: 80,
    build(s) {
      const IRON = 0x585468, PLATE = 0x7a7690, LACE = 0xd22a1c, GOLD = 0xe0b04a, MASK = 0x16101a, CLOTH = 0x4a2030, BONE = 0xf0e6d2, JADE = 0x4affb0;
      // (legs and forearms are separate sculpts below: warden.thigh / shin / upper / fore)
      // cuirass and abdomen
      s.ellipsoid([0, 2.25, 0.02], [0.72, 0.66, 0.5], { color: PLATE, k: 0.08 });
      s.capsule([0, 1.95, 0], [0, 1.45, 0], 0.48, 0.44, { color: IRON, k: 0.12 });
      for (let i = 0; i < 4; i++) s.box([0, 1.88 + i * 0.16, 0], [0.8, 0.012, 0.8], 0, { op: 'paint', color: LACE }); // lacing rows
      s.box([0, 2.4, 0.4], [0.2, 0.2, 0.1], 0.04, { op: 'paint', color: GOLD, rot: [0, 0, PI / 4] }); // crest on the chest
      // kusazuri: hanging hip plates fanning out over the thighs
      for (let i = 0; i < 6; i++) {
        const a = -1.6 + (i / 5) * 3.2;
        s.box([Math.sin(a) * 0.52, 1.18, Math.cos(a) * 0.4], [0.2, 0.3, 0.035], 0.02, { color: i % 2 ? PLATE : IRON, k: 0.02, rot: [0.2, a, 0] });
        s.box([Math.sin(a) * 0.53, 1.0, Math.cos(a) * 0.41], [0.21, 0.012, 0.06], 0, { op: 'paint', color: LACE, rot: [0.2, a, 0] });
      }
      // sode: three curved, overlapping shoulder lames per side (dished ellipsoids, not slabs), each flaring a little more
      for (let i = 0; i < 3; i++) s.ellipsoid([0.84 + i * 0.08, 2.84 - i * 0.2, 0], [0.3 + i * 0.02, 0.05, 0.25], { color: i === 0 ? PLATE : IRON, k: 0.05, mirror: true, rot: [0, 0, -0.42 - i * 0.06] });
      s.ellipsoid([0.84, 2.79, 0.0], [0.24, 0.012, 0.2], { op: 'paint', color: GOLD, mirror: true, rot: [0, 0, -0.42] });
      // shoulders only: the arms below the deltoid are separate, aimed every frame at the glaive grip and the shield bar
      s.capsule([0.62, 2.55, 0], [0.76, 2.34, 0.08], 0.19, 0.16, { color: CLOTH, k: 0.06 });
      s.capsule([-0.62, 2.55, 0], [-0.76, 2.34, 0.08], 0.19, 0.16, { color: CLOTH, k: 0.06 });
      // kabuto helmet: dome, flared neck guard (shikoro), visor, dark menpo mask
      s.ellipsoid([0, 3.24, -0.02], [0.4, 0.33, 0.42], { color: PLATE, k: 0.05 });
      s.cone([0, 2.82, -0.06], 0.62, 0.5, { color: IRON, k: 0.04 });
      s.box([0, 2.95, 0.45], [0.36, 0.3, 0.3], 0.05, { op: 'sub', k: 0.04 }); // open the face under the visor
      s.box([0, 3.2, 0.34], [0.42, 0.035, 0.12], 0.02, { color: IRON, k: 0.02, rot: [-0.25, 0, 0] }); // visor brim
      s.ellipsoid([0, 3.03, 0.18], [0.27, 0.22, 0.22], { color: MASK, k: 0.03 }); // menpo
      // an oni menpo: cheek plates, a hard nose ridge, a snarl of fangs, a knotted brow. It has to read as a face at ten metres
      s.ellipsoid([0.16, 2.95, 0.3], [0.1, 0.1, 0.08], { color: PLATE, k: 0.04, mirror: true });
      s.capsule([0, 3.1, 0.36], [0, 2.95, 0.43], 0.032, 0.048, { color: IRON, k: 0.03 });
      s.box([0, 2.88, 0.395], [0.17, 0.014, 0.04], 0, { op: 'paint', color: 0x8a0a14 }); // the mouth
      for (let i = -3; i <= 3; i++) { const x = i * 0.045; s.box([x, 2.9, 0.405], [0.014, 0.028, 0.03], 0, { op: 'paint', color: BONE }); s.box([x + 0.022, 2.865, 0.405], [0.011, 0.02, 0.03], 0, { op: 'paint', color: BONE }); }
      s.box([0.12, 3.16, 0.37], [0.13, 0.022, 0.05], 0.01, { color: GOLD, k: 0.02, rot: [0, 0, -0.32] }); // knotted brows
      s.box([-0.12, 3.16, 0.37], [0.13, 0.022, 0.05], 0.01, { color: GOLD, k: 0.02, rot: [0, 0, 0.32] });
      s.box([0, 3.1, 0.37], [0.2, 0.022, 0.05], 0.01, { op: 'sub', k: 0.005 }); // eye slit (the glowing eyes sit in it)
      // kuwagata: gold crescent horns sweeping off the helm
      s.capsule([0.1, 3.42, 0.3], [0.36, 3.6, 0.36], 0.045, 0.035, { color: GOLD, k: 0.03, mirror: true });
      s.capsule([0.36, 3.6, 0.36], [0.5, 3.98, 0.38], 0.035, 0.012, { color: GOLD, k: 0.03, mirror: true });
      s.box([0, 3.45, 0.3], [0.04, 0.12, 0.04], 0.02, { color: GOLD, k: 0.02 }); // maedate crest base
      // war-banner pole (sashimono) and flag rising behind the shoulders, shoulder spikes, kabuto wings (fukigaeshi)
      s.capsule([0, 2.2, -0.56], [0, 4.5, -0.6], 0.04, 0.03, { color: IRON, k: 0.02 });
      // the flag is a rippling cloth, not a slab: a crossbar, then overlapping thin lames that wave in z and taper to a swallow-tail with tassels
      s.capsule([-0.26, 4.46, -0.6], [0.26, 4.46, -0.6], 0.03, 0.03, { color: IRON, k: 0.02 });
      // flat overlapping panels with a wide blend read as one continuous rippling sheet (round blobs read as a stack of beads from behind)
      for (let j = 0; j < 7; j++) {
        const y = 4.32 - j * 0.19, z = -0.6 + Math.sin(j * 1.1) * 0.06, w = 0.25 * (j < 5 ? 1 : 0.8 - (j - 5) * 0.2);
        s.box([0, y, z], [w, 0.12, 0.018], 0.012, { color: j === 2 ? LACE : CLOTH, k: 0.07, rot: [Math.cos(j * 1.1) * 0.35, 0, 0] });
      }
      s.box([0.16, 3.0, -0.6], [0.07, 0.09, 0.016], 0.01, { color: CLOTH, k: 0.05, rot: [0, 0, 0.3] }); // swallow-tail points
      s.box([-0.16, 3.0, -0.6], [0.07, 0.09, 0.016], 0.01, { color: CLOTH, k: 0.05, rot: [0, 0, -0.3] });
      for (let i = -1; i <= 1; i++) { s.capsule([i * 0.1, 3.1, -0.58], [i * 0.11, 2.72, -0.56], 0.018, 0.01, { color: LACE, k: 0.02 }); s.sphere([i * 0.11, 2.7, -0.56], 0.03, { color: GOLD, k: 0.02 }); }
      s.ellipsoid([0, 4.0, -0.6], [0.06, 0.2, 0.034], { op: 'paint', color: GOLD });
      s.cone([0.98, 2.96, 0.0], 0.09, 0.5, { color: GOLD, k: 0.03, mirror: true, rot: [0, 0, -0.5] });
      s.box([0.6, 3.1, -0.05], [0.3, 0.25, 0.03], 0.02, { color: PLATE, k: 0.02, mirror: true, rot: [0, 0.7, 0.45] });
      s.box([0.6, 3.1, -0.05], [0.3, 0.025, 0.035], 0, { op: 'paint', color: GOLD, mirror: true, rot: [0, 0.7, 0.45] });
      s.cone([0, 3.5, 0.0], 0.06, 0.55, { color: GOLD, k: 0.02 }); // central crest spike
      s.box([0, 2.55, 0.46], [0.3, 0.06, 0.08], 0.02, { color: GOLD, k: 0.02 }); // gorget collar

    },
  },

  // ---- warden limbs: each hangs from its own joint so the guardian can squat, stride and brace (see Warden in actors.js)
  'warden.thigh': { // origin: hip joint; runs 0.64 down to the knee
    res: 52,
    build(s) {
      const PLATE = 0x7a7690, LACE = 0xd22a1c, GOLD = 0xe0b04a, CLOTH = 0x4a2030;
      s.capsule([0, 0, 0], [0.03, -0.64, 0.02], 0.29, 0.22, { color: CLOTH, k: 0.1 });
      s.ellipsoid([0.0, -0.3, 0.17], [0.19, 0.31, 0.1], { color: PLATE, k: 0.06, rot: [-0.08, 0, 0] }); // cuisse: a curved plate over the thigh
      for (let i = 0; i < 4; i++) s.ellipsoid([0.0, -0.16 - i * 0.1, 0.25], [0.2, 0.012, 0.05], { op: 'paint', color: LACE });
      s.sphere([0.03, -0.64, 0.17], 0.11, { color: GOLD, k: 0.04 }); // knee cop
    },
  },
  'warden.shin': { // origin: knee; runs 0.64 down to the ankle, ends in the sabaton
    res: 56,
    build(s) {
      const IRON = 0x585468, PLATE = 0x7a7690, GOLD = 0xe0b04a;
      s.capsule([0, 0, 0], [0, -0.62, -0.03], 0.22, 0.17, { color: IRON, k: 0.08 });
      s.ellipsoid([0, -0.3, 0.17], [0.12, 0.31, 0.055], { color: PLATE, k: 0.05, rot: [-0.05, 0, 0] }); // greave plate
      s.ellipsoid([0, -0.22, -0.1], [0.17, 0.2, 0.12], { color: IRON, k: 0.1 }); // calf
      s.ellipsoid([0, -0.7, 0.1], [0.18, 0.1, 0.3], { color: IRON, k: 0.07 }); // sabaton
      s.sphere([0, -0.68, 0.36], 0.1, { color: PLATE, k: 0.05 }); // toe cap
      s.torus([0, -0.6, -0.02], 0.18, 0.02, { op: 'paint', color: GOLD });
    },
  },
  'warden.upper': { // unit upper arm, centred, running along y (-0.5 .. 0.5): scaled in y to the shoulder-elbow distance
    res: 36,
    build(s) {
      s.capsule([0, 0.5, 0], [0, -0.5, 0], 0.2, 0.16, { color: 0x4a2030, k: 0.06 });
      s.ellipsoid([0, 0.28, 0], [0.22, 0.2, 0.2], { color: 0x4a2030, k: 0.08 }); // deltoid / biceps mass
      s.ellipsoid([0, -0.05, 0.1], [0.14, 0.3, 0.07], { color: 0x585468, k: 0.05 }); // rerebrace
    },
  },
  'warden.fore': { // unit forearm + gauntlet, centred, y -0.5 .. 0.5 (wrist at -0.5)
    res: 40,
    build(s) {
      s.capsule([0, 0.5, 0], [0, -0.42, 0], 0.17, 0.14, { color: 0x585468, k: 0.06 });
      s.ellipsoid([0, 0.02, 0.08], [0.16, 0.36, 0.08], { color: 0x7a7690, k: 0.05 }); // vambrace
      s.ellipsoid([0, 0.5, 0.0], [0.17, 0.1, 0.17], { color: 0xe0b04a, k: 0.05 }); // elbow cop
      s.ellipsoid([0, -0.5, 0.01], [0.15, 0.13, 0.14], { color: 0x3a3646, k: 0.05 }); // gauntlet
    },
  },

  // ================================================================ THE ECLIPSE ABBOT
  'abbot.robe': {
    res: 76,
    build(s) {
      const ROBE = 0x22142c, ROBE_D = 0x120a18, VIOLET = 0x6a24b8, GOLD = 0xb89048, BONE = 0xe9dfd0;
      // bell-shaped robe: a stack of soft discs, widest at the hem
      s.capsule([0, 0.25, 0], [0, 2.4, 0], 1.12, 0.42, { color: ROBE, k: 0.2 });
      s.capsule([0, 2.34, 0], [0.62, 2.12, 0], 0.26, 0.17, { color: ROBE, k: 0.22, mirror: true }); // sloped shoulders that fall away to the arm
      s.box([0, -0.6, 0], [2, 0.6, 2], 0, { op: 'sub', k: 0.04 }); // flat floor
      // deep vertical folds: alternating ridges and grooves round the skirt
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * PI * 2, r = 1.08;
        s.capsule([Math.sin(a) * 0.55, 1.7, Math.cos(a) * 0.4], [Math.sin(a) * r, 0.1, Math.cos(a) * r], 0.03, i % 2 ? 0.16 : 0.1, { op: i % 2 ? 'add' : 'sub', color: ROBE_D, k: 0.12 });
      }
      // layered hem: two flounces stacked over the skirt, then a scalloped, tattered edge
      s.torus([0, 0.2, 0], 1.04, 0.1, { color: ROBE, k: 0.1 });
      s.torus([0, 0.46, 0], 0.95, 0.08, { color: ROBE_D, k: 0.1 });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2 + 0.1; s.sphere([Math.sin(a) * 1.16, 0.03, Math.cos(a) * 1.16], 0.11, { op: 'sub', k: 0.05 }); }
      for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + 0.31, r = 0.98; s.capsule([Math.sin(a) * 0.5, 1.3, Math.cos(a) * 0.38], [Math.sin(a) * r, 0.3, Math.cos(a) * r], 0.02, 0.07, { op: 'sub', k: 0.1 }); }
      // front panel and violet trim
      s.capsule([0, 2.1, 0.33], [0, 0.1, 1.02], 0.1, 0.22, { color: ROBE_D, k: 0.06 });
      s.capsule([0.16, 2.25, 0.46], [0.27, 0.1, 1.06], 0.03, 0.04, { op: 'paint', color: VIOLET, mirror: true });
      s.box([0, 0.06, 0], [2, 0.07, 2], 0, { op: 'paint', color: VIOLET });
      // heavy mantle draped over the shoulders, trailing violet-hemmed tatters: a proper silhouette from the front
      s.capsule([0, 2.4, -0.06], [0.92, 2.0, -0.04], 0.26, 0.13, { color: ROBE, k: 0.22, mirror: true });
      for (let i = 0; i < 7; i++) { const x = -0.84 + i * 0.28; s.capsule([x, 2.25, 0.1], [x * 1.12, 1.55 - (i % 2) * 0.22, 0.12], 0.09, 0.02, { color: ROBE_D, k: 0.06 }); s.sphere([x * 1.12, 1.6 - (i % 2) * 0.22, 0.12], 0.04, { op: 'paint', color: VIOLET }); }
      // sash with hanging tassel
      s.torus([0, 1.55, 0], 0.74, 0.08, { color: VIOLET, k: 0.04 });
      s.capsule([0.2, 1.5, 0.75], [0.26, 0.9, 0.86], 0.05, 0.03, { color: VIOLET, k: 0.03 });
      s.sphere([0.26, 0.85, 0.87], 0.06, { color: GOLD, k: 0.02 });
      // high collar that frames the mask
      s.torus([0, 2.55, -0.05], 0.36, 0.1, { color: ROBE_D, k: 0.08, rot: [0.25, 0, 0] });
      // prayer beads draped across the chest (the void core sits in the middle)
      for (let i = 0; i < 15; i++) {
        const t = i / 14, a = -1.3 + t * 2.6;
        s.sphere([Math.sin(a) * 0.55, 2.42 - Math.cos(a * 0.9) * 0.62, 0.42 + Math.cos(a) * 0.12], 0.05, { color: i === 7 ? GOLD : BONE, k: 0.01 });
      }
    },
  },
  'abbot.head': {
    res: 60,
    build(s) {
      const ROBE = 0x22142c, BONE = 0xe9dfd0, BONE_D = 0xb8a890, HAT = 0x0b0710;
      // hood: an ellipsoid with the face carved out of it
      s.ellipsoid([0, 0.02, -0.1], [0.42, 0.48, 0.44], { color: ROBE });
      s.ellipsoid([0, -0.02, 0.24], [0.27, 0.36, 0.3], { op: 'sub', k: 0.06 });
      s.capsule([0, 0.4, -0.1], [0, 0.1, -0.5], 0.2, 0.12, { color: ROBE, k: 0.15 }); // hood peak falling back
      // bone mask: long, with a ridged brow, hollow cheeks and a narrow chin
      s.ellipsoid([0, 0, 0.04], [0.27, 0.37, 0.22], { color: BONE, k: 0.04 });
      s.capsule([0.06, 0.14, 0.23], [0.2, 0.12, 0.16], 0.05, 0.03, { color: BONE, k: 0.04, mirror: true }); // brow
      s.capsule([0, 0.18, 0.24], [0, -0.06, 0.27], 0.035, 0.045, { color: BONE, k: 0.05 }); // nose ridge
      s.sphere([0.1, 0.06, 0.26], 0.07, { op: 'sub', k: 0.04, mirror: true }); // eye hollows
      s.sphere([0.16, -0.12, 0.22], 0.08, { op: 'sub', k: 0.08, mirror: true }); // hollow cheeks
      s.box([0, -0.2, 0.25], [0.09, 0.008, 0.05], 0.004, { op: 'sub', k: 0.01 }); // thin mouth slit
      s.capsule([0.1, -0.06, 0.25], [0.11, -0.28, 0.2], 0.012, 0.01, { op: 'paint', color: BONE_D, mirror: true }); // tear stains under the eyes
      // tall black hat, slightly forward
      s.capsule([0, 0.42, -0.08], [0, 1.0, -0.2], 0.24, 0.07, { color: HAT, k: 0.06 });
      s.torus([0, 0.44, -0.08], 0.26, 0.04, { color: 0x6a24b8, k: 0.02, rot: [-0.18, 0, 0] });
      // eclipse halo: a thin dark ring standing behind the head, giving him a saint-like silhouette from any angle
      s.torus([0, 0.18, -0.5], 0.5, 0.025, { color: 0x6a24b8, k: 0.01, rot: [Math.PI / 2, 0, 0] });
    },
  },
  // the sleeve is two parts so it can bend: the upper sleeve hangs from the shoulder, the forearm + cuff + hand
  // hang from an elbow pivot 0.72 below it (see Abbot in actors.js, where each is on its own spring chain)
  'abbot.arm': {
    res: 48,
    build(s) {
      const ROBE = 0x22142c, ROBE_D = 0x120a18;
      s.capsule([0, 0.04, 0], [0, -0.74, 0.03], 0.17, 0.27, { color: ROBE, k: 0.12 });
      s.ellipsoid([0, -0.02, 0], [0.24, 0.2, 0.22], { color: ROBE, k: 0.12 }); // shoulder cap
      for (let i = 0; i < 4; i++) { const a = -0.7 + i * 0.5; s.capsule([Math.sin(a) * 0.1, -0.1, Math.cos(a) * 0.14], [Math.sin(a) * 0.2, -0.72, Math.cos(a) * 0.24 + 0.02], 0.015, 0.045, { op: 'sub', k: 0.07 }); }
    },
  },
  'abbot.forearm': {
    res: 60,
    build(s) {
      const ROBE = 0x22142c, ROBE_D = 0x120a18, VIOLET = 0x6a24b8, BONE = 0xe9dfd0;
      // long bell sleeve: narrow at the elbow, billowing into a wide open mouth that drags below the hand
      s.capsule([0, 0, 0], [0, -0.7, 0.03], 0.25, 0.34, { color: ROBE, k: 0.12 });
      s.ellipsoid([0, -0.82, 0.02], [0.46, 0.22, 0.4], { color: ROBE, k: 0.16 });
      s.capsule([0, -0.5, -0.1], [0.04, -1.22, -0.2], 0.3, 0.05, { color: ROBE_D, k: 0.14 }); // trailing back panel of the sleeve, hangs to a point
      s.ellipsoid([0, -0.98, 0.04], [0.34, 0.16, 0.32], { op: 'sub', k: 0.07 }); // hollow cuff
      s.torus([0, -0.84, 0.03], 0.4, 0.035, { op: 'paint', color: VIOLET });
      s.torus([0, -0.66, 0.03], 0.33, 0.02, { op: 'paint', color: VIOLET });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.3; s.capsule([Math.sin(a) * 0.2, -0.25, Math.cos(a) * 0.2], [Math.sin(a) * 0.46, -0.9, Math.cos(a) * 0.4], 0.015, 0.05, { op: 'sub', k: 0.09 }); } // radial folds
      // long bony hand with fingers
      s.ellipsoid([0, -0.95, 0.03], [0.1, 0.13, 0.07], { color: BONE, k: 0.04 });
      for (let i = 0; i < 4; i++) {
        const x = -0.06 + i * 0.04;
        s.capsule([x, -1.03, 0.04], [x * 1.3, -1.28 + Math.abs(i - 1.5) * 0.03, 0.08], 0.022, 0.012, { color: BONE, k: 0.02 });
      }
      s.capsule([0.08, -0.95, 0.06], [0.14, -1.13, 0.12], 0.022, 0.014, { color: BONE, k: 0.02 }); // thumb
    },
  },

  // ================================================================ WRAITHS
  // Cloak and sleeves are painted in greys: the material colour tints them per wraith kind (hollow / swift / armored).
  'wraith.cloak': {
    res: 60,
    build(s) {
      const G = 0xd8d8d8, G_D = 0x8a8a8a, G_L = 0xffffff;
      // hooded shroud: narrow shoulders flowing down to a wide, torn hem that hangs in the air
      s.capsule([0, 1.85, -0.02], [0, 0.55, 0], 0.3, 0.62, { color: G, k: 0.15 });
      s.box([0, 0.0, 0], [1.5, 0.48, 1.5], 0, { op: 'sub', k: 0.04 });
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * PI * 2 + 0.2, r = 0.6 - (i % 2) * 0.05;
        s.cone([Math.sin(a) * r, 0.62, Math.cos(a) * r], 0.13, -0.45 - (i % 3) * 0.18, { color: G_D, k: 0.08 }); // tatters hang below the hem
      }
      // hood: a cowl rising behind the mask, open at the front
      s.ellipsoid([0, 2.08, -0.04], [0.36, 0.4, 0.36], { color: G, k: 0.12 });
      s.capsule([0, 2.35, -0.05], [0, 2.18, -0.42], 0.14, 0.05, { color: G, k: 0.12 }); // drooping hood point
      s.ellipsoid([0, 2.05, 0.24], [0.25, 0.32, 0.26], { op: 'sub', k: 0.05 });
      // deep folds and a darker inside line down the front
      for (let i = 0; i < 6; i++) {
        const a = -1.1 + (i / 5) * 2.2;
        s.capsule([Math.sin(a) * 0.3, 1.6, Math.cos(a) * 0.25], [Math.sin(a) * 0.62, 0.55, Math.cos(a) * 0.62], 0.02, 0.07, { op: 'sub', k: 0.08 });
      }
      s.capsule([0, 1.8, 0.29], [0, 0.55, 0.64], 0.03, 0.06, { op: 'paint', color: G_D });
      s.ellipsoid([0, 1.75, 0.1], [0.38, 0.1, 0.38], { op: 'paint', color: G_L }); // a pale band across the shoulders
    },
  },
  'wraith.mask': {
    res: 40,
    build(s) {
      const BONE = 0xdcd2e2, BONE_D = 0x9a8ea8, BLACK = 0x0a0610;
      // a long, cracked bone mask with deep eye slits and a carved grin
      s.ellipsoid([0, 0, 0], [0.24, 0.32, 0.16], { color: BONE });
      s.capsule([0, 0.18, 0.12], [0, -0.1, 0.15], 0.04, 0.03, { color: BONE, k: 0.05 }); // ridge
      for (const x of [-1, 1]) s.box([x * 0.1, 0.06, 0.14], [0.07, 0.02, 0.06], 0.01, { op: 'sub', k: 0.01, rot: [0, 0, -x * 0.28] });
      s.capsule([-0.1, -0.13, 0.12], [0.1, -0.13, 0.12], 0.022, 0.022, { op: 'paint', color: BLACK, rot: [0, 0, 0] }); // a wide dark grin
      s.capsule([-0.1, -0.13, 0.12], [-0.13, -0.08, 0.12], 0.018, 0.012, { op: 'paint', color: BLACK });
      s.capsule([0.1, -0.13, 0.12], [0.13, -0.08, 0.12], 0.018, 0.012, { op: 'paint', color: BLACK });
      s.capsule([0.06, 0.32, 0.1], [0.12, 0.05, 0.15], 0.008, 0.008, { op: 'paint', color: BONE_D }); // crack
      s.capsule([0.12, 0.05, 0.15], [0.07, -0.08, 0.15], 0.007, 0.007, { op: 'paint', color: BONE_D });
    },
  },
  'wraith.arm': {
    res: 48,
    build(s) {
      const G = 0xd8d8d8, G_D = 0x8a8a8a;
      // a thin sleeve that flares into a ragged cuff; the claw hand is a separate bone mesh
      s.capsule([0, 0, 0], [0, -1.35, 0.05], 0.07, 0.2, { color: G, k: 0.06 });
      s.ellipsoid([0, -0.05, 0], [0.11, 0.18, 0.1], { color: G, k: 0.2 }); // shoulder knot so the sleeve grows out of the cloak
      s.capsule([0, -0.5, -0.05], [0.0, -1.1, 0.03], 0.1, 0.08, { color: G_D, k: 0.14 }); // lumpy forearm under the cloth
      s.capsule([0, -0.8, -0.12], [0.02, -1.7, -0.2], 0.17, 0.02, { color: G_D, k: 0.1 }); // long trailing drape behind the hand
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; s.capsule([Math.sin(a) * 0.05, -0.3, 0.05 + Math.cos(a) * 0.05], [Math.sin(a) * 0.2, -1.3, 0.05 + Math.cos(a) * 0.18], 0.012, 0.035, { op: 'sub', k: 0.06 }); }
      s.ellipsoid([0, -1.42, 0.05], [0.16, 0.1, 0.16], { op: 'sub', k: 0.04 });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; s.cone([Math.sin(a) * 0.17, -1.3, 0.05 + Math.cos(a) * 0.17], 0.06, -0.3 - (i % 2) * 0.12, { color: G_D, k: 0.04 }); }
    },
  },
  'wraith.claw': {
    res: 40,
    build(s) {
      const BONE = 0xdcd2e2;
      // three long hooked talons on a narrow bony palm (pivot at the wrist)
      s.ellipsoid([0, -0.06, 0.02], [0.08, 0.09, 0.05], { color: BONE });
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.055;
        s.capsule([x, -0.1, 0.03], [x * 1.4, -0.32, 0.08], 0.024, 0.016, { color: BONE, k: 0.02 });
        s.cone([x * 1.4, -0.32, 0.08], 0.017, 0.16, { color: BONE, k: 0.01, rot: [PI - 0.5, 0, 0] });
      }
    },
  },

  // ================================================================ THE SHRINE WISP
  // Drawn with an unlit material whose colour shifts from cool to red as it winds up; vertex colours shade it.
  'wisp.body': {
    res: 44,
    build(s) {
      const HOT = 0xffffff, MID = 0xc8c8c8, LOW = 0x7a7a7a;
      // slender ember flame: a narrow bulb that stretches into a long licking tongue, with two smaller flickers
      s.ellipsoid([0, 0, 0], [0.3, 0.38, 0.28], { color: HOT });
      s.capsule([0, 0.15, -0.04], [0, 0.95, -0.3], 0.22, 0.02, { color: MID, k: 0.2 });
      s.capsule([0.12, 0.1, -0.04], [0.3, 0.6, -0.26], 0.1, 0.015, { color: MID, k: 0.14 });
      s.capsule([-0.12, 0.1, -0.04], [-0.26, 0.7, -0.24], 0.09, 0.015, { color: MID, k: 0.14 });
      s.ellipsoid([0, -0.25, 0], [0.3, 0.16, 0.28], { op: 'paint', color: LOW }); // darker underside reads as volume
      s.ellipsoid([0, 0.02, 0.22], [0.2, 0.26, 0.1], { op: 'paint', color: HOT });
    },
  },
  // ================================================================ THE PILGRIM (Ren, seen from behind in the opening)
  'pilgrim.body': {
    res: 60,
    build(s) {
      const CLOTH = 0x22223e, CLOTH_D = 0x14142a, HOOD = 0x10101e, RED = 0xb11e2a, ROPE = 0xb49a6a, STRAW = 0xc8a868, SKIN = 0xc99a7a;
      // travelling robe: narrow shoulders to a swinging hem, slit at the back for walking
      s.capsule([0, 1.48, 0], [0, 0.18, 0], 0.24, 0.44, { color: CLOTH, k: 0.12 });
      s.box([0, -0.4, 0], [1, 0.42, 1], 0, { op: 'sub', k: 0.03 });
      s.box([0, 0.15, -0.45], [0.04, 0.42, 0.15], 0.02, { op: 'sub', k: 0.03 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2;
        s.capsule([Math.sin(a) * 0.24, 1.25, Math.cos(a) * 0.22], [Math.sin(a) * 0.44, 0.05, Math.cos(a) * 0.43], 0.015, 0.05, { op: 'sub', k: 0.06 });
      }
      s.box([0, 0.08, 0], [1, 0.05, 1], 0, { op: 'paint', color: CLOTH_D });
      // shoulder cape
      s.ellipsoid([0, 1.45, -0.02], [0.4, 0.16, 0.3], { color: CLOTH_D, k: 0.1 });
      // arms in wide sleeves hanging at the sides, hands just showing (the glowing bracelets sit at the wrists)
      s.capsule([0.27, 1.45, 0], [0.36, 0.95, 0.04], 0.1, 0.13, { color: CLOTH, k: 0.06, mirror: true });
      s.ellipsoid([0.36, 0.8, 0.06], [0.05, 0.07, 0.045], { color: SKIN, k: 0.03, mirror: true });
      // rope belt with a knot at the back and a hanging gourd
      s.torus([0, 0.92, 0], 0.32, 0.03, { color: ROPE, k: 0.02 });
      s.sphere([0, 0.9, -0.32], 0.05, { color: ROPE, k: 0.02 });
      s.ellipsoid([0.3, 0.75, -0.14], [0.07, 0.1, 0.07], { color: STRAW, k: 0.02 });
      s.sphere([0.3, 0.87, -0.14], 0.045, { color: STRAW, k: 0.02 });
      // sandal feet peeking out
      s.ellipsoid([0.12, 0.04, 0.12], [0.06, 0.04, 0.12], { color: SKIN, k: 0.03, mirror: true });
      // hood and red scarf
      s.ellipsoid([0, 1.76, -0.02], [0.27, 0.32, 0.29], { color: HOOD, k: 0.06 });
      s.capsule([0, 1.95, -0.1], [0, 1.72, -0.38], 0.12, 0.04, { color: HOOD, k: 0.1 }); // hood tip falls behind
      s.torus([0, 1.55, 0], 0.24, 0.07, { color: RED, k: 0.04 });
      // a woven straw kasa hat slung across the back
      s.ellipsoid([0.05, 1.15, -0.4], [0.34, 0.34, 0.05], { color: STRAW, k: 0.03, rot: [0.15, 0, 0.3] });
      s.ellipsoid([0.05, 1.15, -0.45], [0.16, 0.16, 0.06], { color: STRAW, k: 0.08, rot: [0.15, 0, 0.3] }); // raised crown
      for (let i = 0; i < 3; i++) s.torus([0.05, 1.15, -0.44], 0.1 + i * 0.09, 0.008, { op: 'paint', color: 0x8a6c3e, rot: [PI / 2 + 0.15, 0, 0.3] });
      s.capsule([-0.24, 1.48, -0.18], [0.24, 0.84, -0.32], 0.015, 0.015, { color: ROPE, k: 0.01 }); // its strap
    },
  },
};
