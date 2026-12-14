// Asset-manifest integrity. Run: node tests/assets.mjs
import { readFileSync, existsSync } from 'node:fs';
import { cueKeys } from '../src/audio-assets.js';

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
const audio = JSON.parse(readFileSync('public/assets/audio/audio-manifest.json', 'utf8'));
const chars = JSON.parse(readFileSync('public/assets/characters/character-manifest.json', 'utf8'));
const src = ['src/main.js', 'src/audio.js', 'src/data/executions.js'].map((f) => readFileSync(f, 'utf8')).join('\n');

// unique ids and files
const ids = audio.assets.map((a) => a.id);
ok(new Set(ids).size === ids.length, 'audio ids unique');
const files = audio.assets.flatMap((a) => a.files);
ok(new Set(files).size === files.length, 'audio files unique');
ok(audio.assets.every((a) => ['music', 'ambience', 'sfx', 'ui'].includes(a.bus)), 'every audio asset is on a known bus');
ok(audio.assets.every((a) => a.files.every((f) => /\.ogg$/.test(f))), 'runtime audio is OGG');
ok(audio.assets.every((a) => a.status !== 'present' || a.files.every((f) => existsSync(`public/${audio.base}${f}`))), 'files marked present exist on disk');

// every cue in the manifest is one the game actually emits
const emitted = new Set();
for (const m of src.matchAll(/audio\.play\('([a-zA-Z]+)'/g)) emitted.add(m[1]);
for (const m of src.matchAll(/audio: (?:\[)?'([a-zA-Z]+)'(?:, '([a-zA-Z]+)')?/g)) { emitted.add(m[1]); if (m[2]) emitted.add(m[2]); }
['telegraph', 'strike', 'recognised', 'combo', 'cast', 'block', 'evade', 'execInput', 'release', 'bossDown'].forEach((c) => emitted.add(c));
const orphan = audio.assets.flatMap((a) => a.cues.map((c) => [a.id, c])).filter(([, c]) => !emitted.has(c.split(':')[0]));
ok(orphan.length === 0, `manifest cues are emitted by the game (orphans: ${orphan.map(([i, c]) => `${i}:${c}`).join(', ')})`);

// slice music stems are complete
for (const g of ['MUS_003', 'MUS_004']) ok(audio.assets.filter((a) => a.group === g).length >= 2, `${g} has stems`);
ok(cueKeys('block', { perfect: true })[0] === 'block:perfect', 'cue key specificity');

// characters
const C = chars.characters;
ok(C.ren && C.kagero && C.ren_fp, 'Ren, Ren FP arms and Kagero registered');
ok(Object.values(C).every((c) => /\.glb$/.test(c.file)), 'runtime models are GLB');
const KAG = ['idle', 'draw', 'walk', 'dash', 'quickSlash', 'heavySlash', 'overhead', 'charge', 'recovery', 'counter', 'hit', 'stagger', 'enrage', 'execCaught', 'execStruggle', 'execKneel', 'dissolve', 'death'];
ok(KAG.every((k) => C.kagero.clips[k]), 'Kagero clip library covers the spec');
const execAnims = [...readFileSync('src/data/executions.js', 'utf8').matchAll(/anim: '([a-zA-Z]+)'/g)].map((m) => m[1]);
ok(execAnims.every((a) => C.kagero.clips[a]), `execution beat anims exist in Kagero's clip map (${execAnims.join(', ')})`);
ok(Object.values(C.kagero.telegraph).every((a) => C.kagero.clips[a]), 'telegraph -> clip map is valid');
ok(['red', 'blue', 'guard', 'slash', 'domain'].every((k) => C.ren_fp.clips[k]), 'first-person arms have all five sign poses');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
