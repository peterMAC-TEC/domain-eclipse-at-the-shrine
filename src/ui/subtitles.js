// Cinematic subtitle presentation. The HUD writes "WHO · line" into #dialogue; this adds the film treatment on top:
// speaker name plate, typewriter reveal, a tap/click/Enter skip, and thin letterbox bars outside of fights.
// It only decorates the existing element, so story timing and the HUD queue are unchanged.
const CPS = 62; // characters per second
export function initSubtitles({ getStatus = () => '', reduced = () => false } = {}) {
  const el = document.getElementById('dialogue');
  if (!el) return;
  el.classList.add('sub');
  el.setAttribute('role', 'status');
  let timer = 0; let full = ''; let node = null;

  const reveal = () => { clearInterval(timer); timer = 0; if (node) node.textContent = full; el.classList.remove('typing'); };
  const apply = () => {
    if (el.hidden) { clearInterval(timer); el.classList.remove('typing'); document.body.classList.remove('has-sub'); return; }
    const textNode = [...el.childNodes].reverse().find((n) => n.nodeType === 3);
    document.body.classList.toggle('has-sub', getStatus() !== 'fight');
    el.classList.toggle('plated', !!el.querySelector('.who'));
    clearInterval(timer);
    if (!textNode) return;
    full = textNode.textContent; node = textNode;
    if (reduced() || full.length < 3) return;
    let n = 0; textNode.textContent = ''; // text edits do not retrigger the observer (childList + hidden only)
    el.classList.add('typing');
    timer = setInterval(() => {
      n = Math.min(full.length, n + Math.max(1, Math.round(CPS / 30)));
      textNode.textContent = full.slice(0, n);
      if (n >= full.length) reveal();
    }, 33);
  };
  new MutationObserver(apply).observe(el, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  // skip: the first press completes the line; the HUD still removes it on its own schedule
  el.addEventListener('pointerdown', (e) => { if (el.classList.contains('typing')) { e.stopPropagation(); reveal(); } });
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && el.classList.contains('typing')) reveal(); }, true);
}
