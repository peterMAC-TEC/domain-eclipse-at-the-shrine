# DOMAIN: spec implementation report (Kagero vertical slice)

The blueprint is `DOMAIN_Game_Development_Master_Specification.md`.
Before this work started, a backup of `src`, `index.html` and `tests` was saved to `../domain-v2-backup-2026-12-13/`.

## M0: audit of the existing repository

The stack is Vite 6, three.js 0.170 and vanilla ES modules. The game uses MediaPipe HandLandmarker for hand tracking, and all audio is synthesised with WebAudio (original only).

**Systems that already worked and were kept:**
- The pure rules engine (`src/game/engine.js`, which emits events).
- The chapter and story flow, with four bosses and their element identities.
- The post-processing chain and the low/medium/high quality tiers with auto-downgrade.
- Reduced motion, high contrast and the keyboard and tap fallback.
- Boss intro cards, death cinematics, the journey tracker and the headless test bots.

**Gaps against the spec:**

| Spec rule | Problem found |
|---|---|
| §5 signs | Signs were mapped differently: the palm triggered Repulsion and a pinch triggered Sever. |
| §5 input | A held sign re-fired every 700 ms. |
| §6 combat | There was no poise system. |
| §6 combos | The combos were not the four canonical ones. |
| §6 movement | There was no dodge or movement during fights. |
| §8 Kagero | Kagero had no Stormfall, no Heaven Splitter and no adaptation. |
| §9 finishers | There was no execution framework. |
| §7 Domain | Domain only worked against the final boss and had no vulnerable startup. |
| §10 mastery | There was no per-encounter mastery grade. |

## Deliberate adaptation

The spec describes third-person movement. DOMAIN is a first-person game in which Ren's hands are the controller, and switching to third person would break the webcam-sign identity. Movement is therefore a **three-lane sidestep** instead:
- Keyboard: `A` / `D` or `←` / `→`.
- On screen: the `‹` and `›` buttons.
- Webcam: a fast sideways sweep of an empty hand.
- A dodge gives 0.32 s of invulnerability, then 0.55 s of recovery. A dodge within 0.18 s of impact is a Perfect Dodge.

## Milestones delivered

| # | Delivered | Main files |
|---|---|---|
| M2 gestures | The canonical sign mapping. A held sign fires once. Recognition state (recognised / unclear / no hands) and a measured latency readout (`LIVE · N ms`, hold time plus inference time). Swipe to dodge. | `src/input/hands.js`, `src/main.js` |
| M3 combat | Poise is separate from health: techniques, combos, Perfect Blocks, Perfect Dodges and dispels all damage poise. A poise break gives a finite stagger, after which the boss recovers with full poise and a new tactic. Poise regenerates after 3 s with no poise damage. | `src/game/engine.js`, `src/data/content.js` |
| M3 combos | The four canonical two-sign combos: **Heaven's Rejection** (R+R, interrupts), **Black Star** (S+V, breaks shields), **Thousand Fold Mirror** (B+R, needs a real block), **Soul Partition** (V+V, heavy poise). | `content.js` |
| M4 Kagero | Lightning Dash, Afterimage, **Heaven Splitter** and **Stormfall**. Stormfall marks two of the three lanes, never leaves your current lane safe, and cannot be blocked. There are three phases with recovery windows. Adaptation: from phase II he can *read* a combo you have used twice and sidestep and counter it, Barrier spam is answered with Stormfall, and he changes tactics after a poise break. | `engine.js` (`kageroBrain`, `anticipate`) |
| M5 mastery | Grades C/B/A/S from ritual accuracy, combo variety, perfects, damage avoided, interrupts and execution quality, minus failed executions. The grade appears on the defeat card. | `engine.js` (`grade`), `hud.js` |
| M6 framework | Data-driven named beats. Eligibility requires HP ≤ 30%, broken poise, a stagger and no execution already running; low health alone never qualifies. The trigger sign chooses the execution. Combat input is locked during an execution, and the timeline pauses on the input beat. Failing the input lets him break free (poise back to 50%, followed by a counter). Skip is only allowed after the protected opening and after the ritual input. Defeat and reward fire exactly once. Bosses that have an execution cannot be killed by damage alone. | `src/data/executions.js`, `engine.js` |
| M7 Kagero executions | **Heaven's Last Thunder** (elemental, triggered by Barrier, ritual sign Sever), in this order: golden seals catch the blade, rain and lightning freeze, the ritual, lightning runs back up the blade, the afterimages collapse into him, a golden pulse, he dissolves into blue light (no gore), and the sword is left upright with a last spark, followed by *"Master... I couldn't protect them."* and the eclipse reveal. **Seal Breaker** is the standard finisher (triggered by Sever, ritual sign Repulsion). Both grant the Lightning Fragment once. | `src/render/execution.js`, `stage.js`, `actors.js`, `audio.js` |
| Domain | Now works against any boss once the Seal is full. It has a 0.8 s vulnerable startup, and being hit during it breaks the Domain and spends the Seal. After the startup it binds the boss for 3.4 s and shatters 65% of its poise. The final boss keeps its original Domain flow. | `engine.js` |
| M8 presentation | Poise bar, lane pips with Stormfall danger, dodge buttons, an execution-ready prompt, a ritual prompt with a timing bar, a skip hint, Perfect Dodge text, the grade card, arena rain, eight camera shots, and synthesised audio cues. Reduced motion freezes the orbit and camera pushes and scales the shake. | `hud.js`, `index.html`, `styles.css` |

## Tests (M9)

- `node tests/kagero.mjs`: **44/44 pass.** These cover:
  - The sign map, and that a held sign fires once.
  - All four combos, including that Mirror needs a real block.
  - Poise break and recovery.
  - That low health alone cannot start an execution.
  - Execution beats in order, input lock, timeline pause, and defeat and reward firing exactly once.
  - The fail path and the skip rules.
  - Stormfall lane safety, and that it cannot be blocked.
  - Adaptation reading a combo.
  - Domain break and bind.
  - Dodge recovery.
- `node tests/sim.mjs`: the bot clears the whole game on all three difficulties, executing Kagero with Heaven's Last Thunder every time.
- `node tests/combo.mjs`: passes; the demo path is intact.
- In the browser: the Stormfall lanes, the full elemental execution from catch to sword, the death card with its grade, and the hand-off to the next chapter were all checked by screenshot. The camera, HUD and cinematic props are restored afterwards, and a fresh load has no console errors.

## Known issues / not verified

- **Webcam recognition** could not be exercised: the camera is blocked in the test browser. The sign remap and the swipe-to-dodge direction need a real-hand test.
- **Audio** was not listened to; it is wired and synthesised only.
- **FPS** was not measured. The preview pane was throttled to the background, so the cinematic was checked by stepping frames by hand. Use the in-game quality tiers and measure on the target laptop.
- The Beast, Warden and Abbot have poise but no authored executions yet. The data model in `executions.js` supports them.
- The live Vercel deployment is untouched.

## Asset pipeline (production pack)

- `public/assets/audio/audio-manifest.json`: 100 audio IDs with exact OGG paths, bus, trigger cues, variations, voice caps and direction.
- `src/audio-assets.js`: lazy loader with variation pools, an overlap guard and adaptive stems. Missing files fall back to the synth with a dev warning.
- `src/audio.js`: music, ambience, SFX and UI buses; music states explore / combat / kagero1-3 / finisher / resolve; ducking; reduced intensity.
- `public/assets/characters/character-manifest.json` and `src/render/characters.js`: the GLB registry and loader, with clip maps, sockets, height normalisation and ghost clones.
- `Actor.attachRig` / `Rival.attachRig` / `Hands.attachRig`: a supplied model replaces the TEMPORARY procedural body. Clips are driven by game state (telegraph, stagger, enrage, execution beats); the katana goes on the `hand_R` socket.
- Settings: ambience and interface volume, reduced audio intensity, and a live asset status line.
- `?probeAssets` tries every file regardless of manifest status.
- `node tests/assets.mjs`: manifest integrity (15 checks).
- Verified in the browser with a generated test fixture rig (blob URL only, never written to disk): clips idle → heavySlash → stagger → execCaught → execKneel → dissolve, blade on `hand_R`, 4 ghost clones.
- `ASSET_MANIFEST.md`: the sourcing list and licence register. **0 assets acquired.**

## Gesture system v1.0 ("4 + 1")

- **Signs:** ✊ fist = Shield (`guard`), ✋ open palm = Fireball (`red`), ✌ V = Sever (`slash`), L = Singularity (`blue`). Each works with either hand. The two-hand ◇ Diamond Seal = Forbidden Seal (`domain`), which opens the Forbidden Boundary. Internal ids are unchanged.
- **`src/input/hands.js` – recognition:**
  - per-hand hold gates, with the player's hand worked out from MediaPipe handedness (swapped, because the raw webcam frame is unmirrored)
  - a handedness confidence threshold
  - a duplicate guard plus a neutral reset: a technique re-arms only after no hand has shown it for 160 ms
- **`src/input/hands.js` – Diamond Seal:** has priority over single signs, and single signs are suppressed while two L-shaped hands converge. When the Seal isn't full, the player is told so.
- **`src/input/hands.js` – testing:** `HandTracker.interpret()` is separated from the camera so it can be tested.
- **Fireball charge:**
  - Holding the palm (or the 1 key, or the card) charges the fireball. It launches on a forward thrust (the palm grows in the frame), on release, or at 1.8 s.
  - A full charge gives +60% damage and +50% poise, a bigger fireball and a charging orb in the palm.
- **Combos:** Shield Burst (fist → palm), Black Star (L → V), Counter Slash (fist → V after a block), Inferno Cutter (palm → V). These are proposed mappings to be balanced in playtests.
- **`node tests/gestures.mjs`:** 30 checks on synthetic landmarks covering either hand, mirroring, the diamond, duplicates, the neutral reset, charge, thrust and release.
- **Not yet verified:** real-webcam thresholds and how reliable the diamond is across different players and lighting. The spec says the same.
