// Story presentation data: who speaks (colour, emblem), where each chapter is on the mountain, the one-line objective,
// and the "place" shown on the chapter card. Text of the dialogue itself lives in content.js.

export const SPEAKERS = {
  REN:     { name: 'REN',     color: '#e8d5b0', kanji: '蓮', role: 'quiet, resolute' },
  KAGERO:  { name: 'KAGERO',  color: '#5ac8ff', kanji: '雷', role: 'proud, conflicted' },
  BEAST:   { name: 'FOURFOLD', color: '#ff6a30', kanji: '炎', role: 'four souls' },
  FLAME:   { name: 'FLAME',   color: '#ffb060', kanji: '火', role: 'the spirit in the seal' },
  WARDEN:  { name: 'WARDEN',  color: '#40ff9a', kanji: '翠', role: 'duty-bound' },
  SORAI:   { name: 'SORAI',   color: '#b878ff', kanji: '虚', role: 'calm, chilling' },
  ABBOT:   { name: 'SORAI',   color: '#b878ff', kanji: '虚', role: 'calm, chilling' },
  NARRATOR:{ name: '',        color: '#cfc3b8', kanji: '', role: '' },
};
export const speakerOf = (who) => SPEAKERS[String(who || '').toUpperCase()] || null;

// altitude: 0 (village) .. 1 (bell). Used by the ascent bar. mark: index of the guardian whose mark lights up.
export const PLACES = {
  train:      { place: 'Training Camp',        alt: 0,    objective: 'Learn the five signs' },
  wake:       { place: 'Hinomori Square',      alt: 0.02, objective: 'Reach the bell before dawn' },
  forestGate: { place: 'The Cedar Path',       alt: 0.1,  objective: 'Follow the road up the mountain' },
  forestRun:  { place: 'The Whispering Woods', alt: 0.2,  objective: 'Banish the husks. Reach the gate' },
  rival:      { place: 'The Shrine Gate',      alt: 0.3,  objective: 'Get past Kagero' },
  boon0:      { place: 'The Shrine Gate',      alt: 0.34, objective: 'Take Kagero’s charm' },
  beast:      { place: 'The Broken Ground',    alt: 0.42, objective: 'Seal the Fourfold Beast' },
  boon1:      { place: 'The Pilgrim’s Road',   alt: 0.48, objective: 'Rest. Choose a gift' },
  stairGate:  { place: 'The Pilgrim’s Road',   alt: 0.52, objective: 'Climb to the lantern stair' },
  approach:   { place: 'The Pilgrim’s Road',   alt: 0.58, objective: 'Break the armoured wraith' },
  reveal:     { place: 'The Lantern Stair',    alt: 0.64, objective: 'Climb the lantern stair' },
  warden:     { place: 'The Lantern Stair',    alt: 0.72, objective: 'Break the Warden’s lantern shield' },
  boon2:      { place: 'The Last Lantern',     alt: 0.76, objective: 'One last gift' },
  stairs:     { place: 'The Pilgrim’s Stair',  alt: 0.84, objective: 'Hold the stair. Kagero is behind you' },
  summitWalk: { place: 'The Summit',           alt: 0.92, objective: 'Reach the bell' },
  meditate:   { place: 'The Summit Shrine',    alt: 0.96, objective: 'Reach the bell' },
  final:      { place: 'The Bell',             alt: 0.98, objective: 'Ring the bell. End him with the Forbidden Seal' },
  epilogue:   { place: 'Dawn',                 alt: 1,    objective: '' },
};
// the four guardians on the ascent bar: [alt, kanji, hue, chapter id that defeats them]
export const MARKS = [[0.3, '雷', '#5ac8ff', 'rival'], [0.42, '炎', '#ff6a30', 'beast'], [0.72, '翠', '#40ff9a', 'warden'], [0.98, '虚', '#b878ff', 'final']];

// minimum on-screen time for a line of speech: 1.4 s plus 0.05 s per character
export const readTime = (text) => 1.4 + String(text || '').length * 0.05;
// words wrapped in *asterisks* are emphasised
export const emphasis = (s) => String(s).replace(/\*([^*]+)\*/g, '$1');
