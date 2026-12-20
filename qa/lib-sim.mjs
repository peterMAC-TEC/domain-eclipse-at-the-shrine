import { launch } from '../tests/cdp.mjs';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function open(opts = {}) {
  const b = await launch({ url: 'http://127.0.0.1:4233/', width: 1280, height: 720, ...opts });
  for (let i = 0; i < 90 && !(await b.eval('!!window.__domain')); i++) await sleep(1000);
  // take over the frame loop so tests drive simulated time deterministically
  await b.eval(`(()=>{ const raf=window.requestAnimationFrame; window.__rafOrig=raf; window.requestAnimationFrame=()=>0; window.__now=performance.now()+200; window.__pump=(n,step=16.7)=>{for(let i=0;i<n;i++){window.__now+=step; window.__domain.tick(window.__now);} }; return 1})()`);
  await sleep(300);
  return b;
}
export const key = async (b, k, hold = 0) => {
  await b.eval(`(()=>{const k=${JSON.stringify(k)};window.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true}));${hold ? '' : `window.dispatchEvent(new KeyboardEvent('keyup',{key:k,bubbles:true}));`}})()`);
};
export const STATE = `(()=>{const d=window.__domain,g=d.game;const vis=id=>{const e=document.getElementById(id);return !!e&&!e.hidden&&getComputedStyle(e).display!=='none'};return JSON.stringify({s:g.status,ch:g.chapter?.id,hp:Math.round(g.health),en:Math.round(g.energy),lives:g.lives,ph:g.phase,foe:g.foe?Math.round(g.foe.hp)+'/'+g.foe.max:null,t:+g.t.toFixed(1),ui:['pause','intro','interlude','end','defeat','settings','help','boon','choice','rush','fallen'].filter(vis).join(',')})})()`;
