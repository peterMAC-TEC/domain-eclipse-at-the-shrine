# DOMAIN · Implementation plan

The milestones follow the order set in the implementation directive. Each one records what the repository already had (see PROJECT_AUDIT.md), what this pass changed, and the evidence. Statuses:
- **Done:** implemented and verified.
- **Done (interim):** works, but uses temporary procedural art or audio, labelled honestly in the code and the manifest.
- **Open:** not done.

| # | Milestone | Status |
|---|---|---|
| 1 | Critical runtime stability | Done |
| 2 | Input recognition and fallback controls | Done (except real-camera tuning) |
| 3 | Combat engine and abilities | Done |
| 4 | Boss AI and combat state machines | Done |
| 5 | Kagero quality benchmark | Done (interim) |
| 6 | Fourfold Beast | Done (interim) |
| 7 | Lantern Warden | Done (interim) |
| 8 | Hollow Abbot | Done (interim) |
| 9 | All 18 campaign chapters | Done |
| 10 | Animated cinematics | Done (interim) |
| 11 | Character and environment improvements | Open: colossal monster rebuild |
| 12 | VFX and audio | Done (interim): 73 of 106 audio assets still missing |
| 13 | UI and responsive behaviour | Done |
| 14 | Performance and accessibility | Partly open: no real-device profiling |
| 15 | Full QA and regression | Done; see FINAL_QA_REPORT.md |

---

## M1 · Critical runtime stability: Done
- **Objective:** no crashes and no state the game can get stuck in, from title to either ending.
- **Current state:** stable. The production build passes and there were no runtime exceptions in any campaign run.
- **Files:** `src/ui/motion.js` (end-screen count-up crash, fixed in the previous pass); `src/game/engine.js`.
- **Tests:**
  - full-campaign runs through real inputs (`tests/qa-campaign.js`, `tests/qa-run.mjs`);
  - all `tests/*.mjs`.
- **Acceptance:** zero exceptions and zero stalls across all campaign runs. Met.
- **Risks:** an untested GPU or browser combination.

## M2 · Input recognition and fallback: Done, except real-camera tuning
- **Objective:**
  - all 5 signs on camera, keyboard and touch;
  - camera failure never blocks play;
  - no double casts.
- **Changes in this pass** (`src/input/hands.js`, `src/main.js`, `src/ui/hud.js` wiring):
  - **Camera stops mid-run:** an `ended`/`inactive` listener plus a 2.5 s frame watchdog. The game pauses with the message "The camera stopped…".
  - **Camera started twice:** a `startingTracker` guard, and a press while starting cancels. No orphaned camera, no double casts.
  - **Fireball launched by closing the hand:** no Shield cast as well (a 450 ms post-launch quiet period, and a different sign mid-charge ends the charge).
  - **Fireball charge:**
    - ignores a single misread frame (110 ms tolerance);
    - ignores a handedness flip on the one tracked hand;
    - palm into circle cancels the charge and opens the Seal.
  - **Swipe-to-dodge:** now delivered to the game.
  - **Palm outside fights:** fires at once during rituals, gates and the choice, so the ritual perfect window is reachable. The same applies to key `1` and the card.
  - **Accidental choices:** a held or released key can no longer pick the ending or a boon. Keys are ignored under interludes, Help and Settings.
  - **Small fixes:**
    - Enter on the Fireball card works;
    - no recognition chime into cutscenes;
    - camera messages say "camera button" instead of "C".
- **Tests:**
  - `tests/gestures.mjs`: 4 new regressions; 50/50 pass, and the new ones fail on the old code;
  - `tests/qa-camera.mjs`: fake webcam allowed, camera stopped mid-fight, permission denied;
  - keyboard and touch full campaigns.
- **Acceptance:** keyboard alone and touch alone each complete the campaign; camera denial leaves the game playable. Met.
- **Risks / open:**
  - classifier thresholds have only been checked with synthetic landmarks and earlier manual webcam play, not across many players, hands and lighting conditions;
  - the handedness-confidence gate (reviewer finding 9) is unconfirmed and was left as is.

## M3 · Combat engine: Done
- **Objective:**
  - 5 signs, 4 combos, the Seal meter and the Hollowed state behave as designed;
  - death and checkpointing are correct.
- **Changes (`src/game/engine.js`):**
  - combo chain and block memory reset per chapter and retry;
  - the Seal streak decays in wave chapters too;
  - a late Shield on the Tailed Roar is a real hit (Seal break, grading, AI learning);
  - a sealed start survives a retry.
- **Tests:**
  - `combo`, `kagero`, `sim`, `spam`, `pacing` and `difficulty` (balance table compared before and after);
  - campaign runs record all 4 combos, Seal fills, Hollowed and a death with checkpoint retry.
- **Acceptance:** met (see FINAL_QA_REPORT.md §3).

## M4 · Boss AI: Done
- **Changes:**
  - a staggered or Seal-bound Kagero can no longer read a combo or strike off its telegraph;
  - boss scripts read this encounter's habits, not the whole run's (the Beast is no longer rapture-only by chapter 7).
- **Unchanged:** the local brain works without OpenRouter; verified in the production preview with no API.
- **Tests:** `difficulty` (all four bosses 6/6 winnable on Peace and Mid) and `tactician`.

## M5–M8 · The four bosses: Done (interim art)
- **Gameplay:** every boss is fully playable, with its own patterns, telegraphs, phases and death sequence:
  - **Kagero:** execution ritual;
  - **Beast:** wards, Tailed Roar, lane sweeps;
  - **Warden:** lantern shield;
  - **Abbot:** Hollowed, then the Seal finisher, then the ending choice.
- **Art status:** procedural sculpted models, labelled TEMPORARY. The visual bible's colossal-monster direction is **not yet met**; see M11.

## M9 · 18 chapters: Done
All 18 chapters complete in order with keyboard only and with touch only (FINAL_QA_REPORT.md §3).

## M10 · Animated cinematics: Done (interim)
- **What exists:**
  - in-engine camera shots for the story chapters;
  - act interludes;
  - the execution cinematic;
  - the boss seal and shatter sequence, with charms flying to the belt.
- **Return of control:** verified in every run; the run reaches the next fight with input live.
- **Open:** authored character animation for the cinematics (needs rigged GLB characters).

## M11 · Characters and environments: Open
- **Next step:** build colossal, non-humanoid boss models in Blender, following the visual bible (silhouette-first), and load them through the existing GLB slot in `character-manifest.json` (`attachRig`).
- **Status:** Blender 5.3.1 works headless (GLB export verified). Nothing has been authored yet, because this is a large art task.

## M12 · VFX and audio: Done (interim)
- **VFX:** complete per boss.
- **Audio:** the procedural synth covers every cue; 33 of 106 authored audio files are present.
- **Voice:** no voice acting, and none is claimed.

## M13 · UI and responsive: Done
- **Checked at:** 480×800, 768×1024, 1280×800 and 1920×1080 (screenshots in the QA run).
- **Fixed:** the boss-down card overlapping the kill banner on phones.
- **Added:** a **Continue** button on the title (`domain2-continue`).

## M14 · Performance and accessibility: partly open
- **Existing:**
  - Low, Medium and High quality, plus auto-drop;
  - reduced motion and reduced audio;
  - an assist Shield window;
  - keyboard-navigable menus with ARIA labels.
- **Open:** profiling on real mid-range phones. Not possible from this environment; headless timing is not representative.

## M15 · QA: Done
See FINAL_QA_REPORT.md.
