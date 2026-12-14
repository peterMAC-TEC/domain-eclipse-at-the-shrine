# DOMAIN — Eclipse at the Shrine · Master build record

The single entry point for the project. Each topic has its own file:

| File | What it holds |
|---|---|
| [DOMAIN_PROGRESS.md](DOMAIN_PROGRESS.md) | What is done, verified and committed, milestone by milestone |
| [DOMAIN_ROADMAP.md](DOMAIN_ROADMAP.md) | What comes next, in order |
| [DOMAIN_ARCHITECTURE.md](DOMAIN_ARCHITECTURE.md) | How the code fits together (the diagram is [architecture.html](architecture.html)) |
| [DOMAIN_ASSET_REGISTER.md](DOMAIN_ASSET_REGISTER.md) | Every art / audio / voice asset, its licence and status |
| [DOMAIN_TEST_PLAN.md](DOMAIN_TEST_PLAN.md) | Automated tests, browser checks and acceptance criteria |
| [DOMAIN_KNOWN_ISSUES.md](DOMAIN_KNOWN_ISSUES.md) | The audited issue list (1–18) with current status |
| [DOMAIN_DECISION_LOG.md](DOMAIN_DECISION_LOG.md) | Decisions and why they were made |
| [playtest-kit.md](playtest-kit.md) | How to run a playtest, the feedback form and the play data |

Asset sourcing notes stay in the repo root: `ASSET_MANIFEST.md`, `ART-PROMPTS.md`, `IMPLEMENTATION.md`, `PITCH.md`.

## The game in one paragraph

Ren climbs a mountain under a frozen eclipse to ring the summit bell. You fight with five hand signs read from a
webcam (palm, L, fist, V, circle), or with taps and keys. There are 18 chapters: training, story scenes, wraith
waves, three gifts (boons) and four bosses: Kagero, the Fourfold Beast, the Lantern Warden and the Hollow Abbot.
After the Abbot falls you choose how it ends: ring the bell alone, or offer him your hand. There are four combos,
three difficulties, a 3-minute Boss Rush, and an AI tactician that plans each boss phase from how you fight.

## Scope that must stay intact

- 18 chapters, 5 signs, 4 combos, 4 bosses, 3 boons, 3 difficulties, Boss Rush.
- Every chapter is playable with the camera, with touch, and with the keyboard alone.
- Vanilla ES modules, Vite 6 and three.js. No React, no TypeScript rewrite.
- Original or properly licensed assets only (see the asset register).
- No camera frames ever leave the device. Play stats are anonymous gameplay numbers, and players can turn them off.

## Rules for working on it

- `git push origin main` deploys to **production** (Vercel). Commit locally; push only with the owner's go-ahead.
- Keys live only in `.env.local` / Vercel env and are read server-side. Never in front-end code, never `VITE_`.
- `public/__bot.js`, `/lab.html` and `/tests/*` must never ship. Check they return 404 after every deploy.
- A feature counts as done only when it works in the real browser build and passes its tests.
- Do not claim voice acting: narration is the device's own speech synthesis (Web Speech API).
