// Cinematography for the story. The director never alters game state or combat timing: it only places the camera,
// poses the actors and fires visual cues.
//
// A SCENE is a list of SHOTS. A shot has a camera move (cam from -> to, or an orbit), a lens, a roll (dutch angle),
// handheld sway, an easing curve, per-actor tracks (position, facing, motion, attack wind-up, pose) and cues
// (one-shot effects at a point inside the shot: shake, flash, thunder, burst, bell...).
//
// Two kinds of scene:
//   * ACT scenes ("village", "gate", ...) play behind the narrator in an interlude. Shots are pinned to the narrated
//     lines (a shot window is a fraction of one line's reading time), so the cuts land on the words.
//   * TIMED scenes ("wake", "reveal", ...) belong to a story chapter and run on that chapter's clock (seconds).
// Camera y values are metres above the terrain under the camera; x / z are world coordinates (the road runs to -z).
import { ACTS } from '../data/content.js';

const R = Math.PI / 180;
export const TITLE_T = 2.4; // how long the act's title card is up before the first narrated line
// how long a narrated line holds the screen: the longer of the narrator's reading estimate and the minimum on-screen time
// (1.4 s + 0.05 s per character), so shot windows follow the real subtitles
const lineText = (l) => (typeof l === 'string' ? l : (l && l.text) || '');
const readT = (l) => { const s = lineText(l); return Math.max(0.55 + s.split(/\s+/).length * 0.4, 1.4 + s.length * 0.05); };

const T = (spec) => ({ w: ['T'], ...spec });
const L = (i, f0, f1, spec) => ({ w: [i, f0, f1], ...spec });
const A = (t0, t1, spec) => ({ abs: [t0, t1], ...spec });

// ------------------------------------------------------------------------------------------------ the scenes
// actor keys: ren | rival | beast | warden | abbot | wraith.   a: { p:[x,z] | [[x,z],[x,z]], y, face(deg|actor), m, tg:[attack,p0,p1],
// awake, ph(ase), pose, u, vis, ease }.  Anything left out carries over from the previous shot.
export const SCENES = {
  // ---------- PROLOGUE: Ren wakes in the village square under the eclipse (5 narrated lines)
  village: {
    ground: 0.35,
    shots: [
      // title: the village under a black sun, a slow crane down toward the square
      T({ cues: [{ k: 0.04, do: 'bassHit' }], cam: [[-3.4, 3.0, 4.5], [-1.9, 2.1, 1.8]], look: [[0, 9, -40], [0, 2.2, -6]], lens: [32, 38], roll: [-2.5, 0], sway: 0.02,
        a: { ren: { p: [0, -1.9], face: 180, pose: 'rise', u: 0, vis: true } } }),
      // L0 (narrator): the bell on the mountain and the deadline: a long lens climbs the road to the summit, then drops to Ren asleep
      L(0, 0, 0.55, { cam: [[1.8, 0.7, 1.5], [1.2, 1.0, 0.4]], look: [[0, 11, -120], [0, 21, -186]], lens: [24, 30], sway: 0.012,
        cues: [{ k: 0.7, do: 'bellGlint' }] }),
      L(0, 0.55, 1, { cam: [[-5.2, 3.0, 3], [-2.6, 1.7, -0.6]], look: [[0, 3, -24], [0, 0.35, -1.6]], lens: [36, 44], roll: [3, -2] }),
      // L1 (narrator): Ren wakes. His eyes open on the black sun, then the face, then the hollow village he wakes into
      L(1, 0, 0.36, { cam: [[0.1, 0.5, -0.5], [0.12, 0.52, -0.55]], look: [[0.3, 24, -22], [0, 62, -34]], lens: [52, 60], sway: 0.012, ease: 'lin',
        lid: [[0, 1.6], [0.14, 1.6], [0.3, 0.6], [0.4, 0], [0.62, 0], [0.7, 1.3], [0.82, 0]], cues: [{ k: 0.35, do: 'thunderFar' }],
        a: { ren: { pose: 'rise', u: 0 } } }),
      L(1, 0.36, 0.68, { cam: [[1.5, 0.75, -0.9], [1.2, 0.7, -1.2]], look: [[0, 0.4, -1.65], [0, 0.45, -1.7]], lens: [40, 48], roll: [-6, -3], sway: 0.01,
        a: { ren: { pose: 'none', u: 0 } }, cues: [{ k: 0.0, do: 'move', name: 'wake', speed: 0.95 }] }),
      // the hollowed: a husk stands in the lantern light across the square, facing nothing
      L(1, 0.68, 1, { cam: [[-3.6, 0.95, -2.8], [-2.8, 1.15, -3.3]], look: [[3.4, 1.15, 1.2], [3.2, 1.25, 1.6]], lens: [34, 38], roll: [3, 1], sway: 0.012,
        a: { ren: { pose: 'none', u: 0 }, wraith: { p: [3.4, 1.5], face: 250, vis: true, ph: 1, awake: 0.1 } } }),
      // L2 (narrator): Sorai climbed to ring that bell. Ren props himself up and looks where his master went
      L(2, 0, 0.45, { cam: [[-4.2, 1.2, -1.5], [-3.5, 1.3, -1.3]], look: [[0, 0.5, -1.55], [0, 0.7, -1.5]], lens: [38, 44], sway: 0.012,
        a: { wraith: { vis: false }, ren: { pose: 'none', u: 0 } } }),
      L(2, 0.45, 1, { cam: [[-0.7, 1.0, -0.2], [-0.4, 1.25, -0.9]], look: [[0, 10, -120], [0, 19, -186]], lens: [30, 26], sway: 0.01,
        cues: [{ k: 0.4, do: 'bellGlint' }] }),
      // L3 (narrator): Sorai's last words. Ren is on his feet; a slow push onto his face while he remembers
      L(3, 0, 1, { cam: [[0.55, 1.8, -5.3], [0.25, 1.75, -4.3]], look: [[0, 1.72, -1.9], [0, 1.7, -1.9]], lens: [44, 60], roll: [-3, 0], sway: 0.008,
        a: { ren: { p: [0, -1.9], m: 'idle', face: 180, pose: 'none', u: 0 } }, cues: [{ k: 0.5, do: 'sealGlow' }] }),
      // L4 (narrator): five signs. He walks toward the mountain, then the camera cuts to his face as he leaves
      L(4, 0, 0.55, { cam: [[-0.9, 1.65, 1.6], [-0.35, 1.75, 0.4]], look: [[0, 2.2, -40], [0, 10, -120]], lens: [42, 34], sway: 0.012,
        a: { ren: { p: [[0, -1.9], [0, -3.0]], m: 'walk', face: 180, pose: 'none', u: 0 } } }),
      L(4, 0.55, 1, { cam: [[0.5, 1.8, -6.2], [0.2, 1.75, -4.85]], look: [[0, 1.75, -3.0], [0, 1.72, -3.0]], lens: [44, 62], roll: [-3, 0], sway: 0.008,
        a: { ren: { p: [0, -3.0], m: 'idle', face: 180, pose: 'none', u: 0 } }, cues: [{ k: 0.3, do: 'sealGlow' }] }),
    ],
  },

  // ---------- CHAPTER I: Kagero at the gate
  gate: {
    shots: [
      T({ cues: [{ k: 0.04, do: 'bassHit' }], cam: [[-3.5, 1.6, -37], [-2.5, 1.5, -40.5]], look: [[0, 1.5, -44], [0, 1.4, -46]], lens: [38, 42], rain: 1, sway: 0.03,
        a: { ren: { p: [[0, -42], [0, -45.6]], m: 'walk', face: 180, vis: true } } }),
      // L0 (narrator): rain on the gate; Ren walks up to it, then looks up at where the guardian waits
      L(0, 0, 0.6, { cam: [[-2.7, 0.9, -45], [-2.5, 0.9, -49.2]], look: [[0, 1.2, -46.5], [0, 1.25, -50]], lens: [40, 46], roll: [-2, 0], sway: 0.02,
        a: { ren: { p: [[0, -45.6], [0, -49.4]], m: 'walk', face: 180 } } }),
      L(0, 0.6, 1, { cam: [[0.5, 1.2, -47.2], [0.4, 1.35, -47.6]], look: [[0, 6.5, -58], [0, 8.2, -60]], lens: [38, 34], sway: 0.015,
        a: { ren: { p: [0, -50], m: 'idle', face: 180 } } }),
      // L1 (narrator): a shadow drops from the ridge and lands without a sound
      L(1, 0, 0.45, { cam: [[3.0, 0.6, -50.5], [2.3, 0.7, -52.0]], look: [[0, 8, -62], [0, 6.2, -59]], lens: [32, 30], roll: [5, 3], sway: 0.012,
        cues: [{ k: 0.7, do: 'lightning' }] }),
      L(1, 0.45, 0.93, { cam: [[2.6, 5.5, -54.5], [2.7, 5.0, -54.3]], look: [[0, 13.5, -62.5], [0, 12.5, -62.5]], lens: [34, 36], roll: [-4, -2], sway: 0.012,
        a: { rival: { p: [0, -62.5], y: 10, face: 0, vis: true, tg: ['dash', 0.55, 0.55] } } }),
      L(1, 0.93, 1, { cam: [[2.7, 5.0, -54.3], [2.8, 1.6, -54.0]], look: [[0, 12.5, -62.5], [0, 2.0, -57.5]], lens: [36, 44], roll: [-2, 0], ease: 'in',
        a: { rival: { p: [[0, -62.5], [0, -57.5]], y: [10, 0], face: 0, tg: ['dash', 0.55, 0.55], ease: 'in' } },
        cues: [{ k: 0.0, do: 'move', a: 'kagero', name: 'drop' }, { k: 0.97, do: 'landing', at: 'rival' }] }),
      // L2 (KAGERO: "Turn back"): Kagero close-up, then the reverse on Ren, who braces
      L(2, 0, 0.55, { cam: [[1.0, 2.5, -54.4], [0.7, 2.6, -55.0]], look: [[0, 2.65, -57.5], [0, 2.68, -57.5]], lens: [32, 27], roll: [-2, 0], sway: 0.008,
        a: { rival: { p: [0, -57.5], y: 0, face: 0, tg: ['dash', 0.1, 0] }, ren: { p: [0, -50], face: 180, m: 'idle', vis: true } } }),
      L(2, 0.55, 1, { cam: [[-0.8, 1.6, -53.7], [-0.55, 1.62, -53.0]], look: [[0, 1.58, -50], [0, 1.6, -50]], lens: [30, 26], roll: [2, 0], sway: 0.008,
        cues: [{ k: 0.25, do: 'move', name: 'brace' }] }),
      // L3 (KAGERO: "I keep my orders"): over Ren's shoulder at Kagero, then in on the hand that draws
      L(3, 0, 0.5, { cam: [[0.75, 1.95, -48.6], [0.5, 1.9, -49.1]], look: [[-0.2, 2.4, -57.5], [-0.2, 2.5, -57.5]], lens: [34, 30], roll: [-2, -1], sway: 0.01,
        cues: [{ k: 0.3, do: 'lightning' }] }),
      L(3, 0.5, 1, { cam: [[1.4, 1.1, -54.6], [1.05, 1.8, -55.4]], look: [[0.3, 1.9, -57.3], [0.2, 2.2, -57.4]], lens: [38, 42], roll: [-3, 0],
        a: { rival: { tg: ['dash', 0, 0.65] } }, cues: [{ k: 0.2, do: 'move', name: 'draw' }, { k: 0.78, do: 'bladeGlint', at: 'rival' }] }),
      // L4 (REN: "Do not make me cut it"): Ren's close-up as he answers, then the wide profile of two men with swords drawn
      L(4, 0, 0.5, { cam: [[-0.7, 1.55, -53.5], [-0.35, 1.6, -52.6]], look: [[0, 1.58, -50], [0, 1.6, -50]], lens: [30, 26], roll: [-2, 0], sway: 0.008,
        a: { rival: { tg: ['dash', 0.65, 0.65] } }, cues: [{ k: 0.5, do: 'move', name: 'draw' }] }),
      L(4, 0.5, 1, { cam: [[-6.9, 2.4, -53.0], [-6.1, 2.3, -53.5]], look: [[0, 1.6, -53.8], [0, 1.6, -53.8]], lens: [28, 30], roll: [-3, -1], sway: 0.01,
        cues: [{ k: 0.35, do: 'lightning' }, { k: 0.35, do: 'thunderFar' }] }),
    ],
  },

  // ---------- CHAPTER II: the Fourfold Beast breaks out
  beast: {
    shots: [
      T({ cues: [{ k: 0.04, do: 'bassHit' }], cam: [[3.5, 1.4, -64], [2.6, 1.5, -66.6]], look: [[0, 1.4, -68], [0, 1.4, -70]], lens: [38, 42], sway: 0.02,
        a: { ren: { p: [[0, -67.5], [0, -70.4]], m: 'walk', face: 180, vis: true } } }),
      // L0 (narrator): Kagero's charm is warm, the seal begins to burn: Ren walking, then in profile with a hand on his chest
      L(0, 0, 0.5, { cam: [[-1.4, 1.9, -68.6], [-1.0, 1.75, -69.7]], look: [[0, 1.4, -72], [0, 1.25, -73]], lens: [44, 50], sway: 0.014,
        a: { ren: { p: [[0, -70.4], [0, -73]], m: 'walk', face: 180, pose: 'bow', u: [0, 1] } } }),
      L(0, 0.5, 1, { cam: [[-2.4, 1.4, -73.4], [-1.8, 1.45, -73.2]], look: [[0, 1.3, -73], [0, 1.3, -73]], lens: [44, 54], roll: [2, 0], sway: 0.01, rumble: 0.25,
        a: { ren: { p: [0, -73], m: 'idle', face: 180, pose: 'brace', u: [0, 1] } }, cues: [{ k: 0.3, do: 'sealGlow' }] }),
      // L1 (REN: "The seal. It is breaking."): the ground shakes; Ren's face, lit by the burning seal
      L(1, 0, 1, { cam: [[0.5, 1.6, -75.6], [0.3, 1.6, -74.6]], look: [[0, 1.45, -73], [0, 1.42, -73]], lens: [30, 26], roll: [3, -2], rumble: 0.45, sway: 0.008,
        a: { ren: { p: [0, -73], face: 180, pose: 'brace', u: 1 } }, cues: [{ k: 0.2, do: 'sealGlow' }, { k: 0.7, do: 'sealGlow' }] }),
      // L2 (narrator): it was never a seal, it was a door. A low shot on cracking ground, then the beast rises behind Ren
      L(2, 0, 0.45, { cam: [[2.2, 0.18, -70], [1.8, 0.22, -71.6]], look: [[0, 0.3, -84], [0, 1.4, -84]], lens: [30, 34], roll: [-3, 3], rumble: 0.35, sway: 0.01,
        a: { ren: { p: [0, -73], face: 180, pose: 'none', u: 0 } }, cues: [{ k: 0.35, do: 'dust', at: 'ren' }, { k: 0.7, do: 'dust', at: 'ren' }] }),
      L(2, 0.45, 1, { cam: [[2.8, 1.0, -77.2], [2.2, 1.3, -78.4]], look: [[0, 0.5, -84], [0, 2.6, -84]], lens: [38, 46], rumble: 0.6, roll: [-3, 2],
        a: { beast: { p: [0, -84], y: [-5.5, 0], face: 0, vis: true, ease: 'out' } },
        cues: [{ k: 0.3, do: 'dust', at: 'beast' }, { k: 0.6, do: 'ring', at: 'beast', color: 0xff6a2a, size: 14 }, { k: 0.75, do: 'flash', color: 0xff7a2a, v: 0.25 }] }),
      // L3 (BEAST: "Four souls, one hunger"): the beast roars as four tails ignite, then Ren's reaction
      L(3, 0, 0.4, { cam: [[-0.55, 1.5, -72.2], [-0.4, 1.4, -72.6]], look: [[0, 3.0, -84], [0, 4.3, -84]], lens: [34, 36], roll: [3, 4], rumble: 0.3, sway: 0.01,
        a: { beast: { tg: ['roar', 0, 0.9] } },
        cues: [{ k: 0.5, do: 'shake', v: 0.9 }, { k: 0.5, do: 'flash', color: 0xffa050, v: 0.25 }, { k: 0.12, do: 'tailFire', n: 1 }, { k: 0.3, do: 'tailFire', n: 2 }] }),
      L(3, 0.4, 0.78, { cam: [[-5.5, 0.7, -63], [-4.5, 0.95, -63.6]], look: [[0, 4.5, -80], [0, 5.2, -80]], lens: [34, 36], roll: [-6, -4], sway: 0.01, rumble: 0.2,
        a: { beast: { tg: ['roar', 0.9, 1], ph: [1, 3] } }, cues: [{ k: 0.2, do: 'tailFire', n: 3 }, { k: 0.5, do: 'ring', at: 'beast', color: 0xff6a2a, size: 18 }] }),
      L(3, 0.78, 1, { cam: [[0.55, 1.62, -75.4], [0.4, 1.6, -74.8]], look: [[0, 1.5, -73], [0, 1.5, -73]], lens: [30, 28], roll: [1, 0], sway: 0.008, rumble: 0.2,
        a: { ren: { p: [0, -73], face: 180, pose: 'bow', u: [0, 0.4] } } }),
    ],
  },

  // ---------- CHAPTER III: the lantern stair, the shrine above, the Warden
  stair: {
    shots: [
      T({ cues: [{ k: 0.04, do: 'bassHit' }], cam: [[2.5, 1.4, -108.5], [1.8, 1.5, -111]], look: [[0, 1.3, -112.5], [0, 1.3, -114]], lens: [38, 42], sway: 0.02,
        a: { ren: { p: [[0, -111.2], [0, -113.8]], m: 'walk', face: 180, vis: true } } }),
      // L0 (narrator): the lantern stair. A low wide shot climbs the hundred flames, then rests on Ren's face
      L(0, 0, 0.5, { cam: [[-1.8, 0.8, -111.4], [-1.0, 1.4, -113.4]], look: [[0, 6, -140], [0, 12, -165]], lens: [26, 30], sway: 0.012,
        a: { ren: { p: [0, -114], m: 'idle', face: 180, pose: 'none', u: 0 } } }),
      L(0, 0.5, 1, { cam: [[1.1, 1.7, -116.4], [0.7, 1.75, -115.9]], look: [[0, 1.55, -114], [0, 1.6, -114]], lens: [32, 28], sway: 0.01,
        a: { ren: { p: [0, -114], m: 'idle', face: 0, pose: 'bow', u: [0, 0.7] } } }),
      // L1 (narrator): hollowed villagers drift between the lanterns. Ren knows their faces
      L(1, 0, 0.55, { cam: [[2.4, 1.9, -111], [1.6, 2.0, -113.5]], look: [[-2.0, 2.0, -122], [0.5, 1.8, -122]], lens: [40, 44], roll: [-2, 2], sway: 0.012,
        a: { ren: { p: [[0, -114], [0, -118]], m: 'walk', face: 180, pose: 'bow', u: [0.7, 0] },
          wraith: { p: [[-5.5, -124], [1.2, -121.5]], y: [0.4, 0.2], face: [-20, 40], vis: true, ph: 1 } },
        cues: [{ k: 0.6, do: 'sparks', at: 'wraith', color: 0x8cf0ff }] }),
      L(1, 0.55, 1, { cam: [[-3.4, 2.2, -115.5], [-2.6, 2.4, -116.5]], look: [[0.5, 2.2, -123], [1.5, 2.2, -125]], lens: [36, 36], sway: 0.014,
        a: { ren: { p: [[0, -118], [0, -121]], m: 'walk', face: 180, pose: 'bow', u: 0 }, wraith: { p: [[1.2, -121.5], [2.6, -127]], y: 0.7, face: 40, vis: true } } }),
      // L2 (narrator): above, the bell. A crane up the mountain to it
      L(2, 0, 1, { cam: [[1.3, 1.1, -117.2], [0.9, 2.5, -120.4]], look: [[0, 8, -150], [0, 20, -184]], lens: [32, 26], sway: 0.01,
        a: { ren: { p: [[0, -120.2], [0, -122.8]], m: 'walk', face: 180 }, wraith: { vis: false } }, cues: [{ k: 0.5, do: 'bellGlint' }] }),
      // L3 (WARDEN: "Sorai swore the eclipse would end all grief"): the Warden in a slow push, then a low hero angle, then Ren listening
      L(3, 0, 0.42, { cam: [[3.0, 1.4, -125], [2.4, 2.2, -126.5]], look: [[0, 3.6, -131], [0, 3.8, -131]], lens: [42, 40], roll: [-3, 0], sway: 0.012,
        a: { warden: { p: [0, -131], face: 0, vis: true }, ren: { p: [0, -122.8], face: 180, m: 'idle', pose: 'bow', u: 0.3 } } }),
      L(3, 0.42, 0.76, { cam: [[-2.5, 0.55, -124.5], [-1.95, 0.9, -125]], look: [[0, 4.2, -131], [0, 4.6, -131]], lens: [34, 32], roll: [7, 6], sway: 0.01,
        a: { warden: { tg: ['sweep', 0, 0.6] } }, cues: [{ k: 0.7, do: 'sparks', at: 'warden', color: 0x40ff9a }, { k: 0.7, do: 'shake', v: 0.5 }] }),
      L(3, 0.76, 1, { cam: [[0.75, 1.72, -126.2], [0.55, 1.7, -125.6]], look: [[0, 1.62, -122.8], [0, 1.64, -122.8]], lens: [30, 27], roll: [-2, 0], sway: 0.008,
        a: { warden: { tg: null } } }),
    ],
  },

  // ---------- FINAL CHAPTER: Kagero holds the stair, the summit, Sorai
  summit: {
    shots: [
      T({ cues: [{ k: 0.04, do: 'bassHit' }], cam: [[4, 2.5, -145], [3, 2.2, -148]], look: [[0, 3, -157], [0, 3, -158]], lens: [40, 42], sway: 0.02,
        a: { ren: { p: [[0, -151.5], [0, -154.5]], m: 'walk', face: 180, vis: true } } }),
      // L0 (narrator): spirits pour down the stair, Kagero steps out of the dark and takes them on
      L(0, 0, 0.5, { cam: [[-4.4, 1.3, -148.5], [-3.5, 1.45, -151.2]], look: [[0, 1.8, -154.5], [-1, 1.9, -155.5]], lens: [36, 40], roll: [4, -3], sway: 0.02,
        a: { ren: { p: [[0, -154.5], [0, -156.5]], m: 'run', face: 180 }, wraith: { p: [[0.5, -143], [0, -154.5]], y: 0.8, face: 180, vis: true, ph: 1 },
          rival: { p: [[-6.5, -160], [-1.6, -156]], face: [180, 0], vis: true, tg: ['dash', 0.1, 1], ease: 'out' } },
        cues: [{ k: 0.78, do: 'kick', at: 'rival', v: 1 }, { k: 0.8, do: 'sparks', at: 'wraith', color: 0x7ad8ff }, { k: 0.8, do: 'shake', v: 0.6 }] }),
      L(0, 0.5, 1, { cam: [[5.0, 3.2, -150], [4.0, 3.0, -152.4]], look: [[-1, 2, -156], [-1.6, 2.2, -156]], lens: [34, 36], sway: 0.012,
        a: { ren: { p: [[0, -156.5], [0, -160]], m: 'run', face: 180 }, wraith: { vis: false }, rival: { p: [-1.6, -156], face: 0, tg: ['dash', 0.2, 0] } } }),
      // L1 (KAGERO: "Go, brother. Ring it."): Kagero close-up, held; Ren looks back at him before he goes
      L(1, 0, 0.62, { cam: [[-0.3, 3.05, -159.5], [-0.45, 3.0, -158.6]], look: [[-1.7, 3.1, -156], [-1.7, 3.1, -156]], lens: [58, 66], roll: [3, 0], sway: 0.008,
        a: { rival: { p: [-1.6, -156], face: 'ren' }, ren: { p: [0, -160], m: 'idle', face: 'rival' } } }),
      L(1, 0.62, 1, { cam: [[-1.5, 3.2, -156.6], [-1.2, 3.2, -157.2]], look: [[0, 3.0, -160], [0, 3.0, -160]], lens: [52, 48], roll: [-2, 0], sway: 0.008 }),
      // L2 (narrator): the summit, a black sun, the bell beneath it
      L(2, 0, 0.5, { cam: [[3.4, 4.6, -162], [2.6, 4.2, -167]], look: [[0, 7.0, -188], [0, 6.0, -188]], lens: [32, 36], sway: 0.012,
        a: { ren: { p: [[0, -162], [0, -170]], m: 'walk', face: 180 }, rival: { vis: false }, abbot: { p: [0, -188], face: 180, vis: true, awake: 0.45 } } }),
      L(2, 0.5, 1, { cam: [[-3.4, 1.75, -176.2], [-2.6, 2.05, -177.7]], look: [[0, 3.6, -188], [0, 3.9, -188]], lens: [46, 44], roll: [-3, 1], sway: 0.012,
        a: { ren: { p: [[0, -170], [0, -176]], m: 'walk', face: 180 }, abbot: { awake: [0.45, 0.9] } } }),
      // L3 (SORAI: "Welcome home, Ren"): Sorai in a slow push-in, the reverse on Ren listening, then the wide as the fight begins
      L(3, 0, 0.42, { cam: [[0.9, 3.0, -182.6], [0.55, 3.35, -183.4]], look: [[0, 3.5, -188], [0, 3.8, -188]], lens: [34, 26], sway: 0.008,
        a: { ren: { p: [0, -176], m: 'idle', face: 180 }, abbot: { awake: 1, face: [180, 170] } } }),
      L(3, 0.42, 0.76, { cam: [[-0.7, 1.7, -178.6], [-0.5, 1.7, -178.0]], look: [[0, 1.64, -176], [0, 1.66, -176]], lens: [30, 27], roll: [2, 0], sway: 0.008 }),
      L(3, 0.76, 1, { cam: [[6.4, 3.7, -178], [4.6, 3.4, -181]], look: [[0, 3.5, -188], [0, 3.7, -188]], lens: [38, 40], roll: [-5, -3], sway: 0.012,
        a: { abbot: { face: [170, 175] } }, cues: [{ k: 0.6, do: 'shake', v: 0.3 }] }),
    ],
  },

  // ---------- EPILOGUE: the bell, the sunrise
  dawn: {
    ground: 0,
    shots: [
      T({ cues: [{ k: 0.04, do: 'bassHit' }], cam: [[1.5, 1.8, -171.5], [5.0, 1.8, -172.5]], look: [[3.5, 1.4, -177], [7.8, 1.4, -176.8]], lens: [38, 42], sway: 0.02,
        a: { ren: { p: [[0, -177], [7.8, -176.8]], m: 'run', face: [180, 152], vis: true }, abbot: { vis: false } } }),
      // L0 (narrator): one strike of the bell
      L(0, 0, 1, { cam: [[5.0, 0.8, -174.4], [5.7, 1.0, -175.1]], look: [[9.3, 4.4, -180], [9.3, 4.2, -180]], lens: [34, 30], sway: 0.01,
        a: { ren: { p: [7.8, -176.8], m: 'idle', face: 152 } }, cues: [{ k: 0.42, do: 'bell' }, { k: 0.42, do: 'shake', v: 0.6 }] }),
      // L1 (narrator): the black sun cracks, light comes home. The sky, then Ren in the first sun
      L(1, 0, 0.5, { a: { abbot: { vis: false } }, cam: [[3.2, 1.2, -172], [2.4, 1.5, -172.4]], look: [[0, 22, -250], [0, 30, -250]], lens: [30, 26], sway: 0.012,
        cues: [{ k: 0.3, do: 'flash', color: 0xffd9a0, v: 0.5 }] }),
      L(1, 0.5, 1, { cues: [{ k: 0.15, do: 'move', name: 'victory' }], cam: [[2.4, 1.7, -171.5], [3.6, 2.4, -172.2]], look: [[8.0, 2.6, -178], [8.2, 3.0, -178.4]], lens: [36, 40], roll: [3, 0], sway: 0.01 }),
      // L2 (narrator): below, Mrs. Aoi looks up and Tomo says Ren. The light spreads off the summit; a match cut on the sunrise
      // takes us down into the square at Hinomori, where Tomo's kite rises
      L(2, 0, 0.3, { cam: [[3.0, 2.0, -171], [3.6, 9, -165]], look: [[0, 6, -40], [0, 4, -10]], lens: [30, 22], sway: 0.008 }),
      // Hinomori at first light: Mrs. Aoi's eyes clear and she looks up at the sky
      L(2, 0.3, 0.65, { cam: [[-0.1, 1.45, -0.9], [-0.35, 1.52, -1.5]], look: [[-1.3, 1.6, -3.2], [-1.3, 1.7, -3.2]], lens: [30, 28], roll: [-2, 0], sway: 0.008,
        a: { ren: { vis: false } }, cues: [{ k: 0.0, do: 'kite' }, { k: 0.0, do: 'reunion' }, { k: 0.0, do: 'flash', color: 0xffe0b0, v: 0.35 }] }),
      // Tomo turns from the sun, the kite lifting over his head, and says one word
      L(2, 0.65, 1, { cam: [[1.7, 1.0, -1.2], [1.35, 0.95, -1.8]], look: [[0.8, 1.0, -3.6], [0.8, 1.9, -3.9]], lens: [32, 26], roll: [2, 0], sway: 0.008 }),
    ],
  },

  // ---------- TIMED SCENES (story chapters, on the chapter clock)
  // "wake": the vow in the square. Ren looks at the mountain, the bell tolls once in the distance, he sets out.
  wake: {
    ground: 0.35,
    shots: [
      A(0, 2.6, { cam: [[-1.2, 0.95, 2.5], [-0.8, 1.3, 1.8]], look: [[0, 15, -190], [0, 19, -190]], lens: [32, 36], sway: 0.012,
        a: { ren: { p: [0, -0.2], face: 180, m: 'idle', vis: true, pose: 'rise', u: 1 } } }),
      A(2.6, 5.2, { cam: [[-1.9, 1.55, -0.2], [-1.55, 1.6, -0.35]], look: [[0, 1.65, -0.2], [0, 1.7, -0.3]], lens: [52, 60], roll: [-3, 0], sway: 0.008,
        cues: [{ k: 0.22, do: 'wakeBell' }] }),
      A(5.2, 7.1, { cam: [[0.45, 1.6, -3.6], [0.2, 1.64, -2.6]], look: [[0, 1.68, -0.2], [0, 1.7, -0.2]], lens: [46, 58], roll: [4, 0], sway: 0.008 }),
      A(7.1, 9.2, { cam: [[0, 1.9, 1.9], [0, 1.65, -0.2]], look: [[0, 2.0, -12], [0, 1.9, -10]], lens: [40, 0], sway: 0.006,
        a: { ren: { p: [0, -0.2], face: 180, m: 'idle' } }, hideRen: 8.6, hands: 8.4 }),
    ],
  },
  // "reveal": the shrine above, the Warden blocking the stair
  reveal: {
    ground: 0,
    shots: [
      A(0, 2.4, { cam: [[0, 1.6, -108], [0, 1.7, -108]], look: [[0, 3.5, -130], [0, 42, -200]], lens: [36, 28], sway: 0.012,
        a: { ren: { p: [0, -115], face: 180, m: 'idle', vis: true }, warden: { p: [0, -131], face: 0, vis: true } }, cues: [{ k: 0.5, do: 'bellGlint' }] }),
      A(2.4, 4.2, { cam: [[3.2, 1.7, -124.5], [2.4, 2.4, -126.2]], look: [[0, 3.6, -131], [0, 3.8, -131]], lens: [44, 40], roll: [-3, 0], sway: 0.01,
        a: { warden: { tg: ['sweep', 0, 0.25] } }, cues: [{ k: 0.2, do: 'sparks', at: 'warden', color: 0x40ff9a }] }),
      A(4.2, 5.4, { cam: [[0.8, 1.5, -118.5], [0.3, 1.65, -120.4]], look: [[0, 3.8, -131], [0, 3.4, -131]], lens: [40, 44], roll: [3, 0], sway: 0.01 }),
    ],
  },
  // "meditate": the leap onto the summit and Sorai waking (landing at 3.65 on the chapter clock)
  meditate: {
    ground: 0,
    shots: [
      A(0, 1.9, { cam: [[0, 24, -166], [0, 21.5, -170]], look: [[0, 24, -188], [0, 22, -188]], lens: [30, 38], roll: [0, -4], ease: 'lin',
        a: { abbot: { p: [0, -188], face: 0, vis: true, awake: 0 } } }),
      A(1.9, 3.65, { cam: [[0, 21.5, -170], [0, 19.65, -176]], look: [[0, 22, -188], [0, 21.2, -188]], lens: [38, 56], roll: [-4, 0], ease: 'in' }),
      A(3.65, 5.3, { cam: [[0, 19.65, -176], [0, 19.4, -176.5]], look: [[0, 21, -188], [0, 21, -188]], lens: [56, 46], sway: 0.01 }),
      A(5.3, 6.9, { cam: [[-1.8, 20.4, -183.4], [-1.2, 20.7, -184.3]], look: [[0, 21.1, -188], [0, 21.3, -188]], lens: [46, 54], roll: [-5, -3], sway: 0.008 }),
      A(6.9, 8.5, { cam: [[0, 19.65, -176], [0, 19.65, -176]], look: [[0, 21.2, -188], [0, 21.2, -188]], lens: [46, 0], sway: 0.004, hands: 7.4 }),
    ],
  },
  // "finisher": the cross-seal fatality. t = seconds since the seal was crossed; the shatter lands at 1.65 s
  finisher: {
    ground: 0,
    shots: [
      // anticipation: first person, hands crossed, the lens tightens, the world holds its breath
      A(0, 0.5, { fp: true, lens: [62, 54], roll: [0, 2], sway: 0.004 }),
      // LOW WIDE (no close-up on the seated Abbot): the camera lies in the dust behind Ren. His crossed-arms silhouette fills the
      // lower frame, the Abbot sits dead centre on the dais, the bell pavilion hangs to the right and the black sun burns above them all
      A(0.5, 1.1, { cam: [[-2.4, 0.45, -172.6], [-2.0, 0.5, -173.2]], look: [[1.6, 4.6, -187], [1.8, 4.9, -187]], lens: [40, 36], roll: [4, 2.5], sway: 0.006,
        a: { ren: { p: [0, -176], face: 180, m: 'idle', vis: true } }, cues: [{ k: 0.0, do: 'move', name: 'domain' }, { k: 0.1, do: 'flash', color: 0xffffff, v: 0.15 }] }),
      // the same lens, a slow push as the seal blooms: bell, Abbot and eclipse locked in one frame
      A(1.1, 1.65, { cam: [[-2.0, 0.5, -173.2], [-1.4, 0.55, -175]], look: [[1.8, 4.9, -187], [2.4, 5.4, -187]], lens: [36, 32], roll: [2.5, 1], sway: 0.004 }),
      // impact: freeze-frame inside the shatter; the camera whips around the body
      A(1.65, 2.15, { orbit: { c: [0, -188], r: [5.5, 9], a: [-20, 150], y: [3, 5.5], ly: 3.3 }, lens: [30, 48], roll: [10, 0], ease: 'out', whip: 1 }),
      // reaction: a slow rising pull-back as the light breaks over the summit
      A(2.15, 3.2, { cam: [[-3, 5.6, -168], [-2, 8.5, -163]], look: [[0, 3.2, -188], [0, 3.6, -188]], lens: [34, 30], roll: [0, -2], sway: 0.006 }),
    ],
  },
  // "epilogue": told from outside Ren for the first time (6.2 to 8.2 s depending on the ending)
  epilogue: {
    ground: 0,
    shots: [
      A(0, 2.4, { cam: [[-2.6, 1.7, -173.2], [-1.9, 1.85, -174.4]], look: [[0, 3.4, -188], [0, 3.4, -188]], lens: [38, 42], roll: [3, 0], sway: 0.01,
        a: { ren: { p: [0, -177], face: 180, m: 'idle', vis: true, pose: 'rise', u: 1 }, abbot: { p: [0, -188], face: 0, vis: true } } }),
      A(2.4, 4.4, { orbit: { c: [0, -177], r: [3.0, 3.8], a: [200, 160], y: [1.5, 1.9], ly: 1.65 }, lens: [48, 54], roll: [-3, 0], sway: 0.008 }),
      // Ren and Kagero at sunrise: victory pose, the rival beside him, sun breaking behind the shrine
      A(4.4, 6.6, { cam: [[1.6, 1.15, -173.4], [0.5, 1.5, -174.2]], look: [[-1.1, 1.6, -177.2], [-1.1, 1.75, -177.2]], lens: [34, 30], roll: [-2, 0], sway: 0.008,
        a: { ren: { p: [0, -177.4], face: 270, m: 'idle', vis: true }, rival: { p: [-2.3, -177.2], face: 'ren', m: 'idle', vis: true } },
        cues: [{ k: 0.02, do: 'move', name: 'victory' }, { k: 0.1, do: 'flash', color: 0xffd9a0, v: 0.25 }] }),
      A(6.6, 9.0, { cam: [[1.6, 1.4, -172.6], [2.8, 3.2, -171.4]], look: [[0, 2.4, -184], [0, 7, -230]], lens: [34, 26], sway: 0.008,
        a: { ren: { p: [[0, -177.5], [0, -183]], m: 'walk', face: 180 }, rival: { p: [[-2.3, -177.2], [-2.2, -183.4]], m: 'walk', face: 180 } } }),
    ],
  },
  // ---------- AFTERMATH BEATS (status 'down', t = seconds since the guardian fell). The guardian itself is driven by the fight
  // (kneeling, then sealed into a charm at downLen - 3 s), so only the camera, Ren and cues are staged. Each beat follows the
  // spoken lines in content.js (defeatLines): the speaker is on screen as they talk, and the consequence is in the frame.
  down_rival: {
    ground: 0,
    shots: [
      // 0.6 s: "Sorai feeds the guardians to the eclipse": from Ren's eyes, a slow dolly in to Kagero kneeling in the rain
      A(0, 3.3, { cam: [[0, 1.65, -50.2], [0.85, 1.42, -54.8]], look: [[0, 1.5, -57.5], [0, 1.2, -57.5]], lens: [50, 30], sway: 0.006, ease: 'io' }),
      // 3.4 s: "Take my charm": the profile two-shot. The charm leaves his hand and crosses to Ren
      A(3.3, 5.7, { cam: [[-5.2, 1.35, -53.8], [-4.5, 1.4, -53.8]], look: [[0, 1.2, -53.8], [0, 1.25, -53.8]], lens: [30, 32], roll: [-2, 0], sway: 0.008,
        a: { ren: { p: [0, -50], face: 180, m: 'idle', vis: true, pose: 'bow', u: [0, 0.3] } }, cues: [{ k: 0.12, do: 'charm' }] }),
      // 5.7 s: he is taken into the seal; over Ren's shoulder
      A(5.7, 7.3, { cam: [[0.9, 1.5, -48.6], [0.6, 1.55, -49.3]], look: [[0, 1.3, -57.5], [0, 1.4, -57.5]], lens: [40, 46], roll: [2, 0], sway: 0.008,
        a: { ren: { pose: 'bow', u: [0.3, 0.5] } } }),
      // 6.6 s: "Rest. I will end it for both of us": Ren's face, held
      A(7.3, 30, { cam: [[-0.65, 1.6, -55.0], [-0.4, 1.62, -54.2]], look: [[0, 1.55, -50], [0, 1.58, -50]], lens: [30, 27], roll: [-2, 0], sway: 0.006,
        a: { ren: { pose: 'bow', u: 0.5 } } }),
    ],
  },
  down_beast: {
    ground: 0,
    shots: [
      // 0.8 s: "Warm... the cold is gone": a low shot up at the beast as four souls lift out of it
      A(0, 2.8, { cam: [[0, 1.65, -72.2], [-3.2, 0.9, -76.5]], look: [[0, 3.2, -84], [0, 4.2, -84]], lens: [58, 34], rumble: 0.15, sway: 0.008,
        cues: [{ k: 0.1, do: 'souls' }] }),
      // 3.4 s: Ren asks why Sorai sealed them in him: his face, with the souls going up past him
      A(2.8, 5.3, { cam: [[0.5, 1.7, -74.4], [0.35, 1.68, -73.9]], look: [[0, 1.62, -72], [0, 1.64, -72]], lens: [30, 27], roll: [2, 0], sway: 0.006,
        a: { ren: { p: [0, -72], face: 180, m: 'idle', vis: true, pose: 'bow', u: [0.3, 0] } } }),
      // 5.8 s: "To ripen them": the souls climb to the eclipse; the camera follows them up
      A(5.3, 30, { cam: [[2.4, 0.8, -76], [3.4, 2.2, -73.5]], look: [[0, 5, -84], [0, 24, -84]], lens: [32, 24], sway: 0.008 }),
    ],
  },
  down_warden: {
    ground: 0,
    shots: [
      // 0.7 s: "He swore the eclipse would return my keepers": the Warden, and the lanterns of the stair begin to go dark
      A(0, 2.9, { cam: [[0, 1.65, -121.2], [-2.6, 1.6, -126]], look: [[0, 3.4, -131], [0, 3.2, -131]], lens: [58, 40], sway: 0.008,
        cues: [{ k: 0.3, do: 'lanternsDark' }] }),
      // 3.4 s: "These lanterns are empty": the long low shot down the stair as the flames die one by one
      A(2.9, 5.6, { cam: [[-3.6, 0.9, -123.5], [-3.0, 1.2, -124.8]], look: [[0, 3, -131], [0, 3.1, -131]], lens: [28, 32], roll: [3, 0], sway: 0.01,
        a: { ren: { p: [0, -121], face: 180, m: 'idle', vis: true, pose: 'bow', u: 0.25 } } }),
      // 6.4 s: "Rest, old keeper. Your light was real": Ren's face in the dark
      A(5.6, 30, { cam: [[0.6, 1.7, -125.2], [0.45, 1.68, -124.5]], look: [[0, 1.62, -121], [0, 1.64, -121]], lens: [30, 27], roll: [-2, 0], sway: 0.006,
        a: { ren: { pose: 'bow', u: 0.5 } } }),
    ],
  },

};

// ------------------------------------------------------------------------------------------------ layout + sampling
const EASE = {
  io: (k) => k * k * (3 - 2 * k),
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  lin: (k) => k,
};
export const ease = (name, k) => (EASE[name] || EASE.io)(Math.max(0, Math.min(1, k)));
const lerp = (a, b, k) => a + (b - a) * k;
const pair = (v, d) => (v == null ? [d, d] : Array.isArray(v) ? v : [v, v]);

const laid = new Map();
const ACT_LINES = Object.fromEntries(Object.values(ACTS).map((a) => [a.shot, a.lines.map((l) => (typeof l === 'string' ? l : l.text))]));

const blankTrack = () => ({ p: [[0, 0], [0, 0]], y: [0, 0], f: [0, 0], m: 'idle', tg: null, awake: [1, 1], ph: [1, 1], pose: null, u: [0, 0], vis: false, ease: 'io' });

function layout(name) {
  if (laid.has(name)) return laid.get(name);
  const scene = SCENES[name];
  if (!scene) return null;
  const lines = ACT_LINES[name] || [];
  const starts = [];
  let cur = TITLE_T;
  lines.forEach((l) => { starts.push(cur); cur += readT(l); });
  const tracks = {};
  const shots = scene.shots.map((s, idx) => {
    let t0, t1;
    if (s.abs) [t0, t1] = s.abs;
    else if (s.w[0] === 'T') { t0 = 0; t1 = TITLE_T; }
    else { const [i, f0, f1] = s.w; const len = readT(lines[i] || ''); t0 = starts[i] + len * f0; t1 = starts[i] + len * f1; }
    const actors = {};
    for (const key of new Set([...Object.keys(tracks), ...Object.keys(s.a || {})])) {
      const prev = tracks[key] || blankTrack();
      const o = (s.a || {})[key] || {};
      const t = { ...prev, tg: null };
      t.vis = o.vis ?? prev.vis;
      if (o.p) t.p = Array.isArray(o.p[0]) ? o.p : [o.p, o.p]; else t.p = [prev.p[1], prev.p[1]];
      t.y = o.y != null ? pair(o.y, 0) : [prev.y[1], prev.y[1]];
      t.f = o.face != null ? pair(o.face, 0) : [prev.f[1], prev.f[1]];
      t.m = o.m ?? 'idle';
      t.tg = o.tg || null;
      t.awake = o.awake != null ? pair(o.awake, 1) : [prev.awake[1], prev.awake[1]];
      t.ph = o.ph != null ? pair(o.ph, 1) : [prev.ph[1], prev.ph[1]];
      t.pose = o.pose ?? prev.pose;
      t.u = o.u != null ? pair(o.u, 0) : [prev.u[1], prev.u[1]];
      t.ease = o.ease || 'io';
      actors[key] = t;
      tracks[key] = t;
    }
    return { ...s, t0, t1, actors, idx };
  });
  shots[shots.length - 1].t1 = 9999;
  const out = { scene, shots, lines };
  laid.set(name, out);
  return out;
}

export const sceneExists = (name) => !!SCENES[name];
export const sceneGround = (name) => SCENES[name]?.ground ?? 0;
export const sceneActors = (name) => { const l = layout(name); return l ? [...new Set(l.shots.flatMap((s) => Object.keys(s.actors)))] : []; };

function lidAt(track, k) {
  for (let i = 1; i < track.length; i++) {
    if (k <= track[i][0]) { const [k0, v0] = track[i - 1], [k1, v1] = track[i]; const q = (k - k0) / Math.max(1e-4, k1 - k0); return lerp(v0, v1, q * q * (3 - 2 * q)); }
  }
  return track[track.length - 1][1];
}

/**
 * Everything the stage needs for time `t` of scene `name`:
 * { shot, i, k, e, pos:[x,y,z], look, lens (0 = leave the gameplay lens), lensBase (ease back to it), roll (rad), lid, fp, whip, rumble, actors }
 */
export function sceneFrame(name, t) {
  const lay = layout(name);
  if (!lay) return null;
  const { shots } = lay;
  let i = shots.length - 1;
  for (let n = 0; n < shots.length; n++) if (t < shots[n].t1) { i = n; break; }
  const shot = shots[i];
  const span = Math.max(0.05, Math.min(shot.t1, shot.t0 + 60) - shot.t0);
  const k = Math.max(0, Math.min(1, (t - shot.t0) / span));
  const e = ease(shot.ease, k);
  const f = { shot, i, k, e, t, fp: !!shot.fp, rain: shot.rain, rumble: shot.rumble || 0, whip: shot.whip && k < 0.35 ? 1 - k / 0.35 : 0, actors: {}, hideRen: shot.hideRen, hands: shot.hands };
  const sw = shot.sway ?? 0.01;
  const hx = Math.sin(t * 0.83 + 1) * sw + Math.sin(t * 2.1) * sw * 0.35, hy = Math.sin(t * 1.07 + 2) * sw * 0.6 + Math.sin(t * 2.6 + 1) * sw * 0.2, hz = Math.sin(t * 0.71) * sw * 0.5;
  f.roll = (lerp(...pair(shot.roll, 0), e) + Math.sin(t * 0.6) * sw * 10) * R;
  const lp = pair(shot.lens, 0);
  f.lens = lp[0] ? lerp(lp[0], lp[1] || lp[0], e) : 0;
  f.lensBase = shot.lens && lp[1] === 0 ? e : 0; // lens [x, 0]: ease back to the gameplay lens
  if (shot.orbit) {
    const o = shot.orbit, a = lerp(o.a[0], o.a[1], e) * R, r = lerp(o.r[0], o.r[1], e);
    f.pos = [o.c[0] + Math.sin(a) * r + hx, lerp(o.y[0], o.y[1], e) + hy, o.c[1] + Math.cos(a) * r + hz];
    f.look = [o.c[0], o.ly, o.c[1]];
  } else if (shot.cam) {
    const [c0, c1] = shot.cam, [l0, l1] = shot.look;
    f.pos = [lerp(c0[0], c1[0], e) + hx, lerp(c0[1], c1[1], e) + hy, lerp(c0[2], c1[2], e) + hz];
    f.look = [lerp(l0[0], l1[0], e) + hx * 1.5, lerp(l0[1], l1[1], e) + hy * 1.5, lerp(l0[2], l1[2], e)];
  }
  f.lid = shot.lid ? lidAt(shot.lid, k) : 0;
  for (const [key, tr] of Object.entries(shot.actors)) {
    const ke = ease(tr.ease, k);
    const mv = tr.m === 'walk' || tr.m === 'run' ? k : ke; // locomotion keeps a constant speed, everything else eases
    f.actors[key] = {
      vis: tr.vis, x: lerp(tr.p[0][0], tr.p[1][0], mv), z: lerp(tr.p[0][1], tr.p[1][1], mv), y: lerp(tr.y[0], tr.y[1], ke),
      f0: tr.f[0], f1: tr.f[1], fk: ke, m: tr.m,
      tg: tr.tg ? { key: tr.tg[0], p: lerp(tr.tg[1], tr.tg[2], k) } : null,
      awake: lerp(tr.awake[0], tr.awake[1], ke), ph: lerp(tr.ph[0], tr.ph[1], ke), pose: tr.pose, u: lerp(tr.u[0], tr.u[1], ke),
    };
  }
  return f;
}

/** Cues whose point inside the current shot has been reached; the stage keeps a set so each fires once. */
export function dueCues(frame) {
  const out = [];
  (frame.shot.cues || []).forEach((c, j) => { if (frame.k >= c.k) out.push([`${frame.shot.idx}.${j}`, c]); });
  return out;
}

/** When (scene seconds) narrated line i is predicted to start; the stage re-syncs its clock to this when the real line appears. */
export function lineStartT(name, i) {
  const l = layout(name);
  if (!l) return null;
  const sh = l.shots.find((x) => x.w && x.w[0] === i && x.w[1] === 0);
  return sh ? sh.t0 : null;
}

export const STORY_CINEMA = SCENES; // older name

// ------------------------------------------------------------------------------------------------ Ren's body language
// The imported rig ships only Idle / Walk / Run, so story poses are layered over them as bone offsets applied after the
// animation mixer each frame (the same trick CharacterRig.swordPose uses). Angles are radians about each bone's local X.
const sstep = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
const keysAt = (u, keys) => {
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) { const [u0, ...a] = keys[i - 1], [u1, ...b] = keys[i]; const q = sstep(u0, u1, u); return a.map((v, n) => lerp(v, b[n], q)); }
  }
  return keys[keys.length - 1].slice(1);
};
// u -> [tilt, hipY, thigh, knee, spine, head, arm]  (tilt: whole body about the hips, negative = lying back)
const RISE = [
  [0.00, -1.5708, 0.17, 0.0, 0.0, 0.0, 0.0, 0.0],
  [0.22, -1.15, 0.17, -0.42, 0.1, 0.15, -0.15, 0.1],
  [0.45, -0.4, 0.18, -1.15, 0.35, 0.3, -0.05, 0.3],
  [0.62, -0.08, 0.2, -1.45, 0.9, 0.2, 0.1, 0.1],
  [0.80, 0.2, 0.55, -1.1, 1.7, 0.2, 0.1, 0.0],
  [1.00, 0.0, 0.95, 0.0, 0.0, 0.0, 0.0, 0.0],
];
export function risePose(u) {
  const [tilt, hip, thigh, knee, spine, head, arm] = keysAt(Math.max(0, Math.min(1, u)), RISE);
  return { tilt, hip, thigh, knee, spine, head, arm };
}

/** Offsets (radians, local XYZ) per bone name for a named story pose at amount u (0..1), plus the breathing swell. */
export function poseOffsets(pose, u, t) {
  const o = {};
  const breathe = Math.sin(t * 1.7) * 0.025;
  if (pose === 'rise') {
    const p = risePose(u);
    o.Spine = [p.spine * 0.5 + breathe, 0, 0]; o.Chest = [p.spine * 0.5 + breathe * 1.4, 0, 0]; o.Head = [p.head - breathe, 0, 0];
    o.UpperLeg_L = [p.thigh, 0, 0]; o.UpperLeg_R = [p.thigh, 0, 0]; o.LowerLeg_L = [-p.knee * 0.0 + Math.max(0, -p.thigh) * 0.55, 0, 0]; o.LowerLeg_R = [Math.max(0, -p.thigh) * 0.55, 0, 0];
    o.UpperArm_L = [p.arm, 0, 0.12]; o.UpperArm_R = [p.arm, 0, -0.12];
  } else if (pose === 'bow') { // head and shoulders drop: grief, a heavy thought
    o.Spine = [0.18 * u + breathe, 0, 0]; o.Chest = [0.12 * u, 0, 0]; o.Head = [0.42 * u, 0, 0];
  } else if (pose === 'brace') { // a hand clutches the burning seal on his chest
    o.Spine = [0.22 * u, 0, 0]; o.Chest = [0.3 * u, 0, 0]; o.Head = [0.3 * u, 0, 0];
    o.UpperArm_R = [-0.9 * u, 0, 0.7 * u]; o.LowerArm_R = [-1.5 * u, 0, 0];
  } else if (pose === 'cross') { // forearms crossed over the chest: the cross seal
    o.Chest = [-0.06 * u, 0, 0]; o.UpperArm_L = [-0.6 * u, 0, 0.6 * u]; o.UpperArm_R = [-0.6 * u, 0, -0.6 * u];
    o.LowerArm_L = [-1.7 * u, 0, 0]; o.LowerArm_R = [-1.7 * u, 0, 0];
  } else { o.Chest = [breathe, 0, 0]; }
  return o;
}
