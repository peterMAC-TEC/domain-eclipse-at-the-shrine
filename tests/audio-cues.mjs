// Every sound the game asks for must exist: either a supplied file (manifest cue, status != missing) or a synth case in
// audio.js playInner(). Fails listing any id triggered from src/ that nothing can play.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
const files = walk(path.join(root, 'src'));
const read = (f) => fs.readFileSync(f, 'utf8');

const audioSrc = read(path.join(root, 'src/audio.js'));
const inner = audioSrc.slice(audioSrc.indexOf('playInner(type, arg)'), audioSrc.indexOf('  speak(text) {'));
const synth = new Set([...inner.matchAll(/case '([A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const manifest = JSON.parse(read(path.join(root, 'public/assets/audio/audio-manifest.json')));
const supplied = new Set();
for (const e of manifest.assets) if (e.status !== 'missing') for (const c of e.cues || []) supplied.add(c.split(':')[0]);
const can = (id) => synth.has(id) || supplied.has(id);

const used = new Map(); // id -> where
for (const f of files) {
  const s = read(f);
  for (const m of s.matchAll(/\baudio\.play\(\s*'([A-Za-z0-9_]+)'/g)) used.set(m[1], path.relative(root, f));
}
// execution beats: audio: 'id' | ['id', ...] played via audio.play(a)
const ex = read(path.join(root, 'src/data/executions.js'));
for (const m of ex.matchAll(/\baudio:\s*(\[[^\]]*\]|'[^']*')/g)) for (const id of m[1].match(/'([A-Za-z0-9_]+)'/g) || []) used.set(id.replace(/'/g, ''), 'src/data/executions.js');

let bad = 0;
for (const [id, where] of [...used].sort()) if (!can(id)) { console.log(`MISSING cue '${id}' (used in ${where}) has no file and no synth case`); bad++; }

// per-variant coverage for cues whose arg selects a distinct sound
const content = await import(pathToFileURL(path.join(root, 'src/data/content.js')).href);
const strikeSrc = audioSrc.slice(audioSrc.indexOf('strikeCue(id, t)'), audioSrc.indexOf('bossEnter(boss, t)'));
for (const k of Object.keys(content.ATTACKS || {})) if (!new RegExp(`case '${k}'`).test(strikeSrc)) { console.log(`MISSING strike sound for attack '${k}'`); bad++; }
for (const a of Object.values(content.ACTS || {})) if (!inner.includes(`'${a.kicker}'`)) { console.log(`MISSING interlude sting for '${a.kicker}'`); bad++; }
for (const s of ['reveal', 'betrayal', 'dawn']) if (!audioSrc.includes(`kind === '${s}'`) && s !== 'reveal') { console.log(`MISSING stinger '${s}'`); bad++; }
const states = [...read(path.join(root, 'src/main.js')).matchAll(/setMusicState\(\s*'([a-z0-9]+)'/g)].map((m) => m[1]);
const chapterMusic = [...read(path.join(root, 'src/main.js')).matchAll(/CHAPTER_MUSIC = \{([^}]*)\}/g)].flatMap((m) => [...m[1].matchAll(/:\s*'([a-z0-9]+)'/g)].map((x) => x[1]));
for (const st of new Set([...states, ...chapterMusic])) if (!new RegExp(`^  ${st}:`, 'm').test(audioSrc.slice(audioSrc.indexOf('const MUSIC_STATES'), audioSrc.indexOf('export class')))) { console.log(`MISSING music state '${st}'`); bad++; }

console.log(`audio cues: ${used.size} ids used, ${synth.size} synth cases, ${supplied.size} supplied-file cue types`);
if (bad) process.exit(1);
console.log('every cue the game triggers can play');
