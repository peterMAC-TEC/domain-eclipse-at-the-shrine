import { open, sleep, clean } from './lib.mjs';
import { launch } from '../tests/cdp.mjs';
const [w,h]=[+process.argv[2],+process.argv[3]];
const b = await launch({ url: 'http://127.0.0.1:4232/?qa', width:w, height:h, touch:true });
for (let i=0;i<8;i++){ const s = await b.eval(`JSON.stringify({d:!!window.__domain, boot:document.getElementById('boot')?.className, pct:document.getElementById('boot-pct')?.textContent, t:Math.round(performance.now())})`).catch(e=>String(e)); console.log(s); await sleep(2500);}
console.log(b.logs.filter(l=>!/X3|Program Info/.test(l)).slice(0,5).join('\n').slice(0,800));
await b.close();
