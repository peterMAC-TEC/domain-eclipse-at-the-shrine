// "Top Pilgrims": the high-score list. Shows the server's top scores (/api/scores) when the leaderboard is online,
// and this device's own top 5 otherwise, so the list always shows something. Demo runs never count.
import { trackedPlayer } from '../progress.js';

const NAME_KEY = 'domain2-name';
const LOCAL_KEY = 'domain2-scores';
const ENDPOINT = '/api/scores';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export const savedName = () => { try { return (localStorage.getItem(NAME_KEY) || '').slice(0, 16); } catch { return ''; } };
export const saveName = (n) => { try { localStorage.setItem(NAME_KEY, String(n).slice(0, 16)); } catch { /* ignore */ } };
export const displayName = (n) => (String(n || '').trim() || 'Pilgrim');

/** This device's top 5. */
export const localScores = () => (Array.isArray(read(LOCAL_KEY, [])) ? read(LOCAL_KEY, []) : []).filter((x) => x && Number.isFinite(x.score)).slice(0, 5);
export function addLocal(score, name, difficulty) {
  if (!(score > 0)) return;
  const list = [...localScores(), { name: displayName(name), score: Math.round(score), difficulty, at: Date.now() }]
    .sort((a, b) => b.score - a.score).slice(0, 5);
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

let cache = null; // { online, scores, at }
export async function loadTop(force = false) {
  if (cache && !force && Date.now() - cache.at < 20000) return cache;
  try {
    const r = await fetch(ENDPOINT, { cache: 'no-store' });
    const j = r.ok ? await r.json() : null;
    cache = { online: !!(j && j.online), scores: j && Array.isArray(j.scores) ? j.scores : [], at: Date.now() };
  } catch { cache = { online: false, scores: [], at: Date.now() }; }
  return cache;
}

/** Fill `el` with the list. mine = { score, rank } highlights the player's own row. */
export async function renderBoard(el, { limit = 10, mine = null, force = false } = {}) {
  if (!el) return;
  const top = await loadTop(force);
  const online = top.online && top.scores.length > 0;
  const rows = online ? top.scores.slice(0, limit) : localScores().slice(0, 5).map((x) => ({ ...x, local: true }));
  if (!rows.length) { el.innerHTML = '<p class="board-empty">No scores yet. Finish a run to be the first.</p>'; return; }
  const me = savedName();
  el.innerHTML = `<ol class="board-list">${rows.map((x, i) => `<li${mine && x.score === mine.score && displayName(x.name) === displayName(me) ? ' class="me"' : ''}><i>${i + 1}</i><span>${esc(x.name)}</span><b>${Number(x.score).toLocaleString()}</b></li>`).join('')}</ol>`
    + `<p class="board-note">${online ? (mine?.rank ? `Your best ranks #${mine.rank}` : 'Worldwide') : 'Best on this device'}</p>`;
}

/** Send a finished run's score. Resolves with { ok, rank } or { ok:false }. Retries once if rate limited. */
export async function submit({ score, seconds, difficulty, ending, name }, retry = true) {
  if (!(score > 0)) return { ok: false };
  const player = trackedPlayerId();
  try {
    const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ player, name: displayName(name) === 'Pilgrim' && !name ? '' : name, score, seconds: Math.round(seconds || 0), difficulty, ending: ending || '' }) });
    if (r.status === 429 && retry) { await new Promise((ok) => setTimeout(ok, 5500)); return submit({ score, seconds, difficulty, ending, name }, false); }
    const j = r.ok ? await r.json() : null;
    if (j?.ok) { cache = null; return { ok: true, rank: j.rank }; }
  } catch { /* offline */ }
  return { ok: false };
}

function trackedPlayerId() {
  let id = trackedPlayer();
  if (!id) { try { id = localStorage.getItem('domain2-player') || ''; } catch { /* ignore */ } }
  return id;
}

let timer = 0;
/** The end card: name field + auto-submit + list. Call from showEnd for non-demo runs. */
export function setupEnd({ score, seconds, difficulty, ending }) {
  const box = document.getElementById('end-board');
  if (!box) return;
  const input = document.getElementById('end-name');
  const status = document.getElementById('end-board-status');
  const list = document.getElementById('end-board-list');
  box.hidden = false;
  input.value = savedName();
  let local = false;
  const go = async () => {
    const name = input.value.trim();
    saveName(name);
    if (!local) { addLocal(score, name, difficulty); local = true; }
    status.textContent = 'Sending…';
    const r = await submit({ score, seconds, difficulty, ending, name });
    status.textContent = r.ok ? `Saved · rank #${r.rank}` : 'Saved on this device';
    renderBoard(list, { limit: 10, mine: r.ok ? { score, rank: r.rank } : { score }, force: true });
  };
  input.onchange = () => { clearTimeout(timer); timer = setTimeout(go, 200); };
  input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
  input.onkeyup = (e) => e.stopPropagation();
  clearTimeout(timer);
  go();
}
export function hideEnd() { const b = document.getElementById('end-board'); if (b) b.hidden = true; }
