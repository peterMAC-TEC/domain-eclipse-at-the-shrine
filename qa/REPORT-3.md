# QA agent 3 report (flow, edge cases, stress, AI backend)

Coverage note: a usage-limit interruption plus a heavily loaded machine (headless software GL ~90 ms/frame) limited browser time. NOT covered: 20+ minute soak, per-chapter 5-minute browser fuzz (only rival, ~9800 inputs), real camera denied/unplugged flows (code-read only), settings changes mid-fight, save-state corruption in browser. Engine-level fuzz covers every chapter.

Branch akash/agent-qa3. Scripts: qa/api-probe.mjs, qa/engine-fuzz.mjs, qa/ui-fuzz.mjs, qa/lib.mjs.
Part 1 was run on the pre-merge snapshot; re-verification on the merged branch follows.

## Defects (so far)
1. MAJOR (browser-verified on merged branch; qa/ui-defect1.mjs) - delayed end card appears over a new run.
   src/main.js `case 'defeat'` (setTimeout showEnd 1400ms) and `case 'won'` (1500ms) are not cancelled.
   Evidence: after R the state is fight, 2.5 s later UI shows `interlude,end` (defeat card over the live run). Repro: die with no lives left, press R (or C) within 1.4 s: new run starts, then the "You fall" card pops over it.
   Same after winning and pressing R inside 1.5 s, or going to title.
2. MINOR - api: boss "constructor"/"toString"/"__proto__" pass `!BOSSES[boss]` in server/tactician.js parseRequest,
   then fail with 400 and the internal message "BOSSES[boss].moves is not iterable". Harmless but leaks internals; use Object.hasOwn.
3. MINOR - `window.__domain` (game, act, tick, begin, settings) is exposed in production (src/main.js last lines): cheat surface.
4. MINOR - dev server (vite.config.js) has no rate limit on /api/boss-plan or /api/track (prod function does). Dev only.
5. MINOR - api/boss-plan.js reads the whole body before checking the 4000 limit (request.text()). Vercel caps bodies anyway.
6. MINOR (verified) - src/game/engine.js win() writes `domain2-best` for boss-rush/demo runs: a demo win with score 5000 set best to 6350, so the title shows a fake "Best run". Guard with !this.demo.
7. NOTE - Esc during an interlude pauses the game but narrator audio and interlude timers keep running (observed: pause=true with interlude=true).
8. NOTE (guess) - cancelling the camera while MediaPipe is still loading can briefly open the camera afterwards (hands.js start() has no cancel check before getUserMedia).
9. NOTE - tracking is opt-out (default on, persistent random player id sent to /api/track and boss-plan). Consider consent copy.
10. NOTE - dev `public/assets/sculpts.bin` missing unless `npm run bake`: dev server returns HTML for it, decodePack throws RangeError, caught, falls back to live sculpting. Build bakes it.

## Passed
- API with no OPENROUTER_API_KEY: GET -> {online:false}; POST -> 503 clean message; malformed JSON 400; 4001+ bytes 413; foreign/`null` Origin 403; PUT/DELETE 405.
- Mocked upstream: 401 body with key text is NOT echoed to client (logged server-side only: stays in server logs); timeout -> 504 "model timed out"; garbage/empty plan -> 504; weights clamped to [-1,1], unknown moves dropped; HTML chars stripped; prototype-pollution body harmless; prod rate limit 20/min per IP works.
- No key-like strings in src, public, docs, scripts, api, server, nor in a fresh vite build output; no OpenRouter/Supabase host or key in the bundle. Client only POSTs numbers (uses/outcomes/health) - no camera frames anywhere (getUserMedia only feeds the local video + MediaPipe).
- Engine fuzz (qa/engine-fuzz.mjs): 432 runs (every chapter x 3 difficulties x seeds, fixed and jittery dt up to 0.5 s, random actions incl. invalid boon/ending indices): zero NaN, health/energy/foe-hp/poise bounds held, lives/score sane, no exceptions. Only "no change for 40 s" was the tutorial waiting for the correct sign (expected).
- Browser fuzz (rival, mid, ~9800 inputs: random keys, Esc, blur/focus, clicks on pause/settings/title buttons, resize, drag): no exceptions, no NaN HUD text, no overlay conflicts.

- Re-run on merged branch (single-round bosses): engine fuzz 432 runs still clean; API probe unchanged (server/api untouched by merge).
