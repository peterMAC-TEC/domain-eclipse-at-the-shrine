// Dev-only (never built): plays a whole run in real time in the dev server, the way a player would see it, and logs
// every chapter, interlude, line of dialogue, stall and error. In the console:
//   const { run } = await import('/tests/story-bot.js'); run(); ...later: window.__run
export function run({ from = 'train', sealed = false, pace = 0.75, skipInterludes = false, ending = 'bell' } = {}) {
  const { game: g } = window.__domain;
  const R = (window.__run = { done: false, chapters: [], interludes: [], lines: [], errors: [], stalls: [], overlaps: [], started: performance.now() });
  addEventListener('error', (e) => R.errors.push(String(e.message)));
  addEventListener('unhandledrejection', (e) => R.errors.push(String(e.reason)));
  const $ = (id) => document.getElementById(id);
  let lastCh = null, chAt = performance.now(), nextAct = 0, lastIl = '', lastLine = '';
  window.__domain.begin({ from, sealed });
  const timer = setInterval(() => {
    const now = performance.now();
    const il = $('interlude');
    if (!il.hidden && !il.classList.contains('out')) {
      const k = $('il-title').textContent;
      if (k !== lastIl) { lastIl = k; R.interludes.push({ title: k, at: +((now - R.started) / 1000).toFixed(1), during: g.chapter?.id }); }
      if (skipInterludes) il.dispatchEvent(new PointerEvent('pointerdown'));
      return;
    }
    const id = g.chapter?.id;
    if (id !== lastCh) {
      if (lastCh) R.chapters.push({ id: lastCh, secs: +((now - chAt) / 1000).toFixed(1) });
      lastCh = id; chAt = now;
      setTimeout(() => { // what is on screen once the chapter has settled
        const vis = ['dialogue', 'title-card', 'coach', 'cue', 'objective', 'boon', 'defeat'].filter((x) => { const e = $(x); return e && !e.hidden && getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.05; });
        R.overlaps.push({ id, vis, toasts: $('toasts')?.children.length || 0 });
      }, 2500);
    }
    const d = $('dialogue');
    if (d && !d.hidden && d.textContent !== lastLine) { lastLine = d.textContent; R.lines.push(`[${id}] ${lastLine}`); }
    if (now - chAt > 150000) { R.stalls.push({ id, status: g.status }); chAt = now; }
    if (['won', 'defeat'].includes(g.status) || now - R.started > 900000) {
      R.chapters.push({ id: lastCh, secs: +((now - chAt) / 1000).toFixed(1) });
      R.done = true; R.status = g.status; R.total = +((now - R.started) / 1000).toFixed(0);
      clearInterval(timer); return;
    }
    g.hp = Math.max(g.hp, 30); // the bot is checking the story flow, not its own survival
    if (g.status === 'gate') g.cast('move');
    else if (g.status === 'boon') g.chooseBoon(0);
    else if (g.status === 'choice') g.chooseEnding(ending === 'mercy' ? 1 : 0);
    else if (g.status === 'execution') { if (g.exec?.wait && g.t - g.exec.wait.opens > 0.35) g.cast(g.exec.wait.sign); }
    else if (g.status === 'finisher') { if (g.finisherReady) g.cast('finisher'); }
    else if (g.status === 'fight') {
      const tg = g.telegraph;
      if (g.chapter.kind === 'tutorial') { if (g.lesson === 'guard') { if (tg && tg.end - g.t < 0.35) g.cast('guard'); } else if (g.t >= nextAct && g.lesson !== 'done') { g.cast(g.lesson); nextAct = g.t + pace; } }
      else if (g.executionReady) g.cast('guard');
      else if (tg?.lanes) { if (tg.lanes.includes(g.lane)) g.cast(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); }
      else if (tg && tg.key === 'mirage' && tg.end - g.t > 0.3) g.cast('slash');
      else if ((tg && tg.end - g.t < 0.35) || (g.followUp && g.followUp.at - g.t < 0.3)) g.cast('guard');
      else if (g.t >= nextAct) {
        let ok = false;
        if (g.sealFull && !g.domainActive && g.chapter.kind === 'boss') ok = g.cast('domain');
        if (!ok) for (const k of (g.foe?.shield > 0 ? ['slash', 'blue', 'red'] : ['red', 'slash', 'blue'])) if (g.cast(k)) { ok = true; break; }
        if (ok) nextAct = g.t + pace;
      }
    }
  }, 60);
  return R;
}
