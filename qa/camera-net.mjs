// Verifies: no camera request on load/play unless opted in; captures every network request + WS + beacons; checks no image/blob/frame payloads leave the page.
import { launch } from '../tests/cdp.mjs';
import { sleep, press } from './lib.mjs';
const b = await launch({ url: 'about:blank', width: 390, height: 844, touch: true, camera: 'fake' });
await b.send('Network.enable');
const reqs = [];
const orig = b.send;
// collect via polling resource timing + a fetch/XHR/beacon/WS/getUserMedia hook injected before page scripts
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `
 window.__net=[]; window.__gum=[];
 const f=window.fetch; window.fetch=function(u,o){window.__net.push({k:'fetch',u:String(u&&u.url||u),m:(o&&o.method)||'GET',body:o&&o.body?String(o.body).slice(0,200):null,blob:!!(o&&o.body&&typeof o.body!=='string')});return f.apply(this,arguments)};
 const sb=navigator.sendBeacon&&navigator.sendBeacon.bind(navigator); if(sb) navigator.sendBeacon=function(u,d){window.__net.push({k:'beacon',u:String(u),body:String(d).slice(0,200)});return sb(u,d)};
 const xo=XMLHttpRequest.prototype.open; XMLHttpRequest.prototype.open=function(m,u){window.__net.push({k:'xhr',m,u:String(u)});return xo.apply(this,arguments)};
 const WS=window.WebSocket; window.WebSocket=function(u,p){window.__net.push({k:'ws',u:String(u)});return new WS(u,p)};
 if(navigator.mediaDevices){const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia=function(c){window.__gum.push({t:Math.round(performance.now()),c:JSON.stringify(c)});return g(c)}}
`});
await b.send('Page.navigate', { url: (process.env.QA_URL || 'http://127.0.0.1:4232/?qa') }); 
for (let i=0;i<120;i++){ if (await b.eval('!!window.__domain?.game',{timeout:5000}).catch(()=>false)) break; await sleep(1000); }
await sleep(3500);
const out = {};
out.gumAfterLoad = await b.eval('window.__gum.length');
await press(b,'Enter'); await sleep(3000);
out.gumAfterTitle = await b.eval('window.__gum.length');
await b.eval(`localStorage.setItem('domain2-demo-seen','1'); window.__domain.begin({ from: 'rival', camera: false }); 1`); await sleep(12000);
out.gumAfterPlayNoCamera = await b.eval('window.__gum.length');
out.camButtonLabel = await b.eval(`document.getElementById('btn-camera').textContent`);
out.videoStream = await b.eval(`!!document.getElementById('video')?.srcObject`);
// now opt in
await b.eval(`document.getElementById('btn-camera').click(); 1`); await sleep(9000);
out.gumAfterOptIn = await b.eval('JSON.stringify(window.__gum)');
out.trackingLive = await b.eval(`document.getElementById('tracking-state')?.textContent`);
out.net = await b.eval('JSON.stringify(window.__net)');
out.resources = JSON.parse(await b.eval(`JSON.stringify(performance.getEntriesByType('resource').filter(e=>!/\\/assets\\/|\\.js|\\.css|\\.woff|\\.png|\\.glb|\\.bin|\\.json|\\.mp3|\\.ogg|\\.wav|\\.wasm|\\.task|\\.tflite/.test(e.name)).map(e=>e.name))`));
out.allExt = JSON.parse(await b.eval(`JSON.stringify([...new Set(performance.getEntriesByType('resource').map(e=>new URL(e.name).origin))])`));
out.postsLike = JSON.parse(await b.eval('JSON.stringify(window.__net.filter(n=>n.m==="POST"||n.k!=="fetch"))'));
out.logs = b.logs.filter(l=>!/X3|Program Info|baked|TEMPORARY|CHR_|ASSET_|machiya|pagoda/.test(l)).slice(0,6);
console.log(JSON.stringify(out,null,1));
await b.close();
