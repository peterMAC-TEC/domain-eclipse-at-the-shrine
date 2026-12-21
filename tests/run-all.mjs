// npm test: every headless suite in order; exits non-zero on the first failure.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const suites = ['assets', 'combo', 'drill', 'gestures', 'kagero', 'tactician', 'sim', 'spam', 'pacing', 'difficulty', 'firstboss', 'gestures-noise', 'ux', 'beast', 'feel', 'interludes', 'scores', 'audio-cues'];
for (const s of suites) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`./${s}.mjs`, import.meta.url)), ...(s === 'firstboss' ? ['all', 'mid', '--assert'] : [])], { encoding: 'utf8' });
  console.log(`${r.status === 0 ? 'PASS' : 'FAIL'}  ${s}`);
  if (r.status !== 0) { console.log(r.stdout.slice(-2000), r.stderr.slice(-2000)); process.exit(1); }
}
console.log(`all ${suites.length} suites passed`);
