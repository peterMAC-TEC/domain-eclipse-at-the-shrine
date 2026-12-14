# Roadmap

Ordered by value to a player. Each item is done only when it works in the browser build and passes its checks
(see DOMAIN_TEST_PLAN.md).

## Milestone 1 — Stabilise (done, committed locally, not yet deployed)
Critical and high issues from the audit, Boss Rush briefing, defeat feedback, controls help. See DOMAIN_PROGRESS.md.

## Milestone 2 — Ending (done, committed locally, not yet deployed)
The final choice at the bell and two endings.

## Milestone 3 — Release (needs the owner's go-ahead)
1. Push `main` to deploy to production.
2. Check the live site: the 404s, `/api/track`, one full run on desktop and one on a phone, both endings.

## Milestone 4 — Polish (open)
1. #10: decide on the large dark roof shape near the camera in Kagero's arena.
2. #18: a stronger landmark per level (e.g. the village bell tower, the forest torii line, the beast's burning
   grove, the warden's lantern stair), using the existing palettes.
3. #9: re-check limbs on every boss at low quality.
4. Send the ending reached with play stats (whitelist a field in `server/progress.js`) to see which ending players
   choose.
5. A seeded RNG for the spam/difficulty simulations, so their results are repeatable.

## Milestone 5 — Assets (only with licensed or original files)
Character GLBs and the 73 missing audio entries, following the steps in DOMAIN_ASSET_REGISTER.md. No voice
acting is planned unless licensed recordings are supplied.
