# QA-4: animation and visual-motion review (independent, harsh)

Branch akash/agent-qa4, integration snapshot 2b23471. Nothing in src/ or public/ was touched.

## Method and limits
- Deterministic 1/60 s stepping of the real rigs in rig-lab (Ren, Kagero, Beast, Warden, Abbot, Wraith) with per-frame sampling of all 17 bones (angular velocity, acceleration), world foot/hip/blade-tip positions: qa/kag.mjs, qa/kag2.mjs, qa/ren.mjs, qa/wr.mjs, qa/inpage.js, qa/slip.mjs.
- First-person hands: hands-lab at 1280x720 and 390x844, 6 signs, idle / hold / cast at 0.06, 0.15, 0.4, 1.0 s: qa/hands.mjs.
- REAL game, deterministic: qa/game.mjs + qa/vt.js (virtual timers so interludes, narrator and boss intro run in lockstep with game ticks, 60 Hz, 1100x650, 390x844 touch, 1280x720). Captured the Kagero, Beast, Warden, Abbot fights with forced telegraphs, the Kagero boss-intro cutscene, and the red cast on desktop and phone.
- Frames: qa/frames/ (sheets: kag-*.png, kag-fine-cleave.png, kag2-*.png, ren-*.png, hands-d-*.png, hands-p-*.png, g-*.png, intro-rival-*.png). Metrics JSON next to them.
- NOT covered: Ren walk/run inside the real stage at game scale, execution dissolve in the real game (lab only), most cutscenes other than the Kagero intro, wraith waves in the real game (lab only). The slow software renderer means no real-time frame pacing was judged; only pose-to-pose motion.
- Lab floor is y=0; blade-below-floor numbers assume the arena floor is also y=0.

## Ranked defects (most visible and ugly first)

### 1. Giant opaque pale-blue crescent slab on every Kagero strike (severity: highest, every attack)
- Frames: qa/frames/g-cleave-z.png (frames 4 and 5), g-cleave-z2.png, g-dash-z.png (17-24). Lab: kag-fine-cleave.png (t>=1.28 top right).
- What: on the strike a flat, near-solid, light-cyan quarter-ring fills the upper third of the screen for about 0.4-0.5 s, hides the torii and sky, and has no relation to where the blade actually is (blade is down by his hands, arc is up and right). Reads as a placeholder polygon, not a slash.
- Repro: rival chapter, any attack (cleave, dash, ...), strike frame to +0.5 s.
- Cause: legacy `this.trail` RingGeometry(0.62,1.3,28,1,0,1.9), additive, opacity forced to 0.85 while kick>0.4, fixed at body (0,1.5,0.9), rotation.z hard-coded per key (actors.js ~755-759 and 879-881), and it is on the `keep` list in attachRig (line 781) so it survives the GLB swap. The real ribbon BladeTrail already exists.
- Fix: remove `this.trail` from `keep` (or hide it when `rig.anim` exists) and let BladeTrail carry the cut; if an arc is wanted, drive it from the blade tip path and cap opacity at about 0.25 with a falloff in the first 0.15 s.

### 2. Kagero strikes have no swing: they pop (severity: high, every attack)
- Frames: qa/frames/kag-fine-cleave.png (1/60 s steps: t=1.28 sword overhead, 1.30 arms crossed in a different crouch, 1.33 sword already pointing at the floor), kag-fine-rapture.png.
- Numbers (one 1/60 s frame at strike start, t=1.30): blade tip travels 4.63 m (cleave), 3.37 (dash), 4.50 (splitter), 4.01 (rapture), 4.28 (mirage), 4.23 (stormfall); hips move 0.45 / 0.53 / 0.26 / 0.30 / 0.22 / 0.55 m; forearm and hand angular velocity 8 000-10 600 deg/s (130-180 deg in one frame). The whole overhead-to-slam is 3 frames (50 ms). No in-between pose is ever on screen, so the trail ribbon is the only thing that sells the cut.
- Cause: animator.js updateAttack(): `a.w` damped at 40 (49 % in the first frame) while the first strike key is only 0.07-0.12 s with `out5` easing (63 % done after 1 frame), plus the 1.5-1.6x lunge impulse in actors.js.
- Fix: give each strike 2 intermediate keys (mid-swing pose, hands at shoulder height) and a 0.14-0.18 s first segment with `io`/`out` easing, ramp `a.w` over about 3 frames, and add a smear/motion-blur or a 2-frame stretched blade. A real swing needs 6-10 frames at 60 fps. Keep the 50 ms hit-window if gameplay needs it, but spread the pose travel.

### 3. Kagero blade goes through the floor (severity: medium-high, long recoveries)
- Numbers: lowest blade tip y (floor 0): stormfall -0.73 m, cleave -0.48, rapture -0.41; dash and splitter stay above. Frames kag-cleave.png t=1.4-2.0, kag-stormfall.png t=1.4-1.9 (tip below the feet line while the blade is held planted in front for about 0.5-0.7 s).
- Fix: in the stormfall/cleave/rapture strike and recovery keys raise `bd` pitch (blade less vertical, e.g. bd y -0.75 -> -0.55) or clamp the tip IK to y >= 0.02 in Skel.apply.

### 4. Kagero overhead wind-ups hide his face and freeze (severity: medium)
- Frames: kag-stormfall.png t=0.3-1.2 (a full second, forearms cover the face, sword vertical, only a tremble), kag-cleave.png t=1.0-1.28. The 1 s pose is static (hips and head move under 1 cm).
- Fix: shift hands about 8 cm out and apart so the face stays visible; add a slow 2-3 cm weight drift and blade micro-rotation across the hold instead of only `shake`.

### 5. Beast Black Descent hides the head (severity: medium-high)
- Frames: qa/frames/g-beast-descent.png (frames 4-14, about 1.0 s): beast rears, face rolls up and away, camera sees a dark dome with two red legs, reads as a headless blob; the telegraph of the heaviest attack is the least readable pose in the game. Rapture (g-beast-rapture.png) is clear.
- Cause: actors.js ~619 `pitch=-0.62p, lift=0.72p, headP=-0.25p, fRear=-1.25p` (head pitches the same direction as the body).
- Fix: head counter-pitch +0.3..0.4 (headP positive) and pitch about -0.35, so eyes stay visible while the front rises.

### 6. Wraith attack telegraph is almost nothing, then a snap (severity: medium)
- Frames: qa/frames/lab-wraith-bite.png: t=0.1-1.2 s is the same sway, t=1.3 the cloak is already open and arms spread, goes translucent. 
- Fix: add a 0.4 s anticipation (lean back, arms pulled in, cloak gather) before the lunge and a settle after.

### 7. First-person hands (severity: medium; mostly good, a few visible problems)
- Good: idle, guard (both fists) and domain read clearly, sign shapes are legible, finger wave and recoil read.
- Phone 390x844, qa/frames/hands-p-*.png and g-phone-red.png: idle hands are half cut off by the left/right edges; the red cast flash is a 2-3 frame (about 0.15 s) white-out over the centre; the raised palm then sits in front of Kagero for about 0.7 s and covers him (g-phone-red frames 7-11); finisher (hands-p-finisher.png) fills the lower-centre of the screen for 1.5 s.
- Desktop 1280x720, g-desk-red.png: same flash covers about 40 % of the right side at the cast frame; otherwise fine.
- Forearm is a pale grey-white rod against warm skin, with a separate sleeve cuff and a red ring that tilts independently (hands-d-slash.png c0.06). Reads cheap next to the hand.
- Suggested fix (hands.js): cap the aura/flash opacity and size on aspect < 0.95, lower the cast hold height on phones (`fy` is 0), match forearm skin colour to the hand, parent the cuff ring to the sleeve.

### 8. Ren idle and victory are nearly frozen, victory hand snaps (severity: medium for cutscenes)
- Idle over 6.5 s: hips 0.8-1.5 cm, head 4 cm total range, max bone speed 11 deg/s. Reads as a statue (ren-idle-front.png). Victory (ren-victory-front.png) holds the brow-salute for 2.4 s with hips 0.3 cm range; the right hand arrives in one frame (10 096 deg/s at t=0.65) and the pose reads as wiping the brow.
- Fix: double the idle weight shift (hip 0.05 -> 0.1) and add slow breathing sway to victory; give the victory raise 0.25 s of ease.

### 9. Kagero hakama and shoulders are rigid (severity: medium, constant)
- Frames: kag2-walk-q3.png, kag-stormfall.png t=1.4-1.8 (hem becomes a flat wedge on one side), kag2-exec-front.png. The hakama is a single pleated bell that swings as a rigid cone, legs never read during footwork; pauldrons are flat horizontal boards that never follow the arms. No tearing seen, but no cloth life either.
- Fix: stage.js/actors updateCloth: add secondary lag to the hem (two chains per side) and let the pauldron roll with the upper arm.

### 10. Kagero execution kneel: mannequin arms (severity: low-medium)
- kag2-exec-front.png t=3.5-8: both arms hang straight with almost no elbow bend for 4+ s. Also the transition into execCaught moves the forearms 8 000 deg/s in one frame at t=0.4 (guard to overhead in 0.12 s), a snap.
- Fix: bend the elbows 20-30 deg and let the hands rest on the thighs; lengthen the fade-in of execCaught from 0.12 to 0.25 s.

### 11. Kagero dash wind-up reads as hands on hips (severity: low)
- g-dash-z.png frames 3-14: elbows out and hands at the hips while lightning sticks clutter around him. Make the trailing hand go back with the sword visible.

### 12. Warden shield floats (severity: low)
- g-warden-sweep.png: the glowing disc sits beside the body with no arm holding it, drifts left during the sweep. Acceptable as a stylised aura but looks detached next to the spear arm.

### 13. Abbot sleeves are pipes (severity: low)
- g-abbot-toll.png: arms are rigid tubes, no elbow, the cuffs flip at the strike (frames 15-19). Readable, stylised.

### 14. Lab-only artifact worth checking in cutscenes
- Entering `wake` from a standing pose gives a 0.77 m hip jump and 8 600 deg/s leg spike in 1 frame (ren-wake-metrics.json). In the real game wake is the opening scene, so it is probably hidden by a cut, but any cut-less transition into wake/drop will pop (fadeIn 0.01).

## What looks genuinely good
- Ren's walk: lean, arm and hakama swing, no skating (planted foot world speed median 0.00 m/s, p75 0.22; ren-walk-side.png, ren-walk-rec.json). Kagero's gait is the same system and also plants (feet move at exactly 1.60 m/s relative to the body at 1.60 m/s).
- Ren's wake-up sequence (lying, prop up, kneel, stand) reads as a person, not a state machine (ren-wake-q3.png).
- Draw (Ren) sells the weight of the sword draw, no scabbard clipping seen (ren-draw-front.png).
- The Kagero boss-intro cutscene looks excellent: title card silhouette, then a lantern-lit tracking shot of Ren walking; the cut between the wide and the close shot keeps screen direction (qa/frames/intro-rival-a.png, -b.png).
- No T-poses, no limb flips, no root/teleport pops in any capture (rootJump 0, per-frame lunge capped). Beast rapture, Warden sweep and Abbot toll are readable and well-timed. Hands: guard and domain poses.
- Idle life of Kagero (weight shift, bounce) is present, only small.

## Honest scores (1-10)
- Ren (cutscene body): 6.5. Walk/wake/draw 7-8, idle and victory 4.
- Kagero: 5. The system is capable (IK, plant, anticipation) but the strikes pop, the arc VFX is wrong, rigid cloth, blade clips the floor.
- Beast: 6. Strong prowl and rapture, descent unreadable.
- Warden: 6.5. Clear telegraphs and heavy feel, floating shield.
- Abbot: 6. Good silhouette and timing, pipe arms.
- Wraiths: 5. Weak anticipation, snap.
- First-person hands: 6.5. Legible, springy; phone framing and flash problems, cheap forearm.

## Top 5 fixes by player impact
1. Remove the legacy crescent mesh (actors.js 755-759/879-881/781).
2. Spread the Kagero strike over 6-10 frames (animator.js updateAttack and the strike keys).
3. Keep the Beast's head visible in Descent.
4. Cap the first-person cast flash and raised-palm obstruction on phones.
5. Clamp or reposition blade tips above the floor.
