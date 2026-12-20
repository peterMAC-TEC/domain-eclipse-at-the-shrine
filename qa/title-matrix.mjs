import { launch } from '../tests/cdp.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = 'http://127.0.0.1:4232/';
const VPS = [[390,844,1],[360,640,1],[480,800,1],[844,390,1],[800,400,1],[768,1024,1],[1280,800,0],[1920,1080,0],[2560,1080,0]];
mkdirSync('qa/shots/title', { recursive: true });
const out = [];
for (const [w,h,touch] of VPS) {
  const b = await launch({ url: 'about:blank', width: w, height: h, touch: !!touch });
  const reqs = []; 
  await b.send('Network.enable');
  await b.send('Page.navigate', { url: URL });
  await sleep(3000);
  await b.shot(`qa/shots/title/${w}x${h}-0-boot.png`);
  await b.eval(`new Promise((r)=>{const t=setInterval(()=>{if(window.__domain?.game){clearInterval(t);r(1)}},200)})`);
  await sleep(2500);
  await b.shot(`qa/shots/title/${w}x${h}-1-title.png`);
  const info = await b.eval(`(()=>{const r=[];const vw=innerWidth,vh=innerHeight;
    const intro=document.getElementById('intro');
    for(const el of document.querySelectorAll('#intro button, #intro a, #intro select, #intro input, #intro [role=button]')){const c=el.getBoundingClientRect(); if(!c.width) continue; r.push({id:el.id||el.textContent.trim().slice(0,20),w:Math.round(c.width),h:Math.round(c.height),off:c.right>vw+1||c.bottom>vh+1||c.left<-1||c.top<-1});}
    return {vw,vh,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,introHidden:intro?.hidden,btns:r, cv:(()=>{const c=document.querySelector('#arena canvas');return c?[c.width,c.height,c.clientWidth,c.clientHeight]:null})()}})()`);
  out.push({ vp: `${w}x${h}`, touch, info, logs: b.logs.slice(0,8) });
  await b.close();
}
writeFileSync('qa/title-matrix.json', JSON.stringify(out, null, 1));
for (const o of out) console.log(o.vp, 'scroll', o.info.sw+'x'+o.info.sh, 'cv', o.info.cv, 'small:', o.info.btns.filter(x=>x.h<44||x.off).map(x=>`${x.id}:${x.w}x${x.h}${x.off?'!OFF':''}`).join(' '), o.logs.join('|'));
