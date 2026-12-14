# Commission brief: Kagero, the Shadow Heir (CHR_002)

**Project:** DOMAIN: Eclipse at the Shrine, a browser game (Three.js / WebGL) controlled with webcam hand signs
**Deliverable:** one rigged, animated, game-ready boss character, plus a separate sword prop
**Asset IDs:** CHR_002 (character), CHR_002_W (katana)
**Status:** open for quotes. No artist has been engaged and no licence has been agreed yet.

---

## 1. Who he is

Kagero is the player's rival and the first boss. He is a lean swordsman of about 20, a former shrine guardian who serves the curse because he failed to protect his master. He fights like lightning: fast, precise and arrogant. His defeat is the game's first emotional beat: *"Master… I couldn't protect them."*

**Read in one second:** a navy silhouette, an open coat flaring behind him, one long blade glowing electric blue.

## 2. Visual design

| Element | Direction |
|---|---|
| Build | Lean and tall, long limbs, a duellist's posture (not bulky) |
| Clothing | Deep navy **haori**, open at the front and long enough to flare in a dash, over dark charcoal armour. Armoured shoulder pads (asymmetry welcome) and bracers |
| Head | Spiky dark hair, sharp face, **glowing blue eyes** (emissive) |
| Sword | A long katana whose edge glows `#4ab8ff`; dark guard and wrap. **Separate model** (see §5) |
| Energy | Thin lightning arcs over the body. The game adds them as VFX; you only need emissive accents (eyes, blade edge, optional armour seams) |
| Palette | Navy `#14203a`, charcoal `#1c1c24`, element blue `#4ab8ff`, a touch of silver. **No red** (red belongs to the hero) |
| Style | Stylised, readable at game camera distance: clean shapes, hand-painted or simple PBR. **Not photoreal** |

**Avoid:**
- a generic samurai look
- copying any existing anime, game or film character
- marketplace base meshes or kitbashed purchased parts, unless their licence allows redistribution inside a commercial game and you disclose them
- gore

Concept reference: the client will provide a turnaround (front, side and back) if available. Otherwise concept art is part of this commission (see §9, option A).

## 3. Technical specification

| Item | Requirement |
|---|---|
| Format | **glTF 2.0 binary (.glb)**, one file for the character and one for the sword |
| Compression | **None.** No Draco, no meshopt, no KTX2 (the runtime loader does not decode them yet) |
| Triangles | Character ≤ **35,000**; sword ≤ 3,000 |
| Textures | Embedded PNG or JPEG/WebP, at most **2 × 2048²** (base colour + normal or ORM). Emissive may share a map |
| Materials | glTF Metallic-Roughness. Emissive for the eyes and blade edge |
| Units / axes | Metres, **Y-up**, character faces **+Z**, feet on the origin, pivot at the root |
| Height | About 1.8 m in file (the game rescales to its own boss size) |
| Skeleton | Humanoid, ≤ 65 bones, ≤ 4 weights per vertex. Clean names (see §4) |
| Mesh | One skinned mesh preferred (at most 3). No hidden or unused geometry. Haori and hair may use extra bones for secondary motion |
| Animation | Baked into the GLB, 30 fps, **root motion removed** (in place). The game moves him |

### Required bone names (these are attachment points the game looks up by exact name)

| Socket | Bone name | Used for |
|---|---|---|
| Sword hand | `hand_R` | Katana attaches here: grip centred, blade along the bone's local +Y |
| Spine | `spine_02` | Hit and stagger VFX anchor |

## 4. Animation list (18 clips)

Clip names must match **exactly**: the game reads them by name. All clips are in place.

| # | Clip name | Loop | Length | Notes |
|---|---|---|---|---|
| 1 | `Kagero_Idle` | ✔ | 2–3 s | Sword-ready stance, breathing, coat sway |
| 2 | `Kagero_SwordDraw` | | ~1.2 s | Intro: draws from the hip, settles into the stance |
| 3 | `Kagero_Walk` | ✔ | ~1 s | Slow, predatory circling |
| 4 | `Kagero_Dash` | | ~0.8 s | Lightning dash: a crouched lunge with a long anticipation hold (~0.4 s), then the strike. The player must be able to read the wind-up |
| 5 | `Kagero_QuickSlash` | | ~0.6 s | Fast horizontal cut |
| 6 | `Kagero_HeavySlash` | | ~1.0 s | "Heaven Splitter": a big two-handed diagonal with a clear wind-up |
| 7 | `Kagero_OverheadStrike` | | ~1.0 s | A vertical cleave from above the head |
| 8 | `Kagero_LightningCharge` | | ~1.2 s | Sword raised to the sky, calling lightning ("Stormfall") |
| 9 | `Kagero_Recovery` | | ~0.6 s | Back to idle after a whiff, a vulnerable window |
| 10 | `Kagero_Counter` | | ~1.0 s | A parry pose into a riposte. Also used for his afterimage clones |
| 11 | `Kagero_Hit` | | ~0.4 s | A light flinch, additive-friendly |
| 12 | `Kagero_Stagger` | | ~1.0 s | Poise broken: off-balance, sword dipping, recovers to a guard |
| 13 | `Kagero_Enrage` | | ~1.5 s | Phase 3: a roar or scream, lightning bursting, the coat whipping. Ends in a lower, angrier stance |
| 14 | `Kagero_Exec_BladeCaught` | | ~1.0 s + hold | **Execution, see §4a** |
| 15 | `Kagero_Exec_Struggle` | | ~1.4 s | Execution |
| 16 | `Kagero_Exec_Kneel` | | ~0.9 s | Execution, last frame held |
| 17 | `Kagero_Exec_Dissolve` | | ~2.5 s | Execution |
| 18 | `Kagero_Death` | | ~2 s | A non-execution defeat: falls to one knee, then forward |

Every attack must have an **anticipation readable within 0.3–0.5 s**. The player reacts with hand signs on a webcam, so the wind-ups carry the gameplay.

### 4a. Execution choreography ("Heaven's Last Thunder")

This cinematic plays when the player finishes Kagero. The game drives the camera and VFX; the animation has to sell each beat:

| Beat | Time (s) | Clip | What happens |
|---|---|---|---|
| Catch | 0.0 | `Kagero_Exec_BladeCaught` | Mid-swing, his blade is **stopped dead between two golden seals**. Strain through the arms and shoulders, the face shocked. **The final pose must hold cleanly**: the player performs a hand sign here and the game may freeze on it for 2 s or more |
| Reverse | 2.2 | (holding) | Lightning runs back up his own blade; a small head snap is a bonus |
| Collapse | 3.6 | `Kagero_Exec_Struggle` | His afterimage clones fold into him; a last desperate push against the seals |
| Impact | 5.0 | `Kagero_Exec_Kneel` | A golden pulse drives him to **one knee**, the sword planted. Hold the last frame |
| Release | 5.9 | `Kagero_Exec_Dissolve` | He lifts his head and opens his arms slightly: acceptance, not pain. The game dissolves him into blue particles. **No gore** |
| Final | 8.4 | — | Only the sword remains, upright in the ground (handled with the separate sword prop) |

## 5. Sword prop (CHR_002_W)

- Separate GLB: `CHR_002_kagero_katana.glb`.
- Origin at the **centre of the grip**, blade pointing along **+Y**, edge facing +Z.
- About 1.1 m long, ≤ 3,000 triangles. An emissive blue strip along the edge (a separate material is fine).
- It must look good on its own, standing upright in the ground, for the final shot.

## 6. File delivery

```
CHR_002_kagero.glb                 (model + skeleton + all 18 clips)
CHR_002_kagero_katana.glb
source/  (.blend or .ma/.fbx, textures as PSD/PNG, any rig controls)
previews/ turnaround PNG + one MP4 of every clip at 30 fps
LICENCE.txt / signed agreement
```

The client drops the GLBs into `public/assets/characters/kagero/model/` and `…/kagero/weapons/`. They are acceptance-tested in the running game (§7).

## 7. Acceptance criteria

- [ ] Both GLBs load in the client's Three.js build (r170) with no errors or warnings.
- [ ] All 18 clip names match exactly. `hand_R` and `spine_02` exist.
- [ ] The sword sits correctly in the hand through every clip (no floating, no clipping through the body).
- [ ] No skinning tears at the shoulders, elbows or hips in the dash, enrage or kneel clips.
- [ ] Loops are seamless. No root motion.
- [ ] Within the triangle and texture budgets.
- [ ] Silhouette and colour readable at the game camera (about 6–10 m, dark rainy night scene).
- [ ] Execution poses hold cleanly when frozen on the first or last frame.
- [ ] Original work, with any third-party parts declared and cleared.

The client may ask for **one round of revisions** after the first in-game test, and a second round for blocking issues only.

## 8. Rights and licence (to be agreed in writing)

- The client needs the right to use, modify and distribute the model, the sword and the animations **inside a commercial game** (web, desktop, possibly console), and in trailers, screenshots and marketing.
- Preferred: **full transfer of copyright**, or an exclusive perpetual licence for this character. The artist keeps portfolio rights after public release.
- The artist confirms the work is original and discloses any third-party asset, its licence and its source.
- No AI-generated meshes, textures or motion in the final deliverable unless disclosed upfront and agreed in writing (including the tool's output terms).
- Credit line: "Kagero model & animation by [artist]".

## 9. Quote request

Please quote separately for:

- **A.** Concept turnaround (front, side, back) + sword sheet *(skip if the client supplies concept art)*
- **B.** Model + textures + rig + sword prop
- **C.** Animation set, clips 1–13 and 18 (combat)
- **D.** Execution clips 14–17 (bespoke, follows §4a)

For each, include the estimated timeline, payment schedule, and whether you use motion capture or hand-keying.

**Priority if budget-limited:** B, then D, then 1/4/6/8/12/13, then the rest. The game can blend between fewer clips, but the model and the execution are the showcase.

---
*Integration reference: ASSET_MANIFEST.md and public/assets/characters/character-manifest.json in the DOMAIN project.*
