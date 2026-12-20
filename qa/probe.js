// QA probe, injected as plain script text (async IIFE). Installs window.__vis: per-frame sampler of the foe, camera and frame time.
// Rows are drained by the driver (qa/visibility.mjs) and analysed offline. Never edits game state.
(async () => {
  const D = window.__domain, g = D.game, stage = D.stage, cam = stage.camera;
  let THREE = null, terrainY = () => 0;
  try { THREE = await import('/node_modules/three/build/three.module.js'); } catch (e) { /* fall back to duck typing */ }
  try { terrainY = (await import('/src/render/world.js')).terrainY; } catch (e) { /* ignore */ }
  const V = (window.__vis = { rows: [], events: [], caps: [], pxb: {}, shotReq: [], hud: [], hudSeen: new Set(), errs: [], frames: 0, haveRay: !!THREE });
  addEventListener('error', (e) => V.errs.push('error: ' + e.message + ' @' + (e.filename || '') + ':' + e.lineno));
  addEventListener('unhandledrejection', (e) => V.errs.push('unhandledrejection: ' + String(e.reason && e.reason.stack || e.reason)));
  const AIM = { wisp: 0, wraith: 1.9, beast: 2.1, warden: 3.5, abbot: 3.6, rival: 2.6 };
  const STATUS = ['idle', 'story', 'gate', 'boon', 'fight', 'execution', 'finisher', 'down', 'choice', 'won', 'defeat'];
  const fin = (o) => o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z);
  const chain = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // events with game time and perf time
  const emit0 = g.emit.bind(g);
  const brief = (p) => { try { if (p == null) return null; if (typeof p !== 'object') return p; const o = {}; for (const k of ['key', 'attack', 'target', 'perfect', 'combo', 'dir', 'id', 'dmg', 'amount', 'lane']) if (p[k] !== undefined) o[k] = p[k]; return o; } catch { return null; } };
  g.emit = (type, payload) => { V.events.push({ p: +performance.now().toFixed(1), gt: +g.t.toFixed(3), type, d: brief(payload), ch: g.chapter && g.chapter.id, st: g.status }); if (V.events.length > 20000) V.events.splice(0, 5000); return emit0(type, payload); };

  const v = THREE ? new THREE.Vector3() : cam.position.clone(), v2 = cam.position.clone(), prevCam = cam.position.clone();
  const ray = THREE ? new THREE.Raycaster() : null;
  let worldMeshes = [], worldFor = null;
  const actorGroups = new Set(Object.values(stage.actors).map((a) => a.group));
  const inActor = (o) => { for (; o; o = o.parent) if (actorGroups.has(o)) return true; return false; };
  function refreshWorld() {
    worldMeshes = [];
    stage.scene.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isPoints || o.isSprite) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.blending !== 1 || m.depthWrite === false || !chain(o) || inActor(o)) return;
      worldMeshes.push(o);
    });
    worldFor = g.chapter && g.chapter.id;
  }
  let lastT = performance.now(), n = 0, shots = { streak: 0, since: 0, sent: false };
  const orig = stage.post.render.bind(stage.post);
  stage.post.render = function () {
    const t0 = performance.now();
    orig();
    const now = performance.now(), dt = now - lastT; lastT = now; n++; V.frames++;
    const ch = g.chapter && g.chapter.id, st = g.status;
    const fightish = st === 'fight' || st === 'execution' || st === 'down' || st === 'finisher';
    // which enemy ought to be on screen
    let key = null, alive = false, intro = false, hp = null;
    if (g.foe && (st === 'fight' || st === 'execution' || st === 'finisher')) {
      key = g.foe.key; hp = g.foe.hp; alive = g.foe.hp > 0; intro = (g.introUntil || 0) > g.t;
    } else if (g.wave && g.wave.wr && st === 'fight') { key = 'wraith'; hp = g.wave.wr.hp; alive = g.wave.wr.hp > 0; }
    else if (st === 'down' && g.foe) { key = g.foe.key; hp = g.foe.hp; alive = false; }
    const camOk = fin(cam.position) && [cam.rotation.x, cam.rotation.y, cam.rotation.z, cam.fov].every(Number.isFinite) && cam.matrixWorld.elements.every(Number.isFinite);
    const row = { p: +now.toFixed(1), gt: +g.t.toFixed(3), dt: +dt.toFixed(1), rd: +(now - t0).toFixed(1), ch, st, key, alive, intro, hp: hp == null ? null : Math.round(hp), camOk, cx: +cam.position.x.toFixed(2), cy: +cam.position.y.toFixed(2), cz: +cam.position.z.toFixed(2) };
    if (g.telegraph) row.tg = g.telegraph.key;
    if (g.foe) { row.stag = g.foe.staggerUntil > g.t ? 1 : 0; row.brk = g.foe.breakUntil > g.t ? 1 : 0; row.sh = Math.round(g.foe.shield || 0); }
    const a = key && stage.actors[key];
    if (a) {
      const grp = a.group;
      let meshes = 0, total = 0, opMin = 0, bad = 0, hiddenAll = 0;
      grp.traverse((o) => {
        if (!(o.isMesh || o.isSkinnedMesh)) return;
        total++;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const okm = mats.some((m) => m && m.visible !== false && (!m.transparent || m.opacity > 0.02));
        if (chain(o) && okm) { meshes++; const m = mats[0]; opMin = Math.max(opMin, m && m.transparent ? m.opacity : 1); }
        if (o.matrixWorld.elements.some((e) => !Number.isFinite(e))) bad++;
      });
      const body = a.rig && a.rig.root || a.root || grp;
      body.getWorldPosition(v);
      const finite = fin(v) && grp.matrixWorld.elements.every(Number.isFinite) && bad === 0;
      const wx = v.x, wy = v.y, wz = v.z;
      const aimY = wy + (AIM[key] || 2) * 0.55;
      v.set(wx, aimY, wz);
      const dist = cam.position.distanceTo(v);
      const sp = v.clone ? v.clone().project(cam) : v;
      row.vis = chain(grp) ? 1 : 0; row.m = meshes; row.mt = total; row.op = +opMin.toFixed(2); row.fin = finite ? 1 : 0;
      row.wx = +wx.toFixed(2); row.wy = +wy.toFixed(2); row.wz = +wz.toFixed(2);
      row.nx = +sp.x.toFixed(3); row.ny = +sp.y.toFixed(3); row.nz = +sp.z.toFixed(3); row.dist = +dist.toFixed(2);
      row.on = sp.z < 1 && sp.z > -1 && Math.abs(sp.x) <= 1 && Math.abs(sp.y) <= 1 ? 1 : 0;
      row.sc = +grp.scale.x.toFixed(2);
      // rendered-pixel samples around the body (washed-out / covered detection is done by the driver against a median baseline)
      if (!window.__QA_LITE && alive && st === 'fight' && !intro && row.on && n % 2 === 0) {
        try {
          const gl = stage.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = [];
          const base = fin(sp) ? sp : { x: 0, y: 0 };
          for (const [dx, dy] of [[0, 0], [0, 0.12], [0, -0.12], [0.06, 0], [-0.06, 0]]) {
            const x = Math.round(((base.x + dx + 1) / 2) * W), y = Math.round(((base.y + dy + 1) / 2) * H), b = new Uint8Array(4);
            if (x >= 0 && y >= 0 && x < W && y < H) gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
            px.push(b[0], b[1], b[2]);
          }
          row.px = px;
          const hb = (V.pxb[ch] ||= { s: [], base: null, run: 0 });
          if (!hb.base) { hb.s.push(px); if (hb.s.length >= 50) hb.base = px.map((_, i) => hb.s.map((q) => q[i]).sort((x, y) => x - y)[25]); }
          else {
            let dv = 0;
            for (let i = 0; i < 5; i++) if (Math.abs(px[i * 3] - hb.base[i * 3]) + Math.abs(px[i * 3 + 1] - hb.base[i * 3 + 1]) + Math.abs(px[i * 3 + 2] - hb.base[i * 3 + 2]) > 240) dv++;
            hb.run = dv >= 4 ? hb.run + 1 : 0;
            if (hb.run >= 2 && now - (V.lastCap || 0) > 1200 && V.caps.length < 16) { V.lastCap = now; V.caps.push({ p: now, ch, key, tg: g.telegraph && g.telegraph.key, last: V.events.slice(-5).map((e) => e.type + (e.d && e.d.key ? ':' + e.d.key : '')), url: stage.renderer.domElement.toDataURL('image/jpeg', 0.7) }); }
          }
        } catch (e) { /* ignore */ }
      }
      // geometry between the lens and the enemy
      if (!window.__QA_LITE && ray && n % 3 === 0 && fightish) {
        if (worldFor !== ch) refreshWorld();
        v2.copy(v).sub(cam.position); const L = v2.length();
        if (L > 0.5) {
          ray.set(cam.position, v2.normalize()); ray.far = L - 0.4; ray.near = 0.1;
          const hit = ray.intersectObjects(worldMeshes, false)[0];
          if (hit) row.occ = +hit.distance.toFixed(2), row.occn = (hit.object.name || hit.object.parent && hit.object.parent.name || hit.object.geometry.type);
        }
      }
    }
    // camera against the world: terrain, and surfaces crossed since the last frame
    if (camOk && fightish) {
      const ty = terrainY(cam.position.z);
      if (Number.isFinite(ty) && cam.position.y < ty + 0.25) row.camTerrain = +(cam.position.y - ty).toFixed(2);
      if (!window.__QA_LITE && ray && n % 3 === 0 && worldFor === ch) {
        v2.copy(cam.position).sub(prevCam); const L = v2.length();
        if (L > 0.02 && L < 6) { ray.set(prevCam, v2.normalize()); ray.far = L; ray.near = 0; const h = ray.intersectObjects(worldMeshes, false)[0]; if (h) row.camCross = (h.object.name || h.object.geometry.type) + '@' + h.distance.toFixed(2); }
        for (const dir of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) { // a back-face this close means the lens is inside a solid
          ray.set(cam.position, v2.set(dir[0], dir[1], dir[2])); ray.far = 0.35; ray.near = 0;
          const h = ray.intersectObjects(worldMeshes, false)[0];
          if (h && h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(v2) > 0) { row.camInside = (h.object.name || h.object.geometry.type) + '@' + h.distance.toFixed(2); break; }
        }
      }
    }
    prevCam.copy(cam.position);
    // live trigger for screenshots (the driver takes the picture while the problem is still on screen)
    const badNow = alive && !intro && st === 'fight' && a && (row.vis === 0 || row.m === 0 || row.on === 0 || row.op < 0.05 || row.fin === 0);
    if (badNow) { if (!shots.streak) shots.since = now; shots.streak++; if (now - shots.since > 280 && !shots.sent) { shots.sent = true; V.shotReq.push({ p: now, ch, key, why: row.vis === 0 ? 'chain' : row.m === 0 ? 'nomesh' : row.on === 0 ? 'offscreen' : row.op < 0.05 ? 'opacity' : 'nonfinite', last: V.events.slice(-6).map((e) => e.type) }); } }
    else { shots.streak = 0; shots.sent = false; }
    if (dt > 100) V.shotReq.push({ p: now, ch, key, why: 'longframe ' + dt.toFixed(0) + 'ms', long: true });
    if (V.shotReq.length > 60) V.shotReq.splice(0, 20);
    if (st !== 'idle') V.rows.push(row);
    if (V.rows.length > 60000) V.rows.splice(0, 20000);
  };

  // HUD overlap audit (called by the driver once a second)
  const HUD = ['#boss-ui', '#foe-tag', '#route', '#cue', '#objective', '#dialogue', '#caption', '#toasts', '#combat-ui', '#abilities', '#hits', '#kill', '#fallen', '#coach', '#run-hud', '#hud-clock', '#title-card', '#finisher-button', '#exec-skip', '#boon', '#choice', '#journey', '#lanes', '#charge-ring', '#notice', '#move-button', '#dodge-left', '#dodge-right', '#drill-skip'];
  V.hudCheck = () => {
    const out = [], els = [];
    for (const sel of HUD) {
      const e = document.querySelector(sel); if (!e) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.15 || e.hidden) continue;
      const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || !(e.innerText || '').trim() && !e.querySelector('canvas,svg,img')) continue;
      els.push([sel, r]);
      if (r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2) out.push({ kind: 'offscreen', a: sel, rect: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    }
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const [sa, a] = els[i], [sb, b] = els[j];
      if (document.querySelector(sa).contains(document.querySelector(sb)) || document.querySelector(sb).contains(document.querySelector(sa))) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 6 && h > 6 && (w * h) / Math.min(a.width * a.height, b.width * b.height) > 0.25) out.push({ kind: 'overlap', a: sa, b: sb, area: Math.round(w * h) });
    }
    return out.map((o) => ({ ...o, st: g.status, ch: g.chapter && g.chapter.id }));
  };
  V.drain = () => { const r = V.rows.splice(0); const e = V.events.splice(0); const s = V.shotReq.splice(0); const er = V.errs.splice(0); const caps = V.caps.splice(0); return { rows: r, events: e, shots: s, errs: er, caps }; };
  return 1;
})()
