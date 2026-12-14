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

## Earlier (already live)

- Supabase play tracking (10 newest events per player) and bosses that remember the player (112b60b, d1b747a).
- Google Form feedback buttons with prefilled stats (6538f13).
- Narrated story cinematics, interludes, CC0 music and sfx, screen wake lock and more (see `git log`).

## Scope check

18 chapters ✓ · 5 signs ✓ · 4 combos ✓ (combo.mjs) · 4 bosses ✓ · 3 boons ✓ · 3 difficulties ✓ (difficulty.mjs) ·
Boss Rush ✓ · camera / touch / keyboard ✓ · final choice + 2 endings ✓
