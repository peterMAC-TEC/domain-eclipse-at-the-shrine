# UX layer: technique demonstration, cinematic subtitles, AI proof panel

## Technique demonstration (`src/ui/demo.js`)
- Opens once before the first story run (Begin the story / Play without a camera) and any time from the title ("Technique demo").
  `begin()` called directly (QA, debug, Continue, Boss rush) is never blocked; `navigator.webdriver` skips the auto-offer.
- Steps: welcome, one per technique (Fireball, Singularity, Shield, Sever, Forbidden Seal), cooldown-ring demo, ready.
- Sign, key, cost and cooldown are read from `TECHNIQUES` in `src/data/content.js`.
- Try each with keyboard (1-4, Space), click/tap the card, or a camera sign (main.js forwards fired signs to the demo while it is open).
  It uses its own simulated energy and cooldowns and never touches the real game state.
- Narration is read from `src/data/demo.js` when present (`DEMO_STEPS`, `DEMO`, `STEPS` or default export; each step may have
  `id`, `title`, `narration|text|line`, `technique|tech`); otherwise the local script is used.

## Cinematic subtitles (`src/ui/subtitles.js`, `src/ui/ux.css`)
Decorates the HUD's `#dialogue` ("WHO · line"): gold name plate, typewriter reveal (instant with reduced motion), tap/click/Enter to complete a line,
thin letterbox bars outside fights, high-contrast mode keeps a solid background.

## AI proof panel (`src/ui/proof.js`)
Press `I` (outside the title) or the AI chip. Shows what the boss sees (technique counts, perfect blocks, dodges, charged shots, guard habit,
favourite, last 8), the bounded move weights (-1..+1, only the boss's own moves), the focus/insight, the boss's reply (taunt, telegraphed attack),
a live/fallback badge and a proof log. Limits are enforced by `server/tactician.js`: validated + capped request, weights clamped, 4 s timeout,
local deterministic brain keeps playing when the service is offline. `GET /api/boss-plan` returns `{ ok, online }` (verified under `vite`).
The API key is server-side only (`OPENROUTER_API_KEY`, no `VITE_` prefix); `tests/ux.mjs` scans src/docs/html for key patterns.
