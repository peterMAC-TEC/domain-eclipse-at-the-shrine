// Headless engine fuzz: random inputs per chapter/difficulty/seed; checks invariants + softlocks.
import { Game } from '../src/game/engine.js';
import { CHAPTERS } from '../src/data/content.js';
const ACTIONS = ['red','blue','slash','guard','domain','finisher','dodgeL','dodgeR','skip','move'];
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const problems = new Map();
const note = (k, d) => { if (!problems.has(k)) problems.set(k, { n: 0, d }); problems.get(k).n++; };
function run(from, diff, seed, mode) {
  const rnd = mulberry(seed);
  let events = 0;
  const g = new Game(() => { events++; });
  g.rng = mulberry(seed ^ 0x9e37);
  g.difficulty = diff; g.bossIntro = rnd() < 0.5 ? 0 : 2.3;
  const tag = `${from}/${diff}/${seed}/${mode}`;
  try {
    g.start({ from, sealed: rnd() < 0.3 });
    let lastProgress = 0, lastSig = '', stuckFor = 0;
    const max = 60 * 240;
    for (let i = 0; i < max && !['won'].includes(g.status); i++) {
      const dt = mode === 'jitter' ? [1/240, 1/60, 1/30, 0.1, 0.5, 1/60][Math.floor(rnd()*6)] : 1/60;
      const r = rnd();
      if (r < 0.15) {
        const a = ACTIONS[Math.floor(rnd() * ACTIONS.length)];
        g.cast(a, { charge: rnd() });
      } else if (r < 0.16 && g.status === 'boon') g.chooseBoon(Math.floor(rnd()*4)-1);
      else if (r < 0.17 && g.status === 'choice') g.chooseEnding(Math.floor(rnd()*3)-1);
      if (g.status === 'gate' && rnd() < 0.02) g.cast('move');
      if (g.status === 'boon' && rnd() < 0.02) g.chooseBoon(Math.floor(rnd()*3));
      if (g.status === 'choice' && rnd() < 0.02) g.chooseEnding(Math.floor(rnd()*2));
      if (g.status === 'defeat') { if (rnd() < 0.05) { g.start({ from: g.chapter?.id || from }); } else { g.t += 0; } }
      g.charging = rnd();
      g.step(dt);
      // invariants
      const bad = (m) => note(m, tag + ' t=' + g.t.toFixed(1) + ' status=' + g.status);
      if (!Number.isFinite(g.health)) bad('health NaN');
      if (g.health < 0) bad('health negative');
      if (g.health > g.stats.maxHealth + 1e-6) bad('health > max');
      if (!Number.isFinite(g.energy)) bad('energy NaN');
      if (g.energy < -1e-6) bad('energy negative ' + g.energy.toFixed(2));
      if (g.energy > 100 + 1e-6) bad('energy > 100');
      if (!Number.isFinite(g.t)) bad('t NaN');
      if (!Number.isFinite(g.score) || g.score < 0) bad('score bad ' + g.score);
      if (g.lives < 0 || g.lives > 9) bad('lives out of range ' + g.lives);
      if (g.streak < 0 || !Number.isFinite(g.streak)) bad('streak bad');
      if (g.foe) {
        const f = g.foe;
        if (!Number.isFinite(f.hp)) bad('foe hp NaN');
        if (f.hp < 0) bad('foe hp negative ' + f.hp);
        if (f.hp > f.max + 1e-6) bad('foe hp > max');
        if (f.poise !== undefined && (!Number.isFinite(f.poise) || f.poise < -1e-6 || f.poise > f.poiseMax + 1e-6)) bad('foe poise out of range ' + f.poise);
      }
      if (g.lane < -1 || g.lane > 1) bad('lane out of range ' + g.lane);
      for (const [k, v] of Object.entries(g.cd || {})) if (!Number.isFinite(v)) bad('cd NaN ' + k);
      if (g.status === 'fight' && g.chapter?.kind === 'boss' && !g.foe) bad('boss fight without foe');
      // softlock watch: signature of state must change across 40s in fight; (random input may legitimately idle)
      const sig = g.status + g.ci + (g.foe ? Math.round(g.foe.hp) : '') + Math.round(g.health) + (g.phase) + (g.wave?.index ?? '');
      if (sig !== lastSig) { lastSig = sig; lastProgress = g.t; }
      else if (g.t - lastProgress > 40 && !['gate', 'boon', 'choice', 'defeat', 'won', 'idle'].includes(g.status)) { bad('no state change for 40s'); lastProgress = g.t; }
    }
    return g;
  } catch (e) { note('EXCEPTION ' + String(e.message).slice(0,80), tag + ' ' + (e.stack||'').split('\n')[1]); }
}
const ids = CHAPTERS.map((c) => c.id);
let n = 0;
for (const diff of ['peace', 'mid', 'lapse']) for (const id of ids) for (let s = 1; s <= 4; s++) for (const mode of ['fixed', 'jitter']) { run(id, diff, s * 7919 + id.length, mode); n++; }
console.log('runs', n);
for (const [k, v] of problems) console.log(String(v.n).padStart(6), k, '|', v.d);
if (!problems.size) console.log('no invariant violations');
