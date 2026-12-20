# QA2 report (mobile/touch, responsive, performance, visual) - IN PROGRESS, written incrementally

Environment caveat: headless Chrome 138 with SwiftShader (software GL) on a 6-core machine that sat at 100% CPU
(about 80 chrome processes from parallel QA agents). Absolute frame times are therefore pessimistic and noisy; only relative numbers are meaningful.
Pre-merge snapshot (b69d165). A merge of akash/cinematic-visual-polish follows; items are re-verified after it.

## Defects so far
1. [major] Missing/404 asset on boot: sculpts.bin fallback is slow and silent. In `vite dev` the SPA fallback answers /assets/sculpts.bin
   with index.html (200), `decodePack` throws `RangeError: Invalid typed array length: 1868833084`, and the game falls into live SDF sculpting.
   Under load the loading screen sat at "100%" for 35+ s and never reached "Press any key" (boot class never `ready`). Repro: run `npm run dev`
   without `npm run bake` and open the page (qa/probe.mjs). Same would happen in production if the host's rewrite returns HTML for a missing file.
   Suspect: src/render/sculpt.js loadSculptPack (checks r.ok but not content-type/size sanity), src/ui/title.js (no timeout / progress honesty: shows 100% while still sculpting).
   With the baked pack present (production build), boot reached `ready` in about 4 s.
2. [minor] Production build ships `dist/assets/README.md` and `VISUAL-CREDITS.md` (from public/assets). Harmless but unneeded.
3. [minor] Missing optional prop `machiya-townhouse.glb` is a console warning in preview (`[world] optional architecture unavailable ... Failed to fetch`): handled gracefully.
4. [info] `/api/track` returns 503 in preview (no backend); client handles it (drops events).

## Passed so far
- Production build OK (13 s); JS 1,093 kB (323 kB gzip) single chunk, hands chunk 154 kB, CSS 128 kB, sculpts.bin 1.9 MB.
- No horizontal scroll or canvas size mismatch on the boot screen at 390x844, 360x640, 480x800, 844x390, 800x400, 768x1024, 1280x800, 1920x1080, 2560x1080
  (2560x1080: canvas backing store 2231x941 for 2560x1080 CSS, i.e. internal render scale about 0.87, expected quality scaling).
