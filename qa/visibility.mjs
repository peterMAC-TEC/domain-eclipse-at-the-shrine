// QA harness: plays the real game in headless Chrome with instrumented per-frame sampling of every enemy, the camera and frame time.
//   node qa/visibility.mjs --name win1 --from train --attack combo --defend guard [--stopAfter beast] [--demo 1] [--afterDefeat continue]
//        [--url http://127.0.0.1:4231/] [--w 1280 --h 720] [--max 900] [--quality medium] [--seed 1]
import { launch } from './cdp2.mjs';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const name = arg('name', 'run'), url = arg('url', 'http://127.0.0.1:4231/'), w = +arg('w', 1280), h = +arg('h', 720);
const max = +arg('max', 900) * 1000, quality = arg('quality', 'medium'), seed = arg('seed', '');
const bot = { from: arg('from', 'train'), attack: arg('attack', 'combo'), defend: arg('defend', 'guard'), stopAfter: arg('stopAfter', ''), afterDefeat: arg('afterDefeat', 'stop'), demo: arg('demo', '') === '1', ending: arg('ending', 'bell'), pace: +arg('pace', 330) };
const out = `qa/out/${name}`; mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await launch({ url: 'about:blank', width: w, height: h });
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try { const s = JSON.parse(localStorage.getItem('domain2-settings') || '{}'); s.quality = '${quality}'; s.v = 2; localStorage.setItem('domain2-settings', JSON.stringify(s)); } catch (e) {} })()` });
if (seed) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let s = ${+seed} >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()` });
await b.send('Page.navigate', { url }); await sleep(4500);
await b.eval(`new Promise((r) => { const t = setInterval(() => { if (window.__domain && window.__domain.game) { clearInterval(t); r(1); } }, 200); })`);
await b.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await sleep(1200);
const probeSrc = readFileSync(new URL('./probe.js', import.meta.url), 'utf8');
const botSrc = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
if (arg('lite', '') === '1') await b.eval('window.__QA_LITE = 1');
await b.eval(probeSrc);
await b.eval(`${botSrc}\n; qaBot(${JSON.stringify(bot)}); 1`);

let rows = [], events = [], pageErrs = [], hud = [], shotsTaken = [], hudSeen = new Set();
const t0 = Date.now(); let lastHud = 0, lastPeriodic = 0, state = null;
const wasSt = {}; let shotN = 0, capN = 0, longShots = 0; const caps = [];
while (Date.now() - t0 < max) {
  await sleep(250);
  try {
    const d = await b.eval('window.__vis.drain()');
    for (const r of d.rows) rows.push(r); for (const e of d.events) events.push(e); for (const e of d.errs) pageErrs.push(e); if (d.rows.length) appendFileSync(`${out}/rows.part.jsonl`, d.rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    for (const c of d.caps || []) { const f = `${out}/washed-${String(++capN).padStart(2, '0')}-${c.ch}-${c.key}-${c.tg || 'none'}.jpg`; writeFileSync(f, Buffer.from(c.url.split(',')[1], 'base64')); caps.push({ f, ch: c.ch, tg: c.tg, last: c.last }); }
    for (const s of d.shots) {
      if (shotN > 40 || (s.long && longShots++ >= 2)) continue;
      const f = `${out}/shot-${String(++shotN).padStart(2, '0')}-${s.ch}-${s.key}-${s.why.replace(/\W+/g, '_')}.png`;
      await b.shot(f); shotsTaken.push({ f, ...s });
    }
    if (Date.now() - lastHud > 1000) {
      lastHud = Date.now();
      for (const o of await b.eval('window.__vis.hudCheck()')) { const k = JSON.stringify([o.kind, o.a, o.b, o.st, o.ch]); if (!hudSeen.has(k)) { hudSeen.add(k); hud.push(o); if (hud.length < 14) { const f = `${out}/hud-${hud.length}-${o.ch}-${o.st}.png`; await b.shot(f); o.shot = f; } } }
    }
    state = await b.eval(`(() => { const R = window.__bot, g = window.__domain.game; return { done: R.done, result: R.result, ch: g.chapter && g.chapter.id, st: g.status, lives: g.lives, hp: Math.round(g.health), foe: g.foe && Math.round(g.foe.hp), t: Math.round(g.t) }; })()`);
    const key = state.ch + '|' + state.st;
    if (!wasSt[key] && ['story', 'boon', 'choice', 'defeat', 'won', 'execution'].includes(state.st) || (!wasSt[key] && state.st === 'fight')) { wasSt[key] = 1; if (Object.keys(wasSt).length < 60) { await sleep(700); await b.shot(`${out}/state-${String(Object.keys(wasSt).length).padStart(2, '0')}-${state.ch}-${state.st}.png`); } }
    if (state.done) break;
  } catch (e) { pageErrs.push('driver: ' + e.message); await sleep(500); }
}
await sleep(600);
try { const d = await b.eval('window.__vis.drain()'); rows.push(...d.rows); events.push(...d.events); pageErrs.push(...d.errs); } catch { /* page gone */ }
const botR = await b.eval('JSON.parse(JSON.stringify(window.__bot))').catch(() => null);
await b.shot(`${out}/final.png`).catch(() => {});
const logs = b.logs.filter((l) => !/favicon|DevTools|GPU stall|swiftshader|AudioContext|GroupMarker|ReadPixels/i.test(l));
const net = b.net;
const logsAll = b.logs;
await b.close();

// ------------------------------------------------------------------ analysis
const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const evNear = (p0, p1) => events.filter((e) => e.p >= p0 && e.p <= p1).map((e) => `${(e.p - p0).toFixed(0)}ms ${e.type}${e.d ? JSON.stringify(e.d) : ''}`);
const fightRows = rows.filter((r) => r.key && r.alive && r.st === 'fight');
// washed-out baseline per chapter
const base = {};
for (const ch of new Set(fightRows.map((r) => r.ch))) { const px = fightRows.filter((r) => r.ch === ch && r.px).map((r) => r.px); if (px.length > 20) base[ch] = Array.from({ length: 15 }, (_, i) => med(px.map((p) => p[i]))); }
const washed = (r) => { const bs = base[r.ch]; if (!r.px || !bs) return false; let n = 0; for (let i = 0; i < 5; i++) if (Math.abs(r.px[i * 3] - bs[i * 3]) + Math.abs(r.px[i * 3 + 1] - bs[i * 3 + 1]) + Math.abs(r.px[i * 3 + 2] - bs[i * 3 + 2]) > 240) n++; return n >= 4; };
const reasonOf = (r) => {
  if (r.vis === 0) return 'hidden-chain';
  if (r.m === 0) return 'no-visible-mesh';
  if (r.fin === 0 || r.nx === null || r.wx === null) return 'non-finite';
  if (r.op < 0.05) return 'opacity';
  if (r.on === 0) return 'offscreen';
  if (r.occ !== undefined && r.occ < r.dist - 0.6) return 'occluded-by-' + r.occn;
  if (washed(r)) return 'washed-out';
  return null;
};
const runs = [];
let cur = null;
for (const r of rows) {
  const expect = r.key && r.alive && r.st === 'fight';
  const why = expect ? reasonOf(r) : null;
  if (why && !(cur && cur.why === why && cur.ch === r.ch)) { if (cur) runs.push(cur); cur = { why, ch: r.ch, key: r.key, intro: r.intro, p0: r.p, p1: r.p, n: 1, first: r, gt0: r.gt }; }
  else if (why) { cur.p1 = r.p; cur.n++; cur.last = r; }
  else if (cur && r.p - cur.p1 > 150) { runs.push(cur); cur = null; }
}
if (cur) runs.push(cur);
const invis = runs.map((x) => ({ ...x, ms: +(x.p1 - x.p0).toFixed(0) })).filter((x) => x.ms >= 300 || (x.why === 'non-finite'))
  .map((x) => ({ why: x.why, chapter: x.ch, enemy: x.key, intro: x.intro, ms: x.ms, frames: x.n, gameTime: x.gt0, tg: x.first.tg, stagger: x.first.stag, broken: x.first.brk, shield: x.first.sh, hp: x.first.hp, ndc: [x.first.nx, x.first.ny], dist: x.first.dist, meshes: x.first.m + '/' + x.first.mt, op: x.first.op, events: evNear(x.p0 - 1500, x.p1) }));
// short flickers (<300ms but >=2 frames) as minor counts per chapter
const flicker = {};
for (const x of runs) { const ms = x.p1 - x.p0; if (ms < 300 && x.n >= 2 && x.why !== 'washed-out' && !x.why.startsWith('occluded')) flicker[x.ch + ':' + x.why] = (flicker[x.ch + ':' + x.why] || 0) + 1; }
// teleports
const jumps = [];
for (let i = 1; i < rows.length; i++) {
  const a = rows[i - 1], c = rows[i];
  if (!c.key || c.key !== a.key || c.ch !== a.ch || c.dt > 80 || c.wx == null || a.wx == null || !(c.alive && a.alive)) continue;
  const d = Math.hypot(c.wx - a.wx, c.wy - a.wy, c.wz - a.wz), dn = Math.hypot(c.nx - a.nx, c.ny - a.ny);
  if (d > 1.0 || dn > 0.5) jumps.push({ chapter: c.ch, enemy: c.key, st: c.st, dWorld: +d.toFixed(2), dNdc: +dn.toFixed(2), gt: c.gt, ev: evNear(c.p - 800, c.p) });
}
const camJumps = [];
for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], c = rows[i]; if (c.ch !== a.ch || c.dt > 80) continue; const d = Math.hypot(c.cx - a.cx, c.cy - a.cy, c.cz - a.cz); if (d > 1.5) camJumps.push({ chapter: c.ch, st: c.st, d: +d.toFixed(2), gt: c.gt, ev: evNear(c.p - 600, c.p) }); }
const nanRows = rows.filter((r) => !r.camOk || [r.cx, r.cy, r.cz].some((x) => x === null)).length;
const cameraIssues = {};
for (const r of rows) for (const k of ['camTerrain', 'camCross', 'camInside']) if (r[k] !== undefined) { const kk = `${k}:${r.ch}`; (cameraIssues[kk] ||= { n: 0, examples: [] }).n++; if (cameraIssues[kk].examples.length < 3) cameraIssues[kk].examples.push({ st: r.st, v: r[k], gt: r.gt, cam: [r.cx, r.cy, r.cz] }); }
// frame time
const ft = {};
for (const r of rows) { if (r.p - rows[0].p < 4000) continue; const k = r.ch; (ft[k] ||= []).push(r.dt); }
const frameStats = Object.fromEntries(Object.entries(ft).map(([k, a]) => [k, { frames: a.length, p50: +med(a).toFixed(1), p95: +pct(a, 0.95).toFixed(1), p99: +pct(a, 0.99).toFixed(1), over100: a.filter((x) => x > 100).length, over250: a.filter((x) => x > 250).length, max: +a.reduce((m, x) => Math.max(m, x), 0).toFixed(0) }]));
const longFrames = rows.filter((r) => r.dt > 100 && r.p - rows[0].p > 4000).map((r) => ({ ch: r.ch, st: r.st, dt: r.dt, gt: r.gt })).slice(0, 40);
// presence ratio per enemy
const presence = {};
for (const r of rows) if (r.key && r.alive && r.st === 'fight' && !r.intro) { const p = (presence[r.ch + '/' + r.key] ||= { frames: 0, visible: 0 }); p.frames++; if (!reasonOf(r)) p.visible++; }
// death / sealing sequences
const downs = [];
let seq = null;
for (const r of rows) {
  if (r.st === 'down' && r.key) { if (!seq || seq.ch !== r.ch) { seq = { ch: r.ch, key: r.key, p0: r.p, firstHidden: null, minM: 99, frames: 0, hiddenFrames: 0, nonFinite: 0 }; downs.push(seq); } seq.frames++; seq.p1 = r.p; seq.minM = Math.min(seq.minM, r.m ?? 99); if (r.vis === 0 || r.m === 0) { seq.hiddenFrames++; if (seq.firstHidden == null) seq.firstHidden = +(r.p - seq.p0).toFixed(0); } if (r.fin === 0) seq.nonFinite++; }
  else if (seq && r.st !== 'down') seq = null;
}
const downSummary = downs.map((s) => ({ chapter: s.ch, enemy: s.key, lengthMs: +(s.p1 - s.p0).toFixed(0), firstHiddenAtMs: s.firstHidden, hiddenFrames: s.hiddenFrames, frames: s.frames, nonFinite: s.nonFinite }));
// every cast against the beast: what did the foe look like during the following 400ms
const beastCasts = [];
for (const e of events) if (e.type === 'cast' && e.ch === 'beast' && e.st === 'fight') {
  const win = rows.filter((r) => r.ch === 'beast' && r.p >= e.p && r.p <= e.p + 400 && r.key === 'beast');
  if (win.length) beastCasts.push({ cast: e.d, vis: win.every((r) => !reasonOf(r)), reasons: [...new Set(win.map(reasonOf).filter(Boolean))] });
}
const bc = {};
for (const c of beastCasts) { const k = String(typeof c.cast === 'object' ? c.cast && c.cast.key : c.cast); const o = (bc[k] ||= { casts: 0, withHidden: 0, reasons: {} }); o.casts++; if (!c.vis) { o.withHidden++; c.reasons.forEach((x) => { o.reasons[x] = (o.reasons[x] || 0) + 1; }); } }

const summary = {
  name, bot, durationSec: Math.round((Date.now() - t0) / 1000), rows: rows.length, bot_result: botR && { result: botR.result, secs: botR.secs, defeats: botR.defeats, retries: botR.retries, lives: botR.lives, stalls: botR.stalls, chapters: botR.chapters, log: botR.log, finalStatus: botR.finalStatus, finalChapter: botR.finalChapter },
  invisibleEnemyRuns: invis, flickersUnder300ms: flicker, presence, teleports: jumps.slice(0, 40), teleportCount: jumps.length, cameraJumps: camJumps.slice(0, 20), cameraJumpCount: camJumps.length, nanFrames: nanRows, cameraIssues,
  frameStats, longFrames, longFrameCount: rows.filter((r) => r.dt > 100 && r.p - rows[0].p > 4000).length, deathSequences: downSummary, beastCastsVsVisibility: bc,
  hudIssues: hud, pageErrors: [...new Set(pageErrs)].slice(0, 30), consoleErrors: [...new Set(logs)].slice(0, 30), consoleAll: [...new Set(logsAll)].length, network: [...new Set(net)], shots: shotsTaken, washedCaptures: caps, finalState: state,
};
writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1));
writeFileSync(`${out}/rows.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n'));
writeFileSync(`${out}/events.jsonl`, events.map((r) => JSON.stringify(r)).join('\n'));
console.log(JSON.stringify({ name, result: summary.bot_result && summary.bot_result.result, secs: summary.durationSec, rows: rows.length, invisibleRuns: invis.length, teleports: jumps.length, nan: nanRows, longFrames: summary.longFrameCount, hud: hud.length, errs: summary.pageErrors.length + summary.consoleErrors.length, net: summary.network.length }, null, 0));
process.exit(0);
