import { lab, sleep } from './lib-motion.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [subj, key, W, tot, every] = process.argv.slice(2);
const b = await lab();
await b.send('Page.reload'); await sleep(4000);
await b.eval(`__rl.ready`); await sleep(2500);
await b.eval(`(()=>{ __rl.show('${subj}'); __rl.L.driver=null; __rl.state({phase:2}); __rl.view([0,2.2,9],[0,1.6,0]); __rl.advance(1.0); })()`);
const r = await b.eval(`(()=>{ const a=__rl.actors.${subj}; const cv=document.querySelector('canvas'); const N=Math.round(${W}*60); const n=Math.round(${tot}/${every}); const cols=8, w=190, crop=[0.3,0.05,0.4,0.92];
  const sx=cv.width*crop[0], sy=cv.height*crop[1], sw=cv.width*crop[2], sh=cv.height*crop[3]; const h=Math.round(w*sh/sw);
  const sc=document.createElement('canvas'); sc.width=w*cols; sc.height=h*Math.ceil(n/cols); const g=sc.getContext('2d'); let t=0, struck=false;
  const steps=Math.round(${every}*60);
  for(let k=0;k<n;k++){ for(let s=0;s<steps;s++){ const f=Math.round(t*60); if(f<=N){ __rl.state({tg:{key:'${key}',p:Math.min(1,f/N)},phase:2}); } else { __rl.state({phase:2}); if(!struck){ struck=true; a.kick=1; } }
      __rl.advance(1/60,1/60); t+=1/60; }
    g.drawImage(cv,sx,sy,sw,sh,(k%cols)*w,Math.floor(k/cols)*h,w,h); g.fillStyle='#ff0'; g.font='13px monospace'; g.fillText(t.toFixed(2),(k%cols)*w+4,Math.floor(k/cols)*h+14); }
  return sc.toDataURL(); })()`);
writeFileSync(`qa/frames/lab-${subj}-${key}.png`, Buffer.from(r.split(',')[1], 'base64'));
await b.close(); process.exit(0);
