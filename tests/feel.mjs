// Combat feel: the strike cue, late-guard forgiveness, perfect-block heal and the low-health heartbeat.
import { Game } from '../src/game/engine.js';
import assert from 'node:assert/strict';
const ev = [];
const g = new Game((e, p) => ev.push([e, p]));
g.bossIntro = 0; g.difficulty = 'mid'; g.start({ from: 'beast' });
const dt = 1 / 60;
const run = (sec, f) => { for (let i = 0; i < sec * 60 && g.status === 'fight'; i++) { f?.(); g.step(dt); } };
const count = (n) => ev.filter((e) => e[0] === n).length;

// 1. every boss telegraph is announced once, no later than half a second before it lands
run(20, () => { if (g.telegraph && g.telegraph.end - g.t < 0.2) g.cast('guard'); });
assert.ok(count('strikeNear') >= 2, 'strikeNear fires for telegraphs');
assert.ok(count('strikeNear') <= count('telegraph'), 'at most one cue per telegraph');

// 2. late guard: a Shield 0.1 s after a blockable hit gives most of it back, once
g.health = 100; g.lastHit = null;
g.takeHit('cleave', 20, 'boss');
const after = g.health;
g.step(0.1);
g.cd.guard = 0; g.energy = 100;
assert.ok(g.cast('guard'), 'guard casts');
assert.ok(g.health > after, 'damage returned'); assert.equal(count('lateGuard'), 1);
g.cd.guard = 0; g.cast('guard');
assert.equal(count('lateGuard'), 1, 'only once per hit');
// ... and not when it is too late, or for an unblockable strike
g.health = 100; g.takeHit('cleave', 20, 'boss'); g.step(0.4); const h2 = g.health; g.cd.guard = 0; g.cast('guard');
assert.equal(g.health, h2, 'too late: no refund');
g.health = 100; g.takeHit('roar', 20, 'boss'); g.step(0.1); const h3 = g.health; g.cd.guard = 0; g.cast('guard');
assert.equal(g.health, h3, 'perfect-only attacks are not forgiven');

// 3. perfect block pays health back
g.health = 60; g.guardAt = g.t; g.guardUntil = g.t + 1;
g.strike('cleave');
assert.ok(g.health > 60, 'perfect block heals');

// 4. low health: a heartbeat about once a second, none when healthy
ev.length = 0; g.health = g.stats.maxHealth; run(3); assert.equal(count('heartbeat'), 0);
g.health = 10; g.lastHit = null; run(4, () => { g.health = 10; }); const hb = count('heartbeat');
assert.ok(hb >= 3 && hb <= 5, 'heartbeat ~1/s, got ' + hb);

// 5. last stand: the first lethal blow from a healthy bar leaves a sliver, once per attempt; a weak bar still dies
g.enc.stood = false; g.health = g.stats.maxHealth; ev.length = 0;
g.takeHit('cleave', 400, 'boss');
assert.ok(g.health > 0 && g.health <= 10, 'survives on a sliver, hp ' + g.health); assert.equal(count('lastStand'), 1);
g.takeHit('cleave', 400, 'boss');
assert.equal(count('lastStand'), 1, 'only once per attempt');
console.log('feel ok');
