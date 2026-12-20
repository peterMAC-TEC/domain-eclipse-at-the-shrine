import { open, sleep, STATE } from './lib-sim.mjs';
const b = await open();
const kill = setTimeout(() => { b.close().then(() => process.exit(2)); }, 200000);
await b.eval(`__domain.begin({from:'rival'})`); await sleep(600);
await b.eval(`(()=>{const g=__domain.game; g.lives=1; g.health=1; g.takeHit('cleave',500,'boss');})()`);
console.log('after death', await b.eval(STATE));
await b.eval(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'r',bubbles:true}))`);
console.log('pressed R', await b.eval(STATE));
await sleep(2500);
console.log('2.5s later', await b.eval(STATE));
// demo best pollution
await b.eval(`localStorage.removeItem('domain2-best')`);
await b.eval(`(()=>{const g=__domain.game; g.start({from:'final',demo:true}); g.score=5000; g.win();})()`);
console.log('best after demo win:', await b.eval(`localStorage.getItem('domain2-best')`));
console.log(b.logs.filter((l) => !/WebGLProgram|\[sculpt\]|\[characters\]|\[audio\]/.test(l)).slice(0, 5));
clearTimeout(kill); await b.close();

