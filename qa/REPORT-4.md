# QA-4 Animation / motion review (draft, in progress)

Method: deterministic stepping (1/60 s) of the real rigs in rig-lab / hands-lab, plus real-game capture with a virtual clock (qa/game.mjs, qa/vt.js).
Scripts: qa/kag.mjs, qa/ren.mjs, qa/hands.mjs, qa/inpage.js, qa/slip.mjs. Frames: qa/frames/.

## Early findings (to be ranked in the final version)
1. Kagero strike has no swing: overhead -> slam in 3 frames (50 ms). Blade tip travels 4.0-4.6 m in ONE frame at strike start (tipJump), hips jump 0.2-0.55 m in one frame. See qa/frames/kag-fine-cleave.png (t=1.28 raised sword, 1.30 arms crossed, 1.33 sword down).
2. Blade tip passes 0.4-0.7 m below the floor in cleave / rapture / stormfall recovery (tipMinY -0.48 / -0.41 / -0.73 in rig-lab ground coordinates).
3. Ren idle is near frozen (hips 1 cm, head 4 cm over 6.5 s); victory pose holds 3 s dead still and the right hand snaps to the brow in one frame (10 000 deg/s).
4. Ren walk is good: planted foot world speed p50 0.00 m/s; no skating.
