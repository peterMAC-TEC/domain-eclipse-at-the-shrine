// QA bot, injected as plain script text. Real keyboard inputs only. Behaviours:
//   attack: 'combo' (cycle all 4 combos) | 'red'|'blue'|'slash'|'guard' (spam that one technique) | 'none'
//   defend: 'guard' (block at ~0.4s) | 'perfect' (block at <0.12s + dodge storms) | 'none'
//   stopAfter: chapter id; the run finishes when that chapter is left
//   afterDefeat: 'continue' (press C) | 'restart' (press R) | 'stop'
function qaBot({ attack = 'combo', defend = 'guard', from = 'train', demo = false, stopAfter = '', afterDefeat = 'stop', ending = 'bell', pace = 330, maxDefeats = 3 } = {}) {
  const D = window.__domain, g = D.game, $ = (id) => document.getElementById(id);
  const R = (window.__bot = { done: false, result: null, chapters: [], defeats: 0, retries: 0, stalls: [], log: [], started: performance.now(), states: {} });
  const KEY = { red: '1', blue: '2', guard: '3', slash: '4', domain: ' ', finisher: 'f', dodgeL: 'a', dodgeR: 'd', move: 'w' };
  const press = (k, hold = 60) => { dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })), hold); };
  const input = (a) => press(KEY[a]);
  const COMBOS = [['guard', 'red'], ['blue', 'slash'], ['red', 'slash'], ['guard', 'slash']];
  let ci = 0, cs = 0, next = 0, lastCh = null, chAt = performance.now(), lastProgress = performance.now(), lastSig = '', startCh = null;
  const emit0 = g.emit.bind(g);
  g.emit = (type, payload) => { if (type === 'retry') R.retries++; if (type === 'defeat') R.defeats++; return emit0(type, payload); };
  D.begin({ from, camera: false, demo });
  const timer = setInterval(() => {
    const now = performance.now();
    const sig = `${g.chapter && g.chapter.id}|${g.status}|${Math.round(g.foe ? g.foe.hp : 0)}|${g.exec && g.exec.beat}|${g.wave && g.wave.i}|${g.lives}|${Math.round(g.health)}|${Math.round(g.foe ? g.foe.shield || 0 : 0)}|${Math.round(g.t / 6)}`;
    if (sig !== lastSig) { lastSig = sig; lastProgress = now; }
    else if (now - lastProgress > 30000 && !(g.status === 'story')) { R.stalls.push({ ch: g.chapter && g.chapter.id, st: g.status, secs: Math.round((now - lastProgress) / 1000) }); finish('stalled'); return; }
    if (now - lastProgress > 45000) { R.stalls.push({ ch: g.chapter && g.chapter.id, st: g.status, secs: Math.round((now - lastProgress) / 1000), note: 'story' }); finish('stalled'); return; }
    const id = g.chapter && g.chapter.id;
    if (id !== lastCh) {
      if (lastCh) R.chapters.push({ id: lastCh, secs: +((now - chAt) / 1000).toFixed(1), lives: g.lives });
      if (stopAfter && lastCh === stopAfter) { finish('chapter-complete'); return; }
      lastCh = id; chAt = now; if (!startCh) startCh = id;
    }
    if (g.status === 'won') { finish('won'); return; }
    if (g.status === 'defeat') {
      if (afterDefeat === 'stop' || R.defeats >= maxDefeats) { finish('defeat'); return; }
      if (!R.defeatAt) { R.defeatAt = now; R.log.push('defeat screen up; end visible=' + !$('end').hidden); }
      if (now - R.defeatAt > 4000) { R.log.push('end visible after 4s=' + !$('end').hidden + '; pressing ' + (afterDefeat === 'continue' ? 'C' : 'R')); R.defeatAt = 0; press(afterDefeat === 'continue' ? 'c' : 'r'); next = now + 3000; }
      return;
    }
    if (!$('pause').hidden) { $('pause-resume').click(); return; }
    const il = $('interlude');
    if (il && !il.hidden && !il.classList.contains('out')) { if (now > next) { il.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); next = now + 400; } return; }
    if (now < next) return;
    const tg = g.telegraph;
    switch (g.status) {
      case 'gate': input('move'); next = now + 250; return;
      case 'boon': { const b = $('boon-cards') && $('boon-cards').querySelectorAll('button')[0]; press('1'); next = now + 800; return; }
      case 'choice': press(ending === 'bell' ? '1' : '3'); next = now + 800; return;
      case 'execution': { const w = g.exec && g.exec.wait; if (w && g.t - w.opens > 0.35) { input(w.sign); next = now + 500; } return; }
      case 'finisher': input('finisher'); next = now + 400; return;
      case 'fight': break;
      default: return;
    }
    if (g.chapter && g.chapter.kind === 'tutorial') {
      if (g.lesson === 'guard') { if (tg && tg.end - g.t < 0.4) { input('guard'); next = now + 600; } return; }
      if (g.lesson && g.lesson !== 'done') input(g.lesson);
      next = now + 900; return;
    }
    // defence
    if (defend !== 'none') {
      const win = defend === 'perfect' ? 0.11 : 0.45;
      if (g.executionReady && attack !== 'none') { input('guard'); next = now + 300; return; }
      if (tg && tg.lanes) { if (tg.lanes.includes(g.lane)) { input(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); next = now + 250; } return; }
      if (tg && tg.end - g.t < win) { input(tg.key === 'mirage' ? 'slash' : 'guard'); next = now + 250; return; }
      if (g.followUp && g.followUp.at - g.t < (defend === 'perfect' ? 0.1 : 0.3)) { input('guard'); next = now + 250; return; }
      if (defend === 'perfect' && tg) return; // wait for the exact moment instead of attacking into a telegraph
    }
    if (attack === 'none') return;
    if (!$('finisher-button').hidden) { input('finisher'); next = now + 400; return; }
    if (g.sealFull && !g.domainActive && !tg) { input('domain'); next = now + pace; return; }
    if (attack === 'combo') {
      const c = COMBOS[ci % COMBOS.length]; input(c[cs]); cs++; if (cs >= c.length) { cs = 0; ci++; }
    } else input(attack);
    next = now + pace;
  }, 50);
  function finish(result) {
    clearInterval(timer);
    if (lastCh) R.chapters.push({ id: lastCh, secs: +((performance.now() - chAt) / 1000).toFixed(1), lives: g.lives });
    R.result = result; R.done = true; R.secs = +((performance.now() - R.started) / 1000).toFixed(0);
    R.lives = g.lives; R.finalStatus = g.status; R.finalChapter = g.chapter && g.chapter.id; g.emit = emit0;
  }
  return R;
}
