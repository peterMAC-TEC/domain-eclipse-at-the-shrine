# NOTES-E (gameplay feel)

Integration points outside Agent E's files (main.js / HUD):
- `engine.holdGuard()`: call it each tracker frame while `info.raw === 'fist'` (or sign 'guard') to keep the Shield up while the fist is held (hold-to-keep, max 3.5 s). Not wired yet.
- `window.__gesture` (set by HandTracker.interpret): `{t, hands, gesture, raw[], voted[], curl[[index,middle,ring,pinky]], conf, lowLight, size[], growth, charge, sign, fired}` for a tuning overlay.
- Lives HUD hard-codes 3 hearts (hud.js), so lives stay 3; generosity comes from `Game.mercy` (each lost life in the same chapter: +7% warning time, -8% damage, -7% boss HP, less AI adaptation; scaled by DIFFICULTY.mercy).
- Every boss is `rounds: 1`. main.js already hides the "Round" toast when rounds is 1; HUD shows "ONE ROUND". No change needed there.
- Fireball thrust uses screen-space palm growth only: MediaPipe landmark z is wrist-relative and world landmarks are metric (constant hand size), so neither carries camera-direction motion.
