# Test plan

## Automated (Node, no browser) — run before every commit

```
node tests/drill.mjs        # training lessons: 14 checks
node tests/gestures.mjs     # hand-sign recognition maths: 38 checks
node tests/kagero.mjs       # Kagero's moves, lanes, execution: 57 checks
node tests/assets.mjs       # manifests vs files on disk: 15 checks
node tests/tactician.mjs    # AI tactician request/plan parsing: 14 checks
node tests/combo.mjs        # the four combos + the Boss Rush chapter path
node tests/sim.mjs          # full campaign by a scripted player (must reach "won")
node tests/pacing.mjs       # campaign length at two action paces
node tests/spam.mjs         # button-mashing players (one, "mash penitent", may lose: expected)
node tests/difficulty.mjs   # every boss × 3 difficulties × scripted/brain bosses
npx vite build
```

The simulations make the final choice automatically (`chooseEnding(0)`). Baseline on 2026-12-15: all unit checks
pass. sim and pacing reach `won`. Difficulty's final-boss wins (peace/mid/lapse × script/brain) are
6/6, 6/6, 6/6, 6/6, 6/6, 3/6, the same as before the endings were added.

## In the browser (dev server, `window.__domain`)

`tests/story-bot.js` plays a whole run in real time: `const { run } = await import('/tests/story-bot.js');
run({ ending: 'mercy' })`, then read `window.__run`.

| Area | Acceptance check |
|---|---|
| Camera | Blocked or missing camera → a specific notice above any cinematic; keys and taps still play |
| Pause | Esc pauses and freezes game time; resume continues |
| Shield VFX | Shield on a 770×1004 and a 1280×760 view: HUD, edges and enemy stay readable |
| Narrow HUD | Boss name is not cut off; dialogue never overlaps an attack warning |
| Training | The spirit stays visible during the Shield lesson; completion leads to the story |
| Help | PgDn / PgUp / Home / End scroll How to play |
| Boss Rush | The briefing shows first; Begin starts Kagero; best time is saved after a win |
| Losing a life | "You fell" card names the attack and lives left; the chapter restarts |
| Defeat | Retry this chapter (button or C) restarts that chapter with 3 lives; R starts over |
| Final choice | After the Abbot: 1 / palm → "The Fourth Bell"; 3 / fist → "Two Hands on the Rope", Abbot stays on stage; the end screen names the ending and counts endings found |
| Production | After deploy: `/__bot.js`, `/lab.html`, `/tests/story-bot.js` return 404; `/api/track` GET returns `{online:true}` |

## Not covered automatically

Live webcam hand tracking (needs a real camera and a person), audio balance by ear, and real-phone performance.
Use the playtest kit (`docs/playtest-kit.md`) and the feedback form for these.
