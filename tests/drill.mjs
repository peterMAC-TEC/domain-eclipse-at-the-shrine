// Training camp: every move once, in order; wrong moves are refused; guard must catch the strike; skip works.
import { Game, DRILL } from '../src/game/engine.js';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const ev = []; const g = new Game((e, p) => ev.push([e, p])); g.start();
ok(g.chapter.id === 'train' && g.lesson === 'red', 'a new run opens on the training camp');
ok(!g.cast('blue') && g.lastFail === 'lesson', 'out-of-order move is refused');
const step = (s) => { for (let i = 0; i < s * 30; i++) g.step(1 / 30); };
let t0 = g.t;
for (const k of ['red', 'blue', 'slash']) { step(0.9); const r = g.cast(k); ok(r, `${k} accepted (${g.lastFail})`); }
ok(g.lesson === 'guard' && g.telegraph, 'guard lesson starts a strike');
step(g.telegraph.end - g.t - 0.25); ok(g.cast('guard'), 'guard accepted'); step(0.5);
ok(g.lesson === 'domain', 'blocked strike moves on to the circle sign');
ok(g.cast('domain'), 'circle sign accepted in training');
step(1.6);
ok(g.chapter.id === 'rival', `story begins after training (${g.chapter.id})`);
ok(g.t - t0 < 20, `training takes ${(g.t - t0).toFixed(1)}s of game time`);
ok(ev.filter(([e]) => e === 'drillStep').length === 5, 'five steps announced');
const h = new Game(() => {}); h.start(); ok(h.skipDrill() && h.chapter.id === 'rival', 'skip training goes to the story');
ok(DRILL.length === 5, 'five moves');
console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
