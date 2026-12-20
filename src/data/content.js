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

// `rounds`: every boss is a single round now (phases still sharpen the attacks as health drops; no break between them).
export const ENEMIES = {
  beast: {
    name: 'THE FOURFOLD BEAST', element: 'FIRE', hue: '#ff5a2a', kanji: '炎', epithet: 'Four souls, one hunger. Its tails multiply as it burns.', hp: 5700, rounds: 1, shield: 0, poise: 340, first: 3.5,
    phaseNames: ['I / PACK', 'II / PACK', 'III / PACK'],
    pattern: ['rapture', 'descent'], intervals: [0, 3.3, 2.8, 2.3],
  },
  rival: {
    name: 'KAGERO, THE SHADOW HEIR', element: 'LIGHTNING', hue: '#5ac8ff', kanji: '雷', epithet: 'He strikes before the thunder lands. Guard early.', hp: 3500, rounds: 1, shield: 0, poise: 190, execution: true, execThreshold: 0.35, first: 3.8,
    phaseNames: ['I / BLADE', 'II / CLONES', 'III / STORM EYES'],
    pattern: ['dash', 'rapture', 'dash', 'cleave'], intervals: [0, 3.5, 2.9, 2.4],
  },
  warden: {
    name: 'THE LANTERN WARDEN', element: 'SPIRIT JADE', hue: '#40ff9a', kanji: '翠', epithet: 'Keeper of the stair. Break the lantern shield first.', hp: 5700, rounds: 1, shield: 380, poise: 300, first: 3.3,
    phaseNames: ['I / GUARDED', 'II / GUARDED', 'III / BROKEN'],
    pattern: ['sweep', 'cleave', 'sweep', 'descent'], intervals: [0, 3.1, 2.6, 2.2],
  },
  abbot: {
    name: 'THE HOLLOW ABBOT', element: 'VOID', hue: '#b060ff', kanji: '虚', epithet: 'He called the eclipse. Ring the bell before dawn.', hp: 6700, rounds: 1, shield: 0, poise: 400, first: 3.0,
    phaseNames: ['I / VESSEL', 'II / VEIL', 'III / HOLLOW'],
    pattern: ['descent', 'cleave'], intervals: [0, 2.9, 2.4, 2.0],
  },
};

// The story in acts. Each act opens with an interlude (cut to black, chapter title, one narrated line that links the
// last scene to the next) so the run reads as one story rather than a list of levels. ACT_OF maps every chapter to its act.
// The story, told by a narrator in acts. Each act opens with a cinematic: the camera flies over the place where it
// happens while the storyteller reads `lines` (subtitled). ACT_OF maps every chapter to its act; a card plays the
// first time a run reaches a new act. `shot` names the camera move in render/stage.js (CINE_SHOTS).
// Lines are narration (a string) or speech ({ who, text }). The number of lines per act is load-bearing: the shots in
// render/cinema.js are pinned to line indices. Keep every line short (about 14 words) and never repeat a fact.
export const ACTS = {
  prologue: { kicker: 'PROLOGUE', title: 'The Night the Sun Went Out', shot: 'village', lines: [
    'Hinomori. Midnight. The sun has gone black.',
    'At dawn, the whole village forgets its own names. Forever.',
    'Only the summit bell can end it. Master Sorai climbed at dusk to ring it. It never sounded.',
    'Ren is the last one who still remembers. Sorai’s last words to him: remember the hands.',
    'Five signs. One bell. One night.',
  ] },
  rival: { kicker: 'CHAPTER I', title: 'Kagero, the Shadow Heir', shot: 'gate', lines: [
    'Rain on the shrine gate. Someone he loves waits in the lightning.',
    'Kagero drops from the ridge. Sorai’s other student, and the only brother Ren has ever had.',
    { who: 'KAGERO', text: 'Turn back, Ren. Master Sorai said no one passes, and I have never once disobeyed him.' },
    { who: 'KAGERO', text: 'He is the only father either of us had. I would rather be your wall than your blade, but if you want the bell, go through me.' },
    { who: 'REN', text: 'We learned our first sign under one roof. Do not make me break it.' },
  ] },
  beast: { kicker: 'CHAPTER II', title: 'The Fourfold Beast', shot: 'beast', lines: [
    'Kagero’s charm is still warm in his fist. Over Ren’s heart, the childhood seal begins to burn.',
    { who: 'REN', text: 'The seal. Master said it would keep me safe. Why does it feel like a cage?' },
    'It was never a seal. It was a door, and something has been knocking for seventeen years.',
    { who: 'BEAST', text: 'FOUR SOULS. ONE HUNGER. SEVENTEEN YEARS IN YOUR CHEST. LET US OUT, SMALL FLAME.' },
  ] },
  warden: { kicker: 'CHAPTER III', title: 'The Lantern Warden', shot: 'stair', lines: [
    'The lantern stair. A hundred paper flames, burning for a dawn that never came.',
    'Hollowed villagers drift between them. Ren knows every face, and none knows his.',
    'Above, the bell. Close enough to touch the sky, and the hour is late.',
    { who: 'WARDEN', text: 'Sorai swore the eclipse would end all grief. I have guarded this stair a hundred years for that promise. You will not take it.' },
  ] },
  abbot: { kicker: 'FINAL CHAPTER', title: 'The Hollow Abbot', shot: 'summit', lines: [
    'Spirits pour down the stair. Kagero, bleeding, steps from the dark to hold them.',
    { who: 'KAGERO', text: 'Go, brother. I chose the wrong master once. Ring it.' },
    'The summit. A black sun, and the bell beneath it. Dawn is minutes away.',
    { who: 'SORAI', text: 'Welcome home, Ren. Seventeen years I waited for you to climb. You were never my student. You were my key.' },
  ] },
  dawn: { kicker: 'EPILOGUE', title: 'Dawn', shot: 'dawn', lines: [
    'One strike of the bell.',
    'The black sun cracks. Light comes home to Hinomori, and names with it.',
    'Below, Mrs. Aoi looks up. Tomo, remembering, says one word: Ren.',
  ] },
};
export const ACT_OF = { train: 'prologue', wake: 'prologue', forestGate: 'prologue', forestRun: 'prologue', rival: 'rival', boon0: 'rival', beast: 'beast', boon1: 'beast',
  stairGate: 'beast', approach: 'beast', reveal: 'warden', warden: 'warden', boon2: 'warden', stairs: 'warden', summitWalk: 'abbot', meditate: 'abbot', final: 'abbot', epilogue: 'dawn' };

export const CHAPTERS = [
  { id: 'train', kind: 'tutorial', level: 1, title: 'Training Camp' },
  { id: 'wake', kind: 'story', level: 1, title: 'The Night the Sun Went Out', dur: 9.2,
    line: 'HINOMORI · Midnight. Dawn is the deadline. By then the village forgets itself forever.',
    lines: [
      { at: 3.8, who: 'REN', text: 'Then I climb. Five signs. One bell. No one else is coming.' },
    ] },
  { id: 'forestGate', kind: 'gate', level: 1, title: 'The Cedar Path',
    line: 'Mrs. Aoi stands at her door. Tomo clutches the kite Ren made him. Neither sees him.',
    lines: [{ at: 4, who: 'REN', text: 'Mrs. Aoi. Tomo. Hold on to my name. I will bring yours back.' }] },
  { id: 'forestRun', kind: 'waves', level: 2, title: 'The Whispering Woods', waves: ['hollow', 'hollow', 'swift'], lead: 2.9,
    lines: [{ at: 0.5, who: 'FLAME', text: 'Husks of the eclipse, once your neighbours. Banish them, or they follow you up.' }] },
  { id: 'rival', kind: 'boss', enemy: 'rival', level: 2, title: 'Kagero, the Shadow Heir',
    line: 'KAGERO · Show me the hands Sorai gave you. Let me see if they are worth the bell.',
    lines: [
      { at: 4.6, who: 'KAGERO', text: 'Lightning does not wait, Ren. Neither does regret. Guard early.' },
      { at: 9.5, who: 'FLAME', text: 'Shield his blade. Sever his clones. Break his poise.' },
    ] ,
    defeat: { kanji: '雷', title: 'HEAVEN\u2019S LAST THUNDER' },
    defeatDur: 9,
    defeatLines: [
      { at: 0.6, who: 'KAGERO', text: 'Sorai feeds the guardians to the eclipse. I was next. I served a man who was eating us.' },
      { at: 3.4, who: 'KAGERO', text: 'I chose his order over you. Never again. Take my charm. It was my mother’s.' },
      { at: 6.6, who: 'REN', text: 'Rest, brother. I will end it for both of us.' },
    ] },
  { id: 'boon0', kind: 'boon', level: 2, title: 'The Fallen Charm', line: 'Kagero leaves you his charm. Choose its gift.' },
  { id: 'beast', kind: 'boss', enemy: 'beast', level: 2, title: 'The Fourfold Beast',
    line: 'BEAST · WE HAVE WAITED SEVENTEEN YEARS. BURN WITH US.',
    lines: [
      { at: 4, who: 'FLAME', text: 'It strikes twice. Shield its Roar at the last moment, Ren, or the climb ends here.' },
      { at: 8.5, who: 'FLAME', text: 'Hold on, Ren. Hurt it enough, then seal it back.' },
    ] ,
    defeat: { kanji: '獣', title: 'THE BEAST IS LAID TO REST' },
    defeatDur: 8.5,
    defeatLines: [
      { at: 0.8, who: 'BEAST', text: 'Warm... the cold is gone. We are going home. Beware the one who made us hungry.' },
      { at: 3.4, who: 'REN', text: 'Four souls, taken by Sorai. Why would he seal them in me?' },
      { at: 5.8, who: 'FLAME', text: 'To ripen them. He needs you whole at the bell. That is why you were spared the fire.' },
    ] },
  { id: 'boon1', kind: 'boon', level: 2, title: 'A Quiet Lantern', line: 'A lantern burns at the roadside. Rest, and choose a gift.' },
  { id: 'stairGate', kind: 'gate', level: 2, title: 'The Pilgrim’s Road',
    line: 'KAGERO · (from the dark) The eclipse is no accident, Ren.',
    lines: [{ at: 4.5, who: 'KAGERO', text: 'Sorai made it. Ring the bell and it ends. He fears that, and he is waiting for you.' }] },
  { id: 'approach', kind: 'waves', level: 2, title: 'The Pilgrim’s Road', waves: ['armored'], lead: 1.9,
    lines: [{ at: 0.5, who: 'FLAME', text: 'Armour resists Fireball. Crack it with Singularity, and do not stop. Dawn will not wait.' }] },
  { id: 'reveal', kind: 'story', level: 3, title: 'The Shrine Above', dur: 5.4,
    line: 'The Lantern Warden bars the stair.',
    lines: [{ at: 2.6, who: 'REN', text: 'Warden. Sorai lied to you, as he lied to me. Step aside.' }] },
  { id: 'warden', kind: 'boss', enemy: 'warden', level: 3, title: 'The Lantern Warden',
    line: 'WARDEN · A hundred years I kept this stair. The promise is all I have left.',
    lines: [
      { at: 4.5, who: 'REN', text: 'He fed Kagero to the dark. He will feed you to it too.' },
      { at: 9, who: 'FLAME', text: 'Break its lantern shield with Sever or Singularity. Fireball only scorches paper.' },
    ] ,
    defeat: { kanji: '灯', title: 'THE WARDEN GOES DARK' },
    defeatDur: 8.5,
    defeatLines: [
      { at: 0.7, who: 'WARDEN', text: 'He swore the eclipse would return my keepers.' },
      { at: 3.4, who: 'WARDEN', text: 'These lanterns are empty. He lied. Go. He waits at the bell.' },
      { at: 6.4, who: 'REN', text: 'Rest, old keeper. Your light was real.' },
    ] },
  { id: 'boon2', kind: 'boon', level: 3, title: 'The Last Lantern', line: 'One last gift before the summit.' },
  { id: 'stairs', kind: 'waves', level: 3, title: 'Stair Wraiths', waves: ['hollow', 'swift', 'armored', 'swift'], lead: 1.25,
    lines: [{ at: 0.8, who: 'KAGERO', text: 'Go, Ren! I will hold them off. Do not you dare turn around.' }] },
  { id: 'summitWalk', kind: 'story', level: 3, title: 'The Pilgrim’s Stair', dur: 2.1 },
  { id: 'meditate', kind: 'story', level: 3, title: 'The Summit Shrine', dur: 8.5, landingAt: 3.65,
    lines: [
      { at: 0.8, who: 'SORAI', text: 'Five signs, five locks. You were never my student, Ren. You are the key to the dawn I mean to bury.' },
      { at: 5.2, who: 'SORAI', text: 'Give me the four souls I ripened in you, and I will let you sleep.' },
    ] },
  { id: 'final', kind: 'boss', enemy: 'abbot', level: 3, title: 'The Hollow Abbot',
    line: 'SORAI · In the dark, no one weeps. Let me give the world that mercy.',
    lines: [
      { at: 4.5, who: 'REN', text: 'Then I bring the dawn, Master. Even against you. Especially against you.' },
      { at: 9, who: 'SORAI', text: 'Every name is a wound, child. Tonight I close them all, as no one closed mine.' },
    ] },
  // the epilogue is told one of two ways, chosen by the player at the bell (ENDINGS below)
  { id: 'epilogue', kind: 'story', level: 3, title: 'The Fourth Bell', dur: 6.2,
    line: 'Ren rings the bell. The eclipse breaks, and dawn returns to Hinomori at last.',
    lines: [{ at: 3.4, who: 'KAGERO', text: 'Not bad, Ren. Next time, I win. Now go home.' }] },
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
  text: 'SORAI · Ring it, and grief floods back into every house below. I buried my family under this sun. I cannot bury them twice. Strike it alone and I fade with the dark. Offer your hand, and I must live to face the morning. The dawn comes either way. Decide what it costs.',
  options: [
    { id: 'bell', pick: 'red', key: '1', sign: 'Palm', name: 'Ring the bell', text: 'Strike the bell alone. Dawn is clean and quiet, and Sorai is gone with the dark he made.' },
    { id: 'mercy', pick: 'guard', key: '3', sign: 'Fist', name: 'Offer your hand', text: 'Ring it together. Sorai lives, and must face the grief he tried to bury. It will not be easy.' },
  ],
};
export const ENDINGS = {
  bell: {
    name: 'The Fourth Bell', title: 'The Fourth Bell', dur: 7.4,
    line: 'Ren rings the bell alone. The eclipse breaks, and Sorai fades with the dark. Dawn returns to Hinomori.',
    lines: [{ at: 3.2, who: 'REN', text: 'Goodbye, Master. You taught me to remember. I will remember for both of us.' }, { at: 5.4, who: 'KAGERO', text: 'Not bad, Ren. Next time, I win.' }],
    end: 'The bell rang once, clear across the valley. The shrine is quiet now, and so is its keeper.',
  },
  mercy: {
    name: 'Two Hands on the Rope', title: 'Two Hands on the Rope', dur: 8.2,
    line: 'Teacher and student ring the bell together. The eclipse breaks — and Sorai stays to face the morning.',
    lines: [{ at: 3.0, who: 'SORAI', text: 'I wanted no one to grieve. I forgot that grief is the shape love leaves behind.' }, { at: 6.0, who: 'KAGERO', text: 'You spared him? ...Fine. Next time, I win.' }],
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
