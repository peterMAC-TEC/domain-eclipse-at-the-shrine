// in-browser fuzz: node qa/ui-fuzz.mjs <chapter> <difficulty> <gameSeconds> [camera]
import { open, sleep } from './lib-sim.mjs';
import { writeFileSync } from 'node:fs';
const [ch = 'rival', diff = 'mid', secs = '120', camera = 'none'] = process.argv.slice(2);
const b = await open({ camera }); const kill=setTimeout(()=>{console.log('HARD TIMEOUT');b.close().then(()=>process.exit(2))},400000);
const FUZZ = `(async ()=>{
  const D=window.__domain,g=D.game; const errs=[]; const bad=new Map(); const notes=[];
  addEventListener('error',e=>errs.push('error '+e.message)); addEventListener('unhandledrejection',e=>errs.push('rej '+(e.reason&&e.reason.stack||e.reason)));
  const seed0=${Math.floor(Math.random()*1e6)}; let s=seed0; const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
  const KEYS=['1','2','3','4',' ','f','a','d','x','w','Escape','Enter','h','m','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','r','c','Tab','Shift','q','0','9'];
  if(${JSON.stringify(camera)}!=='none'){} else KEYS.splice(KEYS.indexOf('c'),1);
  const settingsOpts=()=>{const sel=document.getElementById('set-quality'); return sel};
  D.begin({from:${JSON.stringify(ch)}}); await new Promise(r=>setTimeout(r,300));
  D.settings.difficulty=${JSON.stringify(diff)}; g.difficulty=${JSON.stringify(diff)};
  const vis=e=>e&&!e.hidden&&e.offsetParent!==null&&!e.disabled;
  const CLICK_SAFE=['btn-pause','pause-resume','pause-settings','pause-help','settings-close','help-close','pause-sound','boon-cards','choice-cards','notice-ok','retry-chapter','restart','dodge-left','dodge-right','finisher-button','move-button','exec-skip','btn-sound','btn-settings','help-toggle','drill-skip','abilities','pause-restart','pause-title-btn','to-title','continue','start-keyboard','rush-go'];
  let lastT=g.t, pumped=0, restarts=0, titles=0; const t0=performance.now();
  const check=(tag)=>{
    const mk=(m)=>{ if(!bad.has(m)) bad.set(m,{n:0,tag,st:g.status,ch:g.chapter&&g.chapter.id,t:+g.t.toFixed(1)}); bad.get(m).n++; };
    if(!Number.isFinite(g.health)||g.health<0||g.health>g.stats.maxHealth+1e-6) mk('health '+g.health);
    if(!Number.isFinite(g.energy)||g.energy<-1e-6||g.energy>100+1e-6) mk('energy '+g.energy);
    if(g.foe&&(!Number.isFinite(g.foe.hp)||g.foe.hp<0||g.foe.hp>g.foe.max+1e-6)) mk('foe hp '+g.foe.hp);
    if(!Number.isFinite(g.t)) mk('t NaN');
    for(const el of document.querySelectorAll('#combat-ui *, #boss-ui *, #run-hud *, #foe-tag *, #hud-clock, #toasts *, #hits *')){ if(el.children.length) continue; const tx=el.textContent; if(/NaN|undefined|Infinity|\\[object|null/.test(tx)) mk('HUD text "'+tx.slice(0,30)+'" in #'+(el.id||el.className)); }
    for(const id of ['health-fill','energy-fill','boss-fill','shield-fill','poise-fill']){ const el=document.getElementById(id); if(!el) continue; const w=el.style.width||el.style.transform; if(/NaN|Infinity|-\\d/.test(w)) mk(id+' style '+w); }
    const vc=['pause','end','defeat','interlude','boon','choice','settings','help'].filter(id=>{const e=document.getElementById(id);return e&&!e.hidden&&getComputedStyle(e).display!=='none'});
    if(vc.includes('pause')&&vc.includes('end')) mk('pause over end screen'); if(vc.includes('pause')&&vc.includes('defeat')) mk('pause over defeat screen');
    if(vc.includes('end')&&vc.includes('defeat')) mk('end+defeat both'); 
    const intro=!document.getElementById('intro').hidden; if(intro&&g.status!=='idle') mk('title visible while status '+g.status);
    if(!intro&&g.status==='idle'&&!document.getElementById('boot')?.offsetParent) mk('status idle with no title');
  };
  let lastProgress=g.t, lastSig='';
  const endAt=performance.now()+${Number(secs)}*1000*2.5;
  while(g.t<${Number(secs)} && performance.now()<endAt){
    const r=rnd();
    if(r<0.35){ const k=KEYS[Math.floor(rnd()*KEYS.length)]; window.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,repeat:rnd()<0.1})); if(rnd()<0.7) window.dispatchEvent(new KeyboardEvent('keyup',{key:k,bubbles:true})); }
    else if(r<0.42){ const ids=CLICK_SAFE.filter(i=>vis(document.getElementById(i))); if(ids.length){ const id=ids[Math.floor(rnd()*ids.length)]; if(['pause-title-btn','to-title','pause-restart','restart','continue','start-keyboard','rush-go'].includes(id)&&rnd()<0.6) continue; const el=document.getElementById(id); const kids=el.querySelectorAll('button,.card,.ability,[role=button]'); const tgt=kids.length?kids[Math.floor(rnd()*kids.length)]:el; el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); tgt.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); tgt.click(); el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); if(id==='pause-title-btn'||id==='to-title') titles++; } }
    else if(r<0.44){ window.dispatchEvent(new Event(rnd()<0.5?'blur':'focus')); }
    else if(r<0.45){ const a=document.getElementById('arena'); a.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:100,clientY:100,pointerId:1})); window.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:100+rnd()*300,clientY:100+rnd()*300,pointerId:1})); window.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); }
    else if(r<0.46){ window.dispatchEvent(new Event('resize')); }
    else if(r<0.47){ D.act(['red','blue','guard','slash','domain','finisher','dodgeL','dodgeR','skip','move'][Math.floor(rnd()*10)],'sign'); }
    window.__now+=20+rnd()*40; D.tick(window.__now); pumped++;
    if(g.status==='idle'&&!document.getElementById('intro').hidden&&rnd()<0.5){ D.begin({from:${JSON.stringify(ch)}}); restarts++; await new Promise(r=>setTimeout(r,50)); }
    if(g.status==='defeat'||g.status==='won'){ if(rnd()<0.1){ window.dispatchEvent(new KeyboardEvent('keydown',{key:'c',bubbles:true})); } }
    if(pumped%10===0) check('p'+pumped);
    const sig=g.status+g.ci+Math.round(g.health)+Math.round(g.foe?g.foe.hp:0)+g.phase+(document.getElementById('pause').hidden?'':'P');
    if(sig!==lastSig){lastSig=sig;lastProgress=performance.now();}
    if(pumped%50===0) await new Promise(r=>setTimeout(r,0));
  }
  return JSON.stringify({seed:seed0,pumped,restarts,titles,gameT:g.t,status:g.status,ch:g.chapter&&g.chapter.id,wallS:Math.round((performance.now()-t0)/1000),bad:[...bad.entries()],errs:errs.slice(0,10)});
})()`;
let out;
try { out = await b.eval(FUZZ, { timeout: 900000 }); } catch (e) { out = 'EVAL FAIL ' + e.message; }
const logs = b.logs.filter((l) => !/WebGLProgram|\[sculpt\]|\[characters\]|\[audio\] \d+ of/.test(l));
const res = `## ${ch}/${diff}/${secs}s/${camera}\n${out}\nconsole:${JSON.stringify(logs.slice(0, 15))}\n`;
console.log(res);
writeFileSync(`qa/fuzz-${ch}-${diff}-${camera}.txt`, res);
await b.close();

