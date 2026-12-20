import { launch } from '../tests/cdp.mjs';
import { writeFileSync } from 'node:fs';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function lab(page = 'rig-lab.html', w = 1280, h = 720, touch = false) {
  const b = await launch({ url: 'about:blank', width: w, height: h, touch });
  await b.send('Page.navigate', { url: `http://127.0.0.1:4234/${page}` });
  await sleep(2500);
  return b;
}
export async function saveData(b, expr, path) {
  const d = await b.eval(expr);
  writeFileSync(path, Buffer.from(d.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
}
