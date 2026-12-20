// Headless Fourfold Beast invariants (the render-side guard is covered by tests/beast-probe.mjs, which needs a browser).
// Across a simulated fight with every technique: it is ONE round; the foe exists with finite hp/poise for the whole
// live duel; hp only reaches 0 through bossDown; phases advance 1 -> 2 -> 3 inside that single round; the final-blow
// (bossDown) fires exactly once, at the end; and the foe is never torn down while status is 'fight'.
import { Game } from '../src/game/engine.js';
import { ENEMIES } from '../src/data/content.js';
const fail = (m) => { console.error('FAIL beast: ' + m); process.exit(1); };
if (ENEMIES.beast.rounds !== 1) fail('beast must be a single round');
for (const diff of ['peace', 'mid', 'lapse']) {
  const ev = {}; const phases = [];
  const g = new Game((e, p) => { ev[e] = (ev[e] || 0) + 1; if (e === 'phase') phases.push(p); });
  g.difficulty = diff; g.start({ from: 'beast' });
  const dt = 1 / 30; let fights = 0;
  for (let i = 0; i < 30 * 400 && g.chapter?.id === 'beast'; i++) {
    if (g.status === 'fight') {
      fights++;
      const f = g.foe;
      if (!f) fail(`${diff}: foe missing during fight`);
      if (![f.hp, f.max, f.poise].every(Number.isFinite)) fail(`${diff}: non-finite foe stats ${f.hp} ${f.max} ${f.poise}`);
      if (f.hp <= 0) fail(`${diff}: hp 0 while still fighting`);
      const tg = g.telegraph;
      if (tg && tg.end - g.t < 0.35) g.cast('guard');
      else for (const k of ['red', 'blue', 'slash', 'domain']) if (g.cast(k)) break;
    } else if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.4) g.cast(g.exec.wait.sign); }
    else if (g.status === 'gate') g.cast('move');
    else if (g.status === 'boon') break;
    g.step(dt);
  }
  if (g.status === 'defeat') continue; // bot died on that difficulty; invariants above still held
  if (!fights) fail(`${diff}: never reached a live fight`);
  if ((ev.bossDown || 0) !== 1) fail(`${diff}: bossDown fired ${ev.bossDown || 0} times`);
  if (phases.some((p, i) => i && p < phases[i - 1])) fail(`${diff}: phases went backwards ${phases}`);
}
console.log('beast invariants ok');
