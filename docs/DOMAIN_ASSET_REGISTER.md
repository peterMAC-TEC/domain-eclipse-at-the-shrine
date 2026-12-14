# Asset register

Only original or properly licensed assets ship. Full per-file sourcing notes: `ASSET_MANIFEST.md` (repo root),
`public/assets/audio/CREDITS.md`, `public/assets/audio/audio-manifest.json` and
`public/assets/characters/character-manifest.json`.

| Area | What ships today | Source and licence | Status |
|---|---|---|---|
| Characters (Ren, Kagero, Beast, Warden, Abbot, wraiths) | Procedural models, sculpted in code (`render/sculpt.js`, `sculpts.js`, `actors.js`) | Original, made in this repo | Shipping. GLB slots exist in `character-manifest.json`; all are marked `missing`, so the procedural models are used. |
| World (shrine, forest, stair, summit, sky, eclipse) | Procedural geometry and shaders (`render/world.js`, `fx.js`, `post.js`) | Original | Shipping |
| Hand-sign pictograms | Inline SVG (`ui/signs.js`) | Original | Shipping |
| Music | 6 recorded tracks (`public/assets/audio/music`) | CC0 1.0 from opengameart.org, credited in CREDITS.md | Shipping |
| Sound effects | Recorded sfx (`public/assets/audio/sfx`) | CC0 1.0 from Kenney (kenney.nl), credited in CREDITS.md | Shipping |
| Audio manifest | 106 entries: 33 supplied, 73 not yet supplied | — | Verified 2026-12-15: every "present" entry's files exist on disk; every missing entry falls back to synthesis |
| Synthesised audio | Score, rain bed, stingers and cues without a file (`audio.js`) | Original code | Shipping |
| Narration / voices | The device's own text-to-speech (Web Speech API, `narrator.js`) | Browser / OS voices; nothing is downloaded or sent | Shipping. **No recorded or professional voice acting exists**, so none is claimed. |
| Fonts | System font stacks only | — | Shipping |
| Hand tracking | MediaPipe HandLandmarker, bundled in `src/vendor/mediapipe-tracking.js` | MediaPipe is published by Google under Apache 2.0, but the bundled file has no licence header | Shipping; loads only when the camera is on. **To do:** add the Apache 2.0 licence/NOTICE text for the bundle. |

## Adding an asset

1. Confirm the licence allows commercial use and redistribution (CC0 or CC-BY with credit, or original work).
2. Add the file under `public/assets/...` and set its manifest entry to `present`.
3. Credit it in `CREDITS.md` (audio) or `ASSET_MANIFEST.md`.
4. Run `node tests/assets.mjs`.
