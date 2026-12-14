// Client side of the boss tactician. Asks /api/boss-plan for a plan at a few key moments and hands it to the
// boss brain. Never blocks the game: if the call is slow, fails, or no key is set, the local brain plays alone.
// It sends only gameplay numbers (technique counts, how attacks ended). No camera data, nothing personal.

import { trackedPlayer } from '../progress.js';

const ENDPOINT = '/api/boss-plan';

export class Tactician {
  constructor(onUpdate = () => {}) {
    this.onUpdate = onUpdate;
    this.status = 'checking'; // checking | online | offline | thinking
    this.lastKey = '';
    this.calls = 0;
    this.lastMs = 0;
    this.model = '';
    this.uses = { red: 0, blue: 0, slash: 0, guard: 0 };
    this.perfects = 0; this.dodges = 0; this.chargedShots = 0;
    fetch(ENDPOINT, { method: 'GET' }).then((r) => r.json()).then((j) => this.set(j.online ? 'online' : 'offline')).catch(() => this.set('offline'));
  }

  set(status) { this.status = status; this.onUpdate(this); }

  /** Feed it gameplay events (from the engine's event stream). */
  note(type, payload, charging = 0) {
    if (type === 'cast' && payload in this.uses) { this.uses[payload]++; if (payload === 'red' && charging > 0.6) this.chargedShots++; }
    else if (type === 'block' && payload?.perfect) this.perfects++;
    else if (type === 'evade') this.dodges++;
  }

  async request(game, event) {
    if (this.status === 'offline' || game.chapter.kind !== 'boss' || !game.foe) return;
    const key = `${game.chapter.id}|${game.phase}|${event}|${game.lives}`;
    if (key === this.lastKey) return; // one plan per moment
    this.lastKey = key;
    const boss = game.foe.key;
    const b = game.brain;
    const outcomes = {};
    for (const [attack, list] of Object.entries(b.log || {})) outcomes[attack] = list;
    const body = {
      boss, event, phase: game.phase, difficulty: game.difficulty,
      playerHealth: Math.round(game.health), bossHealth: Math.round((game.foe.hp / game.foe.max) * 100), livesLeft: game.lives,
      uses: this.uses, recent: game.recent.slice(-8), perfects: this.perfects, dodges: this.dodges, chargedShots: this.chargedShots, outcomes,
      player: trackedPlayer(), // lets the server recall this player's earlier fights (empty when sharing is off)
    };
    const prev = this.status;
    this.set('thinking');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
      const j = await r.json().catch(() => ({}));
      if (r.status === 503) { this.set('offline'); return; }
      if (!j.ok) { this.set(prev === 'thinking' ? 'online' : prev); return; }
      this.calls++; this.lastMs = j.ms; this.model = j.model;
      // the fight may have moved on while we waited: only apply to the same boss
      if (game.foe?.key === boss && game.chapter.kind === 'boss') game.adoptPlan(j.plan);
      this.set('online');
    } catch { this.set(prev === 'thinking' ? 'online' : prev); } finally { clearTimeout(timer); }
  }
}
