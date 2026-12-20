import { launch } from './cdp.mjs';
import { mkdirSync } from 'node:fs';
const [url, out, ...ids] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const id of ids) {
  const b = await launch({ url, width: 1280, height: 800 });
  await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain?.game) { clearInterval(t); r(1); } }, 200); })`);
  await sleep(4000);
  await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1000);
  await b.eval(`window.__domain.begin({ from: '${id}', camera: false })`);
  for (let i = 0; i < 45; i++) {
    const s = await b.eval(`window.__domain.game.status + '|' + !document.getElementById('interlude').hidden`);
    if (s === 'fight|false') break;
    if (s.endsWith('true')) await b.eval(`document.getElementById('interlude').click(); dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`);
    await sleep(1000);
  }
  await sleep(4000);
  for (let k = 0; k < 3; k++) { await b.shot(`${out}/${id}-${k}.png`); await sleep(1200); }
  console.log(id, await b.eval(`window.__domain.game.status`), b.logs.filter((l) => /EXCEPTION|rror/.test(l)).slice(0,3));
  await b.close();
}
