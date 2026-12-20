import { lab, sleep } from './lib-motion.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const b = await lab();
await b.send('Page.reload'); await sleep(4000);
await b.eval(`__rl.ready`); await sleep(2500);
await b.eval(readFileSync('qa/inpage.js', 'utf8'));
const [scn, tot, every, cols, view, cw, from='0'] = process.argv.slice(2);
// view: front | side | 3q
const views = { front: '[0,1.4,5],[0,0.95,0]', side: '[5,1.3,0],[0,0.95,0]', q3: '[3.5,1.6,3.8],[0,0.95,0]', wide: '[0,2.5,12],[0,1,0]' };
const scen = {
  idle: `[]`,
  walk: `[{t:0.5, fn:(a)=>{ window.__walk=1.45; a.cineMotion='walk'; }}, {t:4.5, fn:(a)=>{ window.__walk=0; a.cineMotion='idle'; }}]`,
  run: `[{t:0.5, fn:(a)=>{ window.__walk=4.2; a.cineMotion='run'; }}, {t:3.5, fn:(a)=>{ window.__walk=0; a.cineMotion='idle'; }}]`,
  wake: `[{t:0.1, fn:(a)=>{ a.cineMotion='wake'; }}]`,
  draw: `[{t:0.3, fn:(a)=>{ a.cineMotion='draw'; }}]`,
  brace: `[{t:0.3, fn:(a)=>{ a.cineMotion='brace'; }}, {t:2.5, fn:(a)=>{ a.cineMotion='idle'; }}]`,
  victory: `[{t:0.3, fn:(a)=>{ a.cineMotion='victory'; }}]`,
  drop: `[{t:0.3, fn:(a)=>{ a.cineMotion='drop'; }}]`,
  turn: `[{t:0.3, fn:(a)=>{ a.cineMotion='turn'; }}]`,
};
await b.eval(`(()=>{ __rl.show('pilgrim'); const a=__rl.actors.pilgrim; a.group.position.set(0,0,0); a.rig.anim.moves.length=0; a.cineMotion='idle'; window.__walk=0;
  __rl.L.driver=(dt,a)=>{ if(window.__walk){ const d=window.__walk*dt; a.group.position.z += d; __rl.camera.position.z += d; __rl.controls.target.z += d; } };
  const [p,t]=${'[' + views[view] + ']'.replace(/^\[\[/, '[[')}; __rl.view(p,t); __rl.advance(1.0); })()`);
const r = await b.eval(`(()=>{ const a=__rl.actors.pilgrim; const ev=${scen[scn]}; 
  const o = QA.runSheet('pilgrim', ${tot}, ev, {every:${every}, cols:${cols}, w:${cw}, crop:[0.3,0.1,0.4,0.85], from:${from}});
  // foot world speed while planted (group moves in world; foot world pos from rec)
  const fr = window.__lastRec; const res = {};
  for (const n of ['Foot_L','Foot_R']) { const ys=fr.map(f=>f.w[n][1]); const mn=Math.min(...ys); let sp=[], dts=1/60;
    for (let i=1;i<fr.length;i++) if (ys[i]<mn+0.04 && ys[i-1]<mn+0.04) sp.push(Math.hypot(fr[i].w[n][0]-fr[i-1].w[n][0], fr[i].w[n][2]-fr[i-1].w[n][2])/dts);
    sp.sort((x,y)=>x-y); res[n]={planted:sp.length, med:+(sp[sp.length>>1]||0).toFixed(3), p90:+(sp[Math.floor(sp.length*0.9)]||0).toFixed(3), max:+(sp[sp.length-1]||0).toFixed(3)}; }
  o.foot=res; o.rec = fr.map(f=>({t:f.t, y:{L:f.w.Foot_L[1],R:f.w.Foot_R[1]}, xz:{L:[f.w.Foot_L[0],f.w.Foot_L[2]],R:[f.w.Foot_R[0],f.w.Foot_R[2]]}, hips:f.w.Hips, head:f.w.Head})); return o; })()`);
writeFileSync(`qa/frames/ren-${scn}-rec.json`, JSON.stringify(r.rec));
writeFileSync(`qa/frames/ren-${scn}-${view}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
console.log(scn, 'foot', JSON.stringify(r.foot), 'hipJump', r.analysis.hipJump, '@', r.analysis.hipJumpAt);
const top = Object.entries(r.analysis.bones).sort((x, y) => y[1].maxDegS - x[1].maxDegS).slice(0, 5).map(([n, v]) => `${n}:${v.maxDegS}d/s@${v.at}(acc ${v.maxAccDegS2}@${v.accAt})`);
console.log('  ', top.join(' | '));
writeFileSync(`qa/frames/ren-${scn}-metrics.json`, JSON.stringify(r.analysis, null, 1));
console.log(b.logs.filter(l=>!/TEMPORARY|manifest|not supplied/.test(l)).slice(0, 5));
await b.close(); process.exit(0);
