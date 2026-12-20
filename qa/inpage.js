// injected into rig-lab: timeline runner + metrics
window.QA = (() => {
  const rl = window.__rl, THREE = rl.THREE;
  const BN = ['Hips','Spine','Chest','Neck','Head','UpperArm_L','LowerArm_L','Hand_L','UpperArm_R','LowerArm_R','Hand_R','UpperLeg_L','LowerLeg_L','Foot_L','UpperLeg_R','LowerLeg_R','Foot_R'];
  const wp = (o) => { const v = new THREE.Vector3(); o.getWorldPosition(v); return v; };
  let rec = null;
  function sample(a, t) {
    const sk = a.rig?.anim?.skel; if (!sk) return;
    const f = { t, q: {}, w: {}, root: wp(a.group).toArray(), rigroot: wp(a.rig.root).toArray() };
    for (const n of BN) { const q = sk.b[n].quaternion; f.q[n] = [q.x, q.y, q.z, q.w]; f.w[n] = wp(sk.b[n]).toArray(); }
    const k = a.rig.kat; if (k) { const tp = new THREE.Vector3(0, 0.86, 0); k.bladeMesh.localToWorld(tp.set(0, 0.74, 0)); f.tip = tp.toArray(); const kp = new THREE.Vector3(0, 0.86, 0); k.saya.localToWorld(kp.set(0, 0.12 + 0.03 + 0.74 * 1.02, 0)); f.kojiri = kp.toArray(); f.drawn = k.drawn ? 1 : 0; }
    rec.push(f);
  }
  function stepOne(dt, a) { rl.advance(dt, dt); }
  /** run a timeline: events [{t, fn}] sorted; total seconds; dt fixed; returns frames; sheetTimes: times to capture to sheet */
  function run(subject, total, events, { dt = 1 / 60 } = {}) {
    const a = rl.actors[subject]; rec = [];
    let t = 0, ei = 0; const n = Math.round(total / dt);
    for (let i = 0; i < n; i++) {
      while (ei < events.length && events[ei].t <= t + 1e-9) { events[ei].fn(a); ei++; }
      rl.advance(dt, dt); t += dt; sample(a, t);
    }
    return rec;
  }
  const ang = (q1, q2) => { const d = Math.abs(q1[0]*q2[0]+q1[1]*q2[1]+q1[2]*q2[2]+q1[3]*q2[3]); return 2 * Math.acos(Math.min(1, d)); };
  function analyse(fr, dt = 1 / 60) {
    const out = { bones: {}, rootJump: 0, rootJumpAt: 0, foot: {} };
    for (const n of BN) {
      let maxW = 0, maxWt = 0, maxA = 0, maxAt = 0, prevW = 0;
      for (let i = 1; i < fr.length; i++) {
        const w = ang(fr[i-1].q[n], fr[i].q[n]) / dt; // rad/s
        if (w > maxW) { maxW = w; maxWt = fr[i].t; }
        if (i > 1) { const acc = Math.abs(w - prevW) / dt; if (acc > maxA) { maxA = acc; maxAt = fr[i].t; } }
        prevW = w;
      }
      out.bones[n] = { maxDegS: +(maxW * 57.3).toFixed(0), at: +maxWt.toFixed(2), maxAccDegS2: +(maxA * 57.3).toFixed(0), accAt: +maxAt.toFixed(2) };
    }
    // hip / group jump per frame (world), horizontal+vertical
    let mj = 0, mjt = 0, hj = 0, hjt = 0;
    for (let i = 1; i < fr.length; i++) {
      const d = Math.hypot(...fr[i].root.map((v, k) => v - fr[i-1].root[k])); if (d > mj) { mj = d; mjt = fr[i].t; }
      const h = Math.hypot(...fr[i].w.Hips.map((v, k) => v - fr[i-1].w.Hips[k])); if (h > hj) { hj = h; hjt = fr[i].t; }
    }
    let tipMin = 9, tipMinAt = 0, tipBody = 9, tipBodyAt = 0, tipJump = 0, tipJumpAt = 0, kojMin = 9, kojBodyMin = 9, sheathMin = 9;
    for (let i = 0; i < fr.length; i++) { const f = fr[i]; if (!f.tip) continue;
      if (f.drawn) { if (f.tip[1] < tipMin) { tipMin = f.tip[1]; tipMinAt = f.t; }
        for (const n of ['Chest', 'Spine', 'Hips', 'Head', 'UpperLeg_L', 'UpperLeg_R', 'Foot_L', 'Foot_R']) { const d = Math.hypot(...f.tip.map((v, k) => v - f.w[n][k])); if (d < tipBody) { tipBody = d; tipBodyAt = f.t; } }
        if (i > 0 && fr[i-1].tip && fr[i-1].drawn) { const d = Math.hypot(...f.tip.map((v, k) => v - fr[i-1].tip[k])); if (d > tipJump) { tipJump = d; tipJumpAt = f.t; } } }
      if (f.kojiri && !f.drawn) { if (f.kojiri[1] < sheathMin) sheathMin = f.kojiri[1]; } }
    out.tipMinY = +tipMin.toFixed(3); out.tipMinYAt = +tipMinAt.toFixed(2); out.tipBodyMin = +tipBody.toFixed(3); out.tipBodyAt = +tipBodyAt.toFixed(2); out.tipJump = +tipJump.toFixed(3); out.tipJumpAt = +tipJumpAt.toFixed(2); out.sheathKojiriMinY = +sheathMin.toFixed(3);
    out.rootJump = +mj.toFixed(3); out.rootJumpAt = +mjt.toFixed(2); out.hipJump = +hj.toFixed(3); out.hipJumpAt = +hjt.toFixed(2);
    // foot slip: a foot counts as planted when its ankle y is within 0.06 of its minimum over the clip; slip = horizontal travel while planted
    for (const n of ['Foot_L', 'Foot_R']) {
      const ys = fr.map((f) => f.w[n][1]); const miny = Math.min(...ys);
      let slip = 0, plantedFrames = 0, maxStep = 0;
      for (let i = 1; i < fr.length; i++) {
        if (ys[i] < miny + 0.05 && ys[i-1] < miny + 0.05) { const d = Math.hypot(fr[i].w[n][0] - fr[i-1].w[n][0], fr[i].w[n][2] - fr[i-1].w[n][2]); // minus body travel
          const bd = Math.hypot(fr[i].root[0] - fr[i-1].root[0], fr[i].root[2] - fr[i-1].root[2]);
          slip += Math.abs(d - 0) ; plantedFrames++; maxStep = Math.max(maxStep, d); }
      }
      out.foot[n] = { plantedFrames, slipTotal: +slip.toFixed(3), maxPlantedStepPerFrame: +maxStep.toFixed(4), minY: +miny.toFixed(3) };
    }
    return out;
  }
  /** contact sheet at given interval: callable after run() replays? -> instead run with capture */
  function runSheet(subject, total, events, { every = 0.1, cols = 6, crop = [0.25, 0.05, 0.5, 0.92], w = 250, dt = 1 / 60, from = 0 } = {}) {
    const a = rl.actors[subject]; rec = [];
    const cv = rl.THREE && document.querySelector('canvas'); 
    const n0 = Math.round(total / every), nSkip = Math.round(from / every), n = n0 - nSkip, rows = Math.ceil(n / cols);
    const sx = cv.width * crop[0], sy = cv.height * crop[1], sw = cv.width * crop[2], sh = cv.height * crop[3];
    const h = Math.round((w * sh) / sw);
    const sc = document.createElement('canvas'); sc.width = w * cols; sc.height = h * rows;
    const g = sc.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, sc.width, sc.height);
    let t = 0, ei = 0; const steps = Math.round(every / dt);
    for (let k = 0; k < n0; k++) {
      for (let s = 0; s < steps; s++) {
        while (ei < events.length && events[ei].t <= t + 1e-9) { events[ei].fn(a); ei++; }
        rl.advance(dt, dt); t += dt; sample(a, t);
      }
      if (k < nSkip) continue; const kk = k - nSkip;
      g.drawImage(cv, sx, sy, sw, sh, (kk % cols) * w, Math.floor(kk / cols) * h, w, h);
      g.fillStyle = '#ff0'; g.font = '13px monospace'; g.fillText(t.toFixed(2), (kk % cols) * w + 4, Math.floor(kk / cols) * h + 14);
    }
    window.__lastRec = rec;
    return { url: sc.toDataURL('image/png'), analysis: analyse(rec, dt), frames: rec.length };
  }
  return { run, analyse, runSheet, sample, get rec() { return rec; } };
})();
