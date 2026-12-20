// usage: node qa/fight-set.mjs W H touch(1/0) quality
import { open, press, sleep, clean } from './lib.mjs';
import { mkdirSync, appendFileSync } from 'node:fs';
const [W,H,T,Q='medium'] = process.argv.slice(2); const w=+W,h=+H,touch=T==='1';
const dir = `qa/shots/fight/${w}x${h}-${touch?'touch':'key'}-${Q}`; mkdirSync(dir,{recursive:true});
const b = await open({ w, h, touch, quality: Q, net: true });
const reqs=[]; 
await press(b,'Enter'); await sleep(3500);
await b.shot(`${dir}/01-title.png`);
const bosses = ['rival','beast','warden'];
const rep = { vp:`${w}x${h}`, touch, Q, bosses:{} };
for (const [i,id] of bosses.entries()) {
  await b.eval(`localStorage.setItem('domain2-demo-seen','1'); window.__domain.begin({ from: '${id}', camera: false }); 1`);
  let ok=false;
  for (let k=0;k<50;k++){ const s = await b.eval(`window.__domain.game.status+'|'+!document.getElementById('interlude').hidden`); if(s==='fight|false'){ok=true;break;} if(s.endsWith('true')) await b.eval(`document.getElementById('interlude').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));1`); await sleep(1200); }
  await sleep(2500);
  await b.shot(`${dir}/0${i+2}-${id}-fight.png`);
  const lay = await b.eval(`(()=>{const vw=innerWidth,vh=innerHeight;const q=(s)=>[...document.querySelectorAll(s)].filter(e=>{const c=e.getBoundingClientRect();return c.width&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden]')}).map(e=>{const c=e.getBoundingClientRect();return {id:e.id||e.className.toString().slice(0,24),l:Math.round(c.left),t:Math.round(c.top),r:Math.round(c.right),b:Math.round(c.bottom)}});
    const ids=['boss-ui','route','foe-tag','run-hud','combat-ui','abilities','dodge-left','dodge-right','move-button','finisher-button','tracking','coach','caption','objective','btn-pause','belt','hud-clock','help-toggle'];
    const els=ids.map(i=>document.getElementById(i)).filter(e=>e&&!e.hidden&&!e.closest('[hidden]')&&e.getBoundingClientRect().width).map(e=>{const c=e.getBoundingClientRect();return {id:e.id,l:Math.round(c.left),t:Math.round(c.top),r:Math.round(c.right),b:Math.round(c.bottom),area:Math.round(c.width*c.height/(vw*vh)*100)}});
    const ov=[];for(let a=0;a<els.length;a++)for(let c=a+1;c<els.length;c++){const x=els[a],y=els[c];if(x.l<y.r&&y.l<x.r&&x.t<y.b&&y.t<x.b)ov.push(x.id+'x'+y.id)}
    const off=els.filter(e=>e.l<-1||e.t<-1||e.r>vw+1||e.b>vh+1).map(e=>e.id);
    const g=window.__domain.game;let fp=null;try{fp=window.__domain.stage.projectFoe?.()}catch{}
    const hudArea=els.reduce((a,e)=>a+e.area,0);
    return {status:g.status,foeHp:g.foe?.hp,lives:g.lives,els,ov,off,hudArea,foeScreen:fp}})()`);
  rep.bosses[id]={reached:ok,lay};
  // take a hit/damage frame: let time pass, then force death
  await sleep(3000); await b.shot(`${dir}/0${i+2}-${id}-fight-b.png`);
  await b.eval(`window.__domain.game.health=0; 1`); await sleep(3500);
  await b.shot(`${dir}/0${i+2}-${id}-death.png`);
  await sleep(4000); await b.shot(`${dir}/0${i+2}-${id}-after.png`);
  // dismiss any retry screen
  await b.eval(`for(const id of ['retry-chapter','pause-resume']){const e=document.getElementById(id); if(e&&!e.closest('[hidden]')) e.click()} 1`); await sleep(500);
}
rep.logs = clean(b.logs).slice(0,10);
appendFileSync('qa/fight-results.jsonl', JSON.stringify(rep)+'\n');
console.log(JSON.stringify({vp:rep.vp,Q,logs:rep.logs,b:Object.fromEntries(Object.entries(rep.bosses).map(([k,v])=>[k,{reached:v.reached,st:v.lay.status,ov:v.lay.ov,off:v.lay.off,hud:v.lay.hudArea,foe:v.lay.foeScreen}]))}));
await b.close();
