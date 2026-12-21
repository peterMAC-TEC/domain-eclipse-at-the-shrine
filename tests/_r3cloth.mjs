import { launch } from './cdp.mjs';
const out = process.argv[2], tag=process.argv[3]||'k', port=5201;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/rig-lab.html`, width: 900, height: 900 });
await sleep(4500); await b.eval(`window.__rl.auto(false); window.__rl.ready`); await sleep(2500);
const V = { rival:[[2.5,3.2,6],[0,2.2,0],[-3.5,3,-5]], pilgrim:[[1.5,1.9,3.2],[0,1.3,0],[-2.4,1.9,-3]] };
for (const s of ['pilgrim','rival']) {
  await b.eval(`(() => { const r = window.__rl; r.show('${s}'); r.state({phase:1}); r.driver(null); r.advance(1.0); })()`);
  await b.eval(`window.__rl.view(${JSON.stringify(V[s][0])}, ${JSON.stringify(V[s][1])})`); await b.shot(`${out}/${tag}-${s}-idle.png`);
  await b.eval(`window.__rl.view(${JSON.stringify(V[s][2])}, ${JSON.stringify(V[s][1])}); window.__rl.advance(0.05)`); await b.shot(`${out}/${tag}-${s}-back.png`);
  // dash sideways
  await b.eval(`(() => { const r = window.__rl, a = r.actors['${s}']; let t=0; r.driver((dt)=>{ t+=dt; a.group.position.x = Math.min(t,0.5)*(t<0.5?6:0); }); r.advance(0.45); })()`);
  await b.eval(`window.__rl.view([a=window.__rl.actors['${s}'].group.position.x+${V[s][0][0]}, ${V[s][0][1]}, ${V[s][0][2]}], [window.__rl.actors['${s}'].group.position.x, ${V[s][1][1]}, 0])`); await b.shot(`${out}/${tag}-${s}-dash.png`);
  await b.eval(`(() => { const r=window.__rl; r.driver(null); r.actors['${s}'].group.position.x=0; })()`);
}
console.log(b.logs.filter(l=>!/TEMPORARY|character models/.test(l)).slice(0,5));
await b.close(); process.exit(0);
