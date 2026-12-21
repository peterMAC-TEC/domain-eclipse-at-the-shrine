// Cinematic subtitle presentation. The HUD writes "WHO · line" into #dialogue; this adds the film treatment on top:
// speaker name plate, typewriter reveal, a tap/click/Enter skip, and thin letterbox bars outside of fights.
// It only decorates the existing element, so story timing and the HUD queue are unchanged.
import { speakerOf, emblem } from '../data/story.js';
import { portrait } from './portraits.js';
import { emphasise } from './story.js';
const CPS = 62; // characters per second
export function initSubtitles({ getStatus = () => '', reduced = () => false } = {}) {
  const el = document.getElementById('dialogue');
  if (!el) return;
  el.classList.add('sub');
  el.setAttribute('role', 'status');
  const seen = new Set(); let timer = 0; let full = ''; let node = null; let busy = false;

  // finished line: the story words get their emphasis colour (guarded so our own edit does not retrigger the observer)
  const finish = () => {
    if (!node || !node.parentNode) return;
    busy = true;
    const span = document.createElement('span'); span.className = 'tx'; span.innerHTML = emphasise(full);
    node.replaceWith(span); node = null;
    setTimeout(() => { busy = false; }, 0);
  };
  const reveal = () => { clearInterval(timer); timer = 0; if (node) node.textContent = full; el.classList.remove('typing'); finish(); };
  const apply = () => {
    if (busy) return;
    if (el.hidden) { clearInterval(timer); el.classList.remove('typing'); document.body.classList.remove('has-sub'); return; }
    const textNode = [...el.childNodes].reverse().find((n) => n.nodeType === 3);
    document.body.classList.toggle('has-sub', getStatus() !== 'fight');
    document.body.classList.toggle('sub-bars', ['down', 'execution', 'story'].includes(getStatus())); // letterbox bars are up: sit above them
    const who = el.querySelector('.who');
    el.classList.toggle('plated', !!who);
    const sp = who && speakerOf(who.textContent);
    if (sp && !who.querySelector('.kj')) { el.style.setProperty('--c', sp.color); if (sp.role && !seen.has(sp.name)) { seen.add(sp.name); who.dataset.role = sp.role; } const k = document.createElement('i'); const face = portrait(who.textContent); k.className = 'kj' + (face ? ' face' : ''); k.innerHTML = face || emblem(sp.emb); who.prepend(k); }
    else if (!sp) el.style.removeProperty('--c');
    clearInterval(timer);
    if (!textNode) return;
    full = textNode.textContent; node = textNode;
    if (reduced() || full.length < 3) { finish(); return; }
    // the unrevealed rest stays in the layout (hidden), so the plate keeps its final size instead of growing letter by letter
    let n = 0; const t0 = performance.now();
    const wrap = document.createElement('span'); wrap.className = 'tw';
    const on = document.createElement('span'); const off = document.createElement('span'); off.style.visibility = 'hidden'; off.textContent = full;
    wrap.append(on, off);
    busy = true; textNode.replaceWith(wrap); node = wrap; setTimeout(() => { busy = false; }, 0);
    el.classList.add('typing');
    timer = setInterval(() => {
      n = Math.min(full.length, Math.max(n + 1, Math.floor((performance.now() - t0) / 1000 * CPS))); // wall-clock paced: a slow frame never leaves a line half-typed
      on.textContent = full.slice(0, n); off.textContent = full.slice(n);
      if (n >= full.length) reveal();
    }, 33);
  };
  new MutationObserver(apply).observe(el, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  // skip: the first press completes the line; the HUD still removes it on its own schedule
  el.addEventListener('pointerdown', (e) => { if (el.classList.contains('typing')) { e.stopPropagation(); reveal(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && el.classList.contains('typing')) reveal(); }, true);
}
