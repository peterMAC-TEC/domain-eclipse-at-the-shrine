// Motion layer: click shockwaves and embers, magnetic buttons, tilting cards, letters that ink in, labels that
// decode, counting numbers and screen entrances. It only listens: it reacts to screens being shown (the [hidden]
// attribute) and to clicks, so no game code has to call it. Respects "Reduce motion" and prefers-reduced-motion.
import './motion.css';
import './menu.css';
import './hud-layout.css';

const BTN = 'button, .boon-card, [role="button"]';
const GLYPHS = '域炎雷翠虚封鐘影刃気◇✹⟋⟐#%*+=/<>';
const os = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => os.matches || document.body.classList.contains('reduced');
const fine = matchMedia('(pointer: fine)');

let layer;
function fx() {
  if (!layer) { layer = document.createElement('div'); layer.id = 'm-fx'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer); }
  return layer;
}
function spawn(cls, x, y, vars, life) {
  const el = document.createElement('i');
  el.className = cls;
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  fx().append(el);
  setTimeout(() => el.remove(), life);
}

/** A shockwave ring, a flash and a fan of embers at (x, y). */
export function burst(x, y, { color = '#ff7a45', sparks = 12, size = 6, power = 1 } = {}) {
  if (reduced()) return;
  spawn('m-flash', x, y, {}, 400);
  spawn('m-ring', x, y, { '--c': color, '--s': size }, 600);
  if (power > 1.2) spawn('m-ring', x, y, { '--c': '#ffd9a0', '--s': size * 1.6 }, 600);
  for (let i = 0; i < sparks; i++) {
    const r = (360 / sparks) * i + (Math.random() - 0.5) * 24;
    spawn('m-spark', x, y, { '--c': color, '--r': `${r}deg`, '--d': `${(60 + Math.random() * 80) * power}px`, '--t': `${0.4 + Math.random() * 0.3}s` }, 800);
  }
}

function colorOf(el) {
  if (el.classList.contains('primary')) return '#ff7a45';
  if (el.classList.contains('ability')) return getComputedStyle(el).getPropertyValue('--hue').trim() || '#ffd9a0';
  if (el.classList.contains('boon-card')) return '#e8c36a';
  return '#e8c36a';
}

/** Wrap each letter of a text-only element in a span so it can ink in. Keeps the words wrappable and the label readable. */
export function splitLetters(el, { delay = 0, brush = false } = {}) {
  if (!el || reduced()) return;
  if (el.querySelector('.m-ch')) el.textContent = el.dataset.mText ?? el.textContent; // re-split on every show
  if ([...el.childNodes].some((n) => n.nodeType === 1)) return; // has markup of its own: leave it alone
  const text = el.textContent;
  if (!text.trim()) return;
  el.dataset.mText = text;
  el.setAttribute('aria-label', text);
  let i = 0;
  const frag = document.createDocumentFragment();
  text.split(/(\s+)/).forEach((part) => {
    if (!part) return;
    if (/^\s+$/.test(part)) { frag.append(document.createTextNode(part)); return; }
    const w = document.createElement('span');
    w.className = 'm-w'; w.setAttribute('aria-hidden', 'true');
    for (const ch of part) { const s = document.createElement('span'); s.className = 'm-ch'; s.style.setProperty('--i', i++); s.textContent = ch; w.append(s); }
    frag.append(w);
  });
  el.textContent = '';
  el.append(frag);
  el.style.setProperty('--m-d', `${delay}ms`);
  if (brush) { el.classList.add('m-brush'); el.style.setProperty('--m-bd', `${delay + Math.min(900, i * 26) + 150}ms`); }
}

/** Labels resolve out of shrine glyphs, left to right. */
export function decode(el, { duration = 650 } = {}) {
  if (!el || reduced()) return;
  // work on the label's own text (decorative child elements, like the kicker's ember line, are left alone)
  const node = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim()).sort((a, b) => b.nodeValue.length - a.nodeValue.length)[0];
  if (!node) return;
  const target = node.nodeValue;
  const t0 = performance.now();
  el.classList.add('m-decoding');
  cancelAnimationFrame(el._mDecode);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / duration);
    const fixed = Math.floor(k * target.length);
    node.nodeValue = target.slice(0, fixed) + [...target.slice(fixed)].map((c) => (/\s/.test(c) ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    if (k < 1) el._mDecode = requestAnimationFrame(step);
    else { node.nodeValue = target; el.classList.remove('m-decoding'); }
  };
  el._mDecode = requestAnimationFrame(step);
}

/** Numbers in the element count up from zero (keeps separators like "2,330"). */
export function countUp(el, { duration = 900, delay = 0 } = {}) {
  if (!el) return; // e.g. the seals row on the end screen has no number
  const raw = el.textContent.trim();
  if (reduced() || !/^[\d,]+$/.test(raw)) return;
  const target = Number(raw.replace(/,/g, ''));
  if (!target) return;
  const t0 = performance.now() + delay;
  el.textContent = '0';
  const step = (now) => {
    const k = Math.max(0, Math.min(1, (now - t0) / duration));
    const e = 1 - Math.pow(1 - k, 4);
    el.textContent = Math.round(target * e).toLocaleString();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

// ------------------------------------------------------------------ what each screen does when it opens
const SCREENS = {
  intro(el) { el.querySelectorAll('.kicker').forEach((k) => decode(k)); },
  boon(el) { splitLetters(el.querySelector('h2'), { brush: true }); el.querySelectorAll('.kicker').forEach((k) => decode(k)); },
  choice(el) { slam({ kicker: document.getElementById('choice-kicker')?.textContent || '', title: 'Ring it, or reach out.', hue: '#e8c36a', hold: 2.6 }); splitLetters(el.querySelector('#choice-title'), { brush: true }); decode(el.querySelector('#choice-kicker'), { duration: 900 }); },
  end(el) {
    decode(el.querySelector('#end-kicker'), { duration: 900 });
    const title = el.querySelector('#end-title');
    if (!title.querySelector('.rank')) splitLetters(title, { brush: true });
    el.querySelectorAll('.end-grid > div').forEach((d, i) => { d.style.setProperty('--i', i); countUp(d.querySelector('b'), { delay: 350 + i * 70 }); });
    const rank = title.querySelector('.rank');
    if (rank && !reduced()) setTimeout(() => {
      restart(el, 'm-shake');
      const r = rank.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, { color: '#e8c36a', sparks: 20, size: 9, power: 1.6 });
    }, 560);
  },
  modal(el) { splitLetters(el.querySelector('.sheet h2'), { brush: true, delay: 120 }); },
};
function onShow(el) {
  restart(el, 'm-enter');
  if (el.id === 'intro') SCREENS.intro(el);
  else if (el.id === 'choice') SCREENS.choice(el);
  else if (el.id === 'boon') SCREENS.boon(el);
  else if (el.id === 'end') SCREENS.end(el);
  else if (el.classList.contains('modal')) SCREENS.modal(el);
}

// ------------------------------------------------------------------ title slam: one big beat-synced card for the three set pieces
let slamEl, slamT = 0, lastSlam = -1e9;
/** A full-width title that slams in on the beat (the execution's impact, a guardian's fall, the final choice). */
export function slam({ kicker = '', title = '', line = '', hue = '#ffd36a', hold = 3.2 } = {}) {
  if (!title) return;
  if (!slamEl) { slamEl = document.createElement('div'); slamEl.id = 'cine-slam'; slamEl.setAttribute('aria-hidden', 'true'); slamEl.innerHTML = '<i class="cs-band"></i><small class="cs-kick"></small><strong class="cs-title"></strong><em class="cs-line"></em><i class="cs-rule"></i>'; document.body.append(slamEl); }
  slamEl.style.setProperty('--cs-hue', hue); slamEl.style.setProperty('--cs-dur', `${hold}s`);
  slamEl.querySelector('.cs-kick').textContent = kicker;
  slamEl.querySelector('.cs-title').textContent = title;
  slamEl.querySelector('.cs-line').textContent = line;
  const b = document.body;
  b.classList.add('slamming');
  restart(slamEl, 'show');
  lastSlam = performance.now();
  if (!reduced()) {
    restart(b, 'm-shake');
    const w = innerWidth / 2, h = innerHeight * 0.4;
    setTimeout(() => burst(w, h, { color: hue, sparks: 22, size: 12, power: 1.8 }), 120);
  }
  clearTimeout(slamT);
  slamT = setTimeout(() => { slamEl.classList.remove('show'); b.classList.remove('slamming'); }, hold * 1000);
}
addEventListener('cine:slam', (e) => slam(e.detail || {}));

export function initMotion() {
  fx();
  // the result banner after a boss falls: its name is slammed once (or was already slammed by the execution), never printed twice
  const defeat = document.getElementById('defeat');
  if (defeat) new MutationObserver(() => {
    if (defeat.hidden) { defeat.classList.remove('slammed'); return; }
    if (defeat.classList.contains('slammed')) return;
    defeat.classList.add('slammed');
    if (performance.now() - lastSlam > 6000) slam({ kicker: document.getElementById('defeat-sub')?.textContent || '', title: document.getElementById('defeat-title')?.textContent || '', hue: getComputedStyle(defeat).getPropertyValue('--boss-hue').trim() || '#ffd36a', hold: 3 });
  }).observe(defeat, { attributes: true, attributeFilter: ['hidden'] });
  // clicks: shockwave and embers from the exact point pressed (keyboard presses burst from the button's centre)
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.(BTN);
    if (!el || el.disabled || !el.closest('#game, body')) return;
    const primary = el.classList.contains('primary');
    burst(e.clientX, e.clientY, { color: colorOf(el), sparks: primary ? 22 : el.classList.contains('ability') ? 12 : 12, size: primary ? 10 : 7, power: primary ? 1.5 : 1 });
  }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches?.(BTN)) return;
    const r = e.target.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { color: colorOf(e.target) });
  });

  // magnetic buttons and tilting cards (mouse / pen only)
  document.addEventListener('pointermove', (e) => {
    if (!fine.matches || reduced()) return;
    const b = e.target.closest?.('.primary, .secondary');
    if (b && !b.closest('.ability')) {
      const r = b.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / r.width, dy = (e.clientY - (r.top + r.height / 2)) / r.height;
      b.classList.add('m-mag');
      b.style.setProperty('--m-x', `${(dx * 10).toFixed(1)}px`);
      b.style.setProperty('--m-y', `${(dy * 6).toFixed(1)}px`);
    }
    const c = e.target.closest?.('.boon-card');
    if (c) {
      const r = c.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      c.classList.add('m-tilt');
      c.style.setProperty('--m-ry', `${(px * 16).toFixed(1)}deg`);
      c.style.setProperty('--m-rx', `${(-py * 12).toFixed(1)}deg`);
    }
  }, { passive: true });
  document.addEventListener('pointerout', (e) => {
    const b = e.target.closest?.('.m-mag');
    if (b && !b.contains(e.relatedTarget)) { b.style.setProperty('--m-x', '0px'); b.style.setProperty('--m-y', '0px'); }
    const c = e.target.closest?.('.m-tilt');
    if (c && !c.contains(e.relatedTarget)) c.classList.remove('m-tilt');
  });

  // screens: react whenever one is shown
  const screens = [...document.querySelectorAll('.screen')];
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target;
      if (m.attributeName === 'hidden' && !el.hidden && el.classList.contains('screen')) onShow(el);
    }
  });
  screens.forEach((s) => mo.observe(s, { attributes: true, attributeFilter: ['hidden'] }));
  const intro = document.getElementById('intro');
  if (intro && !intro.hidden) setTimeout(() => SCREENS.intro(intro), 300);

  // chapter title cards: the title inks in each time one is shown
  const card = document.getElementById('title-card');
  if (card) new MutationObserver(() => { if (!card.hidden && card.classList.contains('show')) splitLetters(document.getElementById('tc-title'), { delay: 180 }); })
    .observe(card, { attributes: true, attributeFilter: ['class', 'hidden'] });

  // attack warnings: glitch in whenever the attack name changes
  const cue = document.getElementById('cue'), cueTitle = document.getElementById('cue-title');
  let lastCue = '';
  if (cue && cueTitle) new MutationObserver(() => {
    const t = cueTitle.textContent;
    if (t && t !== lastCue && !cue.hidden && !reduced()) { restart(cue, 'm-glitch'); clearTimeout(cue._mT); cue._mT = setTimeout(() => cue.classList.remove('m-glitch'), 460); }
    lastCue = t;
  }).observe(cueTitle, { childList: true, characterData: true, subtree: true });
}
