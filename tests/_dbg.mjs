import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5188/', width: 1280, height: 720 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(2000);
console.log(await b.eval(`(() => { const D=window.__domain; D.begin({from:'rival',camera:false}); return 1})()`));
for (let i=0;i<60;i++){ await b.eval(`(() => { const il=document.getElementById('interlude'); if(il&&!il.hidden) il.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); dispatchEvent(new KeyboardEvent('keydown',{key:'w'})); })()`); await sleep(400);}
await b.eval(`(() => { const g=window.__domain.game; g.introUntil=0; g.energy=100; g.timeHit=1e9; g.foe.hp=g.foe.max*.2; g.poiseHit(9999); g.cast('guard'); })()`);
for (let i=0;i<12;i++){ await sleep(700); console.log(await b.eval(`(() => { const g=window.__domain.game; const c=document.getElementById('cue'); const r=c.getBoundingClientRect(); return g.status+' '+(g.exec&&!!g.exec.wait)+' cue '+c.hidden+' '+c.className+' '+Math.round(r.left)+','+Math.round(r.width)+' tf='+getComputedStyle(c).transform+' slam='+(document.getElementById('cine-slam')?.className||'none'); })()`)); await b.eval(`(() => { const g=window.__domain.game; if(g.exec&&g.exec.wait) dispatchEvent(new KeyboardEvent('keydown',{key:'4',bubbles:true})); })()`); }
await b.close(); process.exit(0);
