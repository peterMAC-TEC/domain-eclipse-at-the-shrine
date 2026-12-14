# DOMAIN — Eclipse at the Shrine
**Your hands are the controller.** A first-person ninja-shrine action game where you fight by forming real hand signs on your webcam. Nothing leaves your device.

## The hook (10 seconds)
Make a fist: a Barrier rises. Make an L-sign: Repulsion blasts. Chain two seals: a fused jutsu. Cross your fingers at the end: you break the eclipse.

## Why it is different
- **Embodied input.** On-device MediaPipe hand tracking; no controller. Keyboard and touch fallbacks, so every judge can play.
- **A grammar, not a button map.** Four techniques plus a Domain finisher, chained into combos:
  - Repulsion → Singularity = **Eclipse Convergence**
  - Singularity → Sever = **Gravity Cut**
  - Barrier → Sever = **Mirror Strike**
  - Sever ×3 = **Crescent Tempest**
- **Every boss teaches one idea:**
  - *Kagero* (rival): Substitution beats your spam, so use Singularity to pull him out; Sever cuts his clones.
  - *The Fourfold Beast*: grows a tail per phase; the Tailed Roar needs a Perfect Block.
  - *The Lantern Warden*: shield resists Repulsion; crack it, and it kneels.
  - *The Hollow Abbot*: cannot be killed by hand alone; build the Seal, open a Domain, finish with the Crossed Seal.
- **Perfect Block** is the heartbeat: guard in the last 0.45 s to refund energy and counter-strike.
- **Story with a rival and a betrayal.** Ren carries a sealed Beast; Kagero the rival turns ally; mentor Sorai wants an Eternal Eclipse.
- **Accessible by design.** Assist mode, adjustable hold-times, reduce motion/flashes, high contrast, sound captions, a hand-sign practice dojo.

## Try it in 3 minutes
Title screen → **Quick demo (3-minute boss rush)**. Boss HP is halved; boons are pre-granted.

## Tech
Vite + three.js + MediaPipe, vanilla ES modules. Procedural WebAudio score (Japanese scales, taiko, shakuhachi, koto, shamisen). No asset files for sound; every effect is generated live.

## Controls
Keys 1–4 techniques, Space Domain, W run, arrows look, Esc pause. Or webcam signs: L/open palm, two fingers, fist, pinch, both open palms together.
