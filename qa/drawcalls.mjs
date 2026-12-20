import { open, press, sleep } from './lib.mjs';
import { appendFileSync } from 'node:fs';
const [Q='medium'] = process.argv.slice(2);
const b = await open({ w:1280, h:720, quality:Q });
await press(b,'Enter'); await sleep(2500);
await b.eval(`localStorage.setItem('domain2-demo-seen','1'); window.__domain.begin({ from: 'beast', camera: false }); 1`);
for (let k=0;k<40;k++){ const s=await b.eval(`window.__domain.game.status+'|'+!document.getElementById('interlude').hidden`); if(s==='fight|false')break; if(s.endsWith('true')) await b.eval(`document.getElementById('interlude').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));1`); await sleep(1200);}
await sleep(1500);
const m = await b.eval(`new Promise(r=>{const R=window.__domain.stage.renderer,i=R.info;i.autoReset=false;let frames=0,calls=0,tris=0,pts=0,lines=0;const rr=R.render.bind(R);let n=0;
 const f=()=>{ if(frames>0){calls+=i.render.calls;tris+=i.render.triangles;} i.reset(); frames++; if(frames<41)requestAnimationFrame(f); else {i.autoReset=true; r({frames:frames-1,callsPerFrame:Math.round(calls/(frames-1)),trisPerFrame:Math.round(tris/(frames-1)),geos:i.memory.geometries,tex:i.memory.textures,progs:i.programs.length,q:window.__domain.stage.quality,pr:R.getPixelRatio()})}};requestAnimationFrame(f)})`).catch(e=>({err:String(e)}));
console.log(JSON.stringify({Q,...m})); appendFileSync('qa/drawcalls.jsonl', JSON.stringify({Q,...m})+'\n');
await b.close();
