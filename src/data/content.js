// All tunable game content lives here: techniques, enemies, chapters, boons, difficulty.

export const TECHNIQUES = {
  // Gesture system v1.0 ("4 + 1"). Ids are internal and stable; names, signs and keys are what the player sees.
  red: {
    name: 'Fireball', key: '1', cost: 20, cooldown: 1.8, damage: 120, poise: 16, glyph: '✹', color: '#ff7a2a',
    sign: 'Open palm — hold to charge, thrust to launch', short: '✋ Open palm', blurb: 'Hold the palm to charge a bigger fireball (up to +60%), then thrust it forward. Either hand.',
  },
  blue: {
    name: 'Singularity', key: '2', cost: 28, cooldown: 4.2, damage: 160, poise: 14, glyph: '◉', color: '#5a9aff',
    sign: 'L — index finger and thumb', short: 'L-sign', blurb: 'A gravity sphere that pulls everything to its centre. Breaks shields and drags Kagero out of a Substitution.',
  },
  guard: {
    name: 'Shield', key: '3', cost: 12, cooldown: 1.6, damage: 0, poise: 0, glyph: '◇', color: '#5ad8c8',
    sign: 'Closed fist', short: '✊ Fist', blurb: 'An energy barrier around Ren. Raise it late for a Perfect Block and a counter.',
  },
  slash: {
    name: 'Sever', key: '4', cost: 10, cooldown: 0.9, damage: 68, poise: 22, glyph: '⟋', color: '#ffa0c8',
    sign: 'V — index and middle finger', short: '✌ V-sign', blurb: 'A supernatural slash that cuts through armour and Afterimages.',
  },
  domain: {
    name: 'Forbidden Seal', key: 'Space', cost: 0, cooldown: 30, damage: 0, poise: 0, glyph: '⟐', color: '#b060ff',
    sign: 'Circle — touch your thumb tip to your index tip, one hand', short: '◯ Circle (one hand)', blurb: 'Needs a full Seal. Opens the Forbidden Boundary: after a vulnerable startup the boss is restrained and its poise shattered.',
  },
};

// Enemy attacks. `lead` is the telegraph time before the strike lands.
export const ATTACKS = {
  cleave:  { name: 'Grave Cleave',   lead: 1.8, damage: 17, hint: 'Time your Shield' },
  descent: { name: 'Black Descent',  lead: 2.3, damage: 26, hint: 'Heavy — block or take a lot' },
  rapture: { name: 'Twin Rapture',   lead: 2.05, damage: 14, followUp: 1.0, followDamage: 11, hint: 'Two strikes — block the first, then again' },
  ward:    { name: 'Ashen Ward',     lead: 2.0,  damage: 12, hint: 'It will resist your favourite technique' },
  sweep:   { name: 'Lantern Sweep',  lead: 1.5,  damage: 14, hint: 'Fast — be ready' },
  toll:    { name: 'Eclipse Toll',   lead: 2.5, damage: 18, followUp: 1.2, followDamage: 24, hint: 'The second bell hits hardest' },
  dash:    { name: 'Lightning Dash', lead: 1.45, damage: 13, hint: 'Very fast — guard early, or dodge (A / D) at the last moment' },
  mirage:  { name: 'Afterimage',     lead: 2.4,  damage: 26, counter: 'slash', hint: 'Only one of them is real — Sever cuts through' },
  splitter: { name: 'Heaven Splitter', lead: 2.5, damage: 24, hint: 'Huge horizontal slash — Shield late, or dodge' },
  stormfall: { name: 'Stormfall',    lead: 2.2,  damage: 20, counter: 'dodge', unblockable: true, hint: 'Lightning marks the ground — step out of the lit lanes (A / D)' },
  roar:    { name: 'Tailed Roar',    lead: 2.9,  damage: 32, perfectOnly: true, hint: 'Only a Perfect Block holds the line' },
};

export const WRAITHS = {
  hollow:  { name: 'Hollow Wraith',  hp: 70,  shield: 0, bite: 3.8, firstBite: 6.5, damage: 11, tag: '' },
  swift:   { name: 'Swift Wraith',   hp: 50,  shield: 0, bite: 2.7, firstBite: 4.6, damage: 8, tag: 'Fast' },
  armored: { name: 'Armored Wraith', hp: 80,  shield: 70, bite: 3.4, firstBite: 6.2, damage: 12, tag: 'Resists Fireball · use Singularity or Sever' },
};

// `rounds`: how many rounds the fight is shown as. The first two bosses are one quick round each (their attacks
// still sharpen as their health drops, without a break between rounds); the last two are fought over three rounds.
export const ENEMIES = {
  beast: {
    name: 'THE FOURFOLD BEAST', element: 'FIRE', hue: '#ff5a2a', kanji: '炎', epithet: 'Four souls, one hunger. Its tails multiply as it burns.', hp: 1650, rounds: 1, shield: 0, poise: 260, first: 3.6,
    phaseNames: ['I / PACK', 'II / PACK', 'III / PACK'],
    pattern: ['rapture', 'descent'], intervals: [0, 3.5, 3.0, 2.5],
  },
  rival: {
    name: 'KAGERO, THE SHADOW HEIR', element: 'LIGHTNING', hue: '#5ac8ff', kanji: '雷', epithet: 'He strikes before the thunder lands. Guard early.', hp: 1100, rounds: 1, shield: 0, poise: 190, execution: true, execThreshold: 0.35, first: 3.8,
    phaseNames: ['I / BLADE', 'II / CLONES', 'III / STORM EYES'],
    pattern: ['dash', 'rapture', 'dash', 'cleave'], intervals: [0, 3.5, 2.9, 2.4],
  },
  warden: {
    name: 'THE LANTERN WARDEN', element: 'SPIRIT JADE', hue: '#40ff9a', kanji: '翠', epithet: 'Keeper of the stair. Break the lantern shield first.', hp: 2300, rounds: 3, shield: 260, poise: 250, first: 3.2,
    phaseNames: ['I / GUARDED', 'II / GUARDED', 'III / BROKEN'],
    pattern: ['sweep', 'cleave', 'sweep', 'descent'], intervals: [0, 3.2, 2.7, 2.3],
  },
  abbot: {
    name: 'THE HOLLOW ABBOT', element: 'VOID', hue: '#b060ff', kanji: '虚', epithet: 'He called the eclipse. Ring the bell before dawn.', hp: 3800, rounds: 3, shield: 0, poise: 340, first: 3.2,
    phaseNames: ['I / VESSEL', 'II / VEIL', 'III / HOLLOW'],
    pattern: ['descent', 'cleave'], intervals: [0, 3.5, 3.0, 2.4],
  },
};

// The story in acts. Each act opens with an interlude (cut to black, chapter title, one narrated line that links the
// last scene to the next) so the run reads as one story rather than a list of levels. ACT_OF maps every chapter to its act.
// The story, told by a narrator in acts. Each act opens with a cinematic: the camera flies over the place where it
// happens while the storyteller reads `lines` (subtitled). ACT_OF maps every chapter to its act; a card plays the
// first time a run reaches a new act. `shot` names the camera move in render/stage.js (CINE_SHOTS).
export const ACTS = {
  prologue: { kicker: 'PROLOGUE', title: 'The Night the Sun Went Out', shot: 'village', lines: [
    'Hinomori keeps its dawn in a bell. For three hundred years, the sun has answered it.',
    'Tonight the sun went black. The bell fell silent, and the village woke with empty eyes.',
    'Ren woke alone in the square, his master’s last words still in his ears: remember the hands.',
    'Five signs. A shield, a flame, a pull, a cut, and a circle that seals. All that is left of home.',
    'But first, the hands must remember.',
  ] },
  rival: { kicker: 'CHAPTER I', title: 'Kagero, the Shadow Heir', shot: 'gate', lines: [
    'Ren climbed through the hollow woods, past neighbours who no longer knew his name.',
    'At the shrine gate the rain fell, and a shadow dropped from the ridge and landed without a sound.',
    'Kagero. Master Sorai’s other student, Ren’s rival since childhood, and the nearest thing he had to a brother.',
    'He carried the lightning, and an order he would not break. No one passes.',
    'Slowly, so that Ren would hear it, he drew his blade.',
  ] },
  beast: { kicker: 'CHAPTER II', title: 'The Fourfold Beast', shot: 'beast', lines: [
    'Kagero fell, and left behind a charm that was still warm.',
    'The ground began to tremble. The seal on Ren’s chest, set there in childhood, began to burn.',
    'It was never only a seal. It was a door, and something behind it was awake.',
    'Four tails, lit one by one like wicks. Four souls, one hunger.',
  ] },
  warden: { kicker: 'CHAPTER III', title: 'The Lantern Warden', shot: 'stair', lines: [
    'The beast slept again. But one question would not: who had sealed it inside Ren, and why?',
    'The lantern road climbed through a hundred paper flames, and hollow things drifted between them.',
    'Above, the shrine at last. The great bell hung close enough to touch the sky.',
    'The Warden had served Master Sorai for a hundred years. It did not know it had been lied to.',
  ] },
  abbot: { kicker: 'FINAL CHAPTER', title: 'The Hollow Abbot', shot: 'summit', lines: [
    'Spirits rose from the stair to stop the climb. Kagero stepped out of the dark to hold them back.',
    'Go, he said. Ring it.',
    'At the summit, under the black sun, Master Sorai was waiting. He had been waiting all along.',
    'He did not turn around. He had always known the hour Ren would arrive.',
  ] },
  dawn: { kicker: 'EPILOGUE', title: 'Dawn', shot: 'dawn', lines: [
    'One strike of the bell.',
    'The black sun cracked, and the light came home to Hinomori.',
    'Somewhere below, a villager remembered a name.',
  ] },
};
export const ACT_OF = { train: 'prologue', wake: 'prologue', forestGate: 'prologue', forestRun: 'prologue', rival: 'rival', boon0: 'rival', beast: 'beast', boon1: 'beast',
  stairGate: 'beast', approach: 'beast', reveal: 'warden', warden: 'warden', boon2: 'warden', stairs: 'warden', summitWalk: 'abbot', meditate: 'abbot', final: 'abbot', epilogue: 'dawn' };

export const CHAPTERS = [
  { id: 'train', kind: 'tutorial', level: 1, title: 'Training Camp' },
  { id: 'wake', kind: 'story', level: 1, title: 'The Night the Sun Went Out', dur: 9.2,
    line: 'HINOMORI · An eclipse has frozen the sky. If the summit bell is not rung by dawn, night never ends.',
    lines: [
      { at: 3.4, who: 'REN', text: 'Master Sorai climbed to ring it at dusk. The bell never sounded.' },
      { at: 6.4, who: 'REN', text: 'Then I climb. Five signs. One bell.' },
    ] },
  { id: 'forestGate', kind: 'gate', level: 1, title: 'The Cedar Path',
    line: 'The villagers walk the road with empty eyes. The eclipse has hollowed them.',
    lines: [{ at: 4, who: 'REN', text: 'Mrs. Aoi. Tomo. Hold on. I am bringing the light back.' }] },
  { id: 'forestRun', kind: 'waves', level: 2, title: 'The Whispering Woods', waves: ['hollow', 'hollow', 'swift'], lead: 2.9,
    lines: [{ at: 0.5, who: 'FLAME', text: 'The eclipse’s husks. Banish them, and do not let them follow you up.' }] },
  { id: 'rival', kind: 'boss', enemy: 'rival', level: 2, title: 'Kagero, the Shadow Heir',
    line: 'KAGERO · Turn back, Ren. Master Sorai ordered no one past this gate.',
    lines: [
      { at: 4.2, who: 'REN', text: 'Kagero. We learned our first sign under the same roof.' },
      { at: 7.5, who: 'KAGERO', text: 'The master gave an order, and I keep my orders. If you want the bell, take it from me.' },
      { at: 12, who: 'FLAME', text: 'Shield his blade. Sever his clones. Break his poise.' },
    ] ,
    defeat: { kanji: '雷', title: 'HEAVEN\u2019S LAST THUNDER' },
    defeatLines: [
      { at: 0.8, who: 'KAGERO', text: 'Stronger than he said...' },
      { at: 3.4, who: 'KAGERO', text: 'Ren... Sorai is feeding the guardians to the eclipse. I was next.' },
      { at: 6.2, who: 'REN', text: 'Then I end it. For all of us, Kagero. You included.' },
    ] },
  { id: 'boon0', kind: 'boon', level: 2, title: 'The Fallen Charm', line: 'Kagero leaves you his charm. Choose its gift.' },
  { id: 'beast', kind: 'boss', enemy: 'beast', level: 2, title: 'The Fourfold Beast',
    line: 'REN · The beast sealed inside me... it is breaking out!',
    lines: [
      { at: 4, who: 'BEAST', text: 'FOUR TAILS. FOUR BELLS. LET ME OUT, SMALL FLAME.' },
      { at: 8, who: 'FLAME', text: 'Shield its Roar at the last moment. Then seal it back.' },
    ] ,
    defeat: { kanji: '獣', title: 'THE BEAST IS LAID TO REST' },
    defeatLines: [
      { at: 1.2, who: 'FLAME', text: 'It sleeps again. Sorai sealed it in you to ripen it.' },
      { at: 3.4, who: 'REN', text: 'Ripen it... for what?' },
    ] },
  { id: 'boon1', kind: 'boon', level: 2, title: 'A Quiet Lantern', line: 'A lantern burns at the roadside. Rest, and choose a gift.' },
  { id: 'stairGate', kind: 'gate', level: 2, title: 'The Pilgrim’s Road',
    line: 'KAGERO · (from the dark) The eclipse is not an accident, Ren.',
    lines: [{ at: 4.5, who: 'KAGERO', text: 'Sorai made it. Ring the bell and it ends.' }] },
  { id: 'approach', kind: 'waves', level: 2, title: 'The Pilgrim’s Road', waves: ['armored'], lead: 1.9,
    lines: [{ at: 0.5, who: 'FLAME', text: 'Armour resists Fireball. Crack it with Singularity.' }] },
  { id: 'reveal', kind: 'story', level: 3, title: 'The Shrine Above', dur: 5.4,
    line: 'The bell hangs above. Its guardian blocks the stair.',
    lines: [{ at: 2.6, who: 'REN', text: 'The Lantern Warden. Sorai’s oldest servant.' }] },
  { id: 'warden', kind: 'boss', enemy: 'warden', level: 3, title: 'The Lantern Warden',
    line: 'WARDEN · The master promised the eclipse would end all grief.',
    lines: [
      { at: 4.5, who: 'REN', text: 'You do not end grief. You carry it!' },
      { at: 9, who: 'FLAME', text: 'Break its lantern shield with Sever or Singularity.' },
    ] ,
    defeat: { kanji: '灯', title: 'THE WARDEN GOES DARK' },
    defeatLines: [
      { at: 1.2, who: 'WARDEN', text: 'Go... he waits at the bell.' },
      { at: 3.4, who: 'REN', text: 'Rest now, old keeper.' },
    ] },
  { id: 'boon2', kind: 'boon', level: 3, title: 'The Last Lantern', line: 'One last gift before the summit.' },
  { id: 'stairs', kind: 'waves', level: 3, title: 'Stair Wraiths', waves: ['hollow', 'swift', 'armored', 'swift'], lead: 1.25,
    lines: [{ at: 0.8, who: 'KAGERO', text: 'Go, Ren! I will hold them off.' }] },
  { id: 'summitWalk', kind: 'story', level: 3, title: 'The Pilgrim’s Stair', dur: 2.1 },
  { id: 'meditate', kind: 'story', level: 3, title: 'The Summit Shrine', dur: 8.5, landingAt: 3.65,
    lines: [{ at: 0.8, who: 'SORAI', text: 'Welcome, Ren. I raised you for this. Every sign I taught you was a lock, and you are the key.' }] },
  { id: 'final', kind: 'boss', enemy: 'abbot', level: 3, title: 'The Hollow Abbot',
    line: 'SORAI · With your beast, the eclipse becomes eternal. No one will ever grieve again.',
    lines: [
      { at: 4.5, who: 'SORAI', text: 'In the dark, no one weeps.' },
      { at: 9, who: 'REN', text: 'Then I bring the dawn, Master. Even if I must stand against you.' },
    ] },
  // the epilogue is told one of two ways, chosen by the player at the bell (ENDINGS below)
  { id: 'epilogue', kind: 'story', level: 3, title: 'The Fourth Bell', dur: 6.2,
    line: 'Ren rings the bell. The eclipse breaks, and dawn returns to Hinomori.',
    lines: [{ at: 3.4, who: 'KAGERO', text: 'Not bad, Ren. Next time, I win.' }] },
];

/** Seal combos: chain two techniques inside `window` seconds to unleash a fused jutsu. */
export const COMBOS = [
  // Gesture spec v1.0 §4 (proposed mappings, balance to be tuned in playtests). Hands may switch freely between signs.
  { id: 'shieldburst', seq: ['guard', 'red'], window: 2.4, name: 'Shield Burst', text: 'Fist, then palm: the barrier bursts outward as a fire wave — interrupts an attack in progress.', damage: 150, poise: 30, interrupt: true, color: '#ff9a4a' },
  { id: 'blackstar', seq: ['blue', 'slash'], window: 2.6, name: 'Black Star', text: 'L, then V: pull it in, then collapse the space around it. Shatters shields.', damage: 210, poise: 35, breakShield: true, color: '#5a9aff' },
  { id: 'counterslash', seq: ['guard', 'slash'], window: 2.2, needsBlock: true, name: 'Counter Slash', text: 'Block a strike with the fist, then V: the blow returns as a cut.', damage: 170, poise: 55, energy: 18, color: '#5ad8c8' },
  { id: 'inferno', seq: ['red', 'slash'], window: 2.4, name: 'Inferno Cutter', text: 'Palm, then V: the fireball becomes a burning blade.', damage: 190, poise: 40, color: '#ff5a2a' },
];

export const BOONS = [
  { id: 'heart',  name: 'Ember Heart',    text: '+25 max Vitality and heal 25.',            apply: (s, g) => { s.maxHealth += 25; g.health = Math.min(s.maxHealth, g.health + 25); } },
  { id: 'seal',   name: 'Quickened Seal', text: 'Technique cooldowns are 15% shorter.',     apply: (s) => { s.cdMul *= 0.85; } },
  { id: 'well',   name: 'Deep Well',      text: 'Cursed Energy recovers 25% faster.',       apply: (s) => { s.regen *= 1.25; } },
  { id: 'patient', name: 'Patient Seal',  text: 'The Seal streak window is 2s longer.',     apply: (s) => { s.streakWindow += 2; } },
  { id: 'steady', name: 'Steady Hand',    text: 'Perfect Block window is 0.2s wider.',      apply: (s) => { s.perfectWindow += 0.2; } },
  { id: 'edge',   name: 'Crimson Edge',   text: 'All techniques deal 15% more damage.',     apply: (s) => { s.dmgMul *= 1.15; } },
  { id: 'veil',   name: 'Ashen Veil',     text: 'Take 15% less damage.',                    apply: (s) => { s.armor *= 0.85; } },
  { id: 'feast',  name: 'Hollow Feast',   text: 'Heal 7 Vitality for every wraith you banish.', apply: (s) => { s.healOnKill += 7; } },
  { id: 'echo',   name: 'Echo Shield',   text: 'Blocks refund 8 more Cursed Energy.',      apply: (s) => { s.blockEnergy += 8; } },
  { id: 'twin',   name: 'Twin Edge',      text: 'Sever cuts twice for double damage.',      apply: (s) => { s.sliceHits = 2; } },
];

export const DIFFICULTY = {
  // iq: how often the brain overrules the script. learn: how fast it learns you. explore: randomness.
  // pace: gap between attacks. chain: chance of a quick follow-on attack. jitter: timing variation (never shorter).
  // adapt: ceiling on the brain's situational bonuses (the adaptive AI stays visible, but bounded so early fights stay fair).
  // mercy: extra leniency per life lost in the same chapter (longer warnings, softer hits, less boss health).
  peace: { label: 'Peace', note: 'Relaxed: long warnings, extra health, soft hits. Bosses mostly follow their script.', lead: 1.45, taken: 0.55, regen: 1.5, health: 150, boss: 0.75, iq: 0.15, learn: 0.1, explore: 1.2, pace: 1.3, chain: 0, jitter: 0, punish: 0, adapt: 0.4, mercy: 1.5 },
  mid:   { label: 'Mid',   note: 'Forgiving by default: generous warnings and blocks. Bosses still learn your habits, gently.', lead: 1.2, taken: 0.72, regen: 1.3, health: 120, boss: 0.85, iq: 0.55, learn: 0.22, explore: 0.5, pace: 1.12, chain: 0.05, jitter: 0.06, punish: 0.1, adapt: 0.6, mercy: 1 },
  lapse: { label: 'Lapse', note: 'Ruthless: short warnings, harder hits. Bosses play to win.', lead: 0.9, taken: 1.2, regen: 0.95, health: 100, boss: 1.15, iq: 0.95, learn: 0.4, explore: 0.15, pace: 0.9, chain: 0.2, jitter: 0.22, punish: 0.5, adapt: 1, mercy: 0.5 },
};
// saves from before the rename
export const DIFFICULTY_ALIAS = { wanderer: 'peace', pilgrim: 'mid', penitent: 'lapse' };

/**
 * The final choice, made at the bell once the Abbot is broken. Both endings bring the dawn; they differ in what
 * Ren does with his teacher. `pick` is the sign / key that chooses it (palm = 1, fist = 3).
 */
export const CHOICE = {
  kicker: 'THE FOURTH BELL',
  title: 'Sorai kneels in the broken boundary.',
  text: 'SORAI · Ring it, and grief returns to every house below. I cannot carry it again.',
  options: [
    { id: 'bell', pick: 'red', key: '1', sign: 'Palm', name: 'Ring the bell', text: 'Strike the bell alone. The eclipse ends — and Sorai goes with the dark he made.' },
    { id: 'mercy', pick: 'guard', key: '3', sign: 'Fist', name: 'Offer your hand', text: 'Ring it together. Sorai must face the morning and the grief he tried to bury.' },
  ],
};
export const ENDINGS = {
  bell: {
    name: 'The Fourth Bell', title: 'The Fourth Bell', dur: 7.4,
    line: 'Ren rings the bell alone. The eclipse breaks, and Sorai fades with the dark. Dawn returns to Hinomori.',
    lines: [{ at: 3.2, who: 'REN', text: 'Goodbye, Master. I will remember for both of us.' }, { at: 5.4, who: 'KAGERO', text: 'Not bad, Ren. Next time, I win.' }],
    end: 'The bell rang once, clear across the valley. The shrine is quiet now, and so is its keeper.',
  },
  mercy: {
    name: 'Two Hands on the Rope', title: 'Two Hands on the Rope', dur: 8.2,
    line: 'Teacher and student ring the bell together. The eclipse breaks — and Sorai stays to face the morning.',
    lines: [{ at: 3.0, who: 'SORAI', text: 'I wanted no one to grieve. I forgot that grief is how we remember.' }, { at: 6.0, who: 'KAGERO', text: 'You spared him? ...Fine. Next time, I win.' }],
    end: 'Two hands on one rope. Sorai walks down the mountain at dawn, to every house he darkened.',
  },
};

export const RANKS = [
  { min: 6400, rank: 'S', text: 'The eclipse remembers your name.' },
  { min: 4400, rank: 'A', text: 'A pilgrim the mountain will not forget.' },
  { min: 3000, rank: 'B', text: 'The bell rang true.' },
  { min: 1600, rank: 'C', text: 'You climbed. That is enough, for tonight.' },
  { min: 0,    rank: 'D', text: 'The bell rang. Barely.' },
];

export const defaultStats = () => ({
  maxHealth: 100, regen: 1, cdMul: 1, dmgMul: 1, armor: 1, streakWindow: 5,
  perfectWindow: 0.6, blockEnergy: 16, perfectEnergy: 30, healOnKill: 0, sliceHits: 1,
});
