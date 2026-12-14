// Opening flow: the loading screen (#boot, inline in index.html so it paints at once) and the interactive title hero.
//   initBoot({ tasks, onEnter })  real progress over weighted tasks, then "press any key" (that gesture unlocks audio)
//   dismissBoot(instant)          for runs started some other way (debug hook, bots)
//   initHero({ stage, audio, preview, isOpen })  parallax, letter tilt, sign previews, the eclipse bell, cursor glow
import { TECHNIQUES } from '../data/content.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('reduced');
const coarse = () => matchMedia('(pointer: coarse)').matches;

const LINES = [[0, 'Lighting the lanterns'], [0.2, 'Carving the masks'], [0.45, 'Binding the seals'], [0.7, 'Waking the Abbot'], [0.97, 'The eclipse is full']];
let bootState = 'loading'; // loading | ready | leaving | gone

/** tasks: [{ weight, run(progress => void) => Promise }] */
export function initBoot({ tasks, onEnter, minTime = 2300 }) {
  const boot = $('boot');
  if (!boot) return;
  const started = performance.now();
  const parts = tasks.map(() => 0);
  const total = tasks.reduce((a, t) => a + t.weight, 0);
  let shown = 0;
  const paint = () => {
    const p = tasks.reduce((a, t, i) => a + t.weight * parts[i], 0) / total;
    shown = Math.max(shown, p); // never runs backwards
    $('boot-bar').style.setProperty('--p', shown.toFixed(3));
    $('boot-pct').textContent = `${Math.round(shown * 100)}%`;
    $('boot-status').textContent = LINES.filter(([at]) => shown >= at).pop()[1];
  };
  const all = tasks.map((t, i) => Promise.resolve()
    .then(() => t.run((v) => { parts[i] = Math.max(parts[i], Math.min(1, v)); paint(); }))
    .catch((e) => console.warn('[boot] task failed, continuing', e))
    .then(() => { parts[i] = 1; paint(); }));
  paint();
  Promise.all(all).then(() => {
    const wait = Math.max(0, minTime - (performance.now() - started));
    setTimeout(() => { if (bootState === 'loading') ready(); }, reducedMotion() ? 0 : wait);
  });

  function ready() {
    bootState = 'ready';
    boot.classList.add('ready');
    const press = $('boot-press');
    press.textContent = coarse() ? 'Tap to enter' : 'Press any key';
    press.tabIndex = 0;
    press.focus({ preventScroll: true });
    const go = (e) => {
      if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key))) return;
      e.preventDefault?.();
      e.stopImmediatePropagation?.(); // the key that enters must not also cast or start anything
      removeEventListener('keydown', go, true);
      boot.removeEventListener('pointerdown', go);
      onEnter?.();
      leave();
    };
    addEventListener('keydown', go, true);
    boot.addEventListener('pointerdown', go);
  }
}

function leave(instant = false) {
  const boot = $('boot');
  if (!boot || bootState === 'leaving' || bootState === 'gone') return;
  bootState = 'leaving';
  document.body.classList.remove('booting'); // the hero's own entrance animations start now
  if (instant || reducedMotion()) { boot.classList.add('gone'); bootState = 'gone'; return; }
  boot.classList.add('out');
  setTimeout(() => { boot.classList.add('gone'); bootState = 'gone'; }, 1100);
}
export const dismissBoot = (instant = true) => leave(instant);
export const bootDone = () => bootState === 'gone' || bootState === 'leaving';

/** Title hero: everything here is decoration or a preview; nothing changes game state. */
export function initHero({ stage, audio, isOpen }) {
  const intro = $('intro');
  const h1 = intro.querySelector('.logo h1');
  const letters = [...h1.querySelectorAll('span')];
  const cursor = $('title-cursor');
  const live = () => isOpen() && bootDone();
  let px = 0, py = 0, cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy, hot = false;

  // pointer: parallax for the 3D camera and the CSS layers, letter tilt, cursor glow
  addEventListener('pointermove', (e) => {
    if (!live()) return;
    tx = e.clientX; ty = e.clientY;
    px = (e.clientX / innerWidth) * 2 - 1;
    py = (e.clientY / innerHeight) * 2 - 1;
    hot = !!e.target.closest?.('button, label, summary, .sign-strip > div, a');
  }, { passive: true });
  const tilt = () => {
    if (reducedMotion()) { letters.forEach((l) => { l.style.translate = ''; l.style.rotate = ''; }); return; }
    for (const l of letters) {
      const r = l.getBoundingClientRect();
      const dx = tx - (r.left + r.width / 2), dy = ty - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy), f = Math.max(0, 1 - d / 260); // only letters near the pointer react
      l.style.translate = `${(dx / (d || 1)) * f * 6}px ${(dy / (d || 1)) * f * 6 - f * 4}px`;
      l.style.rotate = `${(dx / 260) * f * 10}deg`;
    }
  };
  const loop = () => {
    requestAnimationFrame(loop);
    if (!live()) return;
    const m = reducedMotion() ? 0 : 1;
    intro.style.setProperty('--px', (px * m).toFixed(3));
    intro.style.setProperty('--py', (py * m).toFixed(3));
    stage.setTitlePointer?.(px, py);
    if (!coarse()) {
      cx += (tx - cx) * 0.22; cy += (ty - cy) * 0.22;
      cursor.style.transform = `translate(${cx}px, ${cy}px)`;
      cursor.classList.toggle('hot', hot);
    }
    tilt();
  };
  requestAnimationFrame(loop);
  intro.addEventListener('pointerleave', () => { px = py = 0; tx = -999; });

  // HUD clock: counts down toward a (fictional) dawn
  const clock = $('hud-clock');
  const t0 = performance.now();
  setInterval(() => {
    if (!live() || !clock) return;
    const left = Math.max(0, 3 * 3600 + 12 * 60 - (performance.now() - t0) / 1000);
    const hh = String(Math.floor(left / 3600)).padStart(2, '0'), mm = String(Math.floor(left / 60) % 60).padStart(2, '0'), ss = String(Math.floor(left) % 60).padStart(2, '0');
    clock.textContent = `ECLIPSE 100% · DAWN IN ${hh}:${mm}:${ss}`;
  }, 1000);

  // sign previews: hover (mouse), tap or keyboard focus a card, or press its key, to cast it at the Abbot
  const strip = $('sign-strip');
  const lastAt = {};
  let lastAny = 0;
  const preview = (k, el) => {
    const now = performance.now();
    if (!live() || !k || now - (lastAt[k] || 0) < 900 || now - lastAny < 380) return;
    lastAt[k] = lastAny = now;
    stage.titleCast?.(k);
    audio.play('cast', k);
    const card = el || strip?.querySelector(`[data-k="${k}"]`);
    if (card) { card.classList.remove('cast'); void card.offsetWidth; card.classList.add('cast'); }
  };
  if (strip) {
    strip.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const c = e.target.closest('[data-k]'); if (c) preview(c.dataset.k, c); } });
    strip.addEventListener('click', (e) => { const c = e.target.closest('[data-k]'); if (c) { lastAt[c.dataset.k] = 0; lastAny = 0; preview(c.dataset.k, c); } });
    strip.addEventListener('focusin', (e) => { const c = e.target.closest('[data-k]'); if (c) preview(c.dataset.k, c); });
    // cards are focusable and labelled so keyboard and screen-reader users get the same previews
    const label = () => strip.querySelectorAll('[data-k]').forEach((c) => {
      c.tabIndex = 0; c.setAttribute('role', 'button');
      c.setAttribute('aria-label', `Preview ${TECHNIQUES[c.dataset.k]?.name || c.dataset.k}`);
    });
    label();
    new MutationObserver(label).observe(strip, { childList: true });
    if (coarse()) $('sign-hint').textContent = 'Tap a sign to cast it';
  }
  const KEYS = Object.fromEntries(Object.entries(TECHNIQUES).filter(([, t]) => t.key).map(([k, t]) => [t.key === 'Space' ? ' ' : String(t.key), k]));
  addEventListener('keydown', (e) => {
    if (!live() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.screen.modal:not([hidden])')) return;
    if (e.target.closest?.('input[type=text], textarea, select')) return;
    const k = KEYS[e.key];
    if (!k) return;
    if (e.key === ' ' && e.target.closest?.('button, summary, [role=button]')) return; // Space still presses the focused button
    e.preventDefault();
    preview(k);
  });

  // tap the sky (anywhere that is not a control): ring the bell, with a shockwave where you tapped
  const ripples = $('title-ripples');
  let lastBell = 0;
  intro.addEventListener('pointerdown', (e) => {
    if (!live() || e.target.closest('.intro-inner > *, button, label, summary, details')) return;
    const now = performance.now();
    if (now - lastBell < 700) return;
    lastBell = now;
    stage.titleBell?.();
    audio.bell?.(132, 0.7, 1);
    if (reducedMotion()) return;
    const r = document.createElement('i');
    r.style.left = `${e.clientX}px`; r.style.top = `${e.clientY}px`;
    ripples.appendChild(r);
    setTimeout(() => r.remove(), 1300);
  });
}
