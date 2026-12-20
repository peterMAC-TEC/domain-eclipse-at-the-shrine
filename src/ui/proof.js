// AI proof panel: shows, live, what the boss AI sees (numeric habits), what it is allowed to do (bounded move
// weights) and how the boss responded. It reads from the same Tactician the game already uses; nothing here is
// sent anywhere. Server limits live in server/tactician.js: weights are clamped to [-1, +1] and only to the boss's
// own moves, the request is validated and capped, calls time out after 4 s and the local brain plays on alone.
import { ATTACKS } from '../data/content.js';

const NAMES = { red: 'Fireball', blue: 'Singularity', slash: 'Sever', guard: 'Shield' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initProof({ getGame, getTactician }) {
  const root = document.getElementById('ai') || Object.assign(document.createElement('aside'), { id: 'ai' });
  if (!root.parentNode) document.getElementById('game').append(root);
  root.className = 'panel ai ai-proof'; root.hidden = true;
  root.setAttribute('aria-label', 'Boss intelligence proof');
  root.innerHTML = `
    <div class="panel-title">BOSS INTELLIGENCE <span id="ai-mode" data-m="local">LOCAL BRAIN</span><button type="button" id="ai-close" aria-label="Close panel">×</button></div>
    <section><h4>1 · What it sees <em>numbers only</em></h4><div id="ai-sees" class="ai-grid"></div></section>
    <section><h4>2 · What it may do <em>weights clamped −1 … +1</em></h4><div id="ai-weights" class="ai-weights"></div><p id="ai-focus" class="ai-focus"></p></section>
    <section><h4>3 · How the boss responds</h4><p id="ai-resp" class="ai-resp">Waiting for the next plan…</p></section>
    <section><h4>Proof log</h4><ol id="ai-log" aria-live="polite"></ol></section>
    <p class="ai-foot">Plans are rare (intro, phase change, after a loss), validated, and time out after 4 s. If the service is slow or offline the local brain keeps fighting. No camera data is ever sent.</p>`;
  const $ = (s) => root.querySelector(s);
  const log = [];
  const stamp = () => { const g = getGame(); return `${Math.floor((g?.t || 0) / 60)}:${String(Math.floor((g?.t || 0) % 60)).padStart(2, '0')}`; };
  const push = (kind, text) => { log.unshift({ kind, text, at: stamp() }); if (log.length > 14) log.pop(); drawLog(); };
  const drawLog = () => { $('#ai-log').innerHTML = log.map((l) => `<li class="${l.kind}"><time>${l.at}</time>${esc(l.text)}</li>`).join(''); };

  function sees() {
    const t = getTactician(); const g = getGame(); if (!t) return;
    const u = t.uses || {};
    const b = g?.brain?.log || {};
    let hit = 0, blocked = 0, perfect = 0, evaded = 0;
    for (const o of Object.values(b)) { hit += o.hit || 0; blocked += o.blocked || 0; perfect += o.perfect || 0; evaded += o.evaded || 0; }
    const tot = Object.values(u).reduce((a, n) => a + n, 0);
    const fav = Object.entries(u).sort((a, c) => c[1] - a[1])[0];
    const cell = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    $('#ai-sees').innerHTML = Object.keys(NAMES).map((k) => cell(NAMES[k], u[k] || 0)).join('')
      + cell('Perfect blocks', t.perfects || 0) + cell('Dodges', t.dodges || 0) + cell('Charged shots', t.chargedShots || 0)
      + cell('Guard habit', blocked + perfect + evaded ? `${Math.round(((blocked + perfect) / (blocked + perfect + evaded + hit)) * 100)}% blocked` : '—')
      + cell('Favourite', fav && tot ? `${NAMES[fav[0]]} ${Math.round((fav[1] / tot) * 100)}%` : '—')
      + cell('Last 8', (g?.recent || []).slice(-8).map((k) => NAMES[k]?.[0] || '?').join(' ') || '—');
  }

  function weights(plan) {
    const w = plan?.weights || {};
    $('#ai-weights').innerHTML = Object.keys(w).length ? Object.entries(w).map(([m, v]) => {
      const p = Math.round(((v + 1) / 2) * 100);
      return `<div class="aw"><span>${esc(ATTACKS[m]?.name || m)}</span><i><b style="left:${Math.min(p, 50)}%;width:${Math.abs(p - 50)}%" class="${v >= 0 ? 'pos' : 'neg'}"></b></i><em>${v >= 0 ? '+' : ''}${v.toFixed(2)}</em></div>`;
    }).join('') : '<p class="muted">No plan yet. The local brain is weighting moves from your last attacks.</p>';
    $('#ai-focus').textContent = plan ? `Focus: ${plan.focus}${plan.insight ? ` · "${plan.insight}"` : ''}` : '';
  }

  function mode() {
    const t = getTactician(); const el = $('#ai-mode'); if (!t) return;
    const m = t.status === 'online' ? 'LIVE · MODEL' : t.status === 'thinking' ? 'PLANNING…' : t.status === 'offline' ? 'FALLBACK · LOCAL' : 'CHECKING';
    el.textContent = t.status === 'online' && t.lastMs ? `${m} · ${(t.lastMs / 1000).toFixed(1)}s` : m;
    el.dataset.m = t.status;
  }

  let lastStatus = '';
  const api = {
    onTactician() { mode(); const t = getTactician(); if (t && t.status !== lastStatus) { push(t.status === 'offline' ? 'warn' : 'info', t.status === 'offline' ? 'Service offline: deterministic local brain is in charge.' : t.status === 'thinking' ? 'Request sent: habit numbers only, 4 s timeout.' : `Status: ${t.status}${t.model ? ` (${t.model})` : ''}`); lastStatus = t.status; } sees(); },
    onPlan(plan) { weights(plan); $('#ai-resp').textContent = plan?.taunt ? `"${plan.taunt}"` : 'Plan adopted.'; push('plan', `Plan adopted: ${plan?.focus || 'pressure'}${plan?.insight ? ` · ${plan.insight}` : ''}`); sees(); },
    onTelegraph(attack) { push('act', `Boss plays ${ATTACKS[attack]?.name || attack}`); $('#ai-resp').textContent = `Boss answers with ${ATTACKS[attack]?.name || attack}.`; },
    onRequest() { push('info', 'Habit snapshot sent to the tactician (no personal data).'); sees(); },
    toggle(on) { root.hidden = on === undefined ? !root.hidden : !on; if (!root.hidden) { sees(); mode(); drawLog(); } return !root.hidden; },
  };
  $('#ai-close').addEventListener('click', () => api.toggle(false));
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'i' && !e.ctrlKey && !e.metaKey && !e.target.matches?.('input, select, textarea') && document.getElementById('intro')?.hidden) api.toggle(); });
  weights(null); mode(); sees();
  return api;
}
