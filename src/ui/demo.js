// Interactive technique demonstration: a guided step flow shown before the first fight (and from the title).
// Each step explains one technique (sign, key, cost, cooldown from src/data/content.js), shows a cooldown ring,
// and lets the player try it with keyboard, touch/click or a camera sign. It never touches the real game state.
// Narration can come from src/data/demo.js (Agent C); when that file is absent a local script is used.
import { TECHNIQUES } from '../data/content.js';

import * as DEMO_DATA from '../data/demo.js';
const external = DEMO_DATA && DEMO_DATA.DEMO_STEPS ? DEMO_DATA : null;

const ORDER = ['red', 'blue', 'guard', 'slash', 'domain'];
const LOCAL_STEPS = [
  { id: 'welcome', title: 'The eclipse answers your hands', narration: 'Ren has no sword. His power is Cursed Energy, spent through five techniques. Learn them here: nothing in this room can hurt you.' },
  { id: 'red', technique: 'red', title: 'Fireball', narration: 'Open your palm and hold it to charge, then thrust it forward. A longer hold burns brighter. It is your main weapon.' },
  { id: 'blue', technique: 'blue', title: 'Singularity', narration: 'Make an L with thumb and finger. The sphere drags enemies inward, cracks shields and pulls Kagero out of his Substitution.' },
  { id: 'guard', technique: 'guard', title: 'Shield', narration: 'Close your fist. Raise it late, just as a blow lands, for a Perfect Block and a counter.' },
  { id: 'slash', technique: 'slash', title: 'Sever', narration: 'Show a V with two fingers. Fast and cheap, it cuts through armour and the Afterimage clones.' },
  { id: 'domain', technique: 'domain', title: 'Forbidden Seal', narration: 'Land seven techniques in a row to fill the Seal, then make a circle with thumb and finger (or press Space) to open the Forbidden Boundary.' },
  { id: 'rings', title: 'Read the rings', narration: 'Every technique recharges after use. The ring empties as the cooldown ends. Watch it below, then cast whatever is ready.', ringDemo: true },
  { id: 'done', title: 'Ready', narration: 'No camera? Keys 1 to 4 and Space work, and on a phone the cards at the bottom are buttons. Step into the shrine when you are ready.' },
];

const RING_STEP = { id: 'rings', kind: 'rings', title: 'Read the rings', who: 'FLAME', narration: 'Every technique rests after use. The ring around its card empties as the rest ends. Cast whatever is ready and watch it.', ringDemo: true };

/** intro, five techniques, cooldown rings, extras, outro. Uses src/data/demo.js; falls back to the local script. */
export function buildSteps(data = external) {
  if (!data || !Array.isArray(data.DEMO_STEPS) || !data.DEMO_STEPS.length) return LOCAL_STEPS;
  const out = [];
  const I = data.DEMO_INTRO;
  if (I) out.push({ id: 'intro', kind: 'intro', title: I.title, who: I.who, kicker: I.kicker, narration: I.narration, tip: I.note });
  for (const st of data.DEMO_STEPS) out.push({ ...st, kind: 'technique', technique: st.id });
  out.push(RING_STEP);
  for (const st of data.DEMO_EXTRAS || []) out.push({ ...st, kind: 'extra' });
  if (data.DEMO_OUTRO) out.push({ id: 'outro', kind: 'outro', title: 'Climb', who: data.DEMO_OUTRO.who, narration: data.DEMO_OUTRO.narration });
  return out;
}
function steps() { return buildSteps(); }

const MAX_E = 100;
export function initDemo({ audio, onClose, getStage, getGame } = {}) {
  const root = document.createElement('section');
  root.id = 'demo'; root.className = 'screen demo'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'demo-title');
  root.innerHTML = `
    <div class="demo-card">
      <div class="demo-top"><span class="demo-kicker" id="demo-kicker">TECHNIQUE DEMONSTRATION</span><ol class="demo-dots" id="demo-dots" aria-hidden="true"></ol></div>
      <div class="demo-body">
        <div class="demo-stage" id="demo-stage" aria-hidden="true">
          <svg class="demo-ring" viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" id="demo-arc" cx="60" cy="60" r="52"/></svg>
          <button type="button" class="demo-orb" id="demo-orb" tabindex="-1"><b id="demo-glyph">✹</b><small id="demo-cd"></small></button>
        </div>
        <div class="demo-text">
          <small class="demo-who" id="demo-who"></small>
          <h2 id="demo-title"></h2>
          <p id="demo-narr" class="demo-narr"></p>
          <dl class="demo-facts" id="demo-facts"></dl>
          <ul class="demo-notes" id="demo-notes"></ul>
          <div class="demo-energy" aria-label="Cursed Energy"><span>ENERGY</span><i><b id="demo-energy"></b></i><em id="demo-energy-n"></em></div>
          <p class="demo-status" id="demo-status" role="status" aria-live="polite"></p>
        </div>
      </div>
      <div class="demo-try" id="demo-try" role="group" aria-label="Try the techniques"></div>
      <div class="demo-actions">
        <button type="button" class="link" id="demo-skip">Skip demonstration</button>
        <span class="demo-keys">Esc closes · Enter next</span>
        <button type="button" class="secondary" id="demo-prev">Back</button>
        <button type="button" class="primary" id="demo-next">Next</button>
      </div>
    </div>`;
  (document.getElementById('game') || document.body).append(root);
  const $ = (s) => root.querySelector(s);
  const CIRC = 2 * Math.PI * 52;
  const arc = $('#demo-arc'); arc.style.strokeDasharray = CIRC;

  let list = steps(); let idx = 0; let energy = MAX_E; const cd = {}; const tried = new Set();
  let raf = 0; let last = 0; let ringKey = 'red'; let autoRing = 0; let open = false; let done = false;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduced');

  const trySet = $('#demo-try');
  trySet.innerHTML = ORDER.map((k) => { const t = TECHNIQUES[k]; return `<button type="button" class="demo-chip" data-k="${k}" style="--hue:${t.color}"><mark>${t.glyph}</mark><span>${t.name}</span><kbd>${t.key === 'Space' ? 'SPC' : t.key}</kbd><i></i></button>`; }).join('');

  function facts(t, s) {
    if (!t) return '';
    const cost = t.cost ? `${t.cost} energy` : 'Full Seal';
    return `<div><dt>Sign</dt><dd>${t.sign}</dd></div><div><dt>Key</dt><dd><kbd>${t.key}</kbd> or tap the card</dd></div><div><dt>Cost</dt><dd>${cost}</dd></div><div><dt>Cooldown</dt><dd>${s?.cooldownText || t.cooldown + 's'}</dd></div>`;
  }

  function render() {
    const s = list[idx]; const t = TECHNIQUES[s.technique];
    root.dataset.step = s.id;
    $('#demo-title').textContent = s.title;
    $('#demo-who').textContent = s.who ? `${s.who} SPEAKS` : '';
    $('#demo-notes').innerHTML = [['Does', s.does], ['How', s.how], ['Tip', s.tip]].filter(([, v]) => v).map(([k, v]) => `<li><b>${k}</b>${String(v).replace(/[<>&]/g, '')}</li>`).join('');
    stageHint(s);
    $('#demo-narr').textContent = s.narration;
    $('#demo-facts').innerHTML = facts(t, s);
    $('#demo-facts').hidden = !t;
    $('#demo-stage').style.setProperty('--hue', (t || TECHNIQUES.red).color);
    ringKey = s.technique || 'red';
    $('#demo-glyph').textContent = TECHNIQUES[ringKey].glyph;
    $('#demo-dots').innerHTML = list.map((_, i) => `<li class="${i === idx ? 'on' : i < idx ? 'past' : ''}"></li>`).join('');
    $('#demo-kicker').textContent = `${s.kicker || 'TECHNIQUE DEMONSTRATION'} · ${idx + 1} / ${list.length}`;
    $('#demo-prev').disabled = idx === 0;
    const lastStep = idx === list.length - 1;
    $('#demo-next').textContent = lastStep ? 'Enter the shrine' : (s.technique && !tried.has(s.technique) ? 'Skip this one' : 'Next');
    $('#demo-status').textContent = s.technique ? (tried.has(s.technique) ? `${TECHNIQUES[s.technique].name} landed.` : `Try it now: press ${TECHNIQUES[s.technique].key === 'Space' ? 'Space' : TECHNIQUES[s.technique].key}, tap the card, or make the sign.`) : (s.ringDemo ? 'Cast any technique and watch its ring.' : '');
    trySet.hidden = !(s.technique || s.ringDemo);
    for (const c of trySet.children) c.classList.toggle('focus', c.dataset.k === s.technique);
    if (s.ringDemo) autoRing = 0.6; // start the demo ring shortly
  }

  function cast(k) {
    if (!open || !TECHNIQUES[k]) return false;
    const t = TECHNIQUES[k]; const s = list[idx];
    if ((cd[k] || 0) > 0) { say(`${t.name} is still recharging: ${cd[k].toFixed(1)}s`, true); pulse(k, 'no'); return false; }
    if (t.cost > energy) { say('Not enough Cursed Energy. It refills on its own.', true); pulse(k, 'no'); return false; }
    energy -= t.cost; cd[k] = t.cooldown; tried.add(k);
    ringKey = k; $('#demo-glyph').textContent = t.glyph; $('#demo-stage').style.setProperty('--hue', t.color);
    pulse(k, 'yes'); audio?.play?.('recognised', k);
    try { const st = getStage?.(); st?.demoCast?.(k, getGame?.()); st?.setHint?.(k); } catch { /* visuals are optional */ }
    say(k === 'domain' ? 'Forbidden Seal opened. In battle it needs seven techniques in a row.' : `${t.name} cast. Ring: ${t.cooldown}s recharge.`);
    if (s.technique === k) { $('#demo-next').textContent = idx === list.length - 1 ? 'Enter the shrine' : 'Next'; $('#demo-stage').classList.add('hit'); setTimeout(() => $('#demo-stage').classList.remove('hit'), 500); }
    return true;
  }
  function stageHint(s) { try { const st = getStage?.(); st?.setHint?.(s.staging?.hand || ''); if (s.kind === 'extra') st?.demoCast?.(s.id, getGame?.()); } catch { /* no live stage */ } }
  function say(m, bad) { const el = $('#demo-status'); el.textContent = m; el.classList.toggle('bad', !!bad); }
  function pulse(k, cls) { const c = trySet.querySelector(`[data-k="${k}"]`); if (!c) return; c.classList.remove('yes', 'no'); void c.offsetWidth; c.classList.add(cls); }

  function loop(now) {
    if (!open) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    energy = Math.min(MAX_E, energy + dt * 7);
    for (const k of Object.keys(cd)) if (cd[k] > 0) cd[k] = Math.max(0, cd[k] - dt);
    if (list[idx].ringDemo && autoRing > 0 && (autoRing -= dt) <= 0) { cast(['red', 'slash', 'guard'][Math.floor(Math.random() * 3)]); autoRing = 4.5; }
    const t = TECHNIQUES[ringKey]; const left = cd[ringKey] || 0; const f = t.cooldown ? left / t.cooldown : 0;
    arc.style.strokeDashoffset = String(CIRC * (1 - f));
    $('#demo-stage').classList.toggle('ready', left <= 0);
    $('#demo-cd').textContent = left > 0 ? `${left.toFixed(1)}s` : 'READY';
    $('#demo-energy').style.width = `${(energy / MAX_E) * 100}%`;
    $('#demo-energy-n').textContent = String(Math.floor(energy));
    for (const c of trySet.children) { const k = c.dataset.k; const l = cd[k] || 0; c.classList.toggle('cool', l > 0); c.style.setProperty('--f', TECHNIQUES[k].cooldown ? (l / TECHNIQUES[k].cooldown).toFixed(3) : 0); c.classList.toggle('done', tried.has(k)); }
  }

  function go(n) { idx = Math.max(0, Math.min(list.length - 1, n)); render(); }
  function next() { if (idx >= list.length - 1) { close(true); return; } go(idx + 1); }
  function show() {
    list = steps(); idx = 0; energy = MAX_E; tried.clear(); for (const k of Object.keys(cd)) cd[k] = 0; done = false;
    document.body.classList.add('demo-open'); root.hidden = false; open = true; last = performance.now(); render(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    $('#demo-next').focus({ preventScroll: true });
  }
  function close(finished) {
    if (!open) return; open = false; document.body.classList.remove('demo-open'); root.hidden = true; cancelAnimationFrame(raf);
    try { getStage?.()?.setHint?.(''); } catch { /* ignore */ }
    try { localStorage.setItem('domain2-demo-seen', '1'); } catch { /* ignore */ }
    onClose?.(!!finished);
  }

  trySet.addEventListener('click', (e) => { const c = e.target.closest('.demo-chip'); if (c) cast(c.dataset.k); });
  $('#demo-orb').addEventListener('click', () => cast(list[idx].technique || ringKey));
  $('#demo-next').addEventListener('click', next);
  $('#demo-prev').addEventListener('click', () => go(idx - 1));
  $('#demo-skip').addEventListener('click', () => close(true));
  // captured first so a key pressed in the demo never reaches the game behind it
  addEventListener('keydown', (e) => {
    if (!open) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const map = { '1': 'red', '2': 'blue', '3': 'guard', '4': 'slash', ' ': 'domain' };
    if (k === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(false); return; }
    if (map[k] && !(k === ' ' && e.target.matches?.('button') && false)) { e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) cast(map[k]); return; }
    if (k === 'Enter' && !e.target.matches?.('button')) { e.stopImmediatePropagation(); e.preventDefault(); next(); }
    if (k === 'ArrowRight') { e.stopImmediatePropagation(); next(); }
    if (k === 'ArrowLeft') { e.stopImmediatePropagation(); go(idx - 1); }
  }, true);

  return { open: show, close, isOpen: () => open, onSign: (k) => { if (open) cast(k); return open; }, seen: () => { try { return localStorage.getItem('domain2-demo-seen') === '1'; } catch { return true; } }, usingExternal: () => !!external };
}
