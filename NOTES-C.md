# Agent C notes: story and cinematography

## What was built
- `src/render/cinema.js`: scene/shot system. Act scenes (`village`, `gate`, `beast`, `stair`, `summit`, `dawn`) are pinned to the narrated
  lines (a shot is a fraction of one line's reading time) and timed scenes (`wake`, `reveal`, `meditate`, `epilogue`, `finisher`) run on
  the chapter clock. Each shot: camera from/to or orbit, lens, roll (dutch), handheld sway, easing, per-actor tracks, cues, eyelid track.
- `src/render/stage.js`: `runScene`, `stageSceneActors`, `fireCue`, `endScene`, `demoCast`, eyelid blink (uses `uDim`), whip (`uSpeed`),
  letterbox bars for the fatality, bone-pose layer for Ren (`rise`, `bow`, `brace`, `cross` poses, breathing).
- `src/data/demo.js`: tutorial demonstration data for agent D (see its header).
- `src/data/content.js`: ACTS narration and chapter dialogue rewritten (text only, ids and numbers unchanged).

## Rig APIs wished for (agent B owns characters.js / actors.js)
Story poses are currently synthesised with bone offsets over Idle/Walk/Run. Authored clips would replace them. Logical names that
cinema.js/stage.js would use if they exist in `character-manifest.json` (all optional, fall back to the procedural layer):
- Ren: `wake` (lying, eyes opening, 3 s), `sitUp`, `standUp`, `breathe` (looping lying idle), `brace` (hand to chest), `crossSeal`
  (forearms crossed, hold), `ringBell` (two-handed rope pull), `turn`.
- Kagero: `draw` (slow sword draw, ~1.6 s, ends in ready stance), `land` (drop from height, crouch), `slashDown`, `guardStance` (back turned,
  blade low, for the stair), `walkSheathed`.
- Beast: `emerge` (rises out of ground), `roar`, `tailIgnite`.
- Warden: `lanternSwing`, `idleStaff`.
- Sorai/Abbot: `turnSlow`, `kneel` (mercy ending).
- `CharacterRig.poseBones(offsetsByBoneName)` that layers after the mixer and undoes itself next frame; stage.js now does that by hand
  in `applyBonePose/layerBonePose`. If B exposes it, replace those two methods with one call.
- A `rig.setEyelids(0..1)`/blink morph target would replace the full-frame `uDim` blink.

## Gotchas
- `playCine(name)` hides every actor the scene does not use and `stopCine()` restores them, so a skipped interlude can never leave
  an actor stranded. `endScene()` does the same for timed scenes (it runs the frame after the scene stops being active).
- Cues fire once per shot (set kept in the scene owner), only while their shot is current.
- Shot windows are derived from `Narrator.estimate` plus the 300 ms pause in `showInterlude`; if main.js changes those constants, update
  `readT` / `TITLE_T` in cinema.js. A slow voice only holds the last shot longer (it is clamped, never loops).

## Round 2 additions
- Stage cue `{do:'move', a:'ren', name:'draw'}` plays an Animator move (used: gate draw, finisher 'domain', dawn 'victory'). `demoCast` plays sign_* moves. Scene end releases held moves.
- Still wanted from B: a `wake`/lying-to-sitting move for Ren (rise pose is still a bone-offset layer in stage.js), a proper `brace` move for Ren at the gate, Kagero `draw` and `drop` moves usable via cues.
