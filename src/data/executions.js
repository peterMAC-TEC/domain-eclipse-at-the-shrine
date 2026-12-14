// Boss executions: data-driven cinematic timelines.
//
// An execution becomes available only when the boss is below `execThreshold` health AND its poise is
// broken (see Game.executionReady). The player picks one by casting its `trigger` sign.
//
// Beats are fired in order by the rules engine (Game.stepExecution) on the execution's own clock.
//   at      seconds from the start of the execution (the clock pauses while an input beat waits)
//   id      beat name: also the renderer's VFX cue unless `vfx` says otherwise
//   cam     camera shot for the director (see Stage.execShot)
//   vfx     visual cue (Stage.execVfx)
//   audio   sound cue(s) (audio manifest cue keys; procedural fallback in GameAudio.playInner)
//   anim    boss animation clip (logical name from character-manifest.json) played when a GLB rig is loaded
//   text    subtitle line
//   type    'input' pauses the timeline until the player performs `sign` inside `window` seconds;
//           inside `perfect` seconds it grades as a perfect ritual. `onFail: 'break'` lets the boss escape.
//   id 'end' finishes the execution: the boss dies exactly once and the reward is granted once.
//
// Only Kagero's two executions are authored for the vertical slice; the controller is boss-agnostic.

export const EXECUTIONS = {
  kagero_elemental: {
    id: 'kagero_elemental', boss: 'rival', cls: 'elemental', trigger: 'guard',
    name: 'Heaven’s Last Thunder', kanji: '雷',
    blurb: 'Catch his blade between two seals and send the lightning home.',
    protect: 1.4,
    reward: { id: 'lightning', name: 'Lightning Fragment', color: '#4ab8ff' },
    beats: [
      { at: 0.0, id: 'catch', cam: 'catch', vfx: 'seals', audio: 'sealCatch', anim: 'execCaught', text: 'Two golden seals close on Kagero’s blade.' },
      { at: 1.2, id: 'freeze', cam: 'freeze', vfx: 'rainFreeze', audio: 'silence' },
      { at: 2.1, id: 'ritual', type: 'input', cam: 'ritual', sign: 'slash', window: 3.2, perfect: 1.0, onFail: 'break', audio: 'execPrompt', text: 'Sever — finish the ritual.' },
      { at: 2.2, id: 'reverse', cam: 'blade', vfx: 'lightningReverse', audio: 'thunderReverse' },
      { at: 3.6, id: 'collapse', cam: 'pullback', vfx: 'afterimagesCollapse', audio: 'afterimage', anim: 'execStruggle' },
      { at: 5.0, id: 'impact', cam: 'impact', vfx: 'goldenPulse', audio: 'goldenPulse', anim: 'execKneel' },
      { at: 5.9, id: 'release', cam: 'orbit', vfx: 'dissolve', audio: ['release', 'dissolve'], anim: 'dissolve' },
      { at: 8.4, id: 'final', cam: 'sword', vfx: 'swordUpright', audio: 'lastSpark', text: 'One last spark runs down the blade.' },
      { at: 10.8, id: 'end' },
    ],
  },
  kagero_standard: {
    id: 'kagero_standard', boss: 'rival', cls: 'standard', trigger: 'slash',
    name: 'Seal Breaker', kanji: '断',
    blurb: 'Cut through his guard and push the seal through him.',
    protect: 1.0,
    reward: { id: 'lightning', name: 'Lightning Fragment', color: '#4ab8ff' },
    beats: [
      { at: 0.0, id: 'cut', cam: 'impact', vfx: 'cutThrough', audio: 'sealCatch', anim: 'hit', text: 'Your palm-blade cuts through his guard.' },
      { at: 1.0, id: 'ritual', type: 'input', cam: 'ritual', sign: 'red', window: 3.0, perfect: 0.9, onFail: 'break', audio: 'execPrompt', text: 'Fireball — drive the seal home.' },
      { at: 1.1, id: 'push', cam: 'pullback', vfx: 'sealPush', audio: 'thunderReverse' },
      { at: 2.6, id: 'impact', cam: 'impact', vfx: 'goldenPulse', audio: 'goldenPulse' },
      { at: 3.4, id: 'release', cam: 'orbit', vfx: 'dissolve', audio: ['release', 'dissolve'], anim: 'dissolve' },
      { at: 5.8, id: 'final', cam: 'sword', vfx: 'swordUpright', audio: 'lastSpark' },
      { at: 7.8, id: 'end' },
    ],
  },
};

/** The execution a boss offers for a given trigger sign, if any. */
export function executionFor(bossKey, sign) {
  return Object.values(EXECUTIONS).find((e) => e.boss === bossKey && e.trigger === sign) || null;
}
export function executionsOf(bossKey) {
  return Object.values(EXECUTIONS).filter((e) => e.boss === bossKey);
}
