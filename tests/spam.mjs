// Button-mash stress test: compares a mashing player (tries every attack every frame) with a paced one.
// Reports boss fight length, accepted casts per second and burst damage, and fails on errors or NaN state.
import { Game } from '../src/game/engine.js';
const dt = 1 / 60;
function run(label, { pace = 0, guard = true, diff = 'mid' } = {}) {
  const fights = {}; let cur = null, casts = 0, err = null, nan = false, minHp = 1e9, hits = 0, dmgTaken = 0;
  const g = new Game((e, p) => {
    if (e === 'chapter') { cur = p; fights[p] = fights[p] || { t0: g.t, casts: 0, dmg: 0, maxSec: 0, win: [] }; }
    if (e === 'hit') { hits++; dmgTaken += p?.dmg || 0; }
    if (e === 'damage' && cur && p.amount) { const f = fights[cur]; f.dmg += p.amount; f.win.push([g.t, p.amount]); }
  });
  g.difficulty = diff; g.start(); let next = 0;
  try {
    for (let i = 0; i < 60 * 900 && !['won', 'defeat'].includes(g.status); i++) {
      if (g.status === 'gate') g.cast('move'); else if (g.status === 'boon') g.chooseBoon(0); else if (g.status === 'choice') g.chooseEnding(0);
      else if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.2) g.cast(g.exec.wait.sign); }
      else if (g.status === 'fight') {
        const tg = g.telegraph;
        if (g.chapter.kind === 'tutorial') { if (g.lesson === 'guard') { if (tg && tg.end - g.t < 0.3) g.cast('guard'); } else if (g.t >= next) { g.cast(g.lesson); next = g.t + 0.4; } }
        else if (g.executionReady) g.cast('guard');
        else if ((guard || cur === 'train') && tg?.lanes) { if (tg.lanes.includes(g.lane)) g.cast(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); }
        else if ((guard || cur === 'train') && ((tg && tg.end - g.t < 0.3) || (g.followUp && g.followUp.at - g.t < 0.25))) g.cast('guard');
        else if (g.t >= next) {
          if (g.sealFull && !g.domainActive && g.chapter.kind === 'boss') g.cast('domain');
          for (const k of ['red', 'slash', 'blue']) if (g.cast(k)) { casts++; if (fights[cur]) fights[cur].casts++; next = g.t + pace; break; }
        }
      }
      g.step(dt);
      if (g.status === 'fight') minHp = Math.min(minHp, g.health);
      if (!Number.isFinite(g.health) || (g.foe && !Number.isFinite(g.foe.hp))) nan = true;
    }
  } catch (e) { err = e.stack.split('\n').slice(0, 3).join(' | '); }
  const rows = Object.entries(fights).filter(([k]) => ['rival', 'beast', 'warden', 'final'].includes(k)).map(([k, f]) => {
    // worst 2-second burst
    let best = 0; for (let a = 0; a < f.win.length; a++) { let s = 0; for (let b = a; b < f.win.length && f.win[b][0] - f.win[a][0] <= 2; b++) s += f.win[b][1]; best = Math.max(best, s); }
    const end = fights[Object.keys(fights)[Object.keys(fights).indexOf(k) + 1]]?.t0 ?? g.t;
    return `${k}: ${(end - f.t0).toFixed(1)}s, ${f.casts} casts, burst2s ${best}`;
  });
  console.log(`${label.padEnd(22)} -> ${g.status}${err ? ' ERROR ' + err : ''}${nan ? ' NaN!' : ''} total ${g.t.toFixed(0)}s, ${casts} casts, hits taken ${hits} (${Math.round(dmgTaken)} dmg), lowest HP ${Math.round(minHp)}, lives left ${g.lives ?? '?'}\n   ` + rows.join('\n   '));
  return { status: g.status, err, nan };
}
const r = [run('mash, perfect guard', { pace: 0 }), run('mash, never guards', { pace: 0, guard: false, skipTrain: true }), run('mash penitent', { pace: 0, diff: 'lapse' }), run('paced 0.8s', { pace: 0.8 })];
if (r.some((x) => x.err || x.nan)) { console.log('FAIL'); process.exit(1); }
