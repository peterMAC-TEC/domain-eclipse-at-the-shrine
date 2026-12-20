import { open, press, sleep, clean } from './lib.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const VPS = [[390,844,1],[360,640,1],[480,800,1],[844,390,1],[800,400,1],[768,1024,1],[1280,800,0],[1920,1080,0],[2560,1080,0]];
mkdirSync('qa/shots/intro', { recursive: true });
const res = [];
for (const [w,h,touch] of VPS) {
  const b = await open({ w, h, touch: !!touch });
  await b.shot(`qa/shots/intro/${w}x${h}-0-boot-ready.png`);
  await press(b, 'Enter'); await sleep(3500);
  await b.shot(`qa/shots/intro/${w}x${h}-1-intro.png`);
  const info = await b.eval(`(()=>{const vw=innerWidth,vh=innerHeight;const bad=[];
   for(const el of document.querySelectorAll('#intro *')){const c=el.getBoundingClientRect();const cs=getComputedStyle(el); if(!c.width||cs.visibility==='hidden'||cs.display==='none')continue;
     // ignore children inside scrollable containers
     let p=el.parentElement,sc=false;while(p&&p.id!=='intro'){const o=getComputedStyle(p).overflowY;if((o==='auto'||o==='scroll')&&p.scrollHeight>p.clientHeight){sc=true;break}p=p.parentElement}
     if(sc)continue;
     if(['BUTTON','A','SELECT','INPUT'].includes(el.tagName)){ if(c.right>vw+1||c.bottom>vh+1||c.left<-1||c.top<-1)bad.push('OFF '+(el.id||el.textContent.trim().slice(0,16))+' '+Math.round(c.left)+','+Math.round(c.top)+','+Math.round(c.right)+','+Math.round(c.bottom)); if(Math.min(c.width,c.height)<40)bad.push('SMALL '+(el.id||el.textContent.trim().slice(0,16))+' '+Math.round(c.width)+'x'+Math.round(c.height)); }
     if(el.scrollWidth>el.clientWidth+2&&cs.overflowX!=='visible'&&cs.overflowX!=='auto'&&cs.overflowX!=='scroll'&&el.children.length===0)bad.push('CLIP '+el.className+' '+(el.textContent||'').slice(0,24));}
   const intro=document.getElementById('intro');return {vw,vh,introHidden:intro.hidden,introScrollable:intro.scrollHeight>intro.clientHeight,bad,bootGone:!document.getElementById('boot')||getComputedStyle(document.getElementById('boot')).display==='none'||document.getElementById('boot').classList.contains('out')}})()`);
  res.push({ vp: `${w}x${h}`, info, logs: clean(b.logs) });
  console.log(`${w}x${h}`, JSON.stringify(info), clean(b.logs).slice(0,3).join('|'));
  await b.close();
}
writeFileSync('qa/intro-matrix.json', JSON.stringify(res, null, 1));
