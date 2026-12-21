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
//   capAt   seconds of silent picture before the caption inks in (tension)   cap: 'high' rides the caption at the top
//   focus   0..1 x kept in frame on narrow phone screens (overrides the scene default)   sting: also 'silence' (audio drops out)
//   fx      optional: 'flash' (white lightning pop), 'shake' (short tremor), 'speed' (impact lines)
// Words wrapped in nothing special are emphasised automatically (bell, dawn, seal, door, key ...) by ui/story.js.

export const INTERLUDES = {
  // ---- cold open, within seconds of pressing Play: the world, the promise, the kite (paid off at dawn)
  hook: {
    kicker: 'HINOMORI', title: 'The Night the Names Went Out', tone: 'night',
    beats: [
      { scene: 'villageNight', dur: 4.4, focus: 0.55, cam: { from: [0.02, 0, 1.04], to: [-0.03, 0.01, 1.18] }, enter: 'fade', sting: 'hush',
        text: 'The sun went black at dusk. By midnight, Hinomori was forgetting its names.' },
      { scene: 'kiteGift', dur: 4.8, cam: { from: [0, 0, 1.0], to: [0, -0.01, 1.14] }, enter: 'wipe', sting: 'ink', capAt: 0.9,
        text: 'Little Tomo no longer knows whose kite it is. He will not let go of it.' },
      { scene: 'kiteGift', dur: 4.4, cam: { from: [0, -0.01, 1.14], to: [0, -0.05, 1.42] }, enter: 'cut', sting: 'silence', capAt: 1.1,
        text: { who: 'REN', text: 'Keep it safe, Tomo. I will come back for it.' } },
    ],
  },

  // ---- after the prologue (training camp), before Ren leaves the village
  names: {
    kicker: 'PROLOGUE', title: 'The Forgetting', tone: 'night',
    beats: [
      { scene: 'hollowDoor', dur: 4.6, cam: { from: [0.03, 0, 1.12], to: [-0.02, 0, 1.0] }, enter: 'fade', sting: 'hush', capAt: 0.6,
        text: 'Mrs. Aoi still lights her door every night. She can no longer say who for.' },
      { scene: 'eyesRen', dur: 3.8, cam: { from: [0, 0.01, 1.0], to: [0, -0.01, 1.14] }, enter: 'iris', sting: 'toll',
        text: { who: 'REN', text: 'If the bell stays silent, they forget themselves forever.' } },
      { scene: 'mountainBell', dur: 5.4, cam: { from: [0, 0, 1.0], to: [0, 0.55, 1.0] }, enter: 'slide', sting: 'swell', capAt: 1.2,
        text: 'Master Sorai climbed to ring it. The bell never rang. Dawn is the only deadline left.' },
    ],
  },

  // ---- act callbacks: Mrs. Aoi's lit door and Ren's kite, once per act (short, skippable)
  woods: {
    kicker: 'ACT I', title: 'The Cedar Path', tone: 'night',
    beats: [
      { scene: 'farDoor1', dur: 5.6, focus: 0.52, cam: { from: [0.02, 0, 1.02], to: [-0.02, 0.01, 1.14] }, enter: 'fade', sting: 'hush', capAt: 1.4,
        text: 'From the ridge, one door still glowed in the valley. Ren touched the kite string and kept walking.' },
    ],
  },
  roadside: {
    kicker: 'ACT II', title: 'The Pilgrim\u2019s Road', tone: 'ash',
    beats: [
      { scene: 'farDoor2', dur: 5.8, focus: 0.52, cam: { from: [0.02, 0, 1.02], to: [-0.02, 0.01, 1.14] }, enter: 'fade', sting: 'hush', capAt: 1.6,
        text: 'Below, the valley had gone dark. Mrs. Aoi\u2019s lamp still burned, smaller now. The string tugged him on.' },
    ],
  },
  ember: {
    kicker: 'ACT III', title: 'One Lamp Left', tone: 'ash',
    beats: [
      { scene: 'farDoor3', dur: 5.4, focus: 0.52, cam: { from: [0.02, 0, 1.0], to: [-0.02, 0.01, 1.18] }, enter: 'fade', sting: 'silence', capAt: 1.8,
        text: 'Her lamp was an ember now. The kite had torn. The string was a thread.' },
      { scene: 'eyesRen', dur: 3.6, cam: { from: [0, 0.01, 1.0], to: [0, -0.01, 1.12] }, enter: 'cut', sting: 'toll', capAt: 0.5,
        text: { who: 'REN', text: 'Hold on, Mrs. Aoi. Keep the door lit.' } },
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
          { scene: 'eyesKagero', focus: 0.54, cam: { from: [0, 0, 1.0], to: [0, 0, 1.1] } },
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
      { scene: 'doorKnock', dur: 4.0, cam: { from: [0, 0.02, 1.0], to: [0, -0.01, 1.16] }, enter: 'wipe', sting: 'rumble', fx: 'shake',
        text: 'Behind it, four keepers became one hunger. One kept the latch.' },
      { scene: 'eyesRen', dur: 4.2, cam: { from: [0, 0.01, 1.0], to: [0, -0.01, 1.16] }, enter: 'cut', sting: 'silence', capAt: 0.9,
        text: { who: 'REN', text: 'He never trained me. He kept me. Every lock I opened, he wanted open.' } },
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
      { scene: 'graveSorai', dur: 4.2, cam: { from: [-0.02, 0, 1.15], to: [0.02, 0, 1.0] }, enter: 'wipe', sting: 'ink',
        text: 'Sorai buried his family once. He swore no one would weep again.' },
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
          { scene: 'eyesKageroL', focus: 0.46, cam: { from: [0, 0, 1.0], to: [0, 0, 1.1] } },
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
      { scene: 'closeSorai', dur: 3.8, cam: { from: [-0.02, 0, 1.0], to: [0.02, 0, 1.12] }, enter: 'fade', sting: 'hush',
        text: { who: 'SORAI', text: 'I only wanted them to stop hurting. Was that so wrong?' } },
      { split: [
          { scene: 'bellStrike', cam: { from: [0, 0, 1.0], to: [0.02, 0, 1.12] } },
          { scene: 'handOpen', cam: { from: [0, 0, 1.12], to: [-0.02, 0, 1.0] } },
        ], dur: 3.6, enter: 'slide', sting: 'swell',
        text: 'Strike it alone. Or hold out your hand.' },
    ],
  },

  // ---- ending: ring the bell alone (the cost: Sorai is gone, and the village does not know to mourn him)
  end_bell: {
    kicker: 'ENDING', title: 'The Fourth Bell', tone: 'dawn',
    beats: [
      { scene: 'dawnBell', dur: 3.8, cam: { from: [0, 0.02, 1.0], to: [0, 0, 1.14] }, enter: 'fade', sting: 'toll',
        text: 'One strike. The black sun cracks, and light comes home.' },
      { scene: 'ashFade', dur: 4.2, focus: 0.5, cam: { from: [0.02, 0, 1.12], to: [-0.01, 0, 1.0] }, enter: 'iris', sting: 'dawn',
        text: { who: 'REN', text: 'Goodbye, Master. I will remember for both of us.' } },
      { scene: 'dawnAlone', dur: 5.6, focus: 0.5, cam: { from: [0.02, 0, 1.06], to: [-0.01, 0, 1.0] }, enter: 'wipe', sting: 'dawn', capAt: 0.7,
        text: 'Mrs. Aoi looked up from her door. Tomo ran down the road with the kite and said one word: Ren.' },
      { scene: 'dawnAlone', dur: 7.0, focus: 0.5, cam: { from: [0.0, -0.02, 1.2], to: [0.03, -0.2, 1.62] }, enter: 'cut', sting: 'silence', capAt: 1.0,
        text: 'Every house woke to a name. One house stayed dark. No one remembers whose. Ren does.' },
      { scene: 'closeRen', dur: 5.4, cam: { from: [0, 0, 1.12], to: [0, 0, 1.0] }, enter: 'fade', sting: 'hush',
        text: 'He walks down alone, carrying every name the valley lost. And one it will never ask for.' },
    ],
  },

  // ---- ending: offer your hand (the cost: Sorai lives, and has to stand among the graves)
  end_mercy: {
    kicker: 'ENDING', title: 'Two Hands on the Rope', tone: 'dawn',
    beats: [
      { scene: 'twoHands', dur: 4.4, cam: { from: [0.02, 0.01, 1.1], to: [-0.01, 0, 1.0] }, enter: 'fade', sting: 'swell',
        text: 'Two hands on one rope. The bell rings across the valley.' },
      { scene: 'dawnRoad', dur: 4.4, cam: { from: [-0.02, 0, 1.0], to: [0.02, 0, 1.12] }, enter: 'wipe', sting: 'dawn',
        text: { who: 'SORAI', text: 'I forgot that grief is the shape love leaves behind.' } },
      { scene: 'dawnTogether', dur: 6.8, cam: { from: [0.02, 0, 1.06], to: [-0.01, 0, 1.0] }, enter: 'wipe', sting: 'dawn', capAt: 0.7,
        text: 'Mrs. Aoi looked up from her door. Tomo ran down with the kite and said one word: Ren. Then he saw who walked beside him.' },
      { scene: 'dawnTogether', dur: 6.2, cam: { from: [0.0, -0.02, 1.2], to: [0.06, -0.12, 1.56] }, enter: 'cut', sting: 'hush', capAt: 1.0,
        text: 'Sorai lives. Now he must learn to stand where the graves are, and be forgiven slowly, or not at all.' },
    ],
  },
};

// where each interlude plays. chapter: when that chapter begins. choice: when the bell choice is about to appear.
// ending: the epilogue of that ending (the dawn flyover follows it).
export const TRIGGERS = {
  chapter: { train: 'hook', wake: 'names', forestGate: 'woods', boon0: 'brothers', boon1: 'door', stairGate: 'roadside', reveal: 'ember', boon2: 'promise', stairs: 'hold', summitWalk: 'summit' },
  choice: 'rope',
  ending: { bell: 'end_bell', mercy: 'end_mercy' },
};

export const beatDur = (it) => it.beats.reduce((s, b) => s + b.dur, 0);
