// The gesture rehearsal, told as part of the story: before Ren climbs, the shrine's last flame walks him through every sign,
// shows what each does and how long it needs to rest. This file is DATA ONLY (the tutorial UI in main.js imports it).
// Numbers are read from TECHNIQUES so balance changes never leave the explanation out of date.
//
//   import { DEMO_INTRO, DEMO_STEPS, DEMO_OUTRO } from './data/demo.js';
//   for (const step of DEMO_STEPS) { show(step.title, step.narration, step.does, step.cooldownText); stage.demoCast(step.id, game); await wait(step.staging.hold); }
//
// Step fields
//   id            technique id in TECHNIQUES (red | blue | guard | slash | domain) or 'finisher' | 'dodge'
//   order         1-based position in the rehearsal
//   title         short heading, e.g. "FIREBALL"
//   who / narration   the line the Flame speaks (subtitle / voice), in the story's voice
//   does          one plain sentence: what the technique does in combat
//   how           how to perform the sign (hand / key); `sign` and `key` repeat the TECHNIQUES values
//   cost, cooldown (seconds, null if none), cooldownText   energy cost and the rest time, ready to print
//   tip           one tactical hint
//   staging       what the demonstration shows (see below)
//
// staging: { cue, target, hold, hand, camera, lens, caption }
//   cue      what the renderer should play: stage.demoCast(id, game) fires the same hand pose + spell the real cast uses
//   target   what it is aimed at: 'wisp' (the shrine wisp, training dummy), 'self' (shield on Ren), 'abbot' (the Domain)
//   hold     seconds to let the effect play before the next step (never shorter than the cooldown shown, up to 4 s)
//   hand     the hand sign to display with stage.setHint(sign)
//   camera   'fp' (first person, hands visible) is what the training chapter uses; 'side' is a hint for a cinematic variant
//   caption  one short line for the cooldown ring ("Ready again in 2.0 s")
import { TECHNIQUES } from './content.js';

const secs = (n) => `${Number.isInteger(n) ? n.toFixed(1) : n} s`;
const T = (id) => TECHNIQUES[id];

const make = (order, id, extra) => {
  const t = T(id);
  const cooldown = t.cooldown;
  return {
    id, order, title: t.name.toUpperCase(), name: t.name, color: t.color, glyph: t.glyph, key: t.key, sign: t.sign, short: t.short,
    cost: t.cost, cooldown, cooldownText: cooldown ? `Rests for ${secs(cooldown)}` : 'No cooldown',
    ...extra,
    staging: { camera: 'fp', lens: 62, ...extra.staging, caption: cooldown ? `Ready again in ${secs(cooldown)}` : '' },
  };
};

export const DEMO_INTRO = {
  who: 'FLAME',
  kicker: 'THE REHEARSAL',
  title: 'The hands must remember',
  narration: 'Master Sorai taught you five signs before he climbed. Show me you still have them, little pilgrim, and I will tell you what each one costs.',
  note: 'Each sign spends Cursed Energy and then needs a moment to rest. Watch the ring around its card.',
};

export const DEMO_STEPS = [
  make(1, 'red', {
    who: 'FLAME', narration: 'The flame. Open the palm and hold it to feed the fire, then thrust it forward.',
    does: 'Hurls a fireball. Holding the palm first charges it for up to 60% more damage.',
    how: 'Open palm, hold, then thrust (either hand). Key 1.',
    tip: 'Armoured wraiths resist fire. Save it for the unarmoured.',
    staging: { cue: 'cast', target: 'wisp', hold: 2.6, hand: 'red' },
  }),
  make(2, 'blue', {
    who: 'FLAME', narration: 'The pull. Thumb and finger, an L, and the world leans toward your hand.',
    does: 'A gravity sphere that drags everything to its centre. It breaks shields and pulls Kagero out of a Substitution.',
    how: 'L with thumb and index finger. Key 2.',
    tip: 'Unlock armour with this, then finish with the cut.',
    staging: { cue: 'cast', target: 'wisp', hold: 3.2, hand: 'blue' },
  }),
  make(3, 'guard', {
    who: 'FLAME', narration: 'The shield. A closed fist. Raise it as the blow lands and the shrine will strike back for you.',
    does: 'An energy barrier around Ren. Raised at the last moment it is a Perfect Block, and it hits back.',
    how: 'Closed fist. Key 3.',
    tip: 'Early is safe. Late is strong. Perfect is both.',
    staging: { cue: 'cast', target: 'self', hold: 2.8, hand: 'guard' },
  }),
  make(4, 'slash', {
    who: 'FLAME', narration: 'The cut. Two fingers, a V, and the air itself parts.',
    does: 'A fast supernatural slash that cuts through armour, and through Afterimages: only the real Kagero bleeds.',
    how: 'V with index and middle fingers. Key 4.',
    tip: 'It is the cheapest sign. Use it often.',
    staging: { cue: 'cast', target: 'wisp', hold: 1.6, hand: 'slash' },
  }),
  make(5, 'domain', {
    who: 'FLAME', narration: 'And the circle that seals. Thumb to fingertip. It needs a full Seal, and it opens the Forbidden Boundary.',
    does: 'Opens the Forbidden Boundary. After a vulnerable startup the boss is restrained and its poise is shattered.',
    how: 'Touch thumb tip to index tip with one hand. Space.',
    tip: 'Land combos to fill the Seal. When the Abbot is hollow, cross both forearms to finish him.',
    staging: { cue: 'cast', target: 'abbot', hold: 4.0, hand: 'domain' },
  }),
];

/** Two moves that are not signs but belong in the rehearsal: stepping aside, and the cross-seal that ends the Abbot. */
export const DEMO_EXTRAS = [
  {
    id: 'dodge', order: 6, title: 'STEP ASIDE', name: 'Dodge', key: 'A / D', sign: 'Lean left or right', short: 'Lean',
    cost: 0, cooldown: null, cooldownText: 'No cooldown, but you cannot dodge twice in a breath',
    who: 'FLAME', narration: 'Some blows cannot be blocked. When the lightning marks the ground, step out of the lane.',
    does: 'Slides Ren one lane aside. A dodge at the last instant is a Perfect Evade.',
    how: 'A or D, or lean your body left or right.', tip: 'Stormfall and Heaven Splitter are answered by stepping, not by shielding.',
    staging: { cue: 'dodge', target: 'self', hold: 2.4, camera: 'fp', lens: 62, caption: '' },
  },
  {
    id: 'finisher', order: 7, title: 'CROSS SEAL', name: 'Cross Seal', key: 'Both arms', sign: 'Cross both forearms over the chest', short: 'X',
    cost: 0, cooldown: null, cooldownText: 'Once, at the end',
    who: 'FLAME', narration: 'And when Sorai is hollow, and the Boundary holds him, cross your arms. That is the last seal. There is no taking it back.',
    does: 'The finishing blow on the Hollow Abbot. It only answers while the Forbidden Boundary is open and he is hollow.',
    how: 'Cross both forearms in front of you, or press Enter when prompted.', tip: 'It cannot be spent early. Wait for the prompt.',
    staging: { cue: 'finisher', target: 'abbot', hold: 3.2, camera: 'fp', lens: 62, caption: '' },
  },
];

export const DEMO_OUTRO = {
  who: 'FLAME',
  narration: 'Good. Five signs, and the courage to use them. Now climb. The mountain has begun to wake.',
};

/** Convenience for the tutorial UI: every step, in order, extras included. */
export const DEMO_ALL = [...DEMO_STEPS, ...DEMO_EXTRAS];
export const demoStep = (id) => DEMO_ALL.find((s) => s.id === id) || null;
