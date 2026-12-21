// Story interlude player: plays the silent motion-comic cutscenes defined in data/interludes.js.
// Painted scenes come from ui/panel-art.js. Each beat is a full-bleed shot (or a two-panel manga spread) with a slow
// Ken Burns pan, parallax between its layers, an ink caption, and a transition (fade / wipe / slide / iris / cut).
// The timeline is driven by one requestAnimationFrame loop with its own clock, so pausing (Esc) freezes it cleanly and
// "Reduce motion" simply turns the camera, wipes and ink sweeps into plain cross-fades. No game state is touched here.
import { INTERLUDES } from '../data/interludes.js';
import { DEFS, buildScene } from './panel-art.js';
import { speakerOf, emblem } from '../data/story.js';
import { emphasise } from './story.js';
import { portrait } from './portraits.js';

const $ = (id) => document.getElementById(id);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeIO = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const TRANS = { fade: 0.7, wipe: 0.6, slide: 0.65, iris: 0.8, cut: 0.12 };
const PORT_ALT = { eyesRen: 'closeRen', eyesKagero: 'closeKagero' };
const PANE_FRAC = 0.56; // each half of a two-panel spread covers 56% of the screen, so the slanted gutters overlap

export function createPanels({ audio, isPaused = () => false, reduced = () => false, onStart, onEnd } = {}) {
  let root = null, stage, capEl, tagEl, progEl, flashEl, speedEl;
  let run = null, raf = 0, holdEl = null, sealEl = null, skipEl = null;
  // an interactive beat: the clock freezes at hold.at, the player holds a palm to the seal, and only when it acts does the line land
  const holdOpen = () => !!(run && run.hold && !run.hold.done && !run.closing);
  function setHold(on) { if (run?.hold && !run.hold.done) run.hold.down = on; }

  function build() {
    if (root) return;
    document.body.insertAdjacentHTML('beforeend', DEFS);
    root = document.createElement('div');
    root.id = 'panels'; root.className = 'panels'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-live', 'polite'); root.setAttribute('aria-label', 'Story');
    root.innerHTML = '<div class="pn-stage"></div><div class="pn-seal"></div><div class="pn-grain"></div><div class="pn-vig"></div><div class="pn-speed"></div><div class="pn-flash"></div>'
      + '<i class="pn-bar top"></i><i class="pn-bar bot"></i><div class="pn-tag"><small></small><b></b></div><div class="pn-cap" aria-hidden="false"></div>'
      + '<div class="pn-hold" hidden><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44" pathLength="100"/><path class="palm" d="M50 70 V44 M40 70 V40 M60 70 V40 M32 62 V48 M68 62 V48 M30 70 H70" /></svg><span></span></div>'
      + '<i class="pn-prog"><b></b></i><span class="il-skip">Tap or press any key to skip</span>';
    document.body.appendChild(root);
    stage = root.querySelector('.pn-stage'); capEl = root.querySelector('.pn-cap'); tagEl = root.querySelector('.pn-tag');
    progEl = root.querySelector('.pn-prog b'); flashEl = root.querySelector('.pn-flash'); holdEl = root.querySelector('.pn-hold'); sealEl = root.querySelector('.pn-seal'); skipEl = root.querySelector('.il-skip'); speedEl = root.querySelector('.pn-speed');
    root.addEventListener('pointerdown', (e) => { if (holdOpen()) { setHold(true); e.preventDefault(); return; } skip(); });
    addEventListener('pointerup', () => setHold(false), true); addEventListener('pointercancel', () => setHold(false), true);
    addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') setHold(false); }, true);
    addEventListener('keydown', (e) => { if (run && (e.key === ' ' || e.key === 'Enter') && holdOpen()) { e.preventDefault(); e.stopPropagation(); setHold(true); return; } if (!run || e.key === 'Escape' || e.ctrlKey || e.metaKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return; skip(); }, true);
    addEventListener('resize', () => { if (run) layoutAll(); });
  }

  // ---------------------------------------------------------------- scene DOM
  function makePane(spec, split, idx) {
    // on a tall phone screen a wide eyes-only band would crop the eyes off, so show the whole painted face instead
    const sc = buildScene(innerWidth / innerHeight < 1.15 && PORT_ALT[spec.scene] || spec.scene);
    const pane = document.createElement('div');
    pane.className = 'pn-pane' + (split ? ` split p${idx}` : '');
    const layers = sc.layers.map((l) => {
      const el = document.createElement('div');
      el.className = 'pn-layer' + (sc.tall ? ' tall' : '');
      el.innerHTML = `<svg viewBox="0 0 1600 ${sc.tall ? 1350 : 900}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${l.svg}</svg>`;
      pane.appendChild(el);
      return { el, d: l.d };
    });
    return { el: pane, layers, tall: sc.tall, focus: sc.focus, cam: spec.cam || { from: [0, 0, 1], to: [0, 0, 1] }, split, idx };
  }
  function dims(p) {
    const W = innerWidth, H = innerHeight, port = W / H < 1.15;
    if (!p.split) return { W, H, port };
    return port ? { W, H: H * PANE_FRAC, port } : { W: W * PANE_FRAC, H, port };
  }
  /** position a pane's layers for camera progress e (0..1) */
  function frame(p, e, still) {
    const { W, H } = dims(p); const cam = p.cam;
    const x = still ? cam.to[0] : lerp(cam.from[0], cam.to[0], e), y = still ? cam.to[1] : lerp(cam.from[1], cam.to[1], e), z = still ? lerp(cam.from[2], cam.to[2], .55) : lerp(cam.from[2], cam.to[2], e);
    const artH = p.tall ? 1350 : 900; const bw = W * 1.12, bh = H * (p.tall ? 1.68 : 1.12);
    const sc = Math.max(bw / 1600, bh / artH); const over = Math.max(0, 1600 * sc - bw);
    const dx = clamp((.5 - p.focus) * over, -over / 2, over / 2);
    for (const l of p.layers) {
      const d = Math.min(1, l.d);
      const ky = p.tall ? lerp(.8, 1, d) : d;
      const s = 1 + (z - 1) * (.35 + .65 * d);
      l.el.style.transform = `translate3d(${(dx + x * W * d).toFixed(1)}px, ${(y * H * ky).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
    }
  }
  function layoutAll() { if (!run) return; for (const s of [run.cur, run.prev]) if (s) s.panes.forEach((p) => frame(p, s.e || 0, reduced())); }

  function buildShot(beat) {
    const el = document.createElement('div'); el.className = 'pn-shot';
    const specs = beat.split || [beat];
    const panes = specs.map((sp, i) => makePane(sp, !!beat.split, i));
    panes.forEach((p) => el.appendChild(p.el));
    return { el, panes, beat, e: 0 };
  }

  // ---------------------------------------------------------------- captions
  function showCaption(beat) {
    capEl.classList.remove('show', 'out'); void capEl.offsetWidth;
    const t = beat.text; if (!t) { capEl.innerHTML = ''; return; }
    const sp = typeof t === 'string' ? null : t, who = sp && speakerOf(sp.who);
    capEl.style.setProperty('--c', who?.color || '#cfc3b8');
    capEl.classList.toggle('speech', !!sp);
    const face = who?.name && portrait(sp.who);
    const plate = who?.name ? `<span class="il-plate${face ? ' face' : ''}"><b class="kj">${face || emblem(who.emb)}</b><span class="nm">${who.name}</span></span>` : '';
    capEl.innerHTML = plate + `<span class="tx">${sp ? '\u201c' + emphasise(sp.text) + '\u201d' : emphasise(t)}</span>`;
    capEl.classList.add('show');
  }

  // ---------------------------------------------------------------- audio
  function sting(kind) {
    if (!kind || !audio) return;
    try { if (audio.stinger && ['hush', 'toll', 'ink', 'rumble', 'swell', 'reveal', 'betrayal', 'dawn'].includes(kind)) audio.stinger(kind); else audio.play?.(kind); } catch { /* audio is optional */ }
  }

  // ---------------------------------------------------------------- timeline
  function play(id, then) {
    const it = INTERLUDES[id]; if (!it) { then?.(); return false; }
    build();
    if (run) end(true);
    const rm = reduced();
    let at = 0; const beats = it.beats.map((b) => { const s = { b, start: at, dur: b.dur }; at += b.dur; return s; });
    run = { id, it, beats, total: at, t: 0, i: -1, then, cur: null, prev: null, last: 0, since: performance.now(), done: false, flashT: 0, shakeT: 0, speedT: 0, closing: false };
    root.classList.toggle('reduced', rm); root.hidden = false; root.classList.remove('out'); root.className = root.className.replace(/ tone-\w+/g, '') + ' tone-' + (it.tone || 'night');
    void root.offsetWidth; root.classList.add('in');
    document.body.classList.add('storytime', 'panel-il');
    tagEl.querySelector('small').textContent = it.kicker; tagEl.querySelector('b').textContent = it.title;
    tagEl.classList.remove('show'); void tagEl.offsetWidth; tagEl.classList.add('show');
    stage.textContent = ''; capEl.innerHTML = '';
    try { audio?.duck?.(0.3, at + 1, 2.4); } catch { /* ignore */ }
    onStart?.(id);
    run.last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    return true;
  }

  function enter(i) {
    const r = run, sb = r.beats[i], b = sb.b;
    const shot = buildShot(b); stage.appendChild(shot.el);
    if (r.prev) { r.prev.el.remove(); r.prev = null; }
    r.prev = r.cur; r.cur = shot; r.i = i; r.enterAt = r.t;
    const kind = i === 0 ? 'fade' : (b.enter || 'fade'); r.trans = reduced() ? 'fade' : kind; r.tdur = reduced() ? 0.4 : (i === 0 ? 0.9 : TRANS[kind] ?? .7);
    shot.panes.forEach((p) => frame(p, 0, reduced()));
    r.hold = null; holdEl.hidden = true; holdEl.classList.remove('on', 'done'); sealEl.style.opacity = 0; stage.style.filter = ''; skipEl.textContent = 'Tap or press any key to skip';
    if (b.hold) { r.hold = { at: b.hold.at ?? 1.2, need: b.hold.need ?? 1.5, p: 0, idle: 0, down: false, done: false, text: b.text }; capEl.classList.remove('show', 'out'); capEl.innerHTML = ''; holdEl.querySelector('span').textContent = b.hold.prompt || 'Hold'; }
    else showCaption(b);
    sting(b.sting);
    if (!reduced()) { if (b.fx === 'flash') r.flashT = 0.001; if (b.fx === 'shake') r.shakeT = 0.001; if (b.fx === 'speed') r.speedT = 0.001; }
  }

  function applyTransition(r) {
    const shot = r.cur, k = clamp((r.t - r.enterAt) / r.tdur), e = easeOut(k), el = shot.el;
    el.style.opacity = ''; el.style.clipPath = ''; el.style.transform = '';
    if (k >= 1) { if (r.prev) { r.prev.el.remove(); r.prev = null; } shot.panes.forEach((p) => { p.el.style.transform = ''; p.el.style.opacity = ''; }); return; }
    switch (r.trans) {
      case 'wipe': { const x = lerp(-18, 118, e); el.style.clipPath = `polygon(0 0, ${x}% 0, ${x - 16}% 100%, 0 100%)`; break; }
      case 'slide': el.style.transform = `translate3d(${(1 - e) * 100}%,0,0)`; if (r.prev) r.prev.el.style.transform = `translate3d(${-e * 22}%,0,0)`; break;
      case 'iris': el.style.clipPath = `circle(${lerp(0, 78, e)}% at 50% 50%)`; break;
      case 'cut': el.style.opacity = k < .5 ? 0 : 1; break;
      default: el.style.opacity = e; break;
    }
    // split panes slide in from their own sides
    if (shot.beat.split && !reduced()) shot.panes.forEach((p, i) => {
      const { port } = dims(p); const off = (1 - e) * 14 * (i ? 1 : -1);
      p.el.style.transform = port ? `translate3d(0,${off * 1.4}%,0)` : `translate3d(${off}%,0,0)`; p.el.style.opacity = clamp(e * 1.6);
    });
    if (k >= 1) shot.panes.forEach((p) => { p.el.style.transform = ''; p.el.style.opacity = ''; });
  }

  function stepHold(r, dt) {
    const h = r.hold, sb = r.beats[Math.max(0, r.i)]; if (!h || h.done || !sb) return;
    const stopAt = sb.start + h.at; if (r.t < stopAt) return;
    r.t = stopAt;                                   // freeze the story until the player acts
    if (!holdEl.classList.contains('on')) { skipEl.textContent = 'Hold to continue \u00b7 any other key skips'; holdEl.hidden = false; void holdEl.offsetWidth; holdEl.classList.add('on'); }
    if (h.down) { h.p = Math.min(1, h.p + dt / h.need); h.idle = 0; } else { h.p = Math.max(0, h.p - dt * 0.7); h.idle += dt; }
    if (r.assist) h.p = 1; else if (h.idle > 7) h.p = Math.min(1, h.p + dt / h.need * 1.4); // never trap anyone: no input for 7 s and the seal acts on its own
    const e = easeIO(h.p);
    holdEl.style.setProperty('--p', (h.p * 100).toFixed(1));
    sealEl.style.opacity = (e * 0.85).toFixed(3);
    if (!reduced()) { const a = e * 3.2; stage.style.transform = h.p > 0.02 ? `translate(${(Math.sin(r.t * 70) * a).toFixed(1)}px, ${(Math.cos(r.t * 53) * a * .7).toFixed(1)}px)` : ''; stage.style.filter = `brightness(${(1 + e * 0.45).toFixed(3)})`; }
    if (h.p >= 1) {
      h.done = true; holdEl.classList.add('done'); setTimeout(() => { if (holdEl) holdEl.hidden = true; }, 500);
      stage.style.transform = ''; stage.style.filter = ''; skipEl.textContent = 'Tap or press any key to skip';
      if (!reduced()) { r.flashT = 0.001; r.shakeT = 0.001; }
      sealEl.style.opacity = 0; sting('reveal');
      showCaption({ text: h.text });
    }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const r = run; if (!r) return;
    const dt = Math.min(0.05, (now - r.last) / 1000); r.last = now;
    if (!isPaused() && !r.closing) r.t += dt;
    stepHold(r, dt);
    const still = reduced();
    // which beat
    let i = r.beats.findIndex((s, k) => r.t >= s.start && (k === r.beats.length - 1 || r.t < r.beats[k + 1].start));
    if (i < 0) i = r.beats.length - 1;
    if (i !== r.i) enter(i);
    const sb = r.beats[r.i], local = clamp((r.t - sb.start) / sb.dur);
    r.cur.e = local; r.cur.panes.forEach((p) => frame(p, easeIO(local), still));
    if (r.prev) { r.prev.e = 1; }
    applyTransition(r);
    // caption fade-out at the end of a beat
    const left = sb.start + sb.dur - r.t;
    capEl.classList.toggle('out', left < 0.4 && r.i < r.beats.length - 1);
    progEl.style.transform = `scaleX(${clamp(r.t / r.total).toFixed(4)})`;
    // one-shot effects
    if (r.flashT) { r.flashT += dt; const f = r.flashT; flashEl.style.opacity = f < .06 ? f / .06 : f < .7 ? Math.max(0, 1 - (f - .06) / .64) * (.55 + .45 * Math.sin(f * 38) * .5) : 0; if (f > .75) { r.flashT = 0; flashEl.style.opacity = 0; } }
    if (r.shakeT) { r.shakeT += dt; const f = r.shakeT, a = Math.max(0, 1 - f / .7) * 9; stage.style.transform = f < .7 ? `translate(${(Math.sin(f * 90) * a).toFixed(1)}px, ${(Math.cos(f * 77) * a * .7).toFixed(1)}px)` : ''; if (f > .75) { r.shakeT = 0; stage.style.transform = ''; } }
    if (r.speedT) { r.speedT += dt; speedEl.style.opacity = r.speedT < .5 ? 1 - r.speedT / .5 : 0; if (r.speedT > .55) r.speedT = 0; }
    if (r.t >= r.total + 0.35 && !r.closing) end();
  }

  function skip() { if (!run || run.closing || performance.now() - run.since < 600) return; end(); }

  /** finish: fade out, then hand control back (then). silent = cancel without calling `then`. */
  function end(silent = false) {
    const r = run; if (!r) return;
    run = null; cancelAnimationFrame(raf);
    flashEl.style.opacity = 0; stage.style.transform = ''; stage.style.filter = ''; speedEl.style.opacity = 0; if (holdEl) holdEl.hidden = true; if (sealEl) sealEl.style.opacity = 0;
    try { audio?.duck?.(1, 0.05, 0.4); } catch { /* ignore */ }
    document.body.classList.remove('storytime', 'panel-il');
    if (silent) { root.hidden = true; stage.textContent = ''; capEl.innerHTML = ''; return; }
    root.classList.remove('in'); root.classList.add('out');
    const el = root; setTimeout(() => { if (!run) { el.hidden = true; stage.textContent = ''; capEl.innerHTML = ''; } }, 650);
    onEnd?.(r.id);
    r.then?.();
  }

  return {
    play,
    cancel: () => { if (run) end(true); },
    skip: () => { if (run) { run.since = 0; skip(); } },
    active: () => !!run,
    id: () => run?.id || null,
    /** QA: jump the timeline to t seconds and render that frame without waiting */
    seek(t) { if (!run) return; run.assist = true; run.t = clamp(t, 0, run.total); run.since = 0; },
    info: () => run && { id: run.id, t: run.t, total: run.total, beat: run.i },
  };
}
