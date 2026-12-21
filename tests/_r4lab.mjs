// dev: render the close-up scenes flat (no interlude timing) at 1600x900 to inspect faces
import { launch } from './cdp.mjs';
const out = process.argv[2] || 'qa-r4chars', port = process.argv[3] || 5221;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch({ url: `http://127.0.0.1:${port}/`, width: 1600, height: 900 });
await sleep(3000);
for (const sc of (process.argv[4] || 'closeRen,closeKagero,closeSorai').split(',')) {
  await b.eval(`(async () => { const m = await import('/src/ui/panel-art.js'); document.body.insertAdjacentHTML('beforeend', m.DEFS); const s = m.buildScene('${sc}'); let o = document.getElementById('__lab'); if (o) o.remove(); o = document.createElement('div'); o.id='__lab'; o.style.cssText='position:fixed;inset:0;z-index:99999;background:#000'; o.innerHTML = s.layers.map(l => '<div style="position:absolute;inset:0"><svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%">' + l.svg + '</svg></div>').join(''); document.body.appendChild(o); })()`);
  await sleep(1500); await b.shot(`${out}/lab-${sc}-a.png`);
  await sleep(1400); await b.shot(`${out}/lab-${sc}-b.png`);
}
console.log(b.logs.filter((l) => /pa|Error|error/.test(l)).slice(0, 5));
await b.close(); process.exit(0);
