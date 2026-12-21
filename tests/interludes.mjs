// Story interludes: data sanity (durations, reading time, scene keys, triggers) without a browser.
import { INTERLUDES, TRIGGERS, beatDur } from '../src/data/interludes.js';
import { sceneKeys, buildScene } from '../src/ui/panel-art.js';
import { CHAPTERS, ENDINGS } from '../src/data/content.js';
import { SPEAKERS } from '../src/data/story.js';

let bad = 0; const fail = (m) => { bad++; console.log('  FAIL ' + m); };
const ids = new Set(CHAPTERS.map((c) => c.id));
const ENTER = ['fade', 'wipe', 'slide', 'iris', 'cut'], STING = ['hush', 'toll', 'ink', 'rumble', 'swell', 'reveal', 'betrayal', 'dawn', 'silence'];
for (const [id, it] of Object.entries(INTERLUDES)) {
  const d = beatDur(it);
  const min = it.beats.length === 1 ? 5 : 8; // act callbacks (lit door, kite) are deliberately short and skippable
  if (d < min || d > 26) fail(`${id}: ${d.toFixed(1)} s is outside ${min}-26 s`);
  it.beats.forEach((b, i) => {
    const panes = b.split || [b];
    if (b.split && b.split.length !== 2) fail(`${id}#${i}: a split needs two panes`);
    for (const p of panes) { if (!sceneKeys.includes(p.scene)) fail(`${id}#${i}: unknown scene ${p.scene}`); else { const s = buildScene(p.scene); if (!s.layers.length || s.layers.some((l) => !l.svg || /NaN|undefined/.test(l.svg))) fail(`${id}#${i}: scene ${p.scene} has bad svg`); } if (!p.cam && !b.cam) fail(`${id}#${i}: no camera`); }
    if (!ENTER.includes(b.enter)) fail(`${id}#${i}: bad enter ${b.enter}`);
    if (b.sting && !STING.includes(b.sting)) fail(`${id}#${i}: bad sting ${b.sting}`);
    const t = b.text, txt = typeof t === 'string' ? t : t?.text || '';
    if (t && typeof t !== 'string' && !SPEAKERS[t.who]) fail(`${id}#${i}: unknown speaker ${t.who}`);
    const need = 1.0 + txt.length * 0.045; // the ink wipe overlaps the first second of reading
    if (txt && b.dur < need) fail(`${id}#${i}: ${b.dur}s is too short to read ${txt.length} chars (needs ${need.toFixed(1)}s)`);
  });
}
for (const [ch, id] of Object.entries(TRIGGERS.chapter)) { if (!ids.has(ch)) fail(`trigger chapter ${ch} does not exist`); if (!INTERLUDES[id]) fail(`trigger ${ch} -> missing interlude ${id}`); }
if (!INTERLUDES[TRIGGERS.choice]) fail('choice trigger missing');
for (const [e, id] of Object.entries(TRIGGERS.ending)) { if (!ENDINGS[e]) fail(`ending ${e} does not exist`); if (!INTERLUDES[id]) fail(`ending ${e} -> missing interlude ${id}`); }
console.log(`${Object.keys(INTERLUDES).length} interludes, ${sceneKeys.length} scenes, ${CHAPTERS.length} chapters intact`);
if (CHAPTERS.length !== 10) fail(`chapter count changed: ${CHAPTERS.length}`);
process.exit(bad ? 1 : 0);
