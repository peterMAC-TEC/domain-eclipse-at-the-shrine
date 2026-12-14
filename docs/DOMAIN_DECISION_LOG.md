# Decision log

Newest first.

| Date | Decision | Why |
|---|---|---|
| 2026-12-15 | The final choice reuses the boon screen pattern and changes only the epilogue's content, not the chapter list | Keeps the 18-chapter structure, the chapter tracking and the tests intact; one code path for both endings |
| 2026-12-15 | Both endings bring the dawn; they differ in what Ren does with Sorai | The bell is the goal of the whole game, so neither choice is a "fail" ending; the choice is moral, not mechanical |
| 2026-12-15 | Choice inputs: palm (1) = ring, fist (3) = offer your hand | Uses signs every player has already learned; fist as the "hold / protect" sign fits mercy |
| 2026-12-15 | Boss Rush takes the bell ending without asking | Boss Rush skips all story; asking would add a story beat to a mode built for speed |
| 2026-12-15 | Losing a life restarts the chapter (existing checkpoint); a defeat offers Retry this chapter with fresh lives | Fewer runs end in frustration, and progress up the mountain is never thrown away |
| 2026-12-15 | Shield dome fades in screen space instead of being made smaller only | A world-space dome looks different on every aspect ratio; screen-space fades guarantee the HUD and enemy stay clear |
| 2026-12-15 | Asset-status text and "TEMPORARY" asset logs are development-only | Players should never see build notes |
| 2026-12-15 | Changes are committed locally; pushing (= production deploy) waits for the owner | The build document forbids publishing to production without permission |
| earlier | Supabase keeps only each player's 10 newest events (trigger), with a running summary row | The owner asked for a small database that keeps replacing old entries |
| earlier | Play stats are anonymous, opt-out in Settings, and never include camera data | Privacy: no personal data leaves the device |
| earlier | The AI tactician runs server-side via OpenRouter; keys stay in env | Keys must never reach the browser |
| earlier | Narration uses the device's speech voices | No licensed voice recordings exist; nothing to download, nothing sent |
