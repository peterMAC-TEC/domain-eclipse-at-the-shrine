# Progress

Live site: https://domain-eclipse-at-the-shrine-psi.vercel.app/ (deploys from `main`).
Everything below is committed on local `main`. **It is not pushed, so the live site does not have it yet.**

## 2026-12-15

| Commit | What | Checked |
|---|---|---|
| 6e81c44 | Shield dome no longer covers the screen; boss name wraps on narrow screens; dialogue gives way to attack warnings; clear camera-failure notices | Browser at 770×1004: shield screenshot, camera-blocked notice over the opening cinematic; all unit tests; build |
| 012d2e5 | Training lesson card shrinks during attacks; keyboard scrolling in sheets; Boss Rush briefing and best time; "You fell" card; Retry this chapter (C); help lists the real controls; dev-only asset notes | Browser: PgDn scroll, briefing open/focus, fallen card, retry with fresh lives via button and key; all unit tests; build |
| 53df8ee | Final choice at the bell and two endings ("The Fourth Bell", "Two Hands on the Rope") | Browser: both endings played to the end screen by key and by sign; ending narration and lines; Abbot stays on stage only when spared; "2 / 2 endings found". sim/pacing/spam/difficulty unchanged from baseline; build |
| (this commit) | The DOMAIN_* project docs | — |

## 2026-12-15 (later) — Forbidden Seal recognition

Players reported the circle sign (Forbidden Seal) was not recognised. Changes in `src/input/hands.js`:
- the circle now accepts a natural "OK" hand (thumb on index tip, other fingers up) as well as an "O" with a small hole;
- a circle seen only in the 2D camera image is no longer thrown away when the 3D estimate misses it;
- the hold needed to fire it is 240 ms instead of 380 ms;
- the crossed-fingers finisher also counts when the tips swap sides, and no longer needs matching depth.
Gesture tests: 46/46 (8 new). Still needs a real-webcam check by a player.

## Leaderboard ("Top Pilgrims")

- Server: `server/scores.js`, `api/scores.js` (POST submit, GET top), dev middleware in `vite.config.js`. Database: `supabase/leaderboard.sql` (table `scores`, locked; RPCs `submit_score`, `top_scores`).
- Client: `src/ui/board.js`. Name field and auto-submit on the end card (win or final defeat, never demo runs); "Top Pilgrims" list on the title and the end card; this device's top 5 shows when the server is offline. Tests: `tests/scores.mjs`.
- Owner must: (1) paste `supabase/leaderboard.sql` into the Supabase SQL editor and run it; (2) confirm `SUPABASE_URL` and `SUPABASE_KEY` are set on Vercel (same ones /api/track uses). Until then the game works and shows the local list.

## Earlier (already live)

- Supabase play tracking (10 newest events per player) and bosses that remember the player (112b60b, d1b747a).
- Google Form feedback buttons with prefilled stats (6538f13).
- Narrated story cinematics, interludes, CC0 music and sfx, screen wake lock and more (see `git log`).

## Scope check

18 chapters ✓ · 5 signs ✓ · 4 combos ✓ (combo.mjs) · 4 bosses ✓ · 3 boons ✓ · 3 difficulties ✓ (difficulty.mjs) ·
Boss Rush ✓ · camera / touch / keyboard ✓ · final choice + 2 endings ✓
