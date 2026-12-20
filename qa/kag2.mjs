import { lab, sleep } from './lib-motion.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [scn, tot, every, cols, cw, view = 'front'] = process.argv.slice(2);
const b = await lab();
await b.send('Page.reload'); await sleep(4000);
await b.eval(`__rl.ready`); await sleep(2500);
await b.eval(readFileSync('qa/inpage.js', 'utf8'));
const S = {
  walk: `[{t:0.3, fn:(a)=>{ window.__fv=[1.6,0]; a.rig.anim._sv(1.6,0); }}, {t:3.3, fn:(a)=>{ window.__fv=null; }}]`,
  strafe: `[{t:0.3, fn:(a)=>{ window.__fv=[0,1.4]; }}, {t:2.3, fn:(a)=>{ window.__fv=[0,-1.4]; }}, {t:4.3, fn:(a)=>{ window.__fv=null; }}]`,
  draw: `[{t:0.3, fn:(a)=>{ a.rig.anim.setArmed(false,true); a.rig.setDrawn(false); a.rig.anim.play('draw',{speed:1.35}); }}]`,
  hit: `[{t:0.5, fn:(a)=>{ a.rig.anim.play('hit',{side:1}); }}, {t:1.8, fn:(a)=>{ a.rig.anim.play('hit',{side:-1}); }}]`,
  stagger: `[{t:0.4, fn:()=>{ __rl.state({stagger:1,phase:2}); }}, {t:3.0, fn:()=>{ __rl.state({phase:2}); }}]`,
  exec: `[{t:0.3, fn:()=>{ __rl.state({execAnim:'execCaught',phase:2}); }}, {t:1.5, fn:()=>{ __rl.state({execAnim:'execStruggle',phase:2}); }}, {t:3.0, fn:()=>{ __rl.state({execAnim:'execKneel',phase:2}); }}, {t:5.0, fn:()=>{ __rl.state({execAnim:'dissolve',phase:2}); }}]`,
  enrage: `[{t:0.3, fn:(a)=>{ a.rig.anim.play('enrage'); }}]`,
  idle: `[]`,
};
const views = { front: '[0,1.9,8],[0,1.8,0]', q3: '[5,2.2,6],[0,1.5,0]', side: '[8,2,0],[0,1.5,0]' };
await b.eval(`(()=>{ const a=__rl.actors.rival; __rl.show('rival'); a.rig.anim.moves.length=0; a.rig.anim.setArmed(true,true); if(!a.rig.anim._sv){ const an=a.rig.anim; an._sv=an.setVelocity.bind(an); an.setVelocity=(z,x)=>{ if(window.__fv) an._sv(window.__fv[0],window.__fv[1]); else an._sv(z,x); }; } window.__fv=null; a.rig.setDrawn(true); __rl.L.driver=null; __rl.state({phase:2}); const [p,t]=${'[' + views[view] + ']'}; __rl.view(p,t); __rl.advance(1.0); })()`);
const r = await b.eval(`(()=>{ const ev=${S[scn]}; const o=QA.runSheet('rival', ${tot}, ev, {every:${every}, cols:${cols}, w:${cw}, crop:[0.3,0.05,0.4,0.92]});
  const fr=window.__lastRec; o.rec=fr.map(f=>({t:f.t,y:{L:f.w.Foot_L[1],R:f.w.Foot_R[1]},xz:{L:[f.w.Foot_L[0],f.w.Foot_L[2]],R:[f.w.Foot_R[0],f.w.Foot_R[2]]},hips:f.w.Hips,head:f.w.Head})); return o; })()`);
writeFileSync(`qa/frames/kag2-${scn}-${view}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
writeFileSync(`qa/frames/kag2-${scn}-rec.json`, JSON.stringify(r.rec));
console.log(scn, 'hipJump', r.analysis.hipJump, '@', r.analysis.hipJumpAt);
console.log('  ', Object.entries(r.analysis.bones).sort((x, y) => y[1].maxDegS - x[1].maxDegS).slice(0, 5).map(([n, v]) => `${n}:${v.maxDegS}d/s@${v.at}(acc ${v.maxAccDegS2}@${v.accAt})`).join(' | '));
await b.close(); process.exit(0);
