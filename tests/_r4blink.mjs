import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'http://127.0.0.1:5221/', width: 800, height: 450 });
await sleep(3000);
await b.eval(`(async () => { const m = await import('/src/ui/panel-art.js'); document.body.insertAdjacentHTML('beforeend', m.DEFS); const s = m.buildScene('closeRen'); const o = document.createElement('div'); o.id='__lab'; o.innerHTML = s.layers.map(l => '<svg viewBox="0 0 1600 900">' + l.svg + '</svg>').join(''); document.body.appendChild(o); })()`);
let seen = new Set();
for (let i = 0; i < 60; i++) { seen.add(await b.eval(`getComputedStyle(document.querySelector('#__lab .pf-lid')).transform`)); await sleep(100); }
console.log('lid transforms seen', [...seen].length, [...seen].slice(0, 4));
await b.close(); process.exit(0);
