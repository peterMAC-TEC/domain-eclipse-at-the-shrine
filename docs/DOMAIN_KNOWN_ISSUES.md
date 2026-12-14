# Known issues — audit status

The 18 issues from the build document (Part 17), reproduced in the dev build at localhost:5173. Checks used the
in-app browser at 770×1004 (portrait, phone-like) and 1280×760 (desktop). Last updated 2026-12-15.

Status: **Fixed** (fixed and checked in the browser) · **Already fixed** (could not reproduce) · **Open**.

| # | Issue | Status | What was found / done | Commit |
|---|---|---|---|---|
| 1 | Low graphics renders black | Already fixed | Low quality renders the full scene | — |
| 2 | Camera start fails silently (no webcam / blocked) | Fixed | A clear notice appears above cinematics, worded for the cause: blocked, no camera, busy, needs https, or unsupported. A permission prompt left unanswered shows "Waiting for permission" after 9 s. Keys and taps keep working. | 6e81c44 |
| 3 | Esc does not pause | Already fixed | Esc pauses, game time freezes, and resume works | — |
| 4 | Shield effect covers the whole screen | Fixed | The dome is smaller and further from the camera. It fades by screen position, so it clears the HUD, the screen edges and the enemy. | 6e81c44 |
| 5 | Effects hide the enemy | Fixed | Same change as #4 (the enemy area stays clear) | 6e81c44 |
| 6 | Enemy missing during the training Shield lesson | Fixed | The spirit was present but boxed in by two cards on narrow screens. The lesson card now shrinks to its title while an attack is incoming. | 012d2e5 |
| 7 | No transition or skip after training | Already fixed | "Training complete. The story begins." then the wake scene, which moves on by itself (TAP TO SKIP works) | — |
| 8 | Unclear training completion | Already fixed | Same as #7 | — |
| 9 | Detached limbs on characters | Not reproduced | Kagero checked close up at 1280×760: no gaps. Re-check on other bosses and low quality. | — |
| 10 | Grey polygon in Kagero's arena | Open (needs a decision) | No grey polygon found. A large dark roof shape sits close to the camera on the right of the arena, which may be what was reported. Needs a design call: move it or keep it. | — |
| 11 | Boss name cut off and dialogue over the attack warning (mobile) | Fixed | The boss name wraps onto its own line. Dialogue fades within 80 ms whenever an attack warning shows. | 6e81c44 |
| 12 | How to play does not scroll with PageDown | Fixed | PgUp/PgDn, Home/End, arrows and Space scroll any open sheet | 012d2e5 |
| 13 | Debug / placeholder text visible to players | Fixed | The asset-status line in Settings and the "TEMPORARY asset" console lists are now dev-only | 012d2e5 |
| 14 | Audio manifest reports missing files as present | Not reproduced | All 106 entries checked against disk: 33 present, 73 marked missing, 0 mismatches. Missing entries fall back to synthesised sound. | — |
| 15 | Boss Rush starts with no briefing | Fixed | Briefing screen: the four bosses and how to answer each, the rules, keys, and your best rush time (saved) | 012d2e5 |
| 16 | Death / checkpoint feedback unclear | Fixed | A "You fell" card names the attack that landed and how to answer it, says where you restart and shows lives left. The defeat screen offers "Retry this chapter" (C) or "Start over" (R). | 012d2e5 |
| 17 | Advertised controls do not match | Fixed | Help now lists dodge (A/D, ←/→), finisher (F), look (↑/↓), X, H and PgUp/PgDn. C is camera in play and retry after a defeat. | 012d2e5 |
| 18 | Levels lack visual identity | Open | Not started. Each act already has its own palette and theme (village, forest, rival, beast, warden, summit); a stronger landmark per level is on the roadmap. | — |

## Other notes

- The `window.__domain` debug hook ships in the production build (it did before this pass too). It only lets someone cheat in their own browser console; there is no shared leaderboard. Gate it behind `import.meta.env.DEV` if live smoke tests stop needing it.
- The bundled MediaPipe file (`src/vendor/mediapipe-tracking.js`) carries no licence header. MediaPipe is Apache 2.0, so its licence/NOTICE text should be added to the repo.

- The "mash penitent" spam bot (a deliberately bad button-masher) sometimes loses the full run. It loses on the
  baseline too (3 of 3 runs), so it is random variation; the tests use no fixed random seed.
- Two test players remain in the Supabase `players` table, from the tracking checks. The owner can delete them.
- In-app browser camera access is blocked, so live hand tracking was not re-tested in this pass; the gesture unit
  tests (38) pass.
