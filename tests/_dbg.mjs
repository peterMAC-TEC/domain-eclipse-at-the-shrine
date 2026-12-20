import { launch } from './cdp.mjs';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b = await launch({ url: 'http://127.0.0.1:4220/' });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(3000); await b.eval(`dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`); await sleep(800);
await b.eval(`window.__domain.begin({from:'beast'})`); await sleep(9000);
console.log(await b.eval(`(() => { const s = window.__domain.stage, h = s.bossHalo; return JSON.stringify({k: s._bossLook, vis: h.visible, op: h.material.opacity, pos: h.position.toArray(), sc: h.scale.x, rim: s.bossRim.intensity, st: window.__domain.game.status, parent: !!h.parent, col: h.material.color.getHexString()}); })()`));
await b.close();
