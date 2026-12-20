// Runs a list of scenarios with limited concurrency: node qa/batch.mjs <concurrency> name:arg1,arg2 ...   (args are passed to visibility.mjs)
import { spawn } from 'node:child_process';
const conc = +process.argv[2];
const jobs = process.argv.slice(3).map((s) => { const [name, ...rest] = s.split(' '); return { name, args: rest }; });
let i = 0;
async function worker() {
  while (i < jobs.length) {
    const j = jobs[i++];
    await new Promise((res) => {
      const t = Date.now();
      const p = spawn(process.execPath, ['qa/visibility.mjs', '--name', j.name, ...j.args], { env: { ...process.env, QA_GPU: '1' } });
      let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
      p.on('close', () => { console.log(`[${((Date.now() - t) / 1000).toFixed(0)}s] ${out.trim().split('\n').pop()}`); res(); });
    });
  }
}
await Promise.all(Array.from({ length: conc }, worker));
