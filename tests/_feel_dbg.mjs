import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5181/?qa', width: 1280, height: 800 });
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
await sleep(2500);
await b.eval(`window.__domain.begin({ from: 'final' })`);
for (let i = 0; i < 80; i++) { await sleep(500); await b.eval(`(() => { const il = document.getElementById('interlude'); if (il && !il.hidden) il.dispatchEvent(new PointerEvent('pointerdown')); })()`); if (await b.eval(`window.__domain.game.status`) === 'fight') break; }
console.log(await b.eval(`(() => { const g = window.__domain.game; try { g.emit('strikeNear', {}); } catch (e) { return 'ERR ' + e.stack.slice(0,300); } return document.body.className + ' | kind ' + g.chapter.kind; })()`));
await b.shot('qa-feel/windup.png');
console.log(await b.eval(`document.body.className`));
await b.close();
