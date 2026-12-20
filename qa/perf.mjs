// usage: node qa/perf.mjs quality throttle(1|4) [w h]
import { open, press, sleep, clean } from './lib.mjs';
import { appendFileSync } from 'node:fs';
const [Q='medium', TH='1', W='1280', H='720'] = process.argv.slice(2);
const t0 = Date.now();
const b = await open({ w:+W, h:+H, quality:Q, net:true });
const bytes = { n:0, b:0, urls:[] };
b.send('Network.enable');
const loadMs = Date.now()-t0;
await press(b,'Enter'); await sleep(2500);
await b.eval(`localStorage.setItem('domain2-demo-seen','1'); window.__domain.begin({ from: 'beast', camera: false }); 1`);
for (let k=0;k<40;k++){ const s=await b.eval(`window.__domain.game.status+'|'+!document.getElementById('interlude').hidden`); if(s==='fight|false')break; if(s.endsWith('true')) await b.eval(`document.getElementById('interlude').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));1`); await sleep(1200);}
await b.send('Emulation.setCPUThrottlingRate',{rate:+TH});
await sleep(1500);
const m = await b.eval(`new Promise(r=>{const ft=[];let last=performance.now();const end=last+8000;const f=(t)=>{ft.push(t-last);last=t;if(t<end)requestAnimationFrame(f);else{ft.shift();ft.sort((a,b)=>a-b);const avg=ft.reduce((a,c)=>a+c,0)/ft.length;const i=window.__domain.stage.renderer.info;r({n:ft.length,avg:+avg.toFixed(1),p50:+ft[Math.floor(ft.length*.5)].toFixed(1),p95:+ft[Math.floor(ft.length*.95)].toFixed(1),max:+ft[ft.length-1].toFixed(1),fps:+(1000/avg).toFixed(1),calls:i.render.calls,tris:i.render.triangles,geos:i.memory.geometries,tex:i.memory.textures,progs:i.programs?.length,q:window.__domain.stage.quality,heap:performance.memory?Math.round(performance.memory.usedJSHeapSize/1e6):null,pr:window.__domain.stage.renderer.getPixelRatio()})}};requestAnimationFrame(f)})`);
const res = (await b.eval(`JSON.stringify(performance.getEntriesByType('resource').map(e=>({n:e.name.split('/').slice(-2).join('/'),b:e.transferSize,d:Math.round(e.duration)})))`));
const r = JSON.parse(res); const total = r.reduce((a,e)=>a+(e.b||0),0);
const out = { Q, TH, vp:`${W}x${H}`, loadMs, ...m, resources:r.length, transferKB:Math.round(total/1024), errs: clean(b.logs).slice(0,3) };
appendFileSync('qa/perf-results.jsonl', JSON.stringify(out)+'\n'); console.log(JSON.stringify(out));
await b.close();
