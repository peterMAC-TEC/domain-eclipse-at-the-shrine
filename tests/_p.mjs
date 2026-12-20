import { launch } from 'file:///C:/Users/AKASH GORPHADE/Documents/Codex/2026-12-11/act-as-my-lead-game-developer/work/wt-ux/tests/cdp.mjs';
const b = await launch({ url: 'http://127.0.0.1:4214/', width: 800, height: 400, touch: true });
await new Promise(r=>setTimeout(r,8000));
console.log(await b.eval(`JSON.stringify(Object.keys(window.__domain||{}))`));
console.log(b.logs?.slice?.(0,5));
await b.close();
