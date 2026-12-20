// First-boss (Kagero) win-rate simulation with weak / average / good simulated players on imperfect hand tracking.
// Run: node tests/firstboss.mjs [diff]   (prints a table; `--assert` makes the default-difficulty targets fail the run)
// Player model: notices each warning with p `notice`, reacts after `react` +- noise seconds (+ camera latency), the
// Shield sign is misread with p `miss` (retried after 0.35 s), lit lanes are dodged with p `dodge`, offence is a cast
// every ~`gap` seconds. Gesture misread rates come from the recorded-noise gesture suite (tests/gestures-noise.mjs).
import { Game } from '../src/game/engine.js';
export const PLAYERS = {
  weak:    { notice: 0.62, react: 0.80, noise: 0.40, miss: 0.35, dodge: 0.5, gap: 2.6, execOk: 0.7, offOk: 0.5 },
  average: { notice: 0.82, react: 0.65, noise: 0.28, miss: 0.20, dodge: 0.75, gap: 1.8, execOk: 0.9, offOk: 0.7 },
  good:    { notice: 0.96, react: 0.48, noise: 0.18, miss: 0.08, dodge: 0.92, gap: 1.1, execOk: 1, offOk: 0.9 },
};
export function simulate(diff, boss, p, seedBase, runs = 200) {
  let seed = seedBase; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const origRandom = Math.random; Math.random = rnd;
  const attempts = { win1: 0, win2: 0, win3: 0, lose: 0 }; let dmg = 0, secs = 0;
  for (let r = 0; r < runs; r++) {
    const g = new Game(() => {}); g.bossIntro = 0; g.difficulty = diff; g.rng = rnd;
    g.start({ from: boss }); const dt = 1 / 30; const ch0 = g.chapter.id;
    let bad = false, plan = null, nextOff = 0, hp0 = g.health, won = false, execAt = 0;
    for (let i = 0; i < 30 * 420; i++) {
      if (g.status === 'defeat') break;
      if (g.chapter.id !== ch0 || ['won', 'choice', 'down'].includes(g.status)) { won = true; break; }
      if (g.status === 'execution') { if (g.exec?.wait) { if (!execAt) execAt = g.t + 0.5 + rnd() * 0.5; if (g.t >= execAt) { if (rnd() < p.execOk) g.cast(g.exec.wait.sign); execAt = 0; } } }
      else if (g.status === 'fight') {
        const tg = g.telegraph, fu = g.followUp;
        const cur = tg || fu;
        if (cur && plan?.ref !== cur) { const start = tg ? tg.start : g.t; plan = { ref: cur, react: rnd() < p.notice, at: start + p.react + (rnd() * 2 - 1) * p.noise + 0.12, done: false }; }
        if (g.executionReady) { if (rnd() < 0.2) g.cast('guard'); }
        else if (plan && plan.react && !plan.done && g.t >= plan.at && cur) {
          if (tg?.lanes) { plan.done = true; if (rnd() < p.dodge && tg.lanes.includes(g.lane)) g.cast(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); }
          else if (tg?.key === 'mirage') { plan.done = true; if (rnd() > p.miss) g.cast('slash'); }
          else if (rnd() < (bad ? 0.75 : p.miss)) { bad = !bad || rnd() < 0.6; plan.at = g.t + 0.35; }  // sign not recognised: try again (misreads come in bursts)
          else { plan.done = true; bad = false; if (g.cooldownLeft('guard') > 0 || g.energy < 15) g.cast(rnd() < 0.5 ? 'dodgeL' : 'dodgeR'); else g.cast('guard'); }
        }
        else if (g.sealFull && !g.domainActive && !tg && rnd() < 0.03) g.cast('domain');
        else if (g.t >= nextOff && (!tg || tg.end - g.t > 0.9)) {
          const order = g.foe?.shield > 0 ? ['slash', 'blue', 'red'] : g.hollowed ? ['slash'] : ['red', 'slash', 'blue'];
          if (rnd() > p.offOk) nextOff = g.t + 0.5; else for (const k of order) if (g.cast(k)) { nextOff = g.t + p.gap * (0.6 + rnd() * 0.8); break; }
        }
      }
      if (g.health < hp0) dmg += hp0 - g.health; hp0 = g.health;
      g.step(dt);
    }
    secs += g.t;
    const used = 3 - g.lives + (won ? 1 : 0); // attempts used (a lost life = one attempt)
    if (!won) attempts.lose++; else if (used <= 1) attempts.win1++; else if (used === 2) attempts.win2++; else attempts.win3++;
  }
  Math.random = origRandom;
  const n = runs;
  return { first: +(attempts.win1 / n).toFixed(2), within2: +((attempts.win1 + attempts.win2) / n).toFixed(2), within3: +(1 - attempts.lose / n).toFixed(2), secs: Math.round(secs / n) };
}
if (process.argv[1].endsWith('firstboss.mjs')) {
  if (process.argv[2] === 'all') {
    const out = {};
    for (const [boss, label] of [['rival', 'Kagero'], ['beast', 'Beast'], ['warden', 'Warden'], ['final', 'Abbot']]) for (const [name, p] of Object.entries(PLAYERS)) out[`${label.padEnd(6)} ${name}`] = simulate((process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'mid'), boss, p, 4242, 100);
    console.table(out);
    if (process.argv.includes('--assert')) {
      const names = ['Kagero', 'Beast ', 'Warden', 'Abbot '];
      const avg = names.map((n) => out[`${n} average`]), weak = names.map((n) => out[`${n} weak`]);
      const errs = [];
      avg.forEach((r, i) => { if (r.within2 < 0.95) errs.push(`${names[i]} average within2 ${r.within2}`); if (r.secs < 45 || r.secs > 130) errs.push(`${names[i]} average fight ${r.secs}s outside 45-130s`); });
      weak.forEach((r, i) => { if (r.within3 < 0.8) errs.push(`${names[i]} weak within3 ${r.within3}`); });
      if (!(avg[0].secs <= avg[1].secs + 8 && avg[1].secs < avg[2].secs && avg[2].secs < avg[3].secs)) errs.push('fight length should rise Kagero -> Beast -> Warden -> Abbot');
      if (!(weak[0].first >= weak[3].first)) errs.push('weak players should find the Abbot harder than Kagero');
      if (errs.length) { console.log('FAIL', errs.join('; ')); process.exit(1); }
    }
    process.exit(0);
  }
  const diffs = process.argv[2] && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['peace', 'mid', 'lapse'];
  const out = {};
  for (const d of diffs) for (const [name, p] of Object.entries(PLAYERS)) out[`${d.padEnd(5)} ${name}`] = simulate(d, 'rival', p, 4242);
  console.table(out);
  if (process.argv.includes('--assert')) {
    const m = out['mid   average'], w = out['mid   weak'], gd = out['mid   good'];
    const bad = m.within2 < 0.8 || m.within3 < 0.95 || w.within3 < 0.8 || gd.first < 0.85;
    if (bad) { console.log('FAIL: first-boss win rate targets (average >=80% within 2 attempts, weak >=80% within 3, good >=85% first try)'); process.exit(1); }
  }
}
