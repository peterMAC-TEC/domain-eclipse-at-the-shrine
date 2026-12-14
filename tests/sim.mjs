import { Game } from '../src/game/engine.js';
const results = {};
for (const diff of ['peace', 'mid', 'lapse']) {
  const log = [];
  const g = new Game((e, p) => { if (['chapter','retry','won','defeat','shieldBreak','hollowed','finisher','phase','cloneDispel','poiseBreak','execStart','execDone','execFail','read','combo'].includes(e)) log.push(e + (typeof p === 'string' || typeof p === 'number' ? ':' + p : p?.id ? ':' + p.id : '')); });
  g.difficulty = diff;
  g.start();
  const dt = 1 / 30;
  let skill = diff === 'lapse' ? 0.9 : 1; // bot reaction quality
  let guard = null;
  for (let i = 0; i < 30 * 900 && !['won', 'defeat'].includes(g.status); i++) {
    // bot
    if (g.status === 'gate') g.cast('move');
    else if (g.status === 'boon') g.chooseBoon(0); else if (g.status === 'choice') g.chooseEnding(0);
    else if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.4) g.cast(g.exec.wait.sign); }
    else if (g.status === 'fight') {
      const tg = g.telegraph;
      if (g.executionReady) { g.cast('guard'); g.step(dt); continue; }
      // Stormfall: step out of the lit lanes
      if (tg?.lanes) { if (tg.lanes.includes(g.lane)) g.cast(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); g.step(dt); continue; }
      if (g.chapter.kind === 'tutorial') { if (g.lesson === 'guard') { if (tg && tg.end - g.t < 0.5) g.cast('guard'); } else if (g.lesson !== 'done') g.cast(g.lesson); }
      else if (tg && tg.key === 'mirage' && tg.end - g.t > 0.3) g.cast('slash');
      // Shield still recharging (the boss baited it): sidestep instead, as the warning card allows
      else if (tg && tg.end - g.t < 0.35 && Math.random() < skill) { if (g.cooldownLeft('guard') > tg.end - g.t || g.energy < 15) { if (!g.dodging) g.cast(g.lane >= 0 ? 'dodgeL' : 'dodgeR'); } else g.cast('guard'); }
      else if (g.followUp && g.followUp.at - g.t < 0.3) g.cast('guard');
      else if (g.chapter.kind === 'waves' && g.wave.wr && g.wave.warned && g.wave.biteAt - g.t < 0.25) g.cast('guard');
      else if (g.sealFull && g.chapter.id === 'final' && !g.domainActive) g.cast('domain');
      else {
        if (g.chapter.kind === 'boss' && g.chapter.id !== 'final' && g.sealFull && !g.domainActive && !tg && g.cast('domain')) { g.step(dt); continue; }
        const order = g.foe?.shield > 0 || g.wave?.wr?.shield > 0 ? ['slash', 'blue', 'red'] : g.hollowed ? ['slash'] : (g.t * 0.3 | 0) % 2 ? ['slash', 'red', 'blue'] : ['red', 'blue', 'slash'];
        // on Lapse a careful player keeps a Shield's worth of energy (15) in reserve: the boss punishes an empty bar
        if (diff !== 'lapse' || g.energy >= 34) for (const k of order) if (g.cast(k)) break;
      }
    }
    g.sprinting = g.status === 'fight';
    g.step(dt);
  }
  results[diff] = { status: g.status, t: Math.round(g.t), lives: g.lives, score: g.score, summary: g.summary && { score: g.summary.score, rank: g.summary.rank.rank, perfects: g.summary.perfects }, fragments: g.fragments, log: log.join(' ') };
}
console.log(JSON.stringify(results, null, 1));
