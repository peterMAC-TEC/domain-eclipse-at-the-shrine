// Story presentation: speaker plate (name, kanji emblem, character colour), emphasis words, the ascent bar
// (how far up the mountain Ren is) and the one-line chapter objective. Pure DOM; it never touches game state.
import { SPEAKERS, speakerOf, PLACES, MARKS } from '../data/story.js';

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
  const plate = who?.name ? `<span class="il-plate"><b class="kj">${who.kanji}</b><span class="nm">${who.name}</span></span>` : '';
  t.innerHTML = plate + '<span class="tx">' + (sp ? '\u201c' + emphasise(sp.text) + '\u201d' : emphasise(line)) + '</span>';
  t.classList.add('show');
}
export const plain = (line) => (typeof line === 'string' ? line : line.text);

let built = false;
export function initStory() {
  if (built) return; built = true;
  const il = $('interlude');
  if (!$('ascent')) {
    const a = document.createElement('div');
    a.id = 'ascent'; a.className = 'ascent'; a.hidden = true; a.setAttribute('aria-hidden', 'true');
    a.innerHTML = '<i class="as-glow"></i><i class="as-fill"></i>' +
      MARKS.map(([alt, k, hue, id]) => `<b class="as-mark" data-id="${id}" style="--a:${alt * 100}%;--h:${hue}">${k}</b>`).join('') +
      '<b class="as-ren"></b><span class="as-bell">鐘</span><span class="as-place"></span>';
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
  objT = setTimeout(() => { o.hidden = true; }, 6200);
}
export function hideStoryHud() { clearTimeout(objT); const o = $('story-obj'); if (o) o.hidden = true; const a = $('ascent'); if (a) a.hidden = true; }
export { SPEAKERS };
