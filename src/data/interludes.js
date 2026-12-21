// Story interludes: short silent motion-comic cutscenes that play at natural story breaks (no voiceover).
// Pure data. The art for each `scene` key lives in ../ui/panel-art.js, the player in ../ui/panels.js.
// To change wording, edit `text` below. To retime a beat, edit `dur` (seconds). Every interlude runs 8-24 s and is skippable.
//
// beat fields
//   scene   key of a painted scene in panel-art.js           (or `split: [paneA, paneB]` for a two-panel manga spread)
//   dur     seconds on screen
//   cam     { from: [x, y, zoom], to: [x, y, zoom] }  slow pan (x, y in panel widths / heights) and zoom (1 = full frame)
//   enter   how the beat arrives: 'fade' | 'wipe' | 'slide' | 'iris' | 'cut'
//   text    ink caption: a string (narration) or { who, text } (a speaker plate: REN, KAGERO, SORAI ...)
//   sting   audio cue played as the beat lands: 'hush' | 'toll' | 'ink' | 'rumble' | 'swell' | 'reveal' | 'betrayal' | 'dawn'
//   fx      optional: 'flash' (white lightning pop), 'shake' (short tremor), 'speed' (impact lines)
// Words wrapped in nothing special are emphasised automatically (bell, dawn, seal, door, key ...) by ui/story.js.

export const INTERLUDES = {
  // ---- after the prologue (training camp), before Ren leaves the village
  names: {
    kicker: 'PROLOGUE', title: 'The Forgetting', tone: 'night',
    beats: [
      { scene: 'villageNight', dur: 4.8, cam: { from: [0.02, 0, 1.04], to: [-0.03, 0.01, 1.2] }, enter: 'fade', sting: 'hush',
        text: 'The sun went black at dusk. Since then, Hinomori has been forgetting its names.' },
      { scene: 'hollowDoor', dur: 4.5, cam: { from: [0.03, 0, 1.12], to: [-0.02, 0, 1.0] }, enter: 'wipe', sting: 'ink',
        text: 'Mrs. Aoi still lights her door every night. She can no longer say who for.' },
      { scene: 'eyesRen', dur: 3.8, cam: { from: [0, 0.01, 1.0], to: [0, -0.01, 1.14] }, enter: 'iris', sting: 'toll',
        text: { who: 'REN', text: 'If the bell stays silent, they forget themselves forever.' } },
      { scene: 'mountainBell', dur: 5.3, cam: { from: [0, 0, 1.0], to: [0, 0.55, 1.0] }, enter: 'slide', sting: 'swell',
        text: 'Master Sorai climbed to ring the bell. Dawn is the only deadline left. The bell never rang.' },
    ],
  },

  // ---- after Kagero falls (chapter I -> II): what he held back
  brothers: {
    kicker: 'CHAPTER I', title: 'What Kagero Held Back', tone: 'rain',
    beats: [
      { scene: 'homeHearth', dur: 4.0, cam: { from: [-0.03, 0, 1.05], to: [0.03, 0, 1.18] }, enter: 'fade', sting: 'ink',
        text: 'Sorai raised two orphans under one roof: Ren, and Kagero.' },
      { split: [
          { scene: 'kageroRidge', cam: { from: [0.03, 0, 1.2], to: [-0.02, 0, 1.06] } },
          { scene: 'eyesKagero', cam: { from: [0, 0, 1.0], to: [0, 0, 1.12] } },
        ], dur: 3.8, enter: 'wipe', sting: 'ink', fx: 'flash',
        text: 'Kagero obeyed in everything. Obedience was all he was given.' },
      { scene: 'closeKagero', dur: 3.8, cam: { from: [0.02, 0, 1.0], to: [-0.01, 0, 1.1] }, enter: 'iris', sting: 'ink',
        text: { who: 'KAGERO', text: 'I chose his order over you. I will not do it twice.' } },
      { scene: 'charmHand', dur: 4.4, cam: { from: [0.02, 0, 1.18], to: [-0.01, 0, 1.0] }, enter: 'iris', sting: 'toll',
        text: { who: 'KAGERO', text: 'Keep it on you. My mother said it brings the wearer home.' } },
    ],
  },

  // ---- after the Beast: the seal is a door and Ren is the key
  door: {
    kicker: 'CHAPTER II', title: 'The Seal Is a Door', tone: 'ember',
    beats: [
      { scene: 'sealChest', dur: 3.8, cam: { from: [0, 0, 1.0], to: [0, -0.02, 1.22] }, enter: 'fade', sting: 'hush',
        text: 'Seventeen years ago, Sorai pressed a seal to a child’s chest.' },
      // interactive: the story holds still until the player presses a palm to the seal and watches it act; only then does the line land
      { scene: 'sealChest', dur: 5.0, cam: { from: [0, -0.02, 1.22], to: [0, -0.04, 1.36] }, enter: 'cut', sting: 'rumble',
        hold: { at: 1.1, need: 1.5, prompt: 'Hold: press your palm to the seal' },
        text: { who: 'REN', text: 'It is warm. Like a hand pressing back from the other side.' } },
      { scene: 'doorKnock', dur: 4.0, cam: { from: [0, 0.02, 1.0], to: [0, -0.01, 1.16] }, enter: 'wipe', sting: 'rumble', fx: 'shake',
        text: 'Behind it, four keepers became one hunger. One kept the latch.' },
      { scene: 'keyRen', dur: 3.8, cam: { from: [0, 0.03, 1.12], to: [0, -0.01, 1.0] }, enter: 'iris', sting: 'reveal',
        text: 'A door needs a key. Sorai raised one.' },
    ],
  },

  // ---- after the Warden: Sorai's grief, the lie of the promise
  promise: {
    kicker: 'CHAPTER III', title: 'A Grief Without a Bottom', tone: 'ash',
    beats: [
      { scene: 'lanternStair', dur: 3.8, cam: { from: [0, 0.04, 1.0], to: [0, -0.02, 1.16] }, enter: 'fade', sting: 'hush',
        text: 'The Warden kept this stair for a promise: an end to all grief.' },
      { scene: 'graveSorai', dur: 5.3, cam: { from: [-0.02, 0, 1.15], to: [0.02, 0, 1.0] }, enter: 'wipe', sting: 'ink',
        text: 'Sorai buried a wife and a daughter in one week. He swore no one would weep like that again.' },
      { scene: 'hollowStair', dur: 3.9, cam: { from: [0.02, 0.01, 1.0], to: [-0.02, 0, 1.14] }, enter: 'slide', sting: 'betrayal',
        text: 'But the dead never return from the dark. Only the living forget.' },
    ],
  },

  // ---- chapter III stair: Kagero stays behind (grief beat, before the wraith waves)
  hold: {
    kicker: 'CHAPTER III', title: 'The Stair Holds One Man', tone: 'ash',
    beats: [
      { scene: 'hollowStair', dur: 4.2, cam: { from: [0, 0.01, 1.14], to: [0, 0, 1.0] }, enter: 'fade', sting: 'hush',
        text: 'The empty lanterns do not stay empty. What they held is climbing.' },
      { scene: 'kageroRidge', dur: 4.3, cam: { from: [0.03, 0, 1.2], to: [-0.02, 0, 1.06] }, enter: 'wipe', sting: 'rumble', fx: 'shake',
        text: 'Kagero planted himself on the third step, between Ren and the dark.' },
      { split: [
          { scene: 'eyesKageroL', cam: { from: [0, 0, 1.0], to: [0, 0, 1.1] } },
          { scene: 'charmHand', cam: { from: [0.02, 0, 1.1], to: [-0.02, 0, 1.0] } },
        ], dur: 4.2, enter: 'slide', sting: 'toll', fx: 'flash',
        text: { who: 'KAGERO', text: 'Go, brother. Ring it. I chose you once. I will choose you again.' } },
    ],
  },

  // ---- before the Abbot: the last step, the seal wakes
  summit: {
    kicker: 'THE SUMMIT', title: 'The Last Step', tone: 'void',
    beats: [
      { scene: 'mountainBell', dur: 4.6, cam: { from: [0, 0.55, 1.0], to: [0, 0.05, 1.0] }, enter: 'fade', sting: 'hush',
        text: 'A thousand steps behind him. One bell above. Silence all the way up.' },
      { scene: 'sealChest', dur: 4.6, cam: { from: [0, 0, 1.0], to: [0, -0.02, 1.2] }, enter: 'iris', sting: 'rumble',
        text: 'The seal on his chest is burning. It knows the man waiting at the top.' },
      { scene: 'eyesRen', dur: 3.6, cam: { from: [0, 0.01, 1.0], to: [0, -0.01, 1.14] }, enter: 'cut', sting: 'toll',
        text: { who: 'REN', text: 'Whatever you are, Master, I am coming up.' } },
    ],
  },

  // ---- before the final choice
  rope: {
    kicker: 'THE FOURTH BELL', title: 'Two Ways to Ring It', tone: 'void',
    beats: [
      { scene: 'bellRope', dur: 3.9, cam: { from: [0, 0.55, 1.0], to: [0, 0.04, 1.0] }, enter: 'fade', sting: 'toll',
        text: 'The Abbot is broken. The bell hangs still beneath the black sun.' },
      { scene: 'soraiKneel', dur: 3.8, cam: { from: [0.03, 0, 1.14], to: [-0.02, 0, 1.0] }, enter: 'wipe', sting: 'ink',
        text: { who: 'SORAI', text: 'Ring it, and grief returns to every house below.' } },
      { scene: 'closeSorai', dur: 6.6, cam: { from: [-0.02, 0, 1.0], to: [0.02, 0, 1.12] }, enter: 'fade', sting: 'hush',
        text: { who: 'SORAI', text: 'Mio would not sleep without her persimmon song. I have lost the second verse. Thirty years, and I cannot finish a lullaby.' } },
      { split: [
          { scene: 'bellStrike', cam: { from: [0, 0, 1.0], to: [0.02, 0, 1.12] } },
          { scene: 'handOpen', cam: { from: [0, 0, 1.12], to: [-0.02, 0, 1.0] } },
        ], dur: 3.6, enter: 'slide', sting: 'swell',
        text: 'Strike it alone. Or hold out your hand.' },
    ],
  },

  // ---- ending: ring the bell alone
  end_bell: {
    kicker: 'ENDING', title: 'The Fourth Bell', tone: 'dawn',
    beats: [
      { scene: 'dawnBell', dur: 4.2, cam: { from: [0, 0.02, 1.0], to: [0, 0, 1.14] }, enter: 'fade', sting: 'toll',
        text: 'One strike. The black sun cracks, and light comes home.' },
      { scene: 'ashFade', dur: 5.0, cam: { from: [0.02, 0, 1.12], to: [-0.01, 0, 1.0] }, enter: 'iris', sting: 'dawn',
        text: { who: 'REN', text: 'Goodbye, Master. I kept the second verse. I will sing it to the valley for you.' } },
      { scene: 'dawnNames', dur: 5.2, cam: { from: [0.02, 0, 1.12], to: [-0.01, 0, 1.0] }, enter: 'wipe', sting: 'dawn',
        text: 'Mrs. Aoi looked up from her door. Tomo, holding a paper kite, said one word: Ren.' },
      { scene: 'closeRen', dur: 4.0, cam: { from: [0, 0, 1.12], to: [0, 0, 1.0] }, enter: 'fade', sting: 'dawn',
        text: 'He walks down alone, carrying every name the valley lost.' },
    ],
  },

  // ---- ending: offer your hand
  end_mercy: {
    kicker: 'ENDING', title: 'Two Hands on the Rope', tone: 'dawn',
    beats: [
      { scene: 'twoHands', dur: 4.4, cam: { from: [0.02, 0.01, 1.1], to: [-0.01, 0, 1.0] }, enter: 'fade', sting: 'swell',
        text: 'Two hands on one rope. The bell rings across the valley.' },
      { scene: 'dawnRoad', dur: 6.0, cam: { from: [-0.02, 0, 1.0], to: [0.02, 0, 1.12] }, enter: 'wipe', sting: 'dawn',
        text: { who: 'REN', text: 'The second verse: the persimmon keeps the sun till morning. You sang it over my bed every night.' } },
      { scene: 'dawnNames', dur: 5.2, cam: { from: [0.02, 0, 1.12], to: [-0.01, 0, 1.0] }, enter: 'wipe', sting: 'dawn',
        text: 'Mrs. Aoi looked up from her door. Tomo, holding a paper kite, said one word: Ren.' },
    ],
  },
};

// where each interlude plays. chapter: when that chapter begins. choice: when the bell choice is about to appear.
// ending: the epilogue of that ending (the dawn flyover follows it).
export const TRIGGERS = {
  chapter: { wake: 'names', boon0: 'brothers', boon1: 'door', boon2: 'promise', stairs: 'hold', summitWalk: 'summit' },
  choice: 'rope',
  ending: { bell: 'end_bell', mercy: 'end_mercy' },
};

export const beatDur = (it) => it.beats.reduce((s, b) => s + b.dur, 0);
