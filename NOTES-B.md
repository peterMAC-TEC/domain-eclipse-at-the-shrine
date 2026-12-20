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
