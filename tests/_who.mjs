import { launch } from './cdp.mjs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: 'about:blank', width: 1280, height: 800 });
await b.send('Page.navigate', { url: 'http://127.0.0.1:4173/?qa' }); await sleep(25000);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1000);
const r = await b.eval(`(() => { const st = window.__domain.stage, out = []; const path = (o) => { const a = []; for (; o; o = o.parent) a.push((o.name || o.type) + (o.visible ? '' : '(hidden)')); return a.slice(0, 7).join('<'); };
 [st.scene, st.camera].forEach((root) => root.traverse((o) => { const ms = o.material ? [].concat(o.material) : []; if (ms.some((m) => /^(Skin_3|Hair_Black|Face_C|Kimono_White)$/.test(m.name))) out.push(ms.map((m) => m.name + (m.map ? '+map' : '') + (m.map?.image ? '' : '(noimg)')).join('/') + ' ' + path(o)); })); return out.slice(0, 14); })()`);
console.log(r.join('\n'));
await b.close(); process.exit(0);
