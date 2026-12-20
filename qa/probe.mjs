import { open, press, sleep, clean } from './lib.mjs';
const b = await open({ w: 1280, h: 800, quality:'medium', wait:false });
const t0=Date.now();
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
const st = () => b.eval(`({boot:document.getElementById('boot').className, pct:document.getElementById('boot-pct').textContent, t:Math.round(performance.now())})`);
for (let i=0;i<6;i++){ console.log(JSON.stringify(await st())); await sleep(1500); }
console.log(clean(b.logs).join('\n').slice(0,800));
await b.close();
