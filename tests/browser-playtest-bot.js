// DEV-ONLY browser playtest bot. To use: copy to public/__bot.js, open the dev server, begin a run, then load it with a <script> tag and call __bot.run(seconds). Never deploy it.
// Plays the whole game through the real Game + Stage, and audits every frame for a vanished/broken enemy.
window.__bot = (() => {
  const D = window.__domain;
  const g = D.game, S = D.stage;
  const dt = 1 / 30;
  const V = new (S.camera.position.constructor)();
  const issues = [];
  const timeline = [];
  let lastChapter = null, lastStatus = null;
  const note = (kind, extra = {}) => {
    const rec = { t: +g.t.toFixed(2), ch: g.chapter?.id, st: g.status, kind, ...extra };
    const prev = issues[issues.length - 1];
    if (prev && prev.kind === kind && prev.ch === rec.ch && rec.t - prev.tEnd < 0.2) { prev.tEnd = rec.t; prev.frames++; return; }
    rec.tEnd = rec.t; rec.frames = 1; issues.push(rec);
  };
  function audit() {
    if (g.status !== 'fight') return;
    const kind = g.chapter?.kind;
    if (kind !== 'boss' && kind !== 'waves') return;
    if (kind === 'waves' && !g.wave?.wr) return;
    const f = S.foe;
    if (!f) { note('no-foe-actor'); return; }
    let vis = true; for (let o = f.group; o; o = o.parent) if (!o.visible) { vis = false; break; }
    if (!vis) { note('foe-hidden', { key: S.foeKey }); return; }
    f.group.updateWorldMatrix(true, true);
    let bad = false; f.group.traverse((o) => { if (o.isMesh && o.visible) { const e = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (!Number.isFinite(e[i])) bad = true; } });
    if (bad) { note('foe-NaN-transform', { key: S.foeKey }); return; }
    V.copy(S.foePos); V.y += 1.4;
    const dist = V.distanceTo(S.camera.position);
    if (dist < 1.2) note('foe-inside-camera', { dist: +dist.toFixed(2) });
    V.project(S.camera);
    if (Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.1 || V.z > 1) note('foe-offscreen', { x: +V.x.toFixed(2), y: +V.y.toFixed(2), key: S.foeKey });
    // scale collapse (e.g. a squash pushed to 0)
    const sc = new (S.camera.position.constructor)(); f.group.getWorldScale(sc);
    if (sc.x < 0.05 || sc.y < 0.05) note('foe-scale-zero', { s: +sc.y.toFixed(3) });
  }
  function botStep(skill = 1) {
    if (g.status === 'gate') D.act ? D.act('move', 'key') : g.cast('move');
    else if (g.status === 'boon') g.chooseBoon(0); else if (g.status === 'choice') g.chooseEnding(0);
    else if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.4) g.cast(g.exec.wait.sign); }
    else if (g.status === 'fight') {
      const tg = g.telegraph;
      if (g.executionReady) { g.cast('guard'); return; }
      if (tg?.lanes) { if (tg.lanes.includes(g.lane)) g.cast(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); return; }
      if (g.chapter.kind === 'tutorial' && g.lesson === 'block') { if (tg && tg.end - g.t < 0.5) g.cast('guard'); }
      else if (tg && tg.key === 'mirage' && tg.end - g.t > 0.3) g.cast('slash');
      else if (tg && tg.end - g.t < 0.35 && Math.random() < skill) g.cast('guard');
      else if (g.followUp && g.followUp.at - g.t < 0.3) g.cast('guard');
      else if (g.chapter.kind === 'waves' && g.wave.wr && g.wave.warned && g.wave.biteAt - g.t < 0.25) g.cast('guard');
      else if (g.sealFull && g.chapter.id === 'final' && !g.domainActive) g.cast('domain');
      else {
        if (g.chapter.kind === 'boss' && g.chapter.id !== 'final' && g.sealFull && !g.domainActive && !tg && g.cast('domain')) return;
        const order = g.foe?.shield > 0 || g.wave?.wr?.shield > 0 ? ['slash', 'blue', 'red'] : g.hollowed ? ['slash'] : (g.t * 0.3 | 0) % 2 ? ['slash', 'red', 'blue'] : ['red', 'blue', 'slash'];
        for (const k of order) if (g.cast(k)) break;
      }
    }
  }
  /** advance up to `sec` seconds of game time; stop early at a new chapter / status if `stopOnChange` */
  function run(sec = 10, { stopOnChange = true, render = true } = {}) {
    const n = Math.round(sec / dt);
    for (let i = 0; i < n; i++) {
      if (['won', 'defeat'].includes(g.status)) break;
      botStep();
      g.sprinting = g.status === 'fight';
      g.step(dt);
      if (render) S.update(dt, g); else S.update(dt, g);
      audit();
      const ch = g.chapter?.id;
      if (ch !== lastChapter || g.status !== lastStatus) {
        timeline.push(`${g.t.toFixed(1)}s ${ch}/${g.status}`);
        const changedCh = ch !== lastChapter;
        lastChapter = ch; lastStatus = g.status;
        if (stopOnChange && changedCh && i > 0) break;
      }
    }
    return { t: +g.t.toFixed(1), ch: g.chapter?.id, stage: g.stage, st: g.status, hp: Math.round(g.health), foeHp: g.foe ? Math.round(g.foe.hp) : null, issues: issues.length };
  }
  return { run, issues, timeline, audit };
})();
