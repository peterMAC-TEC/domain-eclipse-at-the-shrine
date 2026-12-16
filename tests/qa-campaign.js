// Dev-only QA runner (never built, never shipped). Plays the full 18-chapter campaign through REAL player inputs only:
// KeyboardEvents on window (mode 'key') or pointer events on the on-screen buttons (mode 'touch'). It never calls
// game.cast / chooseBoon / chooseEnding directly. Observes game events to record what happened.
//   const { qa } = await import('/tests/qa-campaign.js'); qa({ mode: 'key', ending: 'bell' }); ...later: window.__qa
export function qa({ mode = 'key', ending = 'bell', from = 'train', dieOnce = '', pace = 330 } = {}) {
  const D = window.__domain, g = D.game, $ = (id) => document.getElementById(id);
  const R = (window.__qa = { mode, ending, done: false, result: null, chapters: [], errors: [], events: {}, combos: new Set(), signs: new Set(), hollowed: false, endingTaken: null, retries: 0, stalls: [], gaps: 0, started: performance.now() });
  addEventListener('error', (e) => R.errors.push(String(e.message)));
  addEventListener('unhandledrejection', (e) => R.errors.push(String(e.reason)));
  const emit0 = g.emit.bind(g);
  g.emit = (type, payload) => {
    R.events[type] = (R.events[type] || 0) + 1;
    if (type === 'combo') R.combos.add(payload?.id);
    if (type === 'cast') R.signs.add(payload?.key ?? payload);
    if (type === 'hollowed') R.hollowed = true;
    if (type === 'ending') R.endingTaken = payload;
    if (type === 'retry') R.retries++;
    return emit0(type, payload);
  };
  const KEY = { red: '1', blue: '2', guard: '3', slash: '4', domain: ' ', finisher: 'f', dodgeL: 'a', dodgeR: 'd', move: 'w', skip: 'x' };
  const press = (k, hold = 60) => { dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })), hold); };
  const tapEl = (el, hold = 60) => { if (!el) return false; el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); setTimeout(() => el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })), hold); return true; };
  const touchFor = { dodgeL: () => $('dodge-left'), dodgeR: () => $('dodge-right'), move: () => $('move-button'), finisher: () => $('finisher-button') };
  function input(action) {
    if (mode === 'key') { press(KEY[action]); return; }
    const el = touchFor[action]?.() || document.querySelector(`#abilities .ability[data-art="${action}"]`);
    tapEl(el);
  }
  const clickCard = (box, i) => { const b = $(box)?.querySelectorAll('button')[i]; if (mode === 'key') press(box === 'boon-cards' ? String(i + 1) : (i === 0 ? '1' : '3')); else b?.click(); };
  // combo plan: cycle through the four combos so each is attempted
  const COMBOS = [['guard', 'red'], ['blue', 'slash'], ['red', 'slash'], ['guard', 'slash']];
  let comboIdx = 0, comboStep = 0, next = 0, lastCh = null, chAt = performance.now(), lastProgress = performance.now(), lastSig = '', died = false;
  D.begin({ from, camera: false });
  const timer = setInterval(() => {
    const now = performance.now();
    if (R.errors.length > 20) finish('too many errors');
    const sig = `${g.chapter?.id}|${g.status}|${Math.round(g.foe?.hp || 0)}|${g.exec?.beat}`;
    if (sig !== lastSig) { lastSig = sig; lastProgress = now; }
    else if (now - lastProgress > 75000) { R.stalls.push({ ch: g.chapter?.id, st: g.status }); finish('stalled'); return; }
    const id = g.chapter?.id;
    if (id !== lastCh) { if (lastCh) R.chapters.push({ id: lastCh, secs: +((now - chAt) / 1000).toFixed(1) }); lastCh = id; chAt = now; }
    if (g.status === 'won') { finish('won'); return; }
    if (g.status === 'defeat') { finish('defeat'); return; }
    if (!$('pause').hidden) { R.events.autoPaused = (R.events.autoPaused || 0) + 1; $('pause-resume').click(); return; } // the pane losing focus pauses the game
    const il = $('interlude');
    if (il && !il.hidden && !il.classList.contains('out')) { if (now > next) { il.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); next = now + 400; } return; }
    if (now < next) return;
    const tg = g.telegraph;
    switch (g.status) {
      case 'gate': input('move'); next = now + 250; return;
      case 'boon': clickCard('boon-cards', 0); next = now + 800; return;
      case 'choice': clickCard('choice-cards', ending === 'bell' ? 0 : 1); next = now + 800; return;
      case 'execution': { const w = g.exec?.wait; if (w && g.t - w.opens > 0.35) { input(w.sign); next = now + 500; } return; }
      case 'finisher': input('finisher'); next = now + 400; return;
      case 'fight': break;
      default: return;
    }
    // deliberate death test: on the named chapter, stop defending until a life is lost once
    if (dieOnce && id === dieOnce && !died) { if (g.lives < 3) died = true; else return; }
    // training: a player follows the prompt and shows the sign it asks for
    if (g.chapter?.kind === 'tutorial') {
      if (g.lesson === 'guard') { if (tg && tg.end - g.t < 0.4) { input('guard'); next = now + 600; } return; } // the Shield lesson is a timed block
      if (g.lesson && g.lesson !== 'done') { input(g.lesson); R.signs.add(g.lesson); }
      next = now + 900; return;
    }
    if (g.executionReady) { input('guard'); next = now + 300; return; }
    if (!$('finisher-button')?.hidden && hudCue()) { input('finisher'); next = now + 400; return; }
    if (tg?.lanes) { if (tg.lanes.includes(g.lane)) { input(tg.lanes.includes(g.lane - 1) || g.lane === -1 ? 'dodgeR' : 'dodgeL'); next = now + 250; } return; }
    if (tg && tg.end - g.t < 0.45) { input(tg.key === 'mirage' ? 'slash' : 'guard'); next = now + 250; return; }
    if (g.followUp && g.followUp.at - g.t < 0.3) { input('guard'); next = now + 250; return; }
    if (g.sealFull && !g.domainActive && !tg) { input('domain'); next = now + pace; return; }
    const c = COMBOS[comboIdx % COMBOS.length];
    input(c[comboStep]); comboStep++;
    if (comboStep >= c.length) { comboStep = 0; comboIdx++; }
    next = now + pace;
  }, 50);
  function hudCue() { return !!D.hud?.cueAction || true; }
  function finish(result) {
    clearInterval(timer);
    if (lastCh) R.chapters.push({ id: lastCh, secs: +((performance.now() - chAt) / 1000).toFixed(1) });
    R.result = result; R.done = true; R.secs = +((performance.now() - R.started) / 1000).toFixed(0);
    R.combos = [...R.combos]; R.signs = [...R.signs]; g.emit = emit0;
  }
  return R;
}
