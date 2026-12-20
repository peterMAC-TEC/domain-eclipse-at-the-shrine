import { ATTACKS } from '../data/content.js';

/**
 * The boss brain: an online-learning opponent that lives for one run.
 *
 * 1. Opponent model: it watches how each of its attacks ends (hit you, blocked, perfect-blocked, dodged)
 *    and keeps a running value per attack (a multi-armed bandit, exponential moving average), so attacks
 *    you handle badly get chosen more. What it learns carries from boss to boss within the run.
 * 2. Utility scoring: each candidate attack is scored by that learned value plus the situation right now:
 *    your Shield is recharging, you are charging a Fireball, you lean on blocking, your health is low,
 *    your Seal streak is close to full.
 * 3. Difficulty sets how much of this it uses: Peace mostly follows the script, Lapse plays to win.
 *
 * Fairness rules it never breaks: every attack is still telegraphed with its counter shown, warnings
 * never drop below the engine's floor, and recovery gaps always remain.
 */
const MOVES = {
  beast: [['rapture', 'descent', 'ward'], ['rapture', 'descent', 'roar', 'ward'], ['rapture', 'descent', 'roar', 'cleave', 'ward']],
  rival: [['dash', 'splitter', 'stormfall'], ['dash', 'splitter', 'stormfall', 'mirage'], ['dash', 'splitter', 'stormfall', 'mirage']],
  warden: [['cleave', 'sweep', 'rapture', 'ward'], ['cleave', 'sweep', 'rapture', 'descent', 'ward'], ['cleave', 'sweep', 'rapture', 'descent', 'toll', 'ward']],
  abbot: [['cleave', 'descent', 'rapture', 'ward'], ['cleave', 'descent', 'rapture', 'sweep', 'toll', 'ward'], ['cleave', 'descent', 'rapture', 'sweep', 'toll', 'ward']],
};
const REWARD = { hit: 1, evaded: 0.05, blocked: 0.15, perfect: -0.35 };

export class BossBrain {
  constructor() { this.reset(); }

  reset() {
    this.value = {};      // learned worth of each attack against this player
    this.tries = {};
    this.outcomes = [];   // last few results, for the HUD read-out
    this.history = [];    // its own last moves
    this.log = {};        // attack -> { hit, blocked, perfect, evaded } counts, sent to the tactician
    this.plan = null;     // the latest plan from the cloud tactician, if any
    this.lastReason = '';
  }

  observe(attack, outcome) {
    if (!ATTACKS[attack] || !(outcome in REWARD)) return;
    const lr = this.lr || 0.3;
    const v = this.value[attack] ?? 0.4;
    this.value[attack] = v + lr * (REWARD[outcome] - v);
    this.tries[attack] = (this.tries[attack] || 0) + 1;
    const l = this.log[attack] || (this.log[attack] = { hit: 0, blocked: 0, perfect: 0, evaded: 0 });
    l[outcome]++;
    this.outcomes.push(outcome);
    if (this.outcomes.length > 12) this.outcomes.shift();
  }

  /** A plan from the cloud tactician (see server/tactician.js): move weights, a focus, the habit it read. */
  setPlan(plan) { this.plan = plan ? { ...plan, weights: plan.weights || {} } : null; }

  /** How the player tends to answer: share of blocks and dodges among recent outcomes. */
  habits() {
    const o = this.outcomes;
    const n = Math.max(1, o.length);
    return { block: o.filter((x) => x === 'blocked' || x === 'perfect').length / n, perfect: o.filter((x) => x === 'perfect').length / n, dodge: o.filter((x) => x === 'evaded').length / n };
  }

  /**
   * script: the designer's choice for this turn. g: the game engine (read-only here).
   * Returns { attack, resist, source, reason }.
   */
  decide(script, g, rand = Math.random) {
    const d = g.diff;
    this.lr = d.learn;
    this.lastReason = '';
    if (!d.iq || rand() > d.iq) return script;
    const id = g.foe.key;
    const pool = new Set([...(MOVES[id]?.[Math.max(0, g.phase - 1)] || []), script.attack]);
    const h = this.habits();
    const guardCd = Math.max(0, (g.cd.guard || 0) - g.t);
    const charging = g.charging || 0;
    const fav = favourite(g);
    // adapt: how much of its reading of you it may use. Bounded by difficulty, lower on the first boss, and lower again
    // each time you fall in the same chapter, so the adaptive AI stays visible but never makes an early fight unfair.
    const ad = (d.adapt ?? 1) * (g.chapter?.id === 'rival' ? 0.7 : 1);
    let best = null;
    for (const key of pool) {
      const a = ATTACKS[key];
      let s = key === script.attack ? 0.35 : 0;
      const why = [];
      s += (this.value[key] ?? 0.4) * 1.2;
      // the tactician's plan: strategy from the language model, executed here in real time
      const pw = this.plan?.weights?.[key];
      if (pw != null) { s += pw * 0.9 * d.iq; if (pw > 0.5 && this.plan.insight) why.push(this.plan.insight); }
      const focus = this.plan?.focus;
      if (focus === 'break-guard' && (a.unblockable || a.perfectOnly)) s += 0.35;
      if (focus === 'patience') s += (a.lead - 1.6) * 0.3;
      if (focus === 'pressure') s += (1.6 - a.lead) * 0.3;
      if ((this.value[key] ?? 0) > 0.6 && (this.tries[key] || 0) >= 2) why.push('it keeps landing this one');
      // can't block right now: blockable attacks are free hits
      const lands = Math.max(0.7, a.lead * d.lead - 0.12 * (g.phase - 1)); // same warning time the engine gives
      if (guardCd > lands + 0.05 && !a.unblockable && !a.perfectOnly) { s += (this.bait ? 1.4 : 0.7) * d.iq * ad; why.push('your Shield is recharging'); }
      // variety: a move it just used twice is worth less (and easier to read)
      if (this.history.slice(-2).every((k) => k === key)) s -= 0.45;
      // you block a lot: answer with what a block does not solve
      if (h.block > 0.45) {
        if (a.unblockable) { s += 0.6 * ad; why.push('you block too much'); }
        if (a.perfectOnly) { s += 0.4 * ad; why.push('you block too much'); }
        if (a.followUp) s += 0.3 * ad;
      }
      // you dodge a lot: double strikes catch the second step
      if (h.dodge > 0.4 && a.followUp) { s += 0.45 * ad; why.push('you dodge too much'); }
      // a Fireball is charging: interrupt with the fastest thing it has
      if (charging > 0.2) { s += (1.6 - a.lead) * 0.8 * ad * (this.plan?.focus === 'punish-charge' ? 1.6 : 1); if (a.lead < 1.5) why.push('you are charging'); }
      // finish a weak player, break a long Seal streak
      if (g.health < 35) s += (ad >= 0.9 ? 1 : -1) * a.damage / 70; // finish a weak player only on the hard setting; otherwise ease off
      if (g.streak >= 4) { s += (2.4 - a.lead) * 0.5 * ad; if (a.lead < 1.6) why.push('your Seal is nearly full'); }
      // Ward only makes sense against a favourite
      if (key === 'ward') s += fav.share > 0.5 ? 0.5 : -0.8;
      // a little unpredictability; more on easier settings
      s += (rand() - 0.5) * d.explore;
      if (!best || s > best.s) best = { key, s, why };
    }
    const attack = best.key;
    this.history.push(attack); if (this.history.length > 6) this.history.shift();
    if (attack === script.attack && !best.why.length) return script;
    const reason = best.why[0] || '';
    this.lastReason = reason;
    return { attack, resist: attack === 'ward' ? fav.key : script.attack === attack ? script.resist : 'none', source: reason ? 'adaptive' : script.source, reason };
  }

  /** Extra pressure between attacks: chains on Mid and Lapse, punishes a whiffed technique. */
  gap(base, g, rand = Math.random) {
    const d = g.diff;
    let k = d.pace;
    const chain = d.chain + (this.plan?.focus === 'pressure' ? 0.1 * d.iq : 0);
    if (chain && rand() < chain) k *= 0.62;
    let gap = base * k;
    // Shield bait: you just blocked, so your Shield is recharging. Time the next (still fully telegraphed)
    // attack to land before it is back: dodge it, or eat it. Never closer than the normal minimum warning.
    const guardCd = Math.max(0, (g.cd.guard || 0) - g.t);
    const punish = Math.min(1, (d.punish + (this.plan?.focus === 'bait-shield' ? 0.2 * d.iq : 0)) * (d.adapt ?? 1));
    if (punish && guardCd > 1.2 && rand() < punish) {
      gap = Math.min(gap, g.diff.adapt >= 0.9 ? 0.35 : 0.9); // pick the next move while the Shield is still recharging
      this.bait = true;
    } else this.bait = false;
    return gap;
  }

  /** Lapse varies its timing a little, so you cannot guard on rhythm alone. Never shortens a warning. */
  delay(g, rand = Math.random) { return this.bait ? 0 : (g.diff.jitter || 0) * rand(); }
}

function favourite(g) {
  const keys = ['red', 'blue', 'slash'];
  const recent = g.recent.slice(-6).filter((k) => keys.includes(k));
  const counts = {};
  recent.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
  const [key, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || ['red', 0];
  return { key, share: recent.length ? n / recent.length : 0 };
}
