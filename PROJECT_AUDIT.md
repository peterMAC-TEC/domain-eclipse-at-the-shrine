# DOMAIN — Eclipse at the Shrine · Project audit

Audit date: 16 December 2026. Repository: `domain-v2` (git `main`, last commit before this pass `4c86de2`).

**Legend:** **[V]** = verified in the repository, by running it, or by a test. **[A]** = assumption or inference, not verified.

## 0. Source documents

- **Production bible:** `DOMAIN_ULTIMATE_PRODUCTION_BIBLE.md`, named as authoritative in the implementation directive, **is not in the repository or anywhere on this PC** [V] (searched Desktop, Downloads and Documents). This audit therefore uses:
  - the locked decisions written into the directive itself: the 5 signs, 18 chapters, 4 bosses, first-person gameplay and third-person cinematics;
  - `Downloads/DOMAIN_Visual_Direction_and_Monster_Art_Bible.docx`, which was read in full.
- **Other documents in the repo:** `ART-PROMPTS.md`, `ASSET_MANIFEST.md`, `IMPLEMENTATION.md` and `PITCH.md` exist. There is **no `README.md`** [V].
- **File names in the directive that differ from the repo:**
  - `src/hud.js` is actually `src/ui/hud.js`, and `src/title.js` is actually `src/ui/title.js`.
  - `src/input/hands.js` is gesture recognition. `src/render/hands.js` is the first-person hand model.

## 1. Locked design vs repository

| Locked decision | Repository | Status |
|---|---|---|
| Open palm = Fireball | `TECHNIQUES.red` (`content.js:7`), classifier `palm` | [V] |
| L shape = Singularity | `TECHNIQUES.blue`, classifier `l` | [V] |
| Closed fist = Shield | `TECHNIQUES.guard`, classifier `fist` | [V] |
| V sign = Sever | `TECHNIQUES.slash`, classifier `v` | [V] |
| Thumb-index circle = Forbidden Seal | `TECHNIQUES.domain`, classifier `circle` (one hand) | [V] |
| No Repulsion/Barrier/alternate design | Not present in gameplay. One stale comment says "Barrier" (engine.js) | [V] |
| 18 chapters | `CHAPTERS` has exactly 18 entries (`content.js:115-185`) | [V] |
| 4 bosses | rival (Kagero), beast (Fourfold Beast), warden (Lantern Warden), final (Hollow Abbot / Sorai) | [V] |
| First-person gameplay | Camera at Ren's eyes with procedural first-person hands (`render/hands.js`) | [V] |
| Third-person cinematics | Story chapters and finishers use pulled-back shots (`stage.js` cinematic camera, `render/execution.js`) | [V] |
| 4 combos | shieldburst (✊→✋), blackstar (L→✌), counterslash (✊ block→✌), inferno (✋→✌) | [V] |
| 2 endings | `bell` and `mercy` (`content.js:231-232`) | [V] |

**Conclusion:** the repository already follows every locked decision. No redesign was needed. The work in this pass is defects, verification and polish.

## 2. Structure and architecture [V]

- **Stack:** Vite 6.4, three.js 0.170, vanilla ES modules, no framework. About 10.9k lines of game code, not counting vendored MediaPipe.
- **Build:** `npm run build` runs `scripts/bake-sculpts.mjs` (bakes 19 procedural sculpts to `public/assets/sculpts.bin`, about 1.9 MB), then `vite build`. Only `index.html` is an entry point. `lab.html` and `tests/` are never built.
- **Hosting:** Vercel. `api/boss-plan.js` and `api/track.js` are Vercel Functions that wrap `server/tactician.js` and `server/progress.js`. `vite.config.js` mirrors both as dev middleware.

| Module | Role |
|---|---|
| `src/main.js` | Boot, settings, input wiring (keys, touch, camera), event→HUD/audio/stage switch, main loop, auto-quality |
| `src/game/engine.js` | Game state machine and all combat rules (game time `t`, no wall clock) |
| `src/game/brain.js` | Local boss AI: learns the player's habits, picks attacks. Works fully offline |
| `src/game/tactician.js` + `server/tactician.js` | Optional LLM "tactician" through OpenRouter (between-phase plans and taunts) |
| `src/input/hands.js` | MediaPipe hand landmarks → sign classification, hold gates, duplicate guard, Fireball charge/thrust, swipe |
| `src/render/stage.js` | three.js scene, cameras, actors, cinematic shots, boss death/seal/charm sequence |
| `src/render/actors.js`, `characters.js`, `sculpt.js`, `sculpts.js` | Procedural characters (sculpted meshes). Optional GLB override through `character-manifest.json` |
| `src/render/fx.js`, `seal.js`, `post.js`, `world.js`, `execution.js` | VFX, the sealing portal and shatter, post-processing, arena/world, execution cinematics |
| `src/audio.js` + `audio-assets.js` | Procedural synth audio with asset override (manifest of 106 cues) |
| `src/ui/*` | HUD, title, motion/animation helpers, sign SVGs, CSS |
| `src/narrator.js` | Narration and interlude text |

## 3. Game loop [V]

`main.js` calls `requestAnimationFrame(tick)`. `game.step(dt × stage.timeScale())` runs except while paused or a modal is open. Then `stage.update` and `hud.update` run.

The engine's status values are idle, story, fight, gate, boon, choice, finisher, execution, down, won and defeat. Engine events go through `emit` and are handled in one switch in `main.js`.

## 4. Input [V]

- **Keyboard:**
  - `1` Fireball (hold to charge), `2` Singularity, `3` Shield, `4` Sever, `Space` Seal, `F` finisher, `A`/`D` and arrows to dodge, `W` to move at gates, `X` to skip an execution.
  - `1–3` pick a boon, `1`/`3` pick the ending.
  - `Esc` pauses, `M` mutes, `C` toggles the camera, `H` opens help, `R`/`C` restart after an end.
- **Touch:** ability cards (Fireball charges while held), dodge buttons, a move button at gates, a cue/finisher button, tappable boon and choice cards, and a tap to skip interludes.
- **Camera:** MediaPipe HandLandmarker (vendored, served from `public/tracking`) with one hand tracked. Per-sign hold times, a duplicate guard with neutral reset, Fireball charge with thrust detection, and swipe to dodge.
- **Fallback:** every action has a key and a touch path. Camera failure never blocks a run.

## 5. Combat [V]

- **Energy:** costs energy, regenerates, and each sign has its own cooldown plus a short global cooldown.
- **Seal meter:** a streak of 7 successful techniques, decaying while it is below 7. Fills the Forbidden Seal, which binds a boss and shatters its poise.
- **Defence:** Perfect Block window (boon-tunable), dodging with a perfect-dodge window, and lane attacks.
- **Kagero:** finished only by an execution ritual. It needs a poise break at 30% health or less, then a sequence of timed sign prompts.
- **Abbot:** must be worn down to **Hollowed** before the Seal can finish him (`engine.js` health floor plus the `finisherReady` gate).
- **Lives:** 3 lives with per-chapter checkpoints. A retry restores chapter-entry score, health, energy and cooldowns.

## 6. Boss AI [V]

- **Local `brain.js`:** per-difficulty IQ, learning and exploration. It observes outcomes (hit, blocked, perfect, evaded) per attack and picks attacks.
- **Engine `scriptTactic`/`adaptive`:** per-boss patterns.
- **Kagero only:** he anticipates the player's favourite combo.
- **Optional tactician:** an LLM plan between phases (weights, focus, taunt). It is skipped silently when `/api/boss-plan` is offline.

## 7. Rendering, characters, animation [V]

- **Characters:** all characters are **procedural sculpted meshes**. No GLB files exist on disk; `character-manifest.json` lists all 6 as `"status": "missing"`. The game logs this honestly as TEMPORARY.
- **Animation:** procedural, in code. Recoil, twist, squash/stretch, footwork, facing, wind-up and first-person hand poses per sign, with flinch and lean.
- **Visual bible gap [A, design judgement]:** the visual bible asks for **colossal monster bosses** with distinct non-humanoid body plans and Ren small beside them.
  - The Fourfold Beast is a quadruped. Kagero, the Warden and the Abbot are humanoid-scale figures.
  - Proper colossal monster models need authored 3D assets (Blender pipeline verified working; see §12). This is the biggest remaining art gap.

## 8. Audio [V]

- **Synth:** a procedural Web Audio synth covers every cue.
- **Assets:** the asset manifest lists 106 cues. **33 are supplied** (6 music loops and about 98 SFX files on disk; some cues use several variations), and **73 are missing**, so the synth stands in. The game logs the missing list.
- **Voice:** no voice acting assets exist. Dialogue is on-screen text only. Per the build document, no claim of voice acting is made.

## 9. Cinematics and chapters [V]

- **Story chapters** (wake, reveal, summitWalk, meditate, epilogue): in-engine animated camera shots with narration lines and timed dialogue. Not static screens.
- **Act interludes:** animated title cards that can be skipped by tap or key.
- **Executions:** a scripted multi-beat cinematic that waits on player sign input, then returns control.
- **Boss deaths:** a sealing portal, then the body shatters into shards sampled from the boss's own meshes, then the shards fly to a charm on Ren's belt.

## 10. Save system [V]

- **localStorage keys:**
  - `domain2-settings`, `domain2-best`, `domain2-endings`, `domain2-rush-best`, `domain2-seen` (tutorial tips);
  - `domain-seals` (guardians sealed, shown on the title road);
  - **new in this pass:** `domain2-continue`, the last story chapter reached, shown as **Continue** on the title.
- **Checkpoints:** in-run, per chapter, with lives.
- **Chapter select:** all chapters are always open.

## 11. API routes [V]

| Route | Purpose | Offline behaviour |
|---|---|---|
| `GET/POST /api/boss-plan` | LLM tactician (OpenRouter key server-side only) | Client shows offline; the local brain plays |
| `GET/POST /api/track` | Anonymous playtest telemetry to Supabase RPC | Fire-and-forget; failures ignored |

Verified in production preview with **no API at all**: a full campaign completes (see FINAL_QA_REPORT.md).

## 12. Assets on disk [V]

- **On disk:**
  - `public/assets/audio`: 6 music files and 98 SFX files;
  - `public/assets/sculpts.bin` (generated at build);
  - `public/tracking` (MediaPipe model, WASM and JS);
  - `public/assets/characters/character-manifest.json` with empty `ren/` and `kagero/` folders.
- **Missing:**
  - 6 GLB characters: Ren cinematic, Ren first-person arms, Kagero, Beast, Warden, Sorai;
  - 73 audio cues;
  - any licensed voice acting.
- **Blender 5.3.1** is installed at `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`. Headless GLB export was verified in an earlier session; no character has been authored with it yet.

## 13. Tests that existed before this pass [V]

`tests/*.mjs` are run with `node`; there is no test runner or `npm test` script.

| Test | Covers | Baseline result |
|---|---|---|
| assets | asset manifest | 15/15 |
| combo | combo resolution and the demo path | pass |
| difficulty | boss winnability table | pass |
| drill | tutorial | 14/14 |
| gestures | sign classification | 46/46 |
| kagero | execution | 57/57 |
| pacing | full-campaign pacing simulation | pass |
| sim | engine simulation | pass |
| spam | input spam | pass |
| tactician | tactician | 14/14 |

Production build: OK.

Browser bots before this pass (`tests/story-bot.js`, `browser-playtest-bot.js`) called engine methods directly, so they did not prove real input.

## 14. Defects found in this pass

Three independent reviews (combat, input, security) plus real-input campaign runs. "Fixed" means fixed and covered by a test or campaign run; see FINAL_QA_REPORT.md.

**Combat:**
- Kagero could "read" a combo while staggered or Seal-bound, and the resulting strike landed off its telegraph.
- Boss scripts used whole-run habit counters: the Beast became almost rapture-only by chapter 7.
- The combo chain carried across chapters and retries.
- The Seal streak never decayed in wave chapters.
- A late Shield against the Tailed Roar skipped hit bookkeeping and did not break the Seal.
- A sealed chapter-select start lost its Seal on retry.

**Input:**
- A camera that stopped mid-fight left the game silently dead.
- Pressing camera twice while starting opened two trackers: double casts, and the camera light stayed on.
- Closing the hand to launch Fireball also cast Shield.
- One misread frame or a handedness flip launched a charging Fireball early.
- Going from palm into the circle fired a Fireball before the Seal.
- Camera swipe-to-dodge was computed but never delivered.
- The palm charged during rituals, gates and the ending choice, so the ritual perfect window was unreachable.
- A held key or a key release could pick the ending.
- Input was accepted while Help or Settings froze the run.
- Enter on the Fireball card did nothing.
- The recognition chime played into cutscenes.
- Camera error text said "press C" where C means retry.
- Number keys could pick a boon under an interlude.

**Security:**
- OpenRouter error detail was echoed to callers.
- A malformed `Origin` header crashed both functions.
- Free-form move names reached the LLM prompt through stored history.
- The dev middleware had no Origin check.
- There was no `.vercelignore`.

**Visual:** the boss-down card's text overlapped the EXECUTED/ELIMINATED banner and was hard to read on phones.

## 15. Performance risks [V/A]

- **Sculpt bake:** 158k triangles, decoded once at load [V].
- **Auto-quality:** drops a tier after sustained low FPS in fights [V].
- **Cost [A]:** WebGL plus MediaPipe inference on low-end phones is the main risk. MediaPipe runs at about 22 Hz on phones and 30 Hz on desktop, with GPU delegate and CPU fallback [V in code].
- **Not measured:** real-device frame timing was not measured in this pass. Headless and hidden-pane timings are not representative [V].
