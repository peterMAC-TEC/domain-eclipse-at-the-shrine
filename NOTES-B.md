# NOTES-B (characters & motion)

No interface changes are required elsewhere. Everything lives in files owned by agent B plus three new dev/runtime files:

- `src/render/motion.js` - pose dictionary, two-bone IK skeleton solver (`Skel`), planted-foot gait generator, springs, spring chains.
- `src/render/animator.js` - layered procedural animator (stance, gait, attack wind/strike, moves, procedural layer).
- `src/lab/rig-lab.js` + `rig-lab.html` (repo root) - dev-only lab: `/rig-lab.html`, drive with `window.__rl` (not part of the build).

Hooks other agents may care about
- `window.__rigs.ren` / `window.__rigs.kagero` -> `CharacterRig`; `.anim` is the Animator (`.pose`, `.moves`, `.atk`, `.debug`).
- `?legacyMotion` in the URL falls back to the stock Idle/Walk/Run mixer clips + the old swordPose offsets.
- stage.js contract is unchanged: `Rival.update` still reads `s.tg {key,p}`, `kick`, `hurt`, `s.stagger`, `s.execAnim`;
  it also reads `_recoilApplied` (x/z footwork offsets stage.js adds after update) to derive his walking speed.
- Pilgrim (Ren) derives walk speed from the real movement of his group between frames; `cineMotion === 'walk'` is only a fallback.

## Round 6: dialogue acting API (rig = `__rigs.ren` / `actor.rig`, a CharacterRig; the Animator is `rig.anim`)

- `rig.say(durSeconds, { intensity = 1, gesture = 'auto' })` speak for that long. The body acts it: syllable nods, head sway,
  breath lift, weight shift, alternating hand gestures. `gesture`: 'auto' | 'none' | 'open' | 'emphatic' | 'point' ('point'
  also plays the `point` emote). Ends by itself after `durSeconds` (real time); `rig.stopSay()` ends it early.
- `rig.listen(true | targetObject3D | false)` listening pose: head tilt, a small lean back, an occasional nod. With an
  Object3D (or an actor/rig) the head also turns to it. `rig.face(targetOrNull)` turns the head only (speaker looks at listener).
  Head turn is clamped to +/-1.0 rad yaw.
- Emotes are ordinary moves (`rig.play(name)` / cue `{do:'move', a:'ren', name}`): `bow` (2.6 s), `nod`, `shrug`, `point`,
  `clench` (fist at the chest), `handToChest` (held), `turnAway` (held, release by playing `idle`), `kneelDown` (held).
  Held moves are released with `rig.anim.release(name)`.
- Blinking: the GLB faces are textures with no eyelids, so there is no blink; the head micro-dip on syllables carries it.
- `wake` blends in over 0.5 s unless it is the first motion a Pilgrim is given (then instant, so a scene may start lying).
- Hollow villagers: `src/render/villagers.js`, hook in stage.js (`addVillagers` after the Ren GLB loads, `villagers.update(dt, renGroup)`,
  `setQuality`). 14 clones of the Ren rig (6 on low, 10 on medium), on the verges |x| 3.9..6.0 at z +9..-60, shared re-tinted materials.
