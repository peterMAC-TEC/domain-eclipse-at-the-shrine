# DOMAIN — Asset Manifest

> Updated for **gesture system v1.0**: ✊ Shield · ✋ Fireball (hold to charge) · ✌ Sever · L Singularity · ◇ two-hand Diamond Seal = Forbidden Seal. Combos: Shield Burst, Black Star, Counter Slash, Inferno Cutter.

This file is the source of truth for every production asset: its ID, exact runtime path, what it must contain, how the game uses it, and where it has to come from.
The machine-readable versions are [`public/assets/audio/audio-manifest.json`](public/assets/audio/audio-manifest.json) and [`public/assets/characters/character-manifest.json`](public/assets/characters/character-manifest.json). The game reads those, so adding an asset needs no code changes.

## Current status: nothing has been acquired yet

| Area | Supplied | What the game uses today |
|---|---|---|
| Character models (GLB) | **0 / 6** | **TEMPORARY** procedural models built from primitives in `src/render/actors.js` and `src/render/hands.js` |
| Music | **0 / 18** | **TEMPORARY** procedural score synthesised live in `src/audio.js` (drone, taiko/koto/shamisen-style synthesis, per-chapter themes) |
| Ambience | **0 / 9** | **TEMPORARY** procedural wind and rain beds |
| Sound effects (incl. SFX_FIREBALL_CHARGE loop) | **0 / 74** | **TEMPORARY** procedural synth cue for every event |

No asset in this list has been downloaded, generated, bought or licensed. Every row below is a requirement, not a claim.
The Settings screen shows the live count (`Assets: 0/6 character models supplied, 0/100 audio files supplied — the rest use TEMPORARY procedural stand-ins`). The browser console also lists every missing file by its exact path.

## How to add an asset

1. Put the file at the **exact path** listed below. Runtime models go under `public/assets/characters/…`, audio under `public/assets/audio/…`.
2. In the JSON manifest, set that entry's `"status"` from `"missing"` to `"present"`.
3. Fill in a licence record (see the template at the end) and add the row to the **Licence register**.
4. Run `node tests/assets.mjs`. It fails if a file marked present is not on disk.
5. Open the game with `?probeAssets` to make the loaders try every file regardless of status. Check the console: a missing or unreadable file is reported and the game falls back, it never crashes.
6. Play the Kagero fight and the execution, and check the asset acceptance checklist (production pack §12).

## 1. Characters (GLB, glTF 2.0 binary)

**Technical requirements for every model:**
- Y-up, metres, forward axis as listed in the table.
- Feet at the origin, with the pivot at the root.
- A single skinned mesh or a few; no hidden or unused geometry.
- Hands not fused into sleeves.

**Formats and limits:**
- Textures must be embedded PNG, JPEG or WebP, 2048 px at most.
- The loader currently has **no Draco, meshopt or KTX2 decoders**, so geometry and textures must be uncompressed. Ask for those decoders to be added before using compressed exports.
- The loader scales each model to `targetHeight`, so the scale only needs to be internally consistent.

**Clip and socket names:** animation clip names and bone (socket) names must match **exactly**. A missing clip is reported in the console, and that move keeps the procedural pose.

| ID | Character | Exact runtime file | Height / forward | Replaces (TEMPORARY) | Priority | Recommended route |
|---|---|---|---|---|---|---|
| CHR_001 | Ren (cinematic body) | `public/assets/characters/ren/model/CHR_001_ren.glb` | 1.75 m / +Z | `pilgrim` | slice | **Commission** a character artist (original design from ART-PROMPTS §2). An AI image-to-3D model may only be used for blocking. |
| CHR_001_FP | Ren first-person arms | `public/assets/characters/ren/model/CHR_001_ren_fp_arms.glb` | — m / -Z | `hands` | slice | **Commission**, or derive from the Ren model: a first-person arms-only rig with hand-keyed sign poses. |
| CHR_002 | Kagero | `public/assets/characters/kagero/model/CHR_002_kagero.glb` | 3.4 m / +Z | `rival` | slice | **Commission** (hero boss). A marketplace samurai may be used only as a TEMPORARY blocking rig. |
| CHR_003 | Fourfold Beast | `public/assets/characters/fourfold-beast/model/CHR_003_fourfold_beast.glb` | 3.2 m / +Z | `beast` | full | Commission (full game) |
| CHR_004 | Lantern Warden | `public/assets/characters/lantern-warden/model/CHR_004_lantern_warden.glb` | 5.6 m / +Z | `warden` | full | Commission (full game) |
| CHR_005 | Sorai, the Hollow Abbot | `public/assets/characters/sorai/model/CHR_005_sorai.glb` | 5.8 m / +Z | `abbot` | full | Commission (full game) |

### Required animation clips and sockets (exact names)

**CHR_001 Ren (cinematic body)**: sockets `handR`→`hand_R`, `handL`→`hand_L`, `head`→`head`; budget about 30,000 triangles, textures 2 x 2048 or 4 x 1024, KTX2/WebP

| Logical name (code) | Clip name in GLB |
|---|---|
| `idle` | `Ren_Idle` |
| `walk` | `Ren_Walk` |
| `run` | `Ren_Run` |
| `turn` | `Ren_Turn` |
| `dodgeL` | `Ren_DodgeLeft` |
| `dodgeR` | `Ren_DodgeRight` |
| `dodgeBack` | `Ren_DodgeBack` |
| `land` | `Ren_Land` |
| `hit` | `Ren_Hit` |
| `stagger` | `Ren_Stagger` |
| `victory` | `Ren_Victory` |
| `death` | `Ren_Death` |
| `sign_red` | `Ren_Sign_Fireball` |
| `sign_blue` | `Ren_Sign_Singularity` |
| `sign_guard` | `Ren_Sign_Shield` |
| `sign_slash` | `Ren_Sign_Sever` |
| `sign_domain` | `Ren_Sign_DiamondSeal` |
| `domain` | `Ren_ForbiddenSeal` |
| `wake` | `Ren_Wake` |

**CHR_001_FP Ren first-person arms**: sockets `handR`→`hand_R`, `handL`→`hand_L`; budget about 12,000 triangles, textures 1 x 2048

| Logical name (code) | Clip name in GLB |
|---|---|
| `idle` | `RenFP_Idle` |
| `red` | `RenFP_Sign_Fireball` |
| `charge` | `RenFP_Fireball_Charge` |
| `blue` | `RenFP_Sign_Singularity` |
| `guard` | `RenFP_Sign_Shield` |
| `slash` | `RenFP_Sign_Sever` |
| `domain` | `RenFP_Sign_DiamondSeal` |
| `finisher` | `RenFP_Sign_CrossedSeal` |
| `combo` | `RenFP_ComboTransition` |
| `dodgeL` | `RenFP_DodgeLeft` |
| `dodgeR` | `RenFP_DodgeRight` |
| `hit` | `RenFP_Hit` |

**CHR_002 Kagero**: sockets `handR`→`hand_R`, `spine`→`spine_02`; budget about 35,000 triangles, textures 2 x 2048, KTX2/WebP

| Logical name (code) | Clip name in GLB |
|---|---|
| `idle` | `Kagero_Idle` |
| `draw` | `Kagero_SwordDraw` |
| `walk` | `Kagero_Walk` |
| `dash` | `Kagero_Dash` |
| `quickSlash` | `Kagero_QuickSlash` |
| `heavySlash` | `Kagero_HeavySlash` |
| `overhead` | `Kagero_OverheadStrike` |
| `charge` | `Kagero_LightningCharge` |
| `recovery` | `Kagero_Recovery` |
| `counter` | `Kagero_Counter` |
| `hit` | `Kagero_Hit` |
| `stagger` | `Kagero_Stagger` |
| `enrage` | `Kagero_Enrage` |
| `execCaught` | `Kagero_Exec_BladeCaught` |
| `execStruggle` | `Kagero_Exec_Struggle` |
| `execKneel` | `Kagero_Exec_Kneel` |
| `dissolve` | `Kagero_Exec_Dissolve` |
| `death` | `Kagero_Death` |

Weapon: `public/assets/characters/kagero/weapons/CHR_002_kagero_katana.glb`, attached to socket `handR`. Until it is supplied, the procedural blade is moved onto the hand socket (TEMPORARY).

**CHR_003 Fourfold Beast**: sockets `jaw`→`jaw`, `tail1`→`tail_1_end`, `tail2`→`tail_2_end`, `tail3`→`tail_3_end`, `tail4`→`tail_4_end`

| Logical name (code) | Clip name in GLB |
|---|---|
| `idle` | `Beast_Idle` |
| `prowl` | `Beast_Prowl` |
| `roar` | `Beast_Roar` |
| `charge` | `Beast_Charge` |
| `tailSweep` | `Beast_TailSweep` |
| `fireBreath` | `Beast_FireBreath` |
| `stagger` | `Beast_Stagger` |
| `collapse` | `Beast_Collapse` |
| `release` | `Beast_SpiritRelease` |

**CHR_004 Lantern Warden**: sockets `handR`→`hand_R`, `handL`→`hand_L`

| Logical name (code) | Clip name in GLB |
|---|---|
| `idle` | `Warden_Idle` |
| `descend` | `Warden_Descend` |
| `walk` | `Warden_Walk` |
| `block` | `Warden_ShieldBlock` |
| `glaive` | `Warden_GlaiveSweep` |
| `spear` | `Warden_SpiritSpear` |
| `stagger` | `Warden_Stagger` |
| `kneel` | `Warden_Kneel` |
| `collapse` | `Warden_ArmourCollapse` |

**CHR_005 Sorai, the Hollow Abbot**: sockets `halo`→`halo_root`, `chest`→`void_core`

| Logical name (code) | Clip name in GLB |
|---|---|
| `idle` | `Sorai_IdleHover` |
| `gesture` | `Sorai_Gesture` |
| `projectile` | `Sorai_Projectile` |
| `teleport` | `Sorai_Teleport` |
| `phase` | `Sorai_PhaseTransition` |
| `gravity` | `Sorai_GravityDistortion` |
| `stagger` | `Sorai_Stagger` |
| `dissolve` | `Sorai_Dissolution` |

### Kagero execution choreography (animation timing)

Execution clips must match the beats in [`src/data/executions.js`](src/data/executions.js). Times are seconds from the start of the execution; the timeline pauses while the player's ritual input is pending.

| Beat | Time | Clip | Camera | What the animation must sell |
|---|---|---|---|---|
| catch | 0.0 | `Kagero_Exec_BladeCaught` | close three-quarter on the blade | Mid-swing, blade stopped dead between two seals; strain in the arms. Hold the pose until the ritual input (2.1 s or more). |
| freeze / ritual | 1.2–2.1 | (holds) | push-in, then the player's view | Frozen; tiny tremor only |
| reverse | 2.2 | (holds) | low angle along the blade | Lightning runs up the blade; the head snaps back |
| collapse | 3.6 | `Kagero_Exec_Struggle` | pull-back | Afterimages fold into him; a last struggle, about 1.4 s |
| impact | 5.0 | `Kagero_Exec_Kneel` | front, mid | The golden pulse drops him to one knee, about 0.9 s, clamp the last frame |
| release | 5.9 | `Kagero_Exec_Dissolve` | slow orbit | Rises slightly, arms open, about 2.5 s; the game dissolves him into blue particles (no gore) |
| final | 8.4 | — | low on the sword | Only the sword remains upright (a separate prop) |

## 2. Audio (OGG Vorbis, 48 kHz)

**Mastering:** music loudness around -16 LUFS integrated, SFX normalised consistently, true peak at most -1 dBTP. Keep WAV masters out of `public/`, under `source-assets/audio/`.

**Loops:** must be sample-accurate with no fade at the loop point.

**Stems:** every stem in a group (for example `MUS_004_*`) must have **identical length, tempo and start**. The game starts them together and only crossfades their volumes (adaptive music).

**Variations:** `_01…_03` files form a variation pool. The game never plays the same take twice in a row and caps overlapping voices.

**Cue column:** lists the game events that trigger each file. Entries with no cue are reserved for the full game and are not wired yet.

### Music: vertical slice

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| MUS_003_BASE | `music/MUS_003_torii_passage_base_loop.ogg` | — | Torii Passage exploration loop: quiet pulse, forest air, sparse koto/shamisen-inspired plucks. 96 BPM, 32 bars, seamless loop. |
| MUS_003_PERC | `music/MUS_003_torii_passage_combat_perc_loop.ogg` | — | Combat percussion layer for MUS_003, same tempo/length, low ceremonial drums. |
| MUS_004_BASE | `music/MUS_004_kagero_base_loop.ogg` | — | Kagero — Thunder Without Rain: driving low strings and pulse. 140 BPM, 32 bars, seamless loop. |
| MUS_004_PERC | `music/MUS_004_kagero_perc_loop.ogg` | — | Taiko-inspired driving percussion, same grid as MUS_004_BASE. |
| MUS_004_INTENSITY | `music/MUS_004_kagero_intensity_loop.ogg` | — | Phase II layer: sharp string ostinato + electric textures. |
| MUS_004_ENRAGE | `music/MUS_004_kagero_enrage_loop.ogg` | — | Phase III enrage layer: restrained brass, distorted electrical bass, crackle. |
| MUS_009_TENSION | `music/MUS_009_last_thunder_tension.ogg` | `execStart` | Execution bed, ~6 s: near-silence, held high string harmonic, distant thunder roll. |
| MUS_009_IMPACT | `music/MUS_009_last_thunder_impact.ogg` | `goldenPulse` | Finisher sting synced to the golden pulse: orchestral + thunder impact, 4–6 s electrical tail. |
| MUS_009_RELEASE | `music/MUS_009_last_thunder_release.ogg` | `release` | Release / story-reveal cue: wordless choir, flute line, warm bell, 8–10 s. |
| MUS_012_DEFEAT | `music/MUS_012_shrine_reset.ogg` | `defeat`, `retry` | Minimal bell motif and low transition, 3–5 s. |

### Ambience: vertical slice

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| AMB_RAIN | `ambience/AMB_rain_on_stone_loop.ogg` | — | Kagero arena rain on wet stone, 60 s seamless loop. |
| AMB_FOREST_WIND | `ambience/AMB_cedar_forest_wind_loop.ogg` | — | Cedar forest wind, distant birds, 60 s loop. |
| AMB_THUNDER | `ambience/AMB_distant_thunder_01.ogg`<br>`ambience/AMB_distant_thunder_02.ogg`<br>`ambience/AMB_distant_thunder_03.ogg` | — | Distant thunder rolls for random triggering in the Kagero arena. |

### Gesture and interface

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| SFX_GESTURE_RECOGNISED_FIREBALL | `sfx/gestures/SFX_GESTURE_RECOGNISED_FIREBALL.ogg` | `recognised:red` | Recognition confirmation for Repulsion: warm low pluck. <150 ms, quiet, non-irritating. |
| SFX_GESTURE_RECOGNISED_SINGULARITY | `sfx/gestures/SFX_GESTURE_RECOGNISED_SINGULARITY.ogg` | `recognised:blue` | Recognition confirmation for Singularity: inward glassy swell. <150 ms, quiet, non-irritating. |
| SFX_GESTURE_RECOGNISED_SHIELD | `sfx/gestures/SFX_GESTURE_RECOGNISED_SHIELD.ogg` | `recognised:guard` | Recognition confirmation for Barrier: short bronze chime. <150 ms, quiet, non-irritating. |
| SFX_GESTURE_RECOGNISED_SEVER | `sfx/gestures/SFX_GESTURE_RECOGNISED_SEVER.ogg` | `recognised:slash` | Recognition confirmation for Sever: bright paper-cut tick. <150 ms, quiet, non-irritating. |
| SFX_GESTURE_RECOGNISED_FORBIDDEN_SEAL | `sfx/gestures/SFX_GESTURE_RECOGNISED_FORBIDDEN_SEAL.ogg` | `recognised:domain` | Recognition confirmation for Domain: deep bell + breath. <150 ms, quiet, non-irritating. |
| SFX_GESTURE_REJECTED | `sfx/gestures/SFX_GESTURE_REJECTED.ogg` | `fail` | Soft muted wood knock, <120 ms. |
| SFX_GESTURE_BUFFERED | `sfx/gestures/SFX_GESTURE_BUFFERED.ogg` | `buffered` | Tiny held tick: input remembered. |
| SFX_SEAL_READY | `sfx/gestures/SFX_SEAL_READY.ogg` | `sealReady` | Rising bell pair. |

### Sound effects: vertical slice

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| SFX_COMBO_CONFIRMED | `sfx/gestures/SFX_COMBO_CONFIRMED.ogg` | `combo` | Two-note bronze confirmation + shimmer. |
| SFX_PLAYER_DODGE | `sfx/player/SFX_PLAYER_DODGE_01.ogg`<br>`sfx/player/SFX_PLAYER_DODGE_02.ogg`<br>`sfx/player/SFX_PLAYER_DODGE_03.ogg` | `dodge` | Cloth whoosh + sandal scuff, pans with direction. |
| SFX_PLAYER_HIT | `sfx/player/SFX_PLAYER_HIT_01.ogg`<br>`sfx/player/SFX_PLAYER_HIT_02.ogg`<br>`sfx/player/SFX_PLAYER_HIT_03.ogg` | `hit` | Body impact + breath grunt (no gore). |
| SFX_PLAYER_PERFECT_DODGE | `sfx/player/SFX_PLAYER_PERFECT_DODGE.ogg` | `evade:perfect` | Time-slip shimmer. |
| SFX_FIREBALL_CHARGE | `sfx/abilities/SFX_FIREBALL_CHARGE_loop.ogg` | — (driven by charge level) | Loopable fire build-up held while the palm charges. |
| SFX_FIREBALL_LAUNCH | `sfx/abilities/SFX_FIREBALL_LAUNCH.ogg` | `cast:red` | Charge (80 ms) + force release + air displacement. |
| SFX_SINGULARITY_PULL | `sfx/abilities/SFX_SINGULARITY_PULL.ogg` | `cast:blue` | Inward pull swell 0.6 s then crushing implosion. |
| SFX_SHIELD_FORM | `sfx/abilities/SFX_SHIELD_FORM.ogg` | `cast:guard` | Bronze seal forming, bright chime. |
| SFX_SEVER_SWING | `sfx/abilities/SFX_SEVER_SWING.ogg` | `cast:slash` | Paper-thin blade swing, high shimmer. |
| SFX_FORBIDDEN_SEAL_ACTIVATE | `sfx/abilities/SFX_FORBIDDEN_SEAL_ACTIVATE.ogg` | `cast:domain` | Ritual pulse into gong + choir, 3 s. |
| SFX_SHIELD_BLOCK | `sfx/abilities/SFX_SHIELD_BLOCK.ogg` | `block` | Blade on spiritual barrier. |
| SFX_SHIELD_PERFECT_COUNTER | `sfx/abilities/SFX_SHIELD_PERFECT_COUNTER.ogg` | `block:perfect` | Bright bell clash + counter shove. |
| SFX_SEVER_IMPACT | `sfx/abilities/SFX_SEVER_IMPACT_01.ogg`<br>`sfx/abilities/SFX_SEVER_IMPACT_02.ogg` | `impact` | Generic ability impact on the boss. |
| SFX_BLACK_STAR_COLLAPSE | `sfx/abilities/SFX_BLACK_STAR_COLLAPSE.ogg` | `combo:blackstar` | Space collapse: sub drop + implosion. |
| SFX_INFERNO_CUTTER | `sfx/abilities/SFX_INFERNO_CUTTER.ogg` | `combo:inferno` | Two stacked cuts + spirit tear. |
| SFX_SHIELD_BURST | `sfx/abilities/SFX_SHIELD_BURST.ogg` | `combo:shieldburst` | Expanding shockwave. |
| SFX_COUNTER_SLASH | `sfx/abilities/SFX_COUNTER_SLASH.ogg` | `combo:counterslash` | Glass-bell reflection + counter pulse. |
| SFX_LIGHTNING_CHARGE | `sfx/lightning/SFX_LIGHTNING_CHARGE.ogg` | `telegraph:dash`, `telegraph:mirage`, `telegraph:stormfall` | Electrical charge build under every Kagero wind-up, 1–2 s. |
| SFX_LIGHTNING_DASH | `sfx/lightning/SFX_LIGHTNING_DASH.ogg` | `strike:dash` | Lightning dash pass-by. |
| SFX_LIGHTNING_THUNDER_CRACK | `sfx/lightning/SFX_LIGHTNING_THUNDER_CRACK_01.ogg`<br>`sfx/lightning/SFX_LIGHTNING_THUNDER_CRACK_02.ogg`<br>`sfx/lightning/SFX_LIGHTNING_THUNDER_CRACK_03.ogg` | `storm` | Close thunder crack for Stormfall. |
| SFX_LIGHTNING_SHORT_ARC | `sfx/lightning/SFX_LIGHTNING_SHORT_ARC_01.ogg`<br>`sfx/lightning/SFX_LIGHTNING_SHORT_ARC_02.ogg`<br>`sfx/lightning/SFX_LIGHTNING_SHORT_ARC_03.ogg` | `arc` | Short arc crackles for idle body lightning. |
| SFX_LIGHTNING_LONG_ARC | `sfx/lightning/SFX_LIGHTNING_LONG_ARC.ogg` | `thunderReverse` | Long rising arc (reverse lightning beat). |
| SFX_LIGHTNING_SWORD | `sfx/lightning/SFX_LIGHTNING_SWORD.ogg` | `telegraph:splitter` | Sword electricity hum for Heaven Splitter. |
| SFX_LIGHTNING_DISINTEGRATE | `sfx/lightning/SFX_LIGHTNING_DISINTEGRATE.ogg` | `dissolve` | Electrical disintegration for the dissolve beat. |
| SFX_HIT_HEAVY | `sfx/combat/SFX_HIT_HEAVY.ogg` | `strike:splitter`, `strike:cleave` | Heavy impact. |
| SFX_STAGGER | `sfx/combat/SFX_STAGGER.ogg` | `poiseBreak` | Armour/poise crack + bronze ring. |
| SFX_BOSS_PHASE | `sfx/combat/SFX_BOSS_PHASE.ogg` | `phase` | Phase transition swell + hit. |
| SFX_EXEC_READY | `sfx/combat/SFX_EXEC_READY.ogg` | `execReady` | Two-bell call that cuts through the mix. |
| SFX_BOSS_DEFEAT_STING | `sfx/combat/SFX_BOSS_DEFEAT_STING.ogg` | `bossDown` | Boss defeat sting (non-execution kills). |
| SFX_SWORD_CLASH | `sfx/combat/SFX_SWORD_CLASH.ogg` | — | Sword clash. |
| SFX_EXEC_START | `sfx/cinematics/SFX_EXEC_START.ogg` | `execStart` | Cinematic riser into hard cut, 0.6 s. |
| SFX_EXEC_SEAL_CATCH | `sfx/cinematics/SFX_EXEC_SEAL_CATCH.ogg` | `sealCatch` | Two bronze seals clamp: metallic ring + bell. |
| SFX_SILENCE_DROP | `sfx/cinematics/SFX_SILENCE_DROP.ogg` | `silence` | Rain cut + air suck + faint high tone. |
| SFX_EXEC_PROMPT | `sfx/cinematics/SFX_EXEC_PROMPT.ogg` | `execPrompt` | Two wood clacks: the ritual prompt. |
| SFX_EXEC_RITUAL_PERFECT | `sfx/cinematics/SFX_EXEC_RITUAL_PERFECT.ogg` | `execInput:perfect` | Sign confirm with bell bloom. |
| SFX_EXEC_RITUAL | `sfx/cinematics/SFX_EXEC_RITUAL.ogg` | `execInput:clean` | Sign confirm. |
| SFX_AFTERIMAGE_COLLAPSE | `sfx/cinematics/SFX_AFTERIMAGE_COLLAPSE.ogg` | `afterimage` | Four descending phase-slips into one. |
| SFX_CINEMATIC_IMPACT | `sfx/cinematics/SFX_CINEMATIC_IMPACT.ogg` | `goldenPulse` | Golden pulse: bronze bell strike + cinematic impact. |
| SFX_LAST_SPARK | `sfx/cinematics/SFX_LAST_SPARK.ogg` | `lastSpark` | Single tiny spark on the abandoned sword. |

### Music: full game

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| MUS_001 | `music/MUS_001_the_mountain_remembers_loop.ogg` | — | Title / exploration: sparse flute, wind, low strings, distant bells. |
| MUS_002 | `music/MUS_002_the_eclipse_approaches.ogg` | — | Prologue: slow strings, low choir, sub-bass. |
| MUS_005 | `music/MUS_005_fourfold_beast_loop.ogg` | — | Beast battle: heavy drums, distorted low brass. |
| MUS_006 | `music/MUS_006_lantern_warden_loop.ogg` | — | Warden battle: ceremonial drums, choir, bells. |
| MUS_007 | `music/MUS_007_sorai_hollow_sun_loop.ogg` | — | Final boss: huge choir, reversed textures, sub-bass. |
| MUS_008 | `music/MUS_008_domain_activation.ogg` | — | Domain activation: rising ritual pulse, bell, impact. |
| MUS_010 | `music/MUS_010_the_first_dawn.ogg` | — | Ending: emotional strings, flute, warm bells. |
| MUS_011 | `music/MUS_011_the_eternal_domain.ogg` | — | Alternate ending: suspended choir, unresolved drone. |

### Ambience: full game

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| AMB_SUMMIT_WIND | `ambience/AMB_summit_wind_loop.ogg` | — | Summit wind |
| AMB_ECLIPSE_DRONE | `ambience/AMB_eclipse_drone_loop.ogg` | — | Eclipse drone |
| AMB_LANTERN | `ambience/AMB_lantern_flame_loop.ogg` | — | Lantern flame crackle |
| AMB_SHRINE_CREAK | `ambience/AMB_shrine_wood_creak.ogg` | — | Shrine wood creak |
| AMB_TALISMAN | `ambience/AMB_paper_talisman_flutter.ogg` | — | Paper talisman flutter |
| AMB_DISTANT_BELL | `ambience/AMB_distant_bell.ogg` | — | Distant bell |

### Sound effects: full game (other elements, player foley)

| ID | Exact file(s) under `public/assets/audio/` | Trigger cue(s) | Direction |
|---|---|---|---|
| SFX_PLAYER_FOOTSTEP_STONE | `sfx/player/SFX_PLAYER_FOOTSTEP_STONE_01.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_STONE_02.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_STONE_03.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_STONE_04.ogg` | — | footstep stone |
| SFX_PLAYER_FOOTSTEP_WOOD | `sfx/player/SFX_PLAYER_FOOTSTEP_WOOD_01.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_WOOD_02.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_WOOD_03.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_WOOD_04.ogg` | — | footstep wood |
| SFX_PLAYER_FOOTSTEP_WET | `sfx/player/SFX_PLAYER_FOOTSTEP_WET_01.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_WET_02.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_WET_03.ogg`<br>`sfx/player/SFX_PLAYER_FOOTSTEP_WET_04.ogg` | — | footstep wet |
| SFX_PLAYER_LAND | `sfx/player/SFX_PLAYER_LAND.ogg` | — | land |
| SFX_PLAYER_CLOTH_MOVE | `sfx/player/SFX_PLAYER_CLOTH_MOVE.ogg` | — | cloth move |
| SFX_PLAYER_BREATH | `sfx/player/SFX_PLAYER_BREATH.ogg` | — | breath |
| SFX_PLAYER_DEATH | `sfx/player/SFX_PLAYER_DEATH.ogg` | `defeat` | death |
| SFX_PLAYER_RESPAWN | `sfx/player/SFX_PLAYER_RESPAWN.ogg` | — | respawn |
| SFX_FIRE_IGNITION | `sfx/fire/SFX_FIRE_IGNITION.ogg` | — | ignition |
| SFX_FIRE_FLAME_SWEEP | `sfx/fire/SFX_FIRE_FLAME_SWEEP.ogg` | — | flame sweep |
| SFX_FIRE_FIRE_BREATH | `sfx/fire/SFX_FIRE_FIRE_BREATH.ogg` | — | fire breath |
| SFX_FIRE_BURNING_IMPACT | `sfx/fire/SFX_FIRE_BURNING_IMPACT.ogg` | — | burning impact |
| SFX_FIRE_ROARING_FLAME | `sfx/fire/SFX_FIRE_ROARING_FLAME.ogg` | — | roaring flame |
| SFX_FIRE_EMBER_RELEASE | `sfx/fire/SFX_FIRE_EMBER_RELEASE.ogg` | — | ember release |
| SFX_FIRE_SOUL_FLAME | `sfx/fire/SFX_FIRE_SOUL_FLAME.ogg` | — | soul flame |
| SFX_SPIRIT_LANTERN_HUM | `sfx/spirit/SFX_SPIRIT_LANTERN_HUM.ogg` | — | lantern hum |
| SFX_SPIRIT_SPECTRAL_SHIMMER | `sfx/spirit/SFX_SPIRIT_SPECTRAL_SHIMMER.ogg` | — | spectral shimmer |
| SFX_SPIRIT_SPIRIT_MOVE | `sfx/spirit/SFX_SPIRIT_SPIRIT_MOVE.ogg` | — | spirit move |
| SFX_SPIRIT_JADE_SHIELD | `sfx/spirit/SFX_SPIRIT_JADE_SHIELD.ogg` | — | jade shield |
| SFX_SPIRIT_SPIRIT_SPEAR | `sfx/spirit/SFX_SPIRIT_SPIRIT_SPEAR.ogg` | — | spirit spear |
| SFX_SPIRIT_SOUL_RELEASE | `sfx/spirit/SFX_SPIRIT_SOUL_RELEASE.ogg` | — | soul release |
| SFX_VOID_GRAVITY_PULL | `sfx/void/SFX_VOID_GRAVITY_PULL.ogg` | — | gravity pull |
| SFX_VOID_SPATIAL_DISTORTION | `sfx/void/SFX_VOID_SPATIAL_DISTORTION.ogg` | — | spatial distortion |
| SFX_VOID_REVERSE_SWELL | `sfx/void/SFX_VOID_REVERSE_SWELL.ogg` | — | reverse swell |
| SFX_VOID_VOID_PROJECTILE | `sfx/void/SFX_VOID_VOID_PROJECTILE.ogg` | — | void projectile |
| SFX_VOID_IMPLOSION | `sfx/void/SFX_VOID_IMPLOSION.ogg` | — | implosion |
| SFX_VOID_LOW_COLLAPSE | `sfx/void/SFX_VOID_LOW_COLLAPSE.ogg` | — | low collapse |

## 3. What must be sourced, generated or commissioned

None of this is in hand. The routes are recommendations; **verify every licence before acquiring anything**. "Free", "royalty-free" or "downloadable" does not by itself mean commercial game use is allowed.

| Need | Recommended route | Notes |
|---|---|---|
| CHR_001 Ren and CHR_001_FP arms | **Commission** a stylised character artist | Brief: ART-PROMPTS §2 and §5, production pack §5. The five sign poses of gesture system v1.0 (✊ Shield, ✋ Fireball, ✌ Sever, L Singularity, ◇ two-hand Diamond Seal) must be hand-keyed, for both hands: the webcam signs are the game's identity. Mixamo auto-rig is acceptable for body locomotion if its current terms suit; finger poses still need Blender. |
| CHR_002 Kagero + katana | **Commission** | Separate katana GLB. All 18 clips above; the execution clips are bespoke and must follow the timing table. |
| Kagero locomotion and combat clips | Commission an animator, or license mocap and retarget it in Blender | Mixamo sword clips are blocking only; the spec forbids generic walk cycles as final. |
| AI image-to-3D (Meshy, Tripo, Rodin; prompts in ART-PROMPTS §5) | **TEMPORARY blocking only** | Check each service's output licence and ownership terms. Typical output needs retopology, a proper rig and hand cleanup before it could be final. |
| Music MUS_001–MUS_012 | **Commission a composer** for stems with these exact specs | AI music generators: only with a licence granting commercial game use and clear ownership, and still checked against the "no clichés" brief. Never use anime, film or game music. |
| Gesture, UI and cinematic SFX | **Custom sound design** (bronze, bells, paper, breath recordings) | These define DOMAIN's sonic identity; library sounds tend to sound generic here. |
| Elemental and combat SFX, ambience | Licensed SFX libraries with a commercial game licence, or CC0 recordings, then design and layering | Avoid CC-BY-NC and other non-commercial licences. CC-BY needs an attribution entry in the licence register. |
| Kagero, Beast, Warden and Sorai concept art | ART-PROMPTS §1–§3 | Concepts feed the commissions; they are not runtime assets. |

## 4. Licence register

| Asset ID | File | Source / creator | Licence | Attribution required | Downloaded / delivered | Modifications | Permitted use checked by | Status |
|---|---|---|---|---|---|---|---|---|
| — | — | *No assets acquired yet* | — | — | — | — | — | — |

### Licence record template (one per acquired asset; store it next to the asset in a `licence/` folder)

```
Asset ID:
File(s):
Source URL / vendor / commission contract:
Creator:
Licence name + version (with a copy of the licence text):
Commercial game use permitted: yes / no (quote the clause)
Attribution text (if required):
Date acquired:
Modifications made:
Verified by / date:
```
