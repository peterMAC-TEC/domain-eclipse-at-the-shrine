import { Game } from '../src/game/engine.js';
for (const pace of [0.7, 1.2]) {
  const marks = []; let last = 0, lastCh = '';
  const g = new Game((e, p) => { if (e === 'chapter') { marks.push(`${lastCh}:${(g.t - last).toFixed(1)}s`); last = g.t; lastCh = p; } });
  g.difficulty = 'mid'; g.start(); const dt = 1 / 30; let nextAct = 0, dmgLog = [];
  for (let i = 0; i < 30 * 900 && !['won', 'defeat'].includes(g.status); i++) {
    if (g.status === 'gate') g.cast('move'); else if (g.status === 'boon') g.chooseBoon(0); else if (g.status === 'choice') g.chooseEnding(0);
    else if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.4) g.cast(g.exec.wait.sign); }
    else if (g.status === 'fight') {
      const tg = g.telegraph;
      if (g.chapter.kind === 'tutorial') { if (g.lesson === 'guard') { if (tg && tg.end - g.t < 0.35) g.cast('guard'); } else if (g.t >= nextAct && g.lesson !== 'done') { g.cast(g.lesson); nextAct = g.t + pace; } }
      else if (g.executionReady) g.cast('guard');
      else if (tg?.lanes) { if (tg.lanes.includes(g.lane)) g.cast(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); }
      else if (tg && tg.key === 'mirage' && tg.end - g.t > 0.3) g.cast('slash');
      else if ((tg && tg.end - g.t < 0.35) || (g.followUp && g.followUp.at - g.t < 0.3) || (g.chapter.kind === 'waves' && g.wave.wr && g.wave.warned && g.wave.biteAt - g.t < 0.25)) g.cast('guard');
      else if (g.t >= nextAct) {
        let ok = false;
        if (g.sealFull && !g.domainActive && g.chapter.kind === 'boss') ok = g.cast('domain');
        if (!ok) for (const k of (g.foe?.shield > 0 ? ['slash', 'blue', 'red'] : ['red', 'slash', 'blue'])) if (g.cast(k)) { ok = true; break; }
        if (ok) nextAct = g.t + pace;
      }
    }
    g.step(dt);
  }
  marks.push(`${lastCh}:${(g.t - last).toFixed(1)}s`);
  console.log(`pace ${pace}s/action -> ${g.status} total ${g.t.toFixed(0)}s\n  ` + marks.join('  '));
}
