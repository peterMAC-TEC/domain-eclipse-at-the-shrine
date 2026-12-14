# Architecture

A static Vite site (vanilla ES modules and three.js) plus two small Vercel Functions. The visual diagram is
[architecture.html](architecture.html); this file is the text version and is kept current.

```
 camera ─► input/hands.js ─┐            ┌─► render/stage.js ─► world, actors, fx, post, execution, hands
 keys / taps ──────────────┼─► main.js ─┤
                           │   (glue)   ├─► ui/hud.js, ui/title.js, ui/signs.js
                           │      ▲     ├─► audio.js + audio-assets.js, narrator.js (Web Speech)
                           ▼      │     └─► progress.js ──► /api/track ──► Supabase (anonymous events)
                   game/engine.js ┘ events
                    ▲         └─ game/brain.js (boss habits)  game/tactician.js ──► /api/boss-plan ──► OpenRouter
                    └─ data/content.js, data/executions.js (all tunable content)
```

## Layers

| Layer | Files | Rule |
|---|---|---|
| Rules | `src/game/engine.js`, `brain.js` | No DOM, no rendering. Takes actions and time, emits events. Fully testable in Node. |
| Content | `src/data/content.js`, `executions.js` | Techniques, attacks, enemies, the 18 chapters, combos, boons, difficulty, ranks, the final choice and endings. |
| Glue | `src/main.js` | Wires input → engine → HUD/stage/audio, settings, overlays, the keyboard, pause, tracking. |
| Presentation | `src/render/*`, `src/ui/*` | Reads game state each frame; never changes the rules. |
| Audio | `src/audio.js`, `audio-assets.js`, `narrator.js` | Recorded CC0 files where supplied, otherwise synthesised. Narration uses the device's speech voices. |
| Input | `src/input/hands.js` (+ vendored MediaPipe, loaded only when the camera is switched on) | Sign recognition runs on the device; no frames leave it. |
| Server | `server/tactician.js`, `server/progress.js`, `api/boss-plan.js`, `api/track.js` | Vercel Functions. Keys come from env, are read server-side only, and are rate-limited with a same-origin check. The dev server mounts the same handlers (`vite.config.js`). |

## Game flow

`begin()` → `Game.start({from, sealed, demo})` → chapters run in order via `enter(i)` / `next()`. Each chapter is
one of six kinds: `tutorial`, `story`, `gate`, `waves`, `boon` or `boss`. Boss fights run phases → poise break →
execution or finisher.

After the Abbot's finisher the status becomes **`choice`**: `CHOICE` in content.js holds two options, picked by
sign, key or tap. Palm / 1 = ring the bell alone; fist / 3 = offer your hand. `chooseEnding(i)` sets `game.ending`
and enters the epilogue, which takes its title, narration and lines from `ENDINGS[game.ending]`, so there are still
18 chapters. Boss Rush (`demo`) skips the choice and takes the bell ending. The end screen names the ending and
counts endings found (localStorage `domain2-endings`).

Losing a life: `defeat()` re-enters the current chapter (the checkpoint) and emits `retry` with
`{lives, chapter, by}`. `by` is the last attack that landed (`lastHitBy`), which the "You fell" card shows. At 0
lives the status is `defeat`; the end screen offers Retry this chapter (C) or Start over (R).

## Debug hook (dev only)

`window.__domain = { game, stage, audio, settings, begin, act, tick, sculptsReady }`. Test bots live in `tests/`
and are never built or deployed.

## Persistence (localStorage)

`domain2-settings`, `domain2-best`, `domain2-rush-best`, `domain2-endings`, `domain2-player` (a random anonymous
id for play stats).
