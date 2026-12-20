import { lab, sleep } from './lib-motion.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const b = await lab();
await b.send('Page.reload'); await sleep(4000);
await b.eval(`__rl.ready`); await sleep(2500);
await b.eval(readFileSync('qa/inpage.js', 'utf8'));
const keys = process.argv[2].split(',');
const WIND = +(process.argv[3] || 1.2);
const out = {};
for (const key of keys) {
  // reset
  await b.eval(`(()=>{const a=__rl.actors.rival; __rl.show('rival'); const an=a.rig.anim; an.atk={kind:null,mode:'none',p:0,t:0,w:0,call:-1,hold:0}; an.moves.length=0; __rl.L.driver=null; __rl.state({phase:2}); __rl.advance(0.8);})()`);
  const ev = `(()=>{ const key='${key}'; const W=${WIND}; const ev=[]; const N=Math.round(W*60);
    for(let i=0;i<=N;i++) ev.push({t:i/60, fn:()=>{ __rl.state({tg:{key,p:Math.min(1,i/N)},phase:2}); }});
    ev.push({t:W+1/60, fn:(a)=>{ __rl.state({phase:2}); a.kick=1; }});
    return QA.runSheet('rival', ${WIND}+${process.env.TAIL||2.0}, ev, {every:${process.env.EVERY||0.1}, cols:${process.env.COLS||8}, w:${process.env.CW||200}, crop:[0.3,0.05,0.4,0.92], from:${process.env.FROM||0}}); })()`;
  const r = await b.eval(ev);
  writeFileSync(`qa/frames/kag${process.env.SFX||''}-${key}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
  out[key] = r.analysis;
  console.log(key, 'tipMinY', r.analysis.tipMinY, '@', r.analysis.tipMinYAt, 'tipBody', r.analysis.tipBodyMin, '@', r.analysis.tipBodyAt, 'tipJump', r.analysis.tipJump, '@', r.analysis.tipJumpAt, 'sheathY', r.analysis.sheathKojiriMinY, 'rootJump', r.analysis.rootJump, '@', r.analysis.rootJumpAt, 'hipJump', r.analysis.hipJump, '@', r.analysis.hipJumpAt);
  const top = Object.entries(r.analysis.bones).sort((x, y) => y[1].maxDegS - x[1].maxDegS).slice(0, 4).map(([n, v]) => `${n}:${v.maxDegS}d/s@${v.at}(acc ${v.maxAccDegS2}@${v.accAt})`);
  console.log('  ', top.join(' | '));
}
writeFileSync('qa/frames/kag-metrics.json', JSON.stringify(out, null, 1));
console.log(b.logs.filter(l=>!/TEMPORARY|manifest|not supplied/.test(l)).slice(0, 5));
await b.close(); process.exit(0);
