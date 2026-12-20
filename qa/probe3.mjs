import { open, press, sleep, clean } from './lib.mjs';
const [w,h,t]=[+process.argv[2],+process.argv[3],process.argv[4]==='1'];
const T0=Date.now(); const L=(m)=>console.log(((Date.now()-T0)/1000).toFixed(1)+'s',m);
const b = await open({ w, h, touch:t, quality:'medium' }); L('opened');
await press(b,'Enter'); await sleep(3000); L('entered');
await b.eval(`localStorage.setItem('domain2-demo-seen','1'); window.__domain.begin({ from: 'rival', camera: false }); 1`,{timeout:20000}).then(()=>L('begin ok')).catch(e=>L('begin '+e.message));
for(let i=0;i<20;i++){ const s=await b.eval(`window.__domain.game.status+'|'+!document.getElementById('interlude').hidden+'|'+document.body.className`,{timeout:15000}).catch(e=>'ERR '+e.message); L(s); if(s.startsWith('fight|false'))break; await b.eval(`document.getElementById('interlude').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));1`,{timeout:5000}).catch(()=>{}); await sleep(1500);}
await b.shot('qa/shots/probe3.png').catch(e=>L('shot '+e.message)); L('shot');
L(clean(b.logs).slice(0,3).join('|'));
await b.close();
