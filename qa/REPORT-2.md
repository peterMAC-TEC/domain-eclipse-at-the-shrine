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

## Post-merge (f7c6cbb, production build via `vite preview`; `?qa` needed to expose window.__domain in prod, by design)
Harness: qa/fight-set.mjs (title, rival/beast/warden fight, forced death, retry), shots in qa/shots/fight/<vp>-<mode>-<quality>/, numbers in qa/fight-results.jsonl.
5. [major] Subtitle/caption collides with the phase-pip bar and element chips on phones. The 3-pip phase bar and the chip row (rain/fire seals) draw
   on top of the caption's second line, striking through text. Repro: 360x640 touch, `__domain.begin({from:'warden'})`, wait for fight.
   Evidence: qa/shots/fight/360x640-touch-medium/04-warden-fight.png (caption "The master promised the eclipse would end all grief" struck through),
   02-rival-fight.png ("this gate." overlapped by the pip bar); 390x844 02-rival-after.png same. Suspect src/ui/hud-layout.css (phone block) / subtitles.js position vs `.phase-bar`/chips.
6. [minor] Caption box and ability bar cover the lower third of the boss on phones (rival legs hidden behind caption at 844x390 and 360x640). HUD elements cover
   39% of the 360x640 viewport (29% at 390x844). Evidence: 844x390 02-rival-fight.png, 360x640 02-rival-fight.png. Container overlaps reported by the script (combat-ui vs abilities/belt) are parent/child nesting, not defects.
7. [minor] Edge dodge arrows (left/right ‹ ›, ~40x60 px translucent) sit over the boss's flanks on every phone size (e.g. beast flank at 390x844 03-beast-fight.png; Warden's wheel at 360x640). Not obstructive of hands, but they overlap the enemy silhouette.
8. [minor] Ability tile #5 (Domain) shows a tiny "8.5s"/"3.7s" cooldown label that is cut/illegible on phones (about 6 px text under tile). Evidence 390x844 03-beast-fight.png bottom right.
9. [minor] Sign-cue chip in the telegraph banner ("SHOW SIGN" micro label next to LIGHTNING DASH) is illegible at 390 px width (02-rival-death.png).
Passed: boss plate fits at all phone sizes with no horizontal overflow; portrait title/menu at 390x844 clean and uncluttered (01-title.png); Kagero, Beast, Warden visible and centred
(foe projected x = viewport centre, y 262-384 px) in every phone fight; forced death shows the lightning-dash/red vignette, hearts drop and the fight restarts without stuck UI (rival-after.png).
