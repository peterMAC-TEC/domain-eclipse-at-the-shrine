# QA REPORT 1 (desktop, campaign, enemy visibility) - INTERIM, written incrementally

Branch akash/agent-qa1. Harness: qa/visibility.mjs (+ probe.js, bot.js, cdp2.mjs, batch.mjs). Headless Chrome 1280x720, dev server.
Status: first snapshot (pre cinematic-visual-polish). Re-running on the merged branch next; this file is updated as results land.

## Defects so far (evidence from runs on the pre-merge snapshot)
| # | Sev | Finding | Evidence |
|---|-----|---------|----------|
| 1 | minor | Charge ring ("2% HOLD... RELEASE TO LAUNCH") is drawn over the Fourfold Beast's face when charging Fireball | qa/out/smoke-gpu/state-01-beast-fight.png |
| 2 | minor | `#title-card` is 1300px wide (rect -10..1290) so it overflows the 1280 viewport, and overlaps the dodge arrows / route / cue elements while shown | qa/out/idle-rival/hud-6-rival-fight.png, hud-2..5 |
| 3 | minor (env, dev only) | `public/assets/sculpts.bin` absent in dev: SPA fallback returns HTML, decodePack throws "Invalid typed array length", falls back to live sculpt (slow load). Production `npm run build` bakes it, so verify on the hosted build | console warning in every run |
| 4 | minor | `/api/track` returns 503 on dev server (no api); expected locally, check it does not 4xx/5xx in prod | network log |
| 5 | info | 4 character models and 73/106 audio assets are "TEMPORARY" procedural placeholders (console warnings) | console |
| 6 | info | ANGLE/HLSL shader warnings X3577 (isnan) and X3595 (gradient in varying loop) on program link; harmless but may mean undefined derivatives in a loop (post/fog shader) | console |

## Fourfold Beast (owner: "disappears when attacked")
Smoke run (key bot, chapter beast, 55 s): scene-graph visibility held for 329/356 fight frames; the 27 other frames were flagged only by a pixel-colour heuristic during Guard / Tailed Roar ("rapture") blocks, where the screenshot (qa/out/campaign-win/washed-08-beast-beast-rapture.jpg) shows the beast still on screen but washed pale/purple by the block flash. No frame had the beast group hidden, zero visible meshes, non-finite transform, or off-screen. One 3.3 m single-frame world jump right after a "rapture" hit (likely the lunge animation, unverified). So far I could NOT reproduce a true disappearance; the strongest candidate for the owner's perception is the Shield/perfect-block flash + slow-mo covering the beast. More runs pending.

## Flow checks
- Never-attack bot at Kagero: 3 lives lost at ~22 s each, defeat screen then Continue (C) restarts the chapter with fresh lives; no soft-lock seen.
- No unhandled rejections or page exceptions in any run so far.

## Harness notes
- Frame times under headless software/ANGLE and 3 parallel browsers are unreliable (p50 34-63 ms), do not treat long frames as game defects until a solo lite run (`--lite 1`) is done.
- First two full-campaign runs crashed in my own analysis (Math.max spread); fixed, rerunning.
