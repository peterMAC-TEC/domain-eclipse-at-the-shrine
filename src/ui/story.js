// Story presentation: speaker plate (name, kanji emblem, character colour), emphasis words, the ascent bar
// (how far up the mountain Ren is) and the one-line chapter objective. Pure DOM; it never touches game state.
import { SPEAKERS, speakerOf, PLACES, MARKS, emblem } from '../data/story.js';
import { portrait } from './portraits.js';

const $ = (id) => document.getElementById(id);
// words that carry the story: the player's eye should land on them
const KEY = /\b(bell|dawn|Sorai|grief|lied|lie|promise|brother|hands|eclipse|seal|door|key|souls|keepers|Ren|Kagero|Tomo|Mrs\. Aoi)\b/g;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const emphasise = (s) => esc(String(s)).replace(KEY, '<em>$1</em>');

/** Interlude line: narration (string) or speech ({ who, text }). The plate sits above the line inside #il-text. */
export function showLine(line) {
  const t = $('il-text'); if (!t) return;
  const sp = typeof line === 'string' ? null : line;
  const who = sp && speakerOf(sp.who);
  t.classList.toggle('speech', !!sp);
  t.style.setProperty('--c', who?.color || '#cfc3b8');
  t.classList.remove('show'); void t.offsetWidth;
  const face = who?.name && portrait(sp.who);
  const plate = who?.name ? `<span class="il-plate${face ? ' face' : ''}"><b class="kj">${face || emblem(who.emb)}</b><span class="nm">${who.name}</span></span>` : '';
  t.innerHTML = plate + '<span class="tx">' + (sp ? '\u201c' + emphasise(sp.text) + '\u201d' : emphasise(line)) + '</span>';
  t.classList.add('show');
}
export const plain = (line) => (typeof line === 'string' ? line : line.text);

const MARK_EMB = { rival: 'bolt', beast: 'flame', warden: 'lantern', final: 'void' };
let built = false;
export function initStory() {
  if (built) return; built = true;
  const il = $('interlude');
  if (!$('ascent')) {
    const a = document.createElement('div');
    a.id = 'ascent'; a.className = 'ascent'; a.hidden = true; a.setAttribute('aria-hidden', 'true');
    a.innerHTML = '<i class="as-glow"></i><i class="as-fill"></i>' +
      MARKS.map(([alt, k, hue, id]) => `<b class="as-mark" data-id="${id}" style="--a:${alt * 100}%;--h:${hue}">${emblem(MARK_EMB[id])}</b>`).join('') +
      '<b class="as-ren"></b><span class="as-bell">'+emblem('bell')+'</span><span class="as-place"></span>';
    document.body.appendChild(a);
  }
  if (!$('story-obj')) {
    const o = document.createElement('div');
    o.id = 'story-obj'; o.className = 'story-obj'; o.hidden = true; o.setAttribute('role', 'status');
    o.innerHTML = '<small>OBJECTIVE</small><span></span>';
    document.body.appendChild(o);
  }
}

let objT = 0;
/** Update the ascent bar for chapter `id` and flash its one-line objective. */
export function chapterProgress(id, { objective = true, bar = true } = {}) {
  initStory();
  const p = PLACES[id]; const a = $('ascent'); if (!p || !a) return;
  a.hidden = id === 'train' || !bar;
  a.style.setProperty('--alt', p.alt);
  a.querySelector('.as-place').textContent = p.place;
  a.querySelectorAll('.as-mark').forEach((m) => m.classList.toggle('done', p.alt > parseFloat(m.style.getPropertyValue('--a')) / 100 + 0.005));
  const o = $('story-obj');
  clearTimeout(objT);
  if (!objective || !p.objective) { o.hidden = true; return; }
  o.querySelector('span').textContent = p.objective;
  o.hidden = false; o.classList.remove('show'); void o.offsetWidth; o.classList.add('show');
  const late = matchMedia('(max-width: 560px), (max-height: 520px) and (pointer: coarse)').matches; // phones: wait for the place card to clear
  o.style.setProperty('--so-delay', late ? '2.7s' : '0s');
  objT = setTimeout(() => { o.hidden = true; }, 6300 + (late ? 2700 : 0));
}
export function hideStoryHud() { clearTimeout(objT); const o = $('story-obj'); if (o) o.hidden = true; const a = $('ascent'); if (a) a.hidden = true; }
export { SPEAKERS };

const ACT_EMB = { prologue: 'seal', rival: 'bolt', beast: 'flame', warden: 'lantern', abbot: 'void', dawn: 'bell' };
let pcT = 0;
/** A 2.6 s cinematic place card: emblem, chapter label, place name, a thin line. */
export function placeCard(id, kicker, act) {
  const p = PLACES[id]; if (!p) return;
  let el = $('place-card');
  if (!el) { el = document.createElement('div'); el.id = 'place-card'; el.className = 'place-card'; el.hidden = true; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
  el.innerHTML = `<span class="pc-em">${emblem(ACT_EMB[act] || 'seal')}</span><span class="pc-k">${kicker || ''}</span><span class="pc-t">${p.place}</span><i class="pc-l"></i>`;
  el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(pcT); pcT = setTimeout(() => { el.hidden = true; }, 2700);
}
export function hidePlaceCard() { clearTimeout(pcT); const el = $('place-card'); if (el) el.hidden = true; }
