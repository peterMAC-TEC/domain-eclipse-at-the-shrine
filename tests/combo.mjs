import { Game } from '../src/game/engine.js';
const ev = [];
const g = new Game((e, p) => { if (e === 'combo') ev.push(p.id); });
g.bossIntro = 0;
g.start({ from: 'beast' });
g.step(1 / 30);
g.t += 4;
g.energy = 100;
g.cast('blue'); g.t += 0.4; g.energy = 100; const hp0 = g.foe.hp; g.cast('slash');
console.log('blackstar', ev, 'dmg', Math.round(hp0 - g.foe.hp));
const d = new Game(() => {});
d.bossIntro = 0;
d.start({ from: 'rival', demo: true });
let ids = [];
for (let i = 0; i < 40 && d.status !== 'won'; i++) { ids.push(d.chapter?.id); if (d.chapter.kind === 'boss') { d.bossDown(); while (d.status === 'down') d.step(0.1); } else d.next(); }
console.log('demo path', ids.join(' > '));
