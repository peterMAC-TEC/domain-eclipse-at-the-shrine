# DOMAIN — first-cut playtest kit (5 players)

Live game: https://domain-eclipse-at-the-shrine-psi.vercel.app/

## 1. The Google Form

Title: **DOMAIN — Eclipse at the Shrine · Playtest feedback**
Description: *Thanks for playing! This takes about a minute. Please don't put personal details in your answers.*

| # | Question | Type | Options |
|---|----------|------|---------|
| 1 | First name or nickname (optional, only so we can thank you) | Short answer | — |
| 2 | What did you play on? | Multiple choice | Phone · Tablet · Laptop / computer |
| 3 | How did you control Ren? | Multiple choice | Hand signs with the camera · Touch buttons · Keyboard · A mix |
| 4 | How far did you get? | Multiple choice | Training camp · The woods · Kagero (Chapter I) · The Beast (Chapter II) · The Warden (Chapter III) · Sorai (Final) · I finished it |
| 5 | How fun was it overall? | Linear scale 1–5 | 1 = not fun, 5 = loved it |
| 6 | How easy was it to understand what to do? | Linear scale 1–5 | 1 = very confusing, 5 = very clear |
| 7 | Did the hand signs work for you? | Multiple choice | Yes, most of the time · Sometimes · Rarely · I didn't use the camera |
| 8 | How did you feel about the story and the narrator? | Linear scale 1–5 | 1 = skipped it, 5 = it pulled me in |
| 9 | Best moment? | Paragraph | — |
| 10 | What confused or annoyed you? | Paragraph | — |
| 11 | One thing you'd change? | Paragraph | — |
| 12 | Play stats (filled in by the game, please leave as is) | Short answer | — |

Settings: don't collect email addresses; don't limit to one response (people may replay).

### Connect it to the game
1. In the form, open the ⋮ menu → **Get pre-filled link**.
2. Type `STATS` (exactly) in question 12, then click **Get link** → **Copy link**.
3. Paste that link into `FEEDBACK_URL` in `src/feedback.js` and push.
   The game then shows **"Tell us what you thought (1 minute)"** on the end screen and **"Give feedback"** in the pause menu.
   The game replaces `STATS` with anonymous numbers from that session, for example:
   `12 min · 2 run(s) · furthest: warden · 14 chapters seen · deaths: 1 · finished: no · input: camera · phone/tablet`
   No name, camera frames or device identifiers are sent.

## 2. Running each session (about 10–15 minutes)

1. Send the live link. Ask the player to use a phone propped up, or a laptop with a webcam, in a well-lit room.
2. Ask if you can screen-record or film the screen. Only record with their OK, and don't film faces without permission.
3. Say only: *"Play it as if I'm not here. Think out loud if you can."* Don't explain the controls: the training camp should do that.
4. Watch and note where they hesitate, what they say out loud, and when they smile or get frustrated.
5. When they finish (or after about 10 minutes), ask them to tap **Tell us what you thought** and fill in the form.
6. Ask one follow-up face to face: *"What would make you play again?"*

### Notes sheet (one per player)

| Player | Device / input | Got to | Stuck at | Quote | Fixed in build |
|--------|----------------|--------|----------|-------|----------------|
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |

## 3. Proof of progress to upload

- [ ] GitHub repo link and latest commit
- [ ] Google Form **Responses → Summary** screenshot (shows 5 or more responses with charts)
- [ ] Linked response sheet (Responses → **Link to Sheets**) screenshot or export
- [ ] 1–2 screen recordings or photos of someone playing, taken with their permission
- [ ] A short "what we heard → what we changed" list made from the notes sheet

## Play data in Supabase (automatic)

Every play is logged anonymously to the Supabase project `domain-eclipse-playtests`
(https://supabase.com/dashboard/project/rvfkrszbzmrivnjxweyc → Table Editor).

- `players`: one row per browser (random id): runs, deaths, wins, bosses beaten, furthest chapter, play minutes,
  and `habits` (technique use, perfect blocks, dodges, how each boss attack ended). The boss AI reads this row.
- `events`: the newest 10 events per player (older ones are deleted automatically to keep storage tiny).
- Views `progress_overview` and `deaths_by_chapter`: screenshot these as proof of play data.

Nothing personal is stored (no names, emails, IPs or camera frames). Players can switch it off in Settings.
Server settings: `SUPABASE_URL` and `SUPABASE_KEY` in Vercel and `.env.local` (never in front-end code).

## What to ask about in this build (2026-12-15)

- **The final choice.** After the Abbot falls, players choose to ring the bell alone (palm / 1) or offer their
  hand (fist / 3). Ask which they picked and why, and whether the choice felt like theirs.
- **Losing a life.** Did the "You fell" card help them understand what hit them?
- **Boss Rush briefing.** Did it set them up for the four fights?

Project status and the full issue list are in `docs/DOMAIN_MASTER_BUILD.md`.
