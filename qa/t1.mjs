import { lab, sleep } from './lib-motion.mjs';
const b = await lab();
await b.send('Page.reload'); await sleep(4000);
await b.eval(`__rl.ready`);
await sleep(3000);
console.log(await b.eval(`JSON.stringify(Object.entries(__rl.actors).map(([k,a])=>[k,!!a.rig,!!a.rig?.anim]))`));
console.log(b.logs.slice(0,3));
await b.close(); process.exit(0);
