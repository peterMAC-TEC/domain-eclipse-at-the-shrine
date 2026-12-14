// Bakes every SDF sculpt in src/render/sculpts.js into public/assets/sculpts.bin.
// Runs before `vite build` (see package.json), so the deployed game loads finished meshes instead of sculpting at startup.
import { writeFileSync, mkdirSync } from 'node:fs';
import { sculpt, encodePack } from '../src/render/sculpt.js';
import { SCULPTS } from '../src/render/sculpts.js';

const out = new URL('../public/assets/sculpts.bin', import.meta.url);
mkdirSync(new URL('.', out), { recursive: true });
const entries = [];
let tris = 0;
const t0 = performance.now();
for (const [name, def] of Object.entries(SCULPTS)) {
  const t = performance.now();
  const g = sculpt(def.build, { res: def.res });
  const n = g.index.count / 3;
  tris += n;
  entries.push([name, g]);
  console.log(`  ${name.padEnd(14)} res ${String(def.res).padStart(3)}  ${String(n).padStart(6)} tris  ${(performance.now() - t).toFixed(0)} ms`);
}
const buf = encodePack(entries);
writeFileSync(out, Buffer.from(buf));
console.log(`baked ${entries.length} sculpts, ${tris} tris, ${(buf.byteLength / 1024).toFixed(0)} KB in ${(performance.now() - t0).toFixed(0)} ms -> public/assets/sculpts.bin`);
