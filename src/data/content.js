// All tunable game content lives here: techniques, enemies, chapters, boons, difficulty.

export const TECHNIQUES = {
  // Gesture system v1.0 ("4 + 1"). Ids are internal and stable; names, signs and keys are what the player sees.
  red: {
    name: 'Fireball', key: '1', cost: 22, cooldown: 2.0, damage: 110, poise: 16, glyph: '✹', color: '#ff7a2a',
    sign: 'Open palm — hold to charge, thrust to launch', short: '✋ Open palm', blurb: 'Hold the palm to charge a bigger fireball (up to +60%), then thrust it forward. Either hand.',
  },
  blue: {
    name: 'Singularity', key: '2', cost: 30, cooldown: 4.6, damage: 150, poise: 14, glyph: '◉', color: '#5a9aff',
    sign: 'L — index finger and thumb', short: 'L-sign', blurb: 'A gravity sphere that pulls everything to its centre. Breaks shields and drags Kagero out of a Substitution.',
  },
  guard: {
    name: 'Shield', key: '3', cost: 15, cooldown: 2.4, damage: 0, poise: 0, glyph: '◇', color: '#5ad8c8',
    sign: 'Closed fist', short: '✊ Fist', blurb: 'An energy barrier around Ren. Raise it late for a Perfect Block and a counter.',
  },
  slash: {
    name: 'Sever', key: '4', cost: 11, cooldown: 0.9, damage: 62, poise: 22, glyph: '⟋', color: '#ffa0c8',
    sign: 'V — index and middle finger', short: '✌ V-sign', blurb: 'A supernatural slash that cuts through armour and Afterimages.',
  },
  domain: {
    name: 'Forbidden Seal', key: 'Space', cost: 0, cooldown: 30, damage: 0, poise: 0, glyph: '⟐', color: '#b060ff',
    sign: 'Diamond Seal — both hands, index tips and thumb tips touching', short: '◇ Diamond Seal (two hands)', blurb: 'Needs a full Seal. Opens the Forbidden Boundary: after a vulnerable startup the boss is restrained and its poise shattered.',
  },
};

// Enemy attacks. `lead` is the telegraph time before the strike lands.
export const ATTACKS = {
  cleave:  { name: 'Grave Cleave',   lead: 1.55, damage: 21, hint: 'Time your Shield' },
  descent: { name: 'Black Descent',  lead: 2.12, damage: 32, hint: 'Heavy — block or take a lot' },
  rapture: { name: 'Twin Rapture',   lead: 1.85, damage: 17, followUp: 0.84, followDamage: 14, hint: 'Two strikes — block the first, then again' },
  ward:    { name: 'Ashen Ward',     lead: 1.8,  damage: 15, hint: 'It will resist your favourite technique' },
  sweep:   { name: 'Lantern Sweep',  lead: 1.2,  damage: 18, hint: 'Fast — be ready' },
  toll:    { name: 'Eclipse Toll',   lead: 2.35, damage: 22, followUp: 1.05, followDamage: 30, hint: 'The second bell hits hardest' },
  dash:    { name: 'Lightning Dash', lead: 1.1,  damage: 16, hint: 'Very fast — guard early, or dodge (A / D) at the last moment' },
  mirage:  { name: 'Afterimage',     lead: 2.2,  damage: 34, counter: 'slash', hint: 'Only one of them is real — Sever cuts through' },
  splitter: { name: 'Heaven Splitter', lead: 2.3, damage: 30, hint: 'Huge horizontal slash — Shield late, or dodge' },
  stormfall: { name: 'Stormfall',    lead: 1.9,  damage: 26, counter: 'dodge', unblockable: true, hint: 'Lightning marks the ground — step out of the lit lanes (A / D)' },
  roar:    { name: 'Tailed Roar',    lead: 2.7,  damage: 40, perfectOnly: true, hint: 'Only a Perfect Block holds the line' },
};

export const WRAITHS = {
  hollow:  { name: 'Hollow Wraith',  hp: 83,  shield: 0, bite: 3.3, firstBite: 5.5, damage: 15, tag: '' },
  swift:   { name: 'Swift Wraith',   hp: 60,  shield: 0, bite: 2.1, firstBite: 3.8, damage: 11, tag: 'Fast' },
  armored: { name: 'Armored Wraith', hp: 90,  shield: 90, bite: 3.0, firstBite: 5.5, damage: 17, tag: 'Resists Fireball · use Singularity or Sever' },
};

export const ENEMIES = {
  beast: {
    name: 'THE FOURFOLD BEAST', element: 'FIRE', hue: '#ff5a2a', kanji: '炎', epithet: 'Four souls, one hunger. Its tails multiply as it burns.', hp: 2900, shield: 0, poise: 300, first: 3.15,
    phaseNames: ['I / PACK', 'II / PACK', 'III / PACK'],
    pattern: ['rapture', 'descent'], intervals: [0, 3.1, 2.55, 1.95],
  },
  rival: {
    name: 'KAGERO, THE SHADOW HEIR', element: 'LIGHTNING', hue: '#5ac8ff', kanji: '雷', epithet: 'He strikes before the thunder lands. Guard early.', hp: 2200, shield: 0, poise: 240, execution: true, execThreshold: 0.3, first: 2.6,
    phaseNames: ['I / BLADE', 'II / CLONES', 'III / STORM EYES'],
    pattern: ['dash', 'rapture', 'dash', 'cleave'], intervals: [0, 2.6, 2.1, 1.7],
  },
  warden: {
    name: 'THE LANTERN WARDEN', element: 'SPIRIT JADE', hue: '#40ff9a', kanji: '翠', epithet: 'Keeper of the stair. Break the lantern shield first.', hp: 2600, shield: 320, poise: 280, first: 2.5,
    phaseNames: ['I / GUARDED', 'II / GUARDED', 'III / BROKEN'],
    pattern: ['sweep', 'cleave', 'sweep', 'descent'], intervals: [0, 2.7, 2.3, 1.9],
  },
  abbot: {
    name: 'THE HOLLOW ABBOT', element: 'VOID', hue: '#b060ff', kanji: '虚', epithet: 'He called the eclipse. Ring the bell before dawn.', hp: 4200, shield: 0, poise: 380, first: 2.7,
    phaseNames: ['I / VESSEL', 'II / VEIL', 'III / HOLLOW'],
    pattern: ['descent', 'cleave'], intervals: [0, 3.1, 2.55, 1.95],
  },
};

export const CHAPTERS = [
  { id: 'wake', kind: 'story', level: 1, title: 'The Night the Sun Went Out', dur: 9.2,
    line: 'HINOMORI · The night of the eclipse. The ward bell has fallen silent.',
    lines: [
      { at: 3.4, who: 'REN', text: 'Sorai-sensei would never leave the bell unguarded.' },
      { at: 6.4, who: 'REN', text: 'Something rang it first. I have to climb.' },
    ] },
  { id: 'train', kind: 'tutorial', level: 1, title: 'The Lantern Flame',
    line: 'SORAI’S FLAME · Ren! Form the sign, strike. Then learn to guard.',
    lines: [{ at: 7, who: 'FLAME', text: 'Hands first, words later. The curse answers seals.' }] },
  { id: 'forestGate', kind: 'gate', level: 1, title: 'The Cedar Path',
    line: 'The villagers wander the road with hollow eyes. Nothing in them answers.',
    lines: [{ at: 4, who: 'REN', text: 'Mrs. Aoi... Tomo... What did this to you?' }] },
  { id: 'forestRun', kind: 'waves', level: 2, title: 'The Whispering Woods', waves: ['hollow', 'hollow', 'swift'], lead: 2.9,
    lines: [{ at: 0.5, who: 'FLAME', text: 'They are husks now. Banish them — gently.' }] },
  { id: 'rival', kind: 'boss', enemy: 'rival', level: 2, title: 'Kagero, the Shadow Heir',
    line: 'KAGERO · Still breathing, vessel? Sorai said you would not pass the gate.',
    lines: [
      { at: 4.2, who: 'REN', text: 'Kagero! We trained under the same roof!' },
      { at: 7.5, who: 'KAGERO', text: 'I trained beside a seal with a face. Step aside.' },
      { at: 7.5, who: 'KAGERO', text: 'You ran from the shrine, Ren. I stayed. Strength is all that holds this mountain up.' },
      { at: 12, who: 'FLAME', text: 'Break his poise, then end it. Shield catches his blade; Sever cuts through his Afterimages.' },
    ] ,
    defeat: { kanji: '雷', title: 'HEAVEN\u2019S LAST THUNDER' },
    defeatLines: [
      { at: 0.8, who: 'KAGERO', text: 'Master... I couldn\u2019t protect them.' },
      { at: 3.4, who: 'KAGERO', text: 'The guardians were never chosen, Ren. They were fed to the eclipse. I was next.' },
      { at: 6.2, who: 'REN', text: 'Then I climb for all of you.' },
    ] },
  { id: 'boon0', kind: 'boon', level: 2, title: 'The Fallen Charm', line: 'Kagero vanishes, leaving a charm in the dust. Take its gift.' },
  { id: 'beast', kind: 'boss', enemy: 'beast', level: 2, title: 'The Fourfold Beast',
    line: 'REN · The seal in my chest... it is burning. Something is waking up.',
    lines: [
      { at: 4, who: 'BEAST', text: 'FOUR TAILS. FOUR BELLS. LET ME OUT, SMALL FLAME.' },
      { at: 8, who: 'FLAME', text: 'Do not fight it blind, Ren. Block its Roar at the last breath.' },
    ] ,
    defeat: { kanji: '獣', title: 'THE BEAST IS LAID TO REST' },
    defeatLines: [
      { at: 1.2, who: 'FLAME', text: 'Four lives, one body. The old guardian finally sleeps.' },
      { at: 3.4, who: 'REN', text: 'Forgive us. The shrine will not forget you.' },
    ] },
  { id: 'boon1', kind: 'boon', level: 2, title: 'A Quiet Lantern', line: 'The Beast sinks back into the seal. A lantern burns at the roadside.' },
  { id: 'stairGate', kind: 'gate', level: 2, title: 'The Pilgrim’s Road',
    line: 'KAGERO · (from the dark) Sorai is not saving the village, Ren.',
    lines: [{ at: 4.5, who: 'KAGERO', text: 'He is emptying it. Ask him what the fourth bell is really for.' }] },
  { id: 'approach', kind: 'waves', level: 2, title: 'The Pilgrim’s Road', waves: ['armored'], lead: 1.9,
    lines: [{ at: 0.5, who: 'FLAME', text: 'Armored husks resist Fireball. Break them with Singularity.' }] },
  { id: 'reveal', kind: 'story', level: 3, title: 'The Shrine Above', dur: 5.4,
    line: 'The bell is still there. So is the thing guarding its silence.',
    lines: [{ at: 2.6, who: 'REN', text: 'The Warden... Sorai’s oldest guardian.' }] },
  { id: 'warden', kind: 'boss', enemy: 'warden', level: 3, title: 'The Lantern Warden',
    line: 'WARDEN · Sorai-sama promised me the Eclipse would end all grief.',
    lines: [
      { at: 4.5, who: 'REN', text: 'Grief is not something you delete. It is something you carry!' },
      { at: 9, who: 'FLAME', text: 'Crack the lantern shield. Then it kneels.' },
    ] ,
    defeat: { kanji: '灯', title: 'THE WARDEN GOES DARK' },
    defeatLines: [
      { at: 1.2, who: 'WARDEN', text: 'The light I kept... he made me hold it shut.' },
      { at: 3.4, who: 'REN', text: 'Then I will carry it up. Rest, old keeper.' },
    ] },
  { id: 'boon2', kind: 'boon', level: 3, title: 'The Last Lantern', line: 'One more gift before the stair.' },
  { id: 'stairs', kind: 'waves', level: 3, title: 'Stair Wraiths', waves: ['hollow', 'swift', 'armored', 'swift'], lead: 1.25,
    lines: [{ at: 0.8, who: 'KAGERO', text: 'Go, Ren. I will hold the stair behind you.' }] },
  { id: 'summitWalk', kind: 'story', level: 3, title: 'The Pilgrim’s Stair', dur: 2.1 },
  { id: 'meditate', kind: 'story', level: 3, title: 'The Summit Shrine', dur: 8.5, landingAt: 3.65,
    lines: [{ at: 0.8, who: 'SORAI', text: 'Ten years I carried you, Ren. Ten years to ripen the fourth tail.' }] },
  { id: 'final', kind: 'boss', enemy: 'abbot', level: 3, title: 'The Hollow Abbot',
    line: 'SORAI · The mountain let you climb. I decide what comes back down.',
    lines: [
      { at: 4.5, who: 'SORAI', text: 'The Eternal Eclipse spares everyone. No one weeps in the dark.' },
      { at: 9, who: 'REN', text: 'Then I will be the light you cannot hollow out. I do not run from my own heart!' },
    ] },
  { id: 'epilogue', kind: 'story', level: 3, title: 'The Fourth Bell', dur: 6.2,
    line: 'One strike of the bell. The eclipse finally breaks.',
    lines: [{ at: 3.4, who: 'KAGERO', text: 'Tch. Do not get cocky, vessel. Next time, I win.' }] },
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
  peace: { label: 'Peace', note: 'Relaxed: long warnings, extra health. Bosses mostly follow their script.', lead: 1.4, taken: 0.6, regen: 1.25, health: 140, boss: 0.85, iq: 0.15, learn: 0.1, explore: 1.2, pace: 1.3, chain: 0, jitter: 0, punish: 0 },
  mid:   { label: 'Mid',   note: 'The intended fight. Bosses learn your habits and punish them.',         lead: 1.0, taken: 1.0, regen: 1.0,  health: 100, boss: 1.0,  iq: 0.8,  learn: 0.3, explore: 0.3, pace: 0.95, chain: 0.16, jitter: 0.15, punish: 0.3 },
  lapse: { label: 'Lapse', note: 'Ruthless: short warnings, harder hits. Bosses play to win.',            lead: 0.84, taken: 1.3, regen: 0.9,  health: 100, boss: 1.2,  iq: 0.95, learn: 0.45, explore: 0.12, pace: 0.88, chain: 0.22, jitter: 0.25, punish: 0.55 },
};
// saves from before the rename
export const DIFFICULTY_ALIAS = { wanderer: 'peace', pilgrim: 'mid', penitent: 'lapse' };

export const RANKS = [
  { min: 6400, rank: 'S', text: 'The eclipse remembers your name.' },
  { min: 4400, rank: 'A', text: 'A pilgrim the mountain will not forget.' },
  { min: 3000, rank: 'B', text: 'The bell rang true.' },
  { min: 1600, rank: 'C', text: 'You climbed. That is enough, for tonight.' },
  { min: 0,    rank: 'D', text: 'The bell rang. Barely.' },
];

export const defaultStats = () => ({
  maxHealth: 100, regen: 1, cdMul: 1, dmgMul: 1, armor: 1, streakWindow: 5,
  perfectWindow: 0.45, blockEnergy: 12, perfectEnergy: 26, healOnKill: 0, sliceHits: 1,
});
