import { launch } from './cdp.mjs';
const out = process.argv[2], tag = process.argv[3]||'c', port=process.argv[4]||5201;
const subs = (process.argv[5]||'warden').split(',');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/rig-lab.html`, width: 900, height: 900 });
await sleep(4500);
await b.eval(`window.__rl.auto(false); window.__rl.ready`); await sleep(2500);
const V = { warden: [[0,3.6,12],[0,3.3,0],[5,4.2,8],[0,4.6,4.5],[0,4.8,0]], abbot:[[0,3.5,12],[0,3,0],[5,4,9],[0,4.2,4],[0,3.5,0]], beast:[[0,2.5,12],[0,2,0],[6,3,9],[0,3,5],[0,2.4,0]], rival:[[0,1.8,6],[0,1.4,0],[3,2,5],[0,2.2,2],[0,2.0,0]], pilgrim:[[0,1.5,5],[0,1.2,0],[3,1.8,4],[0,1.9,1.8],[0,1.7,0]] };
for (const s of subs) {
  await b.eval(`(() => { const r = window.__rl; r.show('${s}'); r.state({phase:1}); r.advance(1.5); })()`);
  const v = V[s];
  const names=['front','q','head'];
  await b.eval(`window.__rl.view(${JSON.stringify(v[0])}, ${JSON.stringify(v[1])})`); await b.shot(`${out}/${tag}-${s}-front.png`);
  await b.eval(`window.__rl.view(${JSON.stringify(v[2])}, ${JSON.stringify(v[1])})`); await b.shot(`${out}/${tag}-${s}-q.png`);
  await b.eval(`window.__rl.view(${JSON.stringify(v[3])}, ${JSON.stringify(v[4])})`); await b.shot(`${out}/${tag}-${s}-head.png`);
}
console.log(b.logs.filter(l=>!/TEMPORARY|character models/.test(l)).slice(0,5));
await b.close(); process.exit(0);
