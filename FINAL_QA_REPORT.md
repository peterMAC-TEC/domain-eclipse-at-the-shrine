# DOMAIN · Final QA report

- **Date:** 16 December 2026
- **Build under test:** working tree on top of `4c86de2`, not yet committed or deployed
- **See also:** PROJECT_AUDIT.md (facts, marked verified or assumed) and IMPLEMENTATION_PLAN.md (milestones)

## 1. Summary

**Every acceptance item in the directive passes in a real browser through real inputs**, with no OpenRouter, no Supabase and no webcam:
- 5 signs, 4 combos, the Seal meter, Hollowed, 4 bosses, 18 chapters, both endings;
- pause, death with checkpoint retry, and camera failure handling;
- the full campaign on keyboard alone and on touch alone;
- cinematics hand control back.

The build and all tests pass.

**What is not finished is art, not function.** Characters are procedural TEMPORARY models, so the visual bible's colossal-monster bosses are not built yet, and 73 of 106 authored audio cues are missing (the synth plays instead). Section 7 has the full list.

## 2. Tests and build (actual results)

| Check | Result |
|---|---|
| `npm test` (new: runs all 10 suites) | **all 10 passed** |
| assets | 15/15 |
| drill (tutorial) | 14/14 |
| gestures | **50/50** (4 new regression tests; they fail on the old code) |
| kagero (execution) | 57/57 |
| tactician | 14/14 |
| combo | all 4 combos fire; demo path OK |
| sim, spam, pacing | full campaign won (spam: 96 casts, lowest HP 59) |
| difficulty | every boss 6/6 winnable on Peace and Mid, before and after the fixes |
| `npm run build` | OK. 19 sculpts baked (158,668 tris, 1.86 MB). Main JS bundle 932 KB plus hand tracking 152 KB. `dist/` holds only `index.html`, `assets/` and `tracking/` |

## 3. Full campaign playthroughs (real inputs, headless Chrome and the in-app browser)

**How the runs were made:**
- `tests/qa-campaign.js` plays only through real key events or real taps on the on-screen buttons. It never calls game methods.
- `tests/qa-run.mjs` drives Chrome over the DevTools protocol, takes a screenshot at every new chapter and state, and fails on any exception or stall.

**What every run recorded:** all 4 combos (shieldburst, blackstar, counterslash, inferno), all 5 signs, the Seal filled, Hollowed reached, the ending card shown, 0 errors and 0 console exceptions.

| Run | Server | Input | Size | Graphics | Ending | Death/retry | Result |
|---|---|---|---|---|---|---|---|
| 1 | dev, visible pane | keyboard | 770×1004 | default | Bell | died in Warden, retried from checkpoint | **won**, 18/18 chapters |
| 2 | dev, headless | touch | **480×800** | **Low** | Mercy | died vs Kagero, retried | **won**, 18/18 |
| 3 | **production preview** | keyboard | **1280×800** | **High** | **Bell** | died vs Abbot, retried | **won**, 18/18, 341 s |
| 4 | **production preview** | touch | **768×1024** | **Medium** | Mercy | 1 retry | **won**, 18/18, 310 s |
| 5 | **production preview** | keyboard | **1920×1080** | **High** | **Mercy** | none | **won**, 18/18, 292 s |

**Notes on the runs:**
- **Graphics level:** the requested level was applied and confirmed in every run. In headless Chrome (software GPU) the game's auto-quality then stepped down to Low during fights, which is its designed behaviour on a slow GPU. High and Medium rendering on a real GPU was checked in the visible pane, not in headless.
- **Production preview:** runs 3–5 were served by `vite preview` with **no API routes at all**:
  - `/api/boss-plan` is not served, so the local boss AI played;
  - `/api/track` returned 404 and was ignored.
  - This proves offline play works.

## 4. Camera (`tests/qa-camera.mjs`, production preview)

| Case | Expected | Actual |
|---|---|---|
| No camera (Play without a camera) | Full game | Runs 1–5 above |
| Fake webcam, permission allowed | Tracking goes live | "Waiting for permission" notice, then **LIVE**; camera button reads "Camera on" |
| Camera stops mid-fight (track ended) | Pause and explain, no silent dead state | **Paused**, notice "The camera stopped. Use the camera button to restart it, or keep playing with keys and taps." Button reads "Camera off". After Resume, a key press reaches the engine |
| Permission denied | Clear message, still playable | Notice "Camera access was blocked. Allow the camera… or just play with taps and keys." Run keeps going in `fight` |

**Not tested in this pass:** recognition with real hands in front of a real webcam. The classifier is covered by 50 synthetic-landmark tests and by earlier manual play. Tuning across many players and lighting conditions is still open.

## 5. Visual verification

Screenshots were taken at every chapter and state for all 5 runs (about 90 frames) and checked as contact sheets: title, training, combat, all four bosses, boons, the execution cinematic, boss-down cards, story chapters, the finisher, the ending choice, the epilogue and the end screen, at all four sizes.

**Results:**
- **Black screens on Low:** none.
- **HUD clipping at 480×800:** none (ability bar, health and energy, boss bar).
- **Shield obstruction / camera clipping:** none seen in the captured fight frames.
- **Mobile layout:** ending-choice cards stack correctly at 480 px and sit side by side at 768 px.
- **Pause, help and settings:** sheets render and block input (now enforced in code).

**Overlap fixed in this pass:**
- **Problem:** on phones the boss-down card (title, kanji, ritual line) sat under the EXECUTED/ELIMINATED banner, and its small text was unreadable over the arena.
- **Fix:** the card now starts lower and its text has a soft dark backing (`src/styles.css`, end of file).

**Still to watch:**
- In the approach chapter, a toast, the coach card and a dialogue line can appear together for about 1 s at 480 px. They do not overlap each other, but it is busy.
- The "SHATTER / Forbidden Seal" finisher flash is intentionally bright.

## 6. Bugs fixed in this pass

**Combat:**
1. A staggered or Seal-bound Kagero could read a combo and strike off its telegraph.
2. Boss scripts used whole-run habit counts, so the Beast became nearly rapture-only by chapter 7. They now use this encounter's counts.
3. The combo chain and block memory carried over across chapters and retries.
4. The Seal streak never decayed in wave chapters.
5. A late Shield on the Tailed Roar skipped hit bookkeeping: no Seal break and no AI learning.
6. A sealed start from chapter select lost its Seal on retry.

**Input:**
7. A camera that stopped mid-run left the game silently dead. It now pauses with a message.
8. Pressing the camera button twice while it started opened two trackers: double casts, and the camera light stayed on.
9. Closing the hand to launch a Fireball also cast Shield.
10. One misread frame or a handedness flip launched a charging Fireball early.
11. Going from palm into the circle fired a Fireball before the Seal.
12. Camera swipe-to-dodge was computed but never delivered.
13. Palm charged during rituals, gates and the choice, so the ritual perfect window was unreachable.
14. A held or released key could pick the ending, and number keys could pick a boon under an interlude.
15. Input was accepted while Help or Settings froze the run.
16. Enter on the Fireball card did nothing.
17. The recognition chime played into cutscenes.
18. Camera messages said "press C", but C means retry.

**Security:**
19. OpenRouter error details were sent to callers. They are now server-log only.
20. A malformed `Origin` header crashed both API functions. It now returns 403.
21. Free-form move names could reach the LLM prompt. Moves are now restricted to the 11 known attacks.
22. The dev middleware had no Origin check.
23. There was no `.vercelignore`. Added: it excludes `.env*`, tests and lab files.

**UI:**
24. The boss-down card overlapped the kill banner on phones.
25. **New:** a **Continue** button on the title resumes from the last story chapter reached. It survives reloads and is cleared on finishing the story.
26. Stale "Barrier" wording in code comments was renamed to Shield.

## 7. Known limitations and remaining issues (honest)

| Area | State |
|---|---|
| **Boss art** | Procedural sculpted models, labelled TEMPORARY. The visual bible's colossal non-humanoid monsters (thunder demon, four-souled fox beast, walking fortress, cosmic void) are **not built**. The GLB slot exists (`public/assets/characters/character-manifest.json`, all 6 entries `missing`) and Blender 5.3.1 headless export is verified. |
| **Audio** | 33 of 106 authored cues are present; 73 use the procedural synth. There are no voice-acting assets, and none is claimed. |
| **Production bible** | `DOMAIN_ULTIMATE_PRODUCTION_BIBLE.md` is not on this PC. Work followed the directive's locked decisions and the Visual Direction bible (.docx). |
| **Real webcam** | Recognition with real hands is not re-verified in this pass (headless has only a fake camera). The handedness-confidence gate flagged by the input review is unconfirmed and was left as is. |
| **API rate limiting** | In memory, per serverless instance. Set a **credit limit on the OpenRouter key** (and optionally a Vercel Firewall rate rule) to cap spend. |
| **Supabase** | RLS is on with no policies. Writes go through `SECURITY DEFINER` RPCs that anon may execute. The key is server-side only, so the risk is low; restricting RPC execution to `service_role` would harden it. |
| **Exposed OpenRouter key** | A key was pasted into chat earlier in this session. **Rotate it** in OpenRouter and update Vercel. |
| **Performance** | No real-device phone profiling. Headless timing is not representative. Auto-quality is the safety net. |
| **ART-PROMPTS.md** | Not yet updated to the visual bible's §11 request. |

## 8. Deployment

**Environment variables (Vercel → Project → Settings → Environment Variables):**

| Variable | Needed for | Required? |
|---|---|---|
| `OPENROUTER_API_KEY` | LLM boss tactician | Optional. Without it the local AI plays |
| `OPENROUTER_MODEL` | Model override | Optional |
| `SUPABASE_URL`, `SUPABASE_KEY` (server-side only) | Anonymous playtest telemetry | Optional. Without them telemetry is a no-op |

**Steps:**

```powershell
npm install
```
```powershell
npm test
```
```powershell
npm run build
```
```powershell
npm run preview
```

- Preview opens at http://localhost:4173.
- `git push origin main` auto-deploys to Vercel production. **Nothing from this pass is committed or pushed yet.**
- To re-run the browser QA (needs Chrome and a running preview):

```powershell
node tests/qa-run.mjs --url http://localhost:4173/ --mode touch --ending mercy --w 480 --h 800 --quality low
```
```powershell
node tests/qa-camera.mjs --url http://localhost:4173/
```
