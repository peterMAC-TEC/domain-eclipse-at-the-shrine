// How hard is each difficulty, and does the boss brain make bosses harder? Plays every boss with a simulated player.
import { Game } from '../src/game/engine.js';
import { DIFFICULTY } from '../src/data/content.js';
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
Math.random = rnd;
function fight(diff, boss, { skill, brain = true, runs = 6 }) {
  let wins = 0, hits = 0, time = 0;
  for (let r = 0; r < runs; r++) {
    seed = 1000 + r * 77;
    const g = new Game(() => {}); g.bossIntro = 0; g.difficulty = diff; g.rng = rnd;
    const saved = DIFFICULTY[diff].iq; if (!brain) DIFFICULTY[diff].iq = 0;
    g.start({ from: boss }); const dt = 1 / 30; const ch0 = g.chapter.id; let hp0 = g.health, taken = 0, plan = null;
    for (let i = 0; i < 30 * 240 && g.status !== 'defeat' && g.chapter.id === ch0 && !['won', 'retry', 'choice'].includes(g.status); i++) {
      if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.4) g.cast(g.exec.wait.sign); }
      else if (g.status === 'fight') {
        const tg = g.telegraph;
        // a human-ish player: notices each warning with probability `skill`, reacts with timing noise,
        // answers the way the warning card says (Shield for most, dodge for lit lanes, Sever for clones)
        if (tg && plan?.tg !== tg) plan = { tg, react: rnd() < skill, at: tg.end - 0.18 - rnd() * 0.45 };
        if (g.followUp && plan?.fu !== g.followUp) plan = { fu: g.followUp, react: rnd() < skill, at: g.followUp.at - 0.18 - rnd() * 0.4 };
        const due = plan && plan.react && g.t >= plan.at && !plan.done;
        if (g.executionReady) g.cast('guard');
        else if (due) {
          plan.done = true;
          const key = plan.tg?.key;
          const cantGuard = g.cooldownLeft('guard') > 0 || g.energy < 15;
          if (plan.tg?.lanes) { if (plan.tg.lanes.includes(g.lane)) g.cast(plan.tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); }
          else if (key === 'mirage') g.cast('slash');
          else if (cantGuard) g.cast(rnd() < 0.5 ? 'dodgeL' : 'dodgeR');
          else g.cast('guard');
        }
        else if (g.sealFull && !g.domainActive && !tg) g.cast('domain');
        else if (!tg || tg.end - g.t > 1.0) { if (rnd() < 0.08) { const order = g.foe?.shield > 0 ? ['slash', 'blue', 'red'] : g.hollowed ? ['slash'] : ['red', 'blue', 'slash']; for (const k of order) if (g.cast(k)) break; } }
      }
      if (g.health < hp0) taken += hp0 - g.health; hp0 = g.health;
      g.step(dt);
    }
    DIFFICULTY[diff].iq = saved;
    if (g.status !== 'defeat' && g.status !== 'retry' && g.chapter.id !== ch0 || ['won', 'choice'].includes(g.status)) wins++;
    hits += taken; time += g.t;
  }
  return { win: `${wins}/${runs}`, dmgTaken: Math.round(hits / runs), secs: Math.round(time / runs) };
}
const out = {};
for (const boss of ['rival', 'beast', 'warden', 'final']) for (const diff of ['peace', 'mid', 'lapse']) for (const brain of [false, true]) {
  out[`${boss.padEnd(6)} ${diff.padEnd(5)} ${brain ? 'brain' : 'script'}`] = fight(diff, boss, { skill: 0.75, brain });
}
console.table(out);
