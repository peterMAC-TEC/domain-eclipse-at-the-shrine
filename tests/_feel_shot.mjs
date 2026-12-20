import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5181/?qa', width: 1280, height: 800 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(2500);
await b.eval(`window.__domain.begin({ from: 'final' })`);
for (let i = 0; i < 80; i++) { await sleep(500); await b.eval(`(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); })()`); if (await b.eval(`window.__domain.game.status`) === 'fight') break; }
console.log(await b.eval(`window.__domain.game.chapter.id + ' ' + window.__domain.game.status`));
await b.eval(`window.__w=[]; new MutationObserver(()=>window.__w.push([performance.now()|0,document.body.classList.contains('windup')])).observe(document.body,{attributes:true})`);
for (let i = 0; i < 900; i++) { await sleep(20); const r = await b.eval(`(() => { const g = window.__domain.game, t = g.telegraph; return t ? +(t.end - g.t).toFixed(2) : null; })()`); if (r !== null && r <= 0.3) { await b.shot('qa-feel/windup.png'); console.log('cued', await b.eval('window.__domain.game.telegraph?.cued'), 'remaining', r, await b.eval('document.body.className')); break; } }
console.log(JSON.stringify(await b.eval('window.__w')), b.logs.filter(l=>/EXC|rror/.test(l)).slice(0,5));await b.close();
