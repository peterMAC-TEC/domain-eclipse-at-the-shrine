// Story presentation data: who speaks (colour, emblem), where each chapter is on the mountain, the one-line objective,
// and the "place" shown on the chapter card. Text of the dialogue itself lives in content.js.

export const SPEAKERS = {
  REN:     { name: 'REN',     color: '#e8d5b0', emb: 'seal', kanji: '蓮', role: 'counts the names he keeps' },
  KAGERO:  { name: 'KAGERO',  color: '#5ac8ff', emb: 'bolt', kanji: '雷', role: 'gruff, loyal' },
  BEAST:   { name: 'FOURFOLD', color: '#ff6a30', emb: 'flame', kanji: '炎', role: 'four souls' },
  FLAME:   { name: 'FLAME',   color: '#ffb060', emb: 'ember', kanji: '火', role: 'the spirit in the seal' },
  WARDEN:  { name: 'WARDEN',  color: '#40ff9a', emb: 'lantern', kanji: '翠', role: 'keeps a lamp for Chie' },
  SORAI:   { name: 'SORAI',   color: '#b878ff', emb: 'void', kanji: '虚', role: 'gentle, formal' },
  ABBOT:   { name: 'SORAI',   color: '#b878ff', emb: 'void', kanji: '虚', role: 'gentle, formal' },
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

// Inline SVG emblems: they replace the kanji glyphs so nothing depends on a CJK font being installed (no tofu boxes).
const P = {
  bolt: '<path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.5h-5.8z"/>',
  flame: '<path d="M12 2c.8 4.2 6 6.2 6 12.2a6 6 0 0 1-12 0c0-3 1.8-4.6 3-7.2.9 1 1.6 2 1.8 3.2C11.6 8.6 12 5.6 12 2z"/>',
  ember: '<path d="M12 5c.6 3 4 4.4 4 8.4a4 4 0 0 1-8 0c0-2.2 1.3-3.2 2-5 .6.6 1 1.3 1.2 2.1C11.5 9.5 11.9 7.4 12 5z"/>',
  lantern: '<path d="M9 2.5h6v2h2.2v2.2H6.8V4.5H9zM7.5 8h9v9h-9zM9 18.5h6v2.5H9z"/>',
  void: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6z"/><circle cx="12" cy="12" r="2.4"/>',
  bell: '<path d="M12 2.5a1.4 1.4 0 0 1 1.4 1.4v.7c2.6.7 4.1 2.8 4.1 5.6v4l1.9 2.4v1H4.6v-1l1.9-2.4v-4c0-2.8 1.5-4.9 4.1-5.6v-.7A1.4 1.4 0 0 1 12 2.5zM10 20h4a2 2 0 0 1-4 0z"/>',
  seal: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/><circle cx="12" cy="12" r="3.2" fill="#0b0608"/>',
};
export const emblem = (key) => `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true">${P[key] || P.seal}</svg>`;
