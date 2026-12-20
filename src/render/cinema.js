// Cinematic staging for the existing narrated acts. Locations use the same mountain-road
// coordinates as Stage.station; the director never alters game state or combat timing.
const shot = (from, to, lookFrom, lookTo, lens) => ({ from, to, lookFrom, lookTo, lens });
export const STORY_CINEMA = {
  village: {
    hero: [0, -1.2], travel: -4,
    shots: [
      shot([-2.7, 1.85, -5.7], [-2.2, 1.5, -4.8], [0, 1.35, -1.2], [0, 1.4, -2], 41),
      shot([2.5, 1.45, -6.1], [1.5, 1.6, -6.4], [0, 1.3, -2.1], [0, 1.4, -3.4], 38),
      shot([-2.5, 2.2, 0], [-1.4, 2.6, -1.5], [0, 1.6, -4], [0, 3.2, -20], 53),
    ],
  },
  gate: {
    hero: [0, -50], foe: ['rival', -57.5],
    shots: [
      shot([-4, 2.8, -46], [-3, 2.1, -48], [0, 1.8, -53], [0, 2, -54], 48),
      shot([2.7, 2.3, -52.2], [1.7, 2.4, -53.1], [0, 2.6, -57.5], [0, 2.7, -57.5], 42),
      shot([-2.6, 1.55, -54], [-1.7, 1.45, -53.2], [0, 1.25, -50], [0, 1.5, -50], 42),
    ],
  },
  beast: {
    hero: [0, -73], foe: ['beast', -84],
    shots: [
      shot([-3.3, 1.7, -68.5], [-2.2, 1.55, -69.5], [0, 1.2, -73], [0, 1.3, -73], 40),
      shot([2.8, 1.3, -77], [1.5, 1.5, -79], [0, 2.4, -84], [0, 2.8, -84], 46),
      shot([-4.2, 2.8, -76], [-3.3, 2.3, -75], [0, 1.8, -79], [0, 2.2, -80], 51),
    ],
  },
  stair: {
    hero: [0, -121], foe: ['warden', -131],
    shots: [
      shot([-4, 4, -117], [-3.1, 2.7, -119], [0, 2.6, -125], [0, 3.5, -127], 51),
      shot([2.7, 2.3, -124], [1.6, 2.4, -125.5], [0, 3.7, -131], [0, 3.8, -131], 43),
      shot([-2.8, 1.6, -124], [-1.6, 1.5, -123], [0, 1.4, -121], [0, 1.4, -121], 42),
    ],
  },
  summit: {
    hero: [0, -176], foe: ['abbot', -188],
    shots: [
      shot([-3.3, 2.2, -172], [-2, 2.6, -173.5], [0, 2.6, -181], [0, 4, -188], 49),
      shot([4.8, 3.4, -180], [2.8, 3.3, -181.5], [0, 3.7, -188], [0, 4, -188], 43),
      shot([-3, 1.55, -179], [-1.8, 1.64, -178.4], [0, 1.4, -176], [0, 1.5, -176], 40),
    ],
  },
  dawn: {
    hero: [0, -177],
    shots: [
      shot([-3, 1.8, -173], [-2, 1.7, -174], [0, 1.3, -177], [0, 1.4, -177], 42),
      shot([2.6, 2.2, -174], [1.6, 3.8, -173], [0, 1.4, -177], [0, 9, -188], 50),
    ],
  },
};

export function cinemaFrame(cine) {
  const sequence = cine.sequence;
  const progress = Math.max(0, Math.min(0.999999, cine.t / Math.max(0.1, cine.dur)));
  const segment = progress * sequence.shots.length;
  const index = Math.floor(segment);
  const t = segment - index;
  return { shot: sequence.shots[index], progress, index, blend: t * t * (3 - 2 * t) };
}

