// Acceptance tests for the Kagero vertical slice (master spec §16). Run: node tests/kagero.mjs
import { Game } from '../src/game/engine.js';
import { HoldGate, toTechnique } from '../src/input/hands.js';
import { EXECUTIONS } from '../src/data/executions.js';

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log('FAIL', name); } };

function arena(opts = {}) {
  const ev = [];
  const g = new Game((e, p) => ev.push([e, p]));
  g.bossIntro = opts.intro ?? 0;
  g.start({ from: 'rival' });
  for (let i = 0; i < 30 && g.status !== 'fight'; i++) g.step(0.5);
  g.energy = 100;
  if (!opts.warmup) g.cd.domain = 0; // most tests exercise the Seal itself, not its opening warm-up
  return { g, ev, has: (e) => ev.some(([x]) => x === e), count: (e) => ev.filter(([x]) => x === e).length };
}
const breakNow = (g) => { g.foe.hp = g.foe.max * 0.2; g.poiseHit(9999); };

// --- 1. sign mapping (gesture system v1.0)
ok(toTechnique('fist') === 'guard', 'fist = Shield');
ok(toTechnique('palm') === 'red', 'open palm = Fireball');
ok(toTechnique('v') === 'slash', 'V = Sever');
ok(toTechnique('l') === 'blue', 'L = Singularity');
ok(toTechnique('pinch') === '', 'a pinch is not a sign');

// --- 2. a held gesture fires once, not repeatedly
{
  const gate = new HoldGate();
  let fired = 0;
  for (let t = 0; t < 3000; t += 33) if (gate.update('red', t, 1)) fired++;
  ok(fired === 1, `held sign fires once (fired ${fired})`);
  gate.update('', 3100, 1); gate.update('', 3400, 1);
  let again = 0;
  for (let t = 3500; t < 4200; t += 33) if (gate.update('red', t, 1)) again++;
  ok(again === 1, 'sign fires again after the hand changes');
}

// --- 3. four distinct combos
for (const [seq, id] of [[['guard', 'red'], 'shieldburst'], [['blue', 'slash'], 'blackstar'], [['red', 'slash'], 'inferno']]) {
  const { g, ev } = arena();
  g.timeHit = 1e9;
  g.cast(seq[0]); g.t += 1.4; g.cd = {}; g.energy = 100; g.cast(seq[1]);
  ok(ev.some(([e, p]) => e === 'combo' && p.id === id), `combo ${id}`);
}
{
  // Counter Slash needs a real blocked blow between Shield and Sever
  const { g, ev } = arena();
  g.timeHit = 1e9;
  g.cast('guard'); g.t += 0.2; g.cd = {}; g.cast('slash');
  ok(!ev.some(([e, p]) => e === 'combo' && p.id === 'counterslash'), 'Counter Slash needs a block');
  const b = arena();
  b.g.timeHit = 1e9;
  b.g.cast('guard'); b.g.t += 0.05; b.g.strike('dash'); b.g.t += 0.3; b.g.cd = {}; b.g.energy = 100; b.g.cast('slash');
  ok(b.ev.some(([e, p]) => e === 'combo' && p.id === 'counterslash'), 'Counter Slash after a block');
}
{
  // a charged Fireball hits harder than a tapped one
  const tap = arena(); tap.g.timeHit = 1e9; const h0 = tap.g.foe.hp; tap.g.cast('red'); const dTap = h0 - tap.g.foe.hp;
  const full = arena(); full.g.timeHit = 1e9; const h1 = full.g.foe.hp; full.g.cast('red', { charge: 1 }); const dFull = h1 - full.g.foe.hp;
  ok(dFull > dTap * 1.5, `charged Fireball +60% (${dTap.toFixed(0)} -> ${dFull.toFixed(0)})`);
}

// --- 4. poise break is finite; the boss recovers and changes tactics
{
  const { g, has } = arena();
  g.poiseHit(9999);
  ok(has('poiseBreak') && g.foe.breakUntil > g.t, 'poise break staggers');
  for (let i = 0; i < 300 && g.foe.breakUntil; i++) g.step(1 / 30);
  ok(has('poiseRecover') && g.foe.poise === g.foe.poiseMax, 'boss recovers with full poise');
}

// --- 5. no execution on low health alone; low health + broken poise is required
{
  const { g } = arena();
  g.foe.hp = g.foe.max * 0.1;
  ok(!g.executionReady, 'low health alone does not allow execution');
  g.poiseHit(9999);
  ok(g.executionReady, 'low health + poise break allows execution');
  // ordinary damage cannot finish him
  g.foe.hp = 5; g.damageBoss('red', 999, false);
  ok(g.status === 'fight' && g.foe.hp > 0, 'Kagero cannot die to damage alone');
}

// --- 6. elemental execution: beats in order, input lock, exactly-once defeat and reward
{
  const { g, ev, count } = arena();
  breakNow(g);
  ok(g.cast('guard') && g.status === 'execution', 'Barrier starts Heaven’s Last Thunder');
  ok(!g.cast('guard'), 'no duplicate execution');
  ok(!g.cast('dodgeL') && !g.cast('red'), 'combat input locked during execution');
  for (let i = 0; i < 200 && !g.exec?.wait; i++) g.step(1 / 30);
  ok(g.exec?.wait?.sign === 'slash', 'ritual beat waits for Sever');
  const frozenAt = g.exec.time; g.step(0.5);
  ok(g.exec.time === frozenAt, 'timeline pauses while the ritual waits');
  ok(g.cast('slash'), 'ritual sign accepted');
  for (let i = 0; i < 600 && g.status === 'execution'; i++) g.step(1 / 30);
  const beats = ev.filter(([e]) => e === 'beat').map(([, p]) => p.beat.id);
  const want = EXECUTIONS.kagero_elemental.beats.filter((b) => b.id !== 'end').map((b) => b.id);
  ok(JSON.stringify(beats) === JSON.stringify(want), `beats in order (${beats.join(',')})`);
  ok(count('execDone') === 1 && count('bossDown') === 1 && count('reward') === 1, 'defeat + reward fire exactly once');
  ok(g.status === 'down' && g.executedBoss, 'death sequence follows');
  for (let i = 0; i < 400 && g.status === 'down'; i++) g.step(1 / 30);
  ok(g.chapter.id === 'boon0' && g.status !== 'execution', 'control returns after the death sequence');
  ok(g.fragments.includes('lightning') && g.fragments.length === 1, 'Lightning fragment granted once');
  ok(['S', 'A', 'B', 'C'].includes(g.lastGrade?.letter), `mastery grade ${g.lastGrade?.letter} (${g.lastGrade?.score})`);
}

// --- 7. failing the ritual lets Kagero break free; the fight continues
{
  const { g, has } = arena();
  breakNow(g);
  g.cast('guard');
  for (let i = 0; i < 600 && g.status === 'execution'; i++) g.step(1 / 30);
  ok(has('execFail') && g.status === 'fight' && g.foe.hp > 0, 'execution fail returns to fight');
  ok(g.telegraph?.key === 'dash', 'he counters when he breaks free');
}

// --- 8. skip only after the protected opening and the ritual
{
  const { g, count } = arena();
  breakNow(g);
  g.cast('slash'); // standard finisher: Seal Breaker
  ok(g.exec?.def.cls === 'standard', 'Sever starts the standard finisher');
  ok(!g.cast('skip'), 'cannot skip during the protected opening');
  for (let i = 0; i < 200 && !g.exec?.wait; i++) g.step(1 / 30);
  g.cast('red');
  g.step(0.1);
  ok(g.cast('skip') && g.status === 'down', 'skip after the ritual');
  ok(count('execDone') === 1 && count('bossDown') === 1, 'skip still defeats exactly once');
}

// --- 9. Stormfall never leaves the player's lane safe; dodging evades it
{
  const { g, has } = arena();
  g.phase = 1; g.turns = 3; g.timeHit = g.t; // phase I sequence: index 3 = stormfall
  g.step(1 / 30);
  ok(g.telegraph?.key === 'stormfall' && g.telegraph.lanes.includes(g.lane), 'stormfall marks your lane');
  const safe = [-1, 0, 1].find((l) => !g.telegraph.lanes.includes(l));
  const hp = g.health;
  g.cast(safe < g.lane ? 'dodgeL' : 'dodgeR');
  if (g.lane !== safe) { g.t += 0.6; g.cast(safe < g.lane ? 'dodgeL' : 'dodgeR'); }
  for (let i = 0; i < 120 && g.telegraph; i++) g.step(1 / 30);
  ok(has('stormStrike') && has('evade') && g.health === hp, 'stepping out of the lanes evades Stormfall');
}
{
  const { g, has } = arena();
  g.turns = 3; g.timeHit = g.t; g.step(1 / 30);
  g.cast('guard');
  const hp = g.health;
  for (let i = 0; i < 120 && g.telegraph; i++) g.step(1 / 30);
  ok(g.health < hp && !has('block'), 'Stormfall cannot be blocked');
}

// --- 10. adaptation: a repeated combo gets read
{
  const { g, has } = arena();
  g.rng = () => 0; // force the read roll
  g.phase = 2; g.habit = ['inferno', 'inferno'];
  g.timeHit = 1e9;
  g.cast('red'); g.t += 0.8; g.cd = {}; g.energy = 100; g.cast('slash');
  ok(has('readStart') && has('read') && !has('combo'), 'Kagero reads a repeated combo');
}

// --- 11. Domain: vulnerable startup can be broken; otherwise it binds
{
  const { g, has } = arena();
  g.streak = 7; g.energy = 100; g.timeHit = 1e9;
  ok(g.cast('domain'), 'Domain castable against Kagero with a full Seal');
  g.strike('splitter');
  ok(has('domainBroken') && !g.domainActive, 'hit during startup breaks the Domain');
  const b = arena();
  b.g.streak = 7; b.g.energy = 100; b.g.timeHit = 1e9;
  b.g.cast('domain');
  for (let i = 0; i < 40; i++) b.g.step(1 / 30);
  ok(b.has('domainBind') && b.g.foe.staggerUntil > b.g.t, 'Domain binds after the startup');
  ok(b.g.sealFull === false, 'Domain costs the Seal');
}

// --- 12. dodge has recovery
{
  const { g } = arena();
  ok(g.cast('dodgeL') && !g.cast('dodgeR'), 'dodge has a cooldown');
}

// --- 13. boss intro: the name card plays before the duel; attacks are held, the boss does not strike
{
  const { g } = arena({ intro: 2.3 });
  ok(g.status === 'fight' && !g.cast('slash') && g.lastFail === 'intro', 'no attacks during the boss intro');
  ok(g.timeHit >= g.introUntil, "the boss's first strike waits for the intro");
  for (let i = 0; i < 75; i++) g.step(1 / 30);
  ok(g.cast('slash'), 'attacks open once the intro clears');
}

// --- 14. combos recharge (no spamming the same combo)
{
  const { g, count } = arena();
  g.foe.subAt = 1e9; g.timeHit = 1e9;
  g.cast('red'); g.cd = {}; g.gcdUntil = 0; g.cast('slash');
  g.cd = {}; g.gcdUntil = 0; g.cast('red'); g.cd = {}; g.gcdUntil = 0; g.cast('slash');
  ok(count('combo') === 1, 'the same combo cannot fire twice in a row');
}

// --- 15. the Forbidden Seal never needs energy once the Seal is full
{
  const { g } = arena();
  g.streak = 7; g.energy = 0; g.timeHit = 1e9;
  ok(g.cast('domain'), 'a full Seal opens the Boundary even with 0 Cursed Energy');
}

// --- 16. "Seal ready" is announced once, not on every cast while it stays full
{
  const { g, count } = arena();
  g.foe.subAt = 1e9; g.timeHit = 1e9;
  for (let i = 0; i < 10; i++) { g.energy = 100; g.cd = {}; g.comboCd = {}; g.gcdUntil = 0; g.cast(i % 2 ? 'slash' : 'red'); }
  ok(count('sealReady') === 1, 'sealReady fires once per fill');
}

// --- 17. global cooldown: a second attack inside 0.5 s is refused, then accepted once it passes; Shield is never gated
{
  const { g } = arena();
  g.foe.subAt = 1e9; g.timeHit = 1e9; g.energy = 100;
  ok(g.cast('red'), 'first attack lands');
  ok(!g.cast('slash') && g.lastFail === 'gcd', 'mashed second attack waits for the global cooldown');
  ok(g.cast('guard'), 'Shield is never held back by the global cooldown');
  g.t += 0.61;
  ok(g.cast('slash'), 'attack accepted once the global cooldown passes');
}

// --- 18. the Seal cannot open in a boss's first seconds, even when full
{
  const { g } = arena({ warmup: true });
  g.streak = 7; g.streakUntil = g.t + 99; g.timeHit = 1e9;
  ok(!g.cast('domain') && g.lastFail === 'cooldown', 'Seal held back during the opening warm-up');
  g.t += 10.1;
  ok(g.cast('domain'), 'Seal opens once the warm-up passes');
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
