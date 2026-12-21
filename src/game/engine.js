// Pure game rules. No DOM, no rendering: it consumes input actions + time, and emits events.
import {
  TECHNIQUES, ATTACKS, WRAITHS, ENEMIES, CHAPTERS, BOONS, DIFFICULTY, RANKS, COMBOS, CHOICE, ENDINGS, defaultStats,
} from '../data/content.js';
import { executionFor } from '../data/executions.js';
import { BossBrain } from './brain.js';

export const ATTACK_KEYS = ['red', 'blue', 'slash'];
/** Training camp: every move once, in this order (Shield answers a real strike, the circle sign ends it). */
export const DRILL = ['red', 'blue', 'slash', 'guard', 'domain'];
const GUARD_TIME = 1.8; // generous: a late or half-recognised fist still covers the strike
const DOMAIN_TIME = 7.4;
const FINISHER_OPEN = 0.9;
const SEAL_NEEDED = 7;
export const COMBO_RECHARGE = 9;
/** Global cooldown between offensive casts. Without it, mashing 1-2-3 fired three spells and a combo inside 50 ms:
 *  four stacked hits, four overlapping effects, no rhythm. Shield and dodges stay instant. */
export const GCD = 0.6;
/** The Forbidden Seal cannot open in a boss's opening seconds: it used to fill and end a fight 4.6 s after the first blow. */
export const SEAL_WARMUP = 10;
const OFFENSE = ['red', 'blue', 'slash'];
const BUFFER_MS = 0.3;
/** Feel tuning. A hand-tracked sign arrives 100-200 ms after the intent, so the Shield forgives a hit that landed just before it
 *  (most of the damage comes back), a strike is announced with a cue half a second before it lands, and clean play pays a little health back. */
export const LATE_GUARD = 0.18;
const LATE_GUARD_BACK = 0.65;
export const STRIKE_CUE = 0.4; // distinct wind-up cue (flash + sound) this long before a boss strike lands
const PERFECT_HEAL = 3;
const PERFECT_DODGE_HEAL = 2;
const LOW_HP = 0.3;
const HEART_PERIOD = 1.05;
const HOLLOW_FLOOR = 0.08; // the Abbot cannot be killed by technique damage below this fraction
export const FINISHER_SHATTER = 1.65;
export const FINISHER_END = 3.15;
// movement / poise / Domain tuning
export const DODGE_IFRAMES = 0.45;
const DODGE_CD = 0.55;
const PERFECT_DODGE = 0.26;
const BREAK_TIME = 4.2;       // poise-break stagger
const EXEC_BREAK_TIME = 6.5;  // ... longer when an execution is on offer
const POISE_REGEN_DELAY = 3;
const DOMAIN_STARTUP = 0.8;   // vulnerable wind-up: a hit here breaks the Domain
const DOMAIN_BIND = 3.4;
const DOMAIN_BIND_FINAL = 5.5; // the Abbot bound by an early Seal (before Hollow)

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export class Game {
  constructor(emit = () => {}) {
    this.emit = emit;
    this.difficulty = 'mid';
    this.brain = new BossBrain(); // learns this player over one run
    this.charging = 0; // Fireball charge the player is holding (0..1), set by the input layer
    this.assist = false; // wider Shield window (accessibility)
    this.bossIntro = 2.3; // seconds of boss name-card before the duel starts (tests set 0)
    this.reset();
  }

  /**
   * The active difficulty. After a lost life in the same chapter it becomes a view of the same settings with extra mercy
   * (longer warnings, softer hits, less boss health), so a stuck player is never walled. Reads fall through to the live
   * DIFFICULTY object, so tuning it at runtime still works.
   */
  get diff() {
    const base = DIFFICULTY[this.difficulty] || DIFFICULTY.mid;
    const m = Math.min(3, this.mercy || 0) * (base.mercy ?? 1);
    if (!m) return base;
    const c = this._mercyView;
    if (c && c.base === base && c.m === m) return c.view;
    const view = Object.create(base, {
      lead: { get: () => base.lead * (1 + 0.07 * m) }, taken: { get: () => base.taken * (1 - 0.08 * m) },
      boss: { get: () => base.boss * (1 - 0.07 * m) }, adapt: { get: () => (base.adapt ?? 1) * Math.max(0.3, 1 - 0.25 * m) },
    });
    this._mercyView = { base, m, view };
    return view;
  }
  rand() { return this.rng ? this.rng() : Math.random(); }
  get stageTime() { return this.t - this.stageAt; }
  get seal() { return (this.streak / SEAL_NEEDED) * 100; }
  get sealFull() { return this.streak >= SEAL_NEEDED; }
  get domainActive() { return this.domainUntil > this.t; }
  get dodging() { return this.dodgeUntil > this.t; }
  /** health part of execution eligibility */
  get execHpOk() {
    const en = this.foe && ENEMIES[this.foe.key];
    return !!(en?.execution && this.foe.hp / this.foe.max <= en.execThreshold);
  }
  /** Execution eligibility: low health, poise broken, staggered, nothing already running. */
  get executionReady() {
    return this.status === 'fight' && this.chapter?.kind === 'boss' && !this.exec && this.execHpOk && this.foe.breakUntil > this.t;
  }
  get guarding() { return this.guardUntil > this.t; }
  /** Called each frame while the player is still showing the fist: the Shield stays up as long as it is held (up to 3.5 s). */
  holdGuard() { if (this.guarding && this.t - this.guardAt < 3.5) this.guardUntil = Math.max(this.guardUntil, this.t + 0.35); }
  get finisherReady() {
    // the Abbot must be worn down to Hollowed first; sealing him earlier only restrains him (a damage window), it does not end him
    return this.status === 'fight' && this.chapter?.id === 'final' && this.hollowed && this.domainActive && this.t >= this.finisherOpens;
  }
  /** can the player look around with the mouse / drag */
  get canLook() { return this.status === 'fight' || this.status === 'gate'; }

  reset() {
    Object.assign(this, {
      status: 'idle', t: 0, ci: -1, chapter: null, stage: null, stageAt: 0,
      stats: defaultStats(), boons: [],
      health: 100, energy: 100, lives: 3, score: 0, checkpointScore: 0, lastHitBy: null, ending: null,
      streak: 0, streakUntil: 0, guardUntil: 0, guardAt: -9, domainUntil: 0, finisherOpens: 0, finisherAt: 0, shattered: false,
      cd: {}, counts: { red: 0, blue: 0, slash: 0, guard: 0, domain: 0 }, recent: [],
      run: { blocks: 0, perfects: 0, kills: 0, hits: 0, retries: 0, startedAt: 0, domainFinish: false },
      foe: null, telegraph: null, followUp: null, timeHit: Infinity, turns: 0, phase: 1, mercy: 0, mercyCi: -1,
      resist: 'none', wardUntil: 0, wave: null, lesson: DRILL[0], drillEndAt: 0, offer: [], sprinting: false,
      hasLanded: false, lastFail: '', hollowed: false, chain: [], demo: false,
      lane: 0, dodgeAt: -9, dodgeUntil: 0, dodgeCd: 0, lastBlockAt: -9,
      exec: null, lastExecution: null, executedBoss: false, fragments: [], enc: null, lastGrade: null,
      habit: [], domainStartUntil: 0, domainBound: false, lastHit: null, heartAt: 0,
    });
  }

  /** Begin a run. `from` jumps to a chapter id (used by chapter select); `sealed` pre-fills the Seal. */
  start({ from = 'train', sealed = false, demo = false } = {}) {
    this.reset();
    this.brain.reset();
    this.demo = demo;
    this.stats.maxHealth = this.diff.health;
    this.health = this.stats.maxHealth;
    this.run.startedAt = 0;
    const idx = Math.max(0, CHAPTERS.findIndex((c) => c.id === from));
    // when jumping past boon chapters, grant a couple of boons so the build is not empty
    const at = (id) => CHAPTERS.findIndex((c) => c.id === id);
    if (idx > at('rival')) this.grantBoon('edge');
    if (idx > at('beast')) this.grantBoon('seal');
    if (idx > at('warden')) this.grantBoon('veil');
    if (demo) { this.grantBoon('edge'); this.grantBoon('seal'); this.grantBoon('well'); }
    this.emit('start');
    this.startSealed = sealed; this.startIdx = idx;
    this.enter(idx, { sealed });
  }

  grantBoon(id) {
    const b = BOONS.find((x) => x.id === id);
    if (!b || this.boons.includes(id)) return;
    this.boons.push(id);
    b.apply(this.stats, this);
  }

  enter(i, { sealed = false } = {}) {
    let ch = CHAPTERS[i];
    // the epilogue is told the way the player chose at the bell
    if (ch?.id === 'epilogue' && ENDINGS[this.ending]) { const e = ENDINGS[this.ending]; ch = { ...ch, title: e.title, dur: e.dur, line: e.line, lines: e.lines }; }
    if (!ch) return this.win();
    Object.assign(this, {
      ci: i, chapter: ch, stage: ch.id, stageAt: this.t,
      phase: 1, turns: 0, telegraph: null, followUp: null, guardUntil: 0, domainUntil: 0,
      streak: 0, streakUntil: 0, cd: {}, wardUntil: 0, resist: 'none', timeHit: Infinity,
      buffered: null, wave: null, foe: null, lastHit: null, heartAt: 0, shattered: false, hollowed: false, lesson: DRILL[0], drillEndAt: 0, lineIdx: 0,
      energy: 100, health: this.stats.maxHealth, checkpointScore: this.score,
      lane: 0, dodgeUntil: 0, dodgeCd: 0, exec: null, executedBoss: false, domainStartUntil: 0, domainBound: false,
      enc: this.newEncounter(), habit: [], comboCd: {}, introUntil: 0, gcdUntil: 0, chain: [], lastBlockAt: -9,
      countsAtEnter: { ...this.counts }, blocksAtEnter: this.run.blocks,
    });
    if (i !== this.mercyCi) this.mercy = 0;
    const diff = this.diff;
    switch (ch.kind) {
      case 'story': this.status = 'story'; this.hasLanded = false; break;
      case 'gate': this.status = 'gate'; break;
      case 'boon': this.status = 'boon'; this.offer = this.rollOffer(); break;
      case 'tutorial':
        this.status = 'fight';
        this.foe = { key: 'wisp', name: 'THE SHRINE WISP', hp: 1, max: 1, shield: 0, shieldMax: 0, staggerUntil: 0 };
        break;
      case 'waves':
        this.status = 'fight';
        this.wave = { i: 0, active: false, spawnAt: this.t + ch.lead * diff.lead, wr: null, biteAt: 0, warnAt: 0, warned: false };
        break;
      case 'boss': {
        const en = ENEMIES[ch.enemy];
        const hp = Math.round(en.hp * diff.boss * (this.demo ? 0.5 : 1));
        this.status = 'fight';
        this.foe = {
          key: ch.enemy, name: en.name, hp, max: hp, shield: en.shield, shieldMax: en.shield, staggerUntil: 0,
          subAt: this.t + 4.5, // rival: next Substitution ready
          poise: en.poise || 0, poiseMax: en.poise || 0, breakUntil: 0, lastPoiseHit: this.t, read: null, adaptNext: false, execAnnounced: false,
        };
        // boss intro: the name card plays and the boss poses; nobody can strike until it clears
        this.introUntil = this.t + this.bossIntro;
        this.foe.subAt += this.bossIntro;
        this.timeHit = this.introUntil + en.first * diff.lead;
        if (ch.id !== 'final') this.cd.domain = Math.max(this.cd.domain || 0, this.introUntil + SEAL_WARMUP);
        if (ch.id === 'final' && sealed) { this.streak = SEAL_NEEDED; this.streakUntil = this.t + 9999; }
        break;
      }
      default: break;
    }
    this.emit('chapter', ch.id);
    if (ch.kind === 'boon') this.emit('boonOffer', this.offer);
  }

  rollOffer() {
    const pool = BOONS.filter((b) => !this.boons.includes(b.id)).map((b) => b.id);
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }

  chooseBoon(index) {
    if (this.status !== 'boon') return false;
    const id = this.offer[index];
    if (!id) return false;
    this.grantBoon(id);
    this.emit('boonPick', id);
    this.next();
    return true;
  }

  /** The final choice: 0 = ring the bell alone, 1 = offer your hand. Leads into that ending's epilogue. */
  chooseEnding(index) {
    if (this.status !== 'choice' || this.t - this.choiceAt < 0.6) return false; // a held sign from the fight is not a choice
    const opt = CHOICE.options[index];
    if (!opt) return false;
    this.ending = opt.id;
    this.emit('ending', opt.id);
    this.status = 'story';
    this.next(); // epilogue
    this.emit('bell');
    return true;
  }

  next() {
    let i = this.ci + 1;
    // judge demo: jump straight between the bosses
    if (this.demo) {
      const skip = (c) => c && (['waves', 'gate', 'boon'].includes(c.kind) || ['reveal', 'summitWalk', 'train', 'wake'].includes(c.id));
      while (skip(CHAPTERS[i])) i++;
    }
    this.enter(i);
  }

  // ---------------------------------------------------------------- input actions
  /** Returns true when the action did something. `lastFail` explains a refusal. */
  /** opts.charge (0..1): Fireball charge from holding the palm / key — up to +60% damage and +50% poise. */
  cast(key, opts = {}) {
    this.lastFail = '';
    this.castCharge = key === 'red' ? Math.max(0, Math.min(1, opts.charge || 0)) : 0;
    if (key === 'dodgeL' || key === 'dodgeR') return this.dodge(key === 'dodgeL' ? -1 : 1);
    if (key === 'skip') return this.skipExecution();
    if (this.status === 'choice') { const i = CHOICE.options.findIndex((o) => o.pick === key); if (i < 0) { this.lastFail = 'choice'; return false; } return this.chooseEnding(i); }
    if (this.status === 'execution') return this.execInput(key);
    if (key === 'move') {
      if (this.status !== 'gate') return false;
      this.next();
      return true;
    }
    if (key === 'finisher') {
      if (!this.finisherReady) { this.lastFail = 'finisher'; return false; }
      this.foe.hp = 0;
      this.status = 'finisher';
      this.finisherAt = this.t;
      this.run.domainFinish = true;
      this.emit('finisher');
      return true;
    }
    if (this.status !== 'fight') return false;
    const tech = TECHNIQUES[key];
    if (!tech) return false;
    const ch = this.chapter;
    if (ch.kind === 'tutorial') {
      if (this.drillEndAt || key !== this.lesson) { this.lastFail = 'lesson'; return false; }
      if (key === 'domain') {
        // the drill's last step: the circle sign, shown in full but without a boss to bind
        this.counts.domain = (this.counts.domain || 0) + 1;
        this.emit('cast', 'domain');
        this.emit('drillStep', 'domain');
        this.advanceDrill();
        return true;
      }
    }
    if (ch.kind === 'waves' && (!this.wave.active || key === 'domain')) { this.lastFail = 'idle'; return false; }
    // execution: when the boss is broken and low, the trigger sign starts the finisher instead
    if (this.executionReady) {
      const ex = executionFor(this.foe.key, key);
      if (ex) return this.startExecution(ex);
    }
    if (key === 'domain' && ch.kind !== 'boss') { this.lastFail = 'locked'; return false; }
    // inside the Boundary the boss is bound: techniques keep landing (a damage window). Only a second Seal is refused.
    if (this.domainActive && key === 'domain') { this.lastFail = 'domain'; return false; }
    const why = this.blockedReason(key);
    // input buffer: a sign made a hair before its cooldown ends still counts (the cast goes through the moment it is ready)
    if ((why === 'cooldown' || why === 'gcd') && this.cooldownLeft(key) <= BUFFER_MS) this.buffered = { key, until: this.t + BUFFER_MS };
    if (why) { this.lastFail = why; if (this.enc && (why === 'energy' || why === 'cooldown')) this.enc.refused++; return false; }
    if (this.enc) { this.enc.casts++; this.enc.techs.add(key); }
    if (ch.kind === 'boss') this.anticipate(key);
    if (OFFENSE.includes(key)) this.gcdUntil = this.t + GCD;

    this.energy -= tech.cost;
    this.cd[key] = this.t + tech.cooldown * this.stats.cdMul;
    this.counts[key]++;
    this.recent.push(key);
    if (this.recent.length > 8) this.recent.shift();

    if (key === 'guard') {
      this.guardAt = this.t;
      this.guardUntil = this.t + GUARD_TIME + (this.assist ? 0.4 : 0);
      this.lateGuard();
    } else if (key === 'domain') {
      this.streak = 0;
      this.streakUntil = 0;
      if (ch.id === 'final') {
        // Hollowed: the Seal is the finishing move. Earlier it binds him for a shorter damage window, and if your
        // techniques wear him down to Hollow inside it, the shatter follows at once (see step()).
        this.domainUntil = this.t + (this.hollowed ? DOMAIN_TIME : DOMAIN_BIND_FINAL);
        this.finisherOpens = this.t + FINISHER_OPEN;
        this.telegraph = null;
        this.followUp = null;
        this.resist = 'none';
        this.timeHit = this.domainUntil + 1.7;
      } else {
        // The Forbidden Boundary: a vulnerable startup, then the boss is restrained and its poise shattered
        this.domainStartUntil = this.t + DOMAIN_STARTUP;
        this.domainUntil = this.domainStartUntil + DOMAIN_BIND;
        this.domainBound = false;
      }
    } else {
      const wasFull = this.streak >= SEAL_NEEDED;
      this.streak = Math.min(SEAL_NEEDED, this.streak + 1);
      this.streakUntil = this.t + this.stats.streakWindow;
      if (this.streak === SEAL_NEEDED && !wasFull) this.emit('sealReady'); // announce once, not on every cast while full
    }
    this.emit('cast', key);
    const chapterBefore = this.chapter;
    const cr = (tech.damage || key === 'guard') && ch.kind !== 'tutorial' ? this.trackCombo(key) : null; // no combos in the training camp
    if (cr === 'read') return true; // Kagero saw it coming and stepped aside
    if (this.chapter !== chapterBefore || this.status !== 'fight') return true; // the combo already ended the fight
    const ck = this.castCharge;
    if (tech.damage) this.applyDamage(key, tech.damage * (1 + 0.6 * ck), { poise: (tech.poise || 0) * (1 + 0.5 * ck) });
    if (key === 'slash' && this.telegraph?.key === 'mirage' && this.status === 'fight') this.dispelMirage();
    return true;
  }

  /** Input forgiveness: a Shield raised within LATE_GUARD of a blockable hit takes most of that hit back. Once per hit. */
  lateGuard() {
    const h = this.lastHit;
    this.lastHit = null;
    if (!h || this.t - h.t > LATE_GUARD || this.health <= 0 || this.chapter?.kind === 'tutorial') return;
    const back = Math.round(h.dmg * LATE_GUARD_BACK);
    this.health = Math.min(this.stats.maxHealth, this.health + back);
    this.run.lateGuards = (this.run.lateGuards || 0) + 1;
    this.emit('lateGuard', { attack: h.attack, back });
  }

  /** Low-health heartbeat: the engine keeps the beat so sound and screen pulse can follow it. */
  stepHeart(dt) {
    if (this.health > 0 && this.health <= this.stats.maxHealth * LOW_HP) {
      this.heartAt -= dt;
      if (this.heartAt <= 0) { this.heartAt = HEART_PERIOD; this.emit('heartbeat', { hp: this.health / this.stats.maxHealth }); }
    } else this.heartAt = 0.15;
  }

  /** Chain detection: the last few techniques are matched against COMBOS. Returns 'combo' | 'read' | null. */
  trackCombo(key) {
    const now = this.t;
    this.chain.push({ key, t: now });
    if (this.chain.length > 4) this.chain.shift();
    for (const c of COMBOS) {
      const n = c.seq.length;
      if (this.chain.length < n) continue;
      const tail = this.chain.slice(-n);
      if (!tail.every((e, i) => e.key === c.seq[i])) continue;
      if (now - tail[0].t > c.window) continue;
      if (c.needsBlock && this.lastBlockAt < tail[0].t) continue; // Mirror must reflect a real blow
      if ((this.comboCd?.[c.id] || 0) > now) continue; // each combo recharges, so it is a deliberate payoff, not a rotation side effect
      this.chain = [];
      this.habit.push(c.id);
      if (this.habit.length > 5) this.habit.shift();
      // Kagero anticipated this exact ritual: he sidesteps and answers
      const foe = this.foe;
      if (foe?.read && foe.read.combo === c.id && now <= foe.read.until && this.chapter.kind === 'boss' && !(foe.staggerUntil > now) && !this.domainActive) {
        foe.read = null;
        if (this.enc) this.enc.reads++;
        this.emit('read', c);
        this.telegraph = { key: 'dash', resist: 'none', source: 'adaptive', start: now, end: now + 0.95 * this.diff.lead };
        this.followUp = null;
        this.emit('telegraph', 'dash');
        return 'read';
      }
      this.run.combos = (this.run.combos || 0) + 1;
      (this.comboCd ||= {})[c.id] = now + COMBO_RECHARGE;
      if (this.enc) this.enc.combos.add(c.id);
      this.score += 250;
      this.emit('combo', c);
      if (this.chapter.kind === 'boss' || this.chapter.kind === 'waves') {
        const wasShield = this.foe?.shield > 0;
        if (c.breakShield && wasShield) { this.foe.shield = Math.max(1, Math.min(this.foe.shield, 1)); }
        if (c.interrupt && this.telegraph && this.chapter.kind === 'boss') {
          this.telegraph = null;
          this.followUp = null;
          this.timeHit = now + 1.4;
          if (this.enc) this.enc.interrupts++;
          this.emit('interrupt', c.id);
        }
        this.applyDamage('guard', c.damage, { counter: true, poise: c.poise || 0 });
      }
      if (c.energy) this.energy = Math.min(100, this.energy + c.energy);
      return 'combo';
    }
    return null;
  }

  /** Kagero studies habits: when you open your favourite ritual again, he may read the rest of it. */
  anticipate(key) {
    const foe = this.foe;
    if (!foe || foe.key !== 'rival' || this.phase < 2 || foe.breakUntil > this.t || foe.staggerUntil > this.t || this.domainActive) return;
    if (foe.read && this.t > foe.read.until) foe.read = null;
    if (foe.read) return;
    const counts = {};
    this.habit.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    const [fav, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
    if (!fav || n < 2) return;
    const c = COMBOS.find((x) => x.id === fav);
    if (!c || c.seq[0] !== key) return;
    const chance = Math.min(0.75, 0.35 + 0.2 * (n - 2));
    if ((this.rng ? this.rng() : Math.random()) > chance) return;
    foe.read = { combo: fav, until: this.t + c.window };
    this.emit('readStart', c);
  }

  /** Sever cuts through the Mirage Legion: the clones pop and the real rival is staggered. */
  dispelMirage() {
    this.telegraph = null;
    this.followUp = null;
    this.foe.staggerUntil = this.t + 2.4;
    if (this.enc) this.enc.interrupts++;
    this.poiseHit(40, 'dispel');
    this.score += 200;
    this.run.dispels = (this.run.dispels || 0) + 1;
    this.emit('cloneDispel');
  }

  blockedReason(key) {
    const tech = TECHNIQUES[key];
    if ((this.introUntil || 0) > this.t) return 'intro';
    if (this.energy < tech.cost) return 'energy';
    if ((this.cd[key] || 0) > this.t) return 'cooldown';
    if (OFFENSE.includes(key) && (this.gcdUntil || 0) > this.t) return 'gcd';
    if (key === 'domain' && !this.sealFull) return 'seal';
    return '';
  }

  cooldownLeft(key) { return Math.max(0, (this.cd[key] || 0) - this.t, OFFENSE.includes(key) ? (this.gcdUntil || 0) - this.t : 0); }

  // ---------------------------------------------------------------- damage to enemies
  applyDamage(key, base, { counter = false, poise = 0 } = {}) {
    const ch = this.chapter;
    let amount = base * this.stats.dmgMul * (key === 'slash' ? this.stats.sliceHits : 1);
    if (!counter && this.resist === key && this.wardUntil > this.t) amount *= 0.62;

    if (ch.kind === 'tutorial') {
      if (key === this.lesson) { this.emit('drillStep', key); this.advanceDrill(); }
      return;
    }
    if (ch.kind === 'waves') { this.damageWraith(key, amount); return; }
    this.damageBoss(key, amount, counter, poise);
  }

  damageWraith(key, amount) {
    const w = this.wave;
    const wr = w.wr;
    if (!wr) return;
    if (wr.shield > 0) {
      wr.shield = Math.max(0, wr.shield - amount * (key === 'red' ? 0.4 : 1));
      if (wr.shield === 0) this.emit('shieldBreak', 'wraith');
      this.emit('damage', { target: 'wraith', key });
      return;
    }
    wr.hp = Math.max(0, wr.hp - amount);
    this.emit('damage', { target: 'wraith', key, amount });
    if (wr.hp > 0) return;
    w.active = false;
    w.wr = null;
    this.score += 120;
    this.run.kills++;
    if (this.stats.healOnKill) this.health = Math.min(this.stats.maxHealth, this.health + this.stats.healOnKill);
    this.emit('wraithDown');
    w.i++;
    if (w.i >= this.chapter.waves.length) this.next();
    else w.spawnAt = this.t + 1.35;
  }

  damageBoss(key, amount, counter, poise = 0) {
    const foe = this.foe;
    const staggered = foe.staggerUntil > this.t;
    // Kagero swaps with a log: any technique except Singularity (which drags him out) is wasted
    if (foe.key === 'rival' && !counter && !staggered && key !== 'blue' && foe.subAt <= this.t) {
      foe.subAt = this.t + (this.phase >= 3 ? 6 : 8.5);
      this.emit('substitute');
      return;
    }
    if (foe.shield > 0) {
      const mult = key === 'red' ? 0.4 : key === 'blue' || key === 'slash' ? 1.15 : 0.8;
      foe.shield = Math.max(0, foe.shield - amount * mult);
      this.emit('damage', { target: 'shield', key });
      if (foe.shield === 0) {
        foe.staggerUntil = this.t + 3.4;
        this.telegraph = null;
        this.followUp = null;
        this.score += 200;
        if (this.stats.healOnKill) this.health = Math.min(this.stats.maxHealth, this.health + this.stats.healOnKill * 2);
        this.emit('shieldBreak', 'boss');
      }
      return;
    }
    if (staggered) amount *= 1.5;
    let hp = foe.hp - amount;
    // bosses with an execution cannot be finished by ordinary damage: break them, then perform the ritual
    const en = ENEMIES[foe.key];
    if (en.execution && this.status === 'fight') {
      const floor = Math.max(1, foe.max * 0.04);
      if (hp < floor) { hp = floor; if (!foe.floorWarned) { foe.floorWarned = true; this.emit('execHint'); } }
    }
    if (foe.key === 'abbot' && this.status === 'fight') {
      const floor = foe.max * HOLLOW_FLOOR;
      if (hp < floor) {
        hp = floor;
        if (!this.hollowed) { this.hollowed = true; this.cd.domain = 0; this.emit('hollowed'); } // the Seal is ready to be the finishing move
      }
    }
    foe.hp = Math.max(0, hp);
    this.emit('damage', { target: 'boss', key, counter, amount: Math.round(amount), crit: counter && !staggered, staggered });
    if (foe.hp <= 0) { this.bossDown(); return; }
    if (poise) this.poiseHit(poise, key);
    const ratio = foe.hp / foe.max;
    const phase = ratio <= 0.3 ? 3 : ratio <= 0.65 ? 2 : 1;
    if (phase !== this.phase) { this.phase = phase; this.emit('phase', phase); if (phase === 2) this.ruleBeat(); }
  }

  /**
   * Mid-fight beat: crossing 65% changes the rule of the fight, once per boss.
   * Every beat is announced, gives a breath first, and is answerable (Sever / Singularity / a clean guard).
   */
  ruleBeat() {
    const foe = this.foe;
    if (!foe || foe.ruleBeat || this.chapter?.kind !== 'boss' || this.status !== 'fight') return;
    foe.ruleBeat = true;
    const id = foe.key;
    const BEATS = {
      warden: { id: 'relight', text: 'The lanterns relight. A shield of flame returns, break it again.', force: null },
      rival: { id: 'legion', text: 'The Mirage Legion rises. Afterimages from here on: Sever cuts through, Singularity drags him out.', force: null },
      beast: { id: 'ward', text: 'The beast hardens against your favourite sign. Change it.', force: 'ward' },
      abbot: { id: 'toll', text: 'The Eclipse bell tolls early. Guard twice.', force: 'toll' },
    };
    const b = BEATS[id];
    if (!b) return;
    if (id === 'warden') { foe.shield = Math.round((ENEMIES.warden.shield || 380) * 0.55); foe.staggerUntil = 0; }
    if (b.force) foe.forced = b.force;
    if (id === 'rival') foe.subAt = Math.min(foe.subAt || 0, this.t + 3);
    // a breath before the new rule: no strike lands in the first 2-3.6 s after the announcement
    if (!this.telegraph) this.timeHit = Math.max(this.timeHit, this.t + (id === 'rival' ? 3.6 : 2.2));
    this.emit('ruleBeat', { id: b.id, text: b.text, boss: id });
  }

  // ---------------------------------------------------------------- poise and stagger
  poiseHit(amount, src = '') {
    const foe = this.foe;
    if (!foe?.poiseMax || this.status !== 'fight' || this.chapter.kind !== 'boss') return;
    if (foe.breakUntil > this.t) return;
    foe.poise = Math.max(0, foe.poise - amount);
    foe.lastPoiseHit = this.t;
    this.emit('poise', { amount, src });
    if (foe.poise === 0) this.breakPoise();
  }

  breakPoise() {
    const foe = this.foe;
    const eligible = this.execHpOk;
    foe.breakUntil = this.t + (eligible ? EXEC_BREAK_TIME : BREAK_TIME) * (this.assist ? 1.3 : 1);
    foe.staggerUntil = Math.max(foe.staggerUntil, foe.breakUntil);
    foe.read = null;
    this.telegraph = null;
    this.followUp = null;
    if (this.enc) this.enc.breaks++;
    this.score += 150;
    this.emit('poiseBreak', { eligible });
  }

  // ---------------------------------------------------------------- movement
  /** Sidestep one lane. Gives brief invulnerability; a late dodge is a Perfect Dodge. */
  dodge(dir) {
    if (this.status !== 'fight') return false;
    if (this.t < this.dodgeCd) {
      // input buffer: a sidestep tapped a hair before the last one has recovered still goes through the moment it is ready
      if (this.dodgeCd - this.t <= 0.2) { this.bufDodge = { dir, until: this.t + 0.2 }; return false; }
      this.lastFail = 'dodge'; return false;
    }
    this.bufDodge = null;
    this.lane = Math.max(-1, Math.min(1, this.lane + dir));
    this.dodgeAt = this.t;
    this.dodgeUntil = this.t + DODGE_IFRAMES;
    this.dodgeCd = this.t + DODGE_CD;
    this.emit('dodge', { dir, lane: this.lane });
    return true;
  }

  evade(attackKey, perfect) {
    if (this.chapter.kind === 'boss') this.brain.observe(attackKey, 'evaded');
    this.run.evades = (this.run.evades || 0) + 1;
    if (this.enc) { this.enc.avoided++; if (perfect) this.enc.perfects++; }
    this.score += perfect ? 250 : 100;
    this.energy = Math.min(100, this.energy + (perfect ? 14 : 6));
    if (perfect) this.health = Math.min(this.stats.maxHealth, this.health + PERFECT_DODGE_HEAL);
    this.emit('evade', { attack: attackKey, perfect });
    if (perfect && this.chapter.kind === 'boss') this.poiseHit(22, 'dodge');
  }

  // ---------------------------------------------------------------- executions (see data/executions.js)
  startExecution(def) {
    if (this.exec || this.status !== 'fight') return false;
    this.exec = { def, id: def.id, time: 0, beat: 0, wait: null, input: null, done: false };
    this.status = 'execution';
    this.telegraph = null;
    this.followUp = null;
    this.domainUntil = 0;
    this.emit('execStart', { id: def.id, name: def.name, cls: def.cls });
    this.stepExecution(0);
    return true;
  }

  stepExecution(dt) {
    this.t += dt;
    const ex = this.exec;
    if (!ex) return;
    if (ex.wait) {
      if (this.t > ex.wait.closes) this.failExecution();
      return;
    }
    ex.time += dt;
    const beats = ex.def.beats;
    while (this.exec === ex && ex.beat < beats.length && beats[ex.beat].at <= ex.time) {
      const b = beats[ex.beat++];
      if (b.id === 'end') { this.finishExecution(); return; }
      this.emit('beat', { exec: ex.id, beat: b });
      if (b.type === 'input') {
        const k = (this.assist ? 1.5 : 1) * Math.max(1, this.diff.lead);
        ex.wait = { beat: b, sign: b.sign, opens: this.t, closes: this.t + b.window * k, perfectUntil: this.t + b.perfect * k };
        this.emit('execPrompt', { sign: b.sign, window: b.window * k });
        return;
      }
    }
  }

  /** While an execution runs only its prompted sign is accepted; everything else is locked. */
  execInput(key) {
    const ex = this.exec;
    if (!ex?.wait) { this.lastFail = 'exec'; return false; }
    if (key !== ex.wait.sign) { this.lastFail = 'execSign'; return false; }
    const quality = this.t <= ex.wait.perfectUntil ? 'perfect' : 'clean';
    ex.input = quality;
    ex.wait = null;
    this.emit('cast', key);
    this.emit('execInput', { quality, sign: key });
    return true;
  }

  failExecution() {
    const ex = this.exec;
    if (!ex) return;
    this.exec = null;
    this.status = 'fight';
    const foe = this.foe;
    foe.breakUntil = 0;
    foe.staggerUntil = 0;
    foe.poise = foe.poiseMax * 0.5;
    foe.execAnnounced = false;
    if (this.enc) this.enc.execFails++;
    this.emit('execFail', { id: ex.id });
    // he breaks free and answers at once
    this.telegraph = { key: 'dash', resist: 'none', source: foe.key, start: this.t, end: this.t + 1.15 * this.diff.lead };
    this.emit('telegraph', 'dash');
  }

  /** Skip is only allowed after the protected opening and after the ritual input has been performed. */
  skipExecution() {
    const ex = this.exec;
    if (!ex || this.status !== 'execution') return false;
    if (ex.time < ex.def.protect || ex.wait || !ex.input) { this.lastFail = 'skip'; return false; }
    this.emit('execSkip', { id: ex.id });
    this.finishExecution();
    return true;
  }

  finishExecution() {
    const ex = this.exec;
    if (!ex || ex.done) return;
    ex.done = true;
    this.exec = null;
    this.lastExecution = { id: ex.def.id, cls: ex.def.cls, quality: ex.input || 'clean', name: ex.def.name };
    if (this.enc) this.enc.exec = this.lastExecution;
    this.foe.hp = 0;
    this.status = 'fight';
    this.score += ex.def.cls === 'elemental' ? 800 : 500;
    this.emit('execDone', this.lastExecution);
    const r = ex.def.reward;
    if (r && !this.fragments.includes(r.id)) { this.fragments.push(r.id); this.emit('reward', r); }
    this.bossDown({ executed: true });
  }

  // ---------------------------------------------------------------- encounter mastery grade
  newEncounter() {
    return { casts: 0, refused: 0, combos: new Set(), techs: new Set(), perfects: 0, avoided: 0, hits: 0, interrupts: 0, reads: 0, breaks: 0, execFails: 0, exec: null, startedAt: this.t };
  }

  grade() {
    const e = this.enc || this.newEncounter();
    const acc = e.casts / Math.max(1, e.casts + e.refused);
    const variety = Math.min(1, e.combos.size / 3) * 0.6 + Math.min(1, e.techs.size / 4) * 0.4;
    const perfect = Math.min(1, e.perfects / 4);
    const avoid = e.avoided / Math.max(1, e.avoided + e.hits);
    const interrupt = Math.min(1, e.interrupts / 2);
    const QUAL = { elemental: { perfect: 1, clean: 0.8 }, standard: { perfect: 0.7, clean: 0.55 } };
    const ex = e.exec ? QUAL[e.exec.cls]?.[e.exec.quality] ?? 0.5 : 0.3;
    const score = Math.round(100 * (acc * 0.12 + variety * 0.2 + perfect * 0.16 + avoid * 0.2 + interrupt * 0.1 + ex * 0.22) - e.execFails * 4);
    const letter = score >= 85 ? 'S' : score >= 70 ? 'A' : score >= 55 ? 'B' : 'C';
    return {
      letter, score,
      parts: [
        ['Ritual accuracy', Math.round(acc * 100) + '%'], ['Combos', `${e.combos.size} / 4`], ['Perfects', e.perfects],
        ['Avoided', `${e.avoided} / ${e.avoided + e.hits}`], ['Interrupts', e.interrupts],
        ['Execution', e.exec ? `${e.exec.name} · ${e.exec.quality}` : 'none'],
      ],
    };
  }

  bossDown({ executed = false } = {}) {
    const id = this.chapter.id;
    this.telegraph = null;
    this.followUp = null;
    if (id === 'rival') this.score += 400;
    else if (id === 'beast') this.score += 450;
    else if (id === 'warden') this.score += 550;
    // death cinematic: the fight is over, the boss falls, then the story moves on
    this.executedBoss = executed;
    this.lastGrade = this.grade();
    this.status = 'down';
    this.downAt = this.t;
    this.downLen = executed ? (this.demo ? 6.3 : 9.6) : this.demo ? 4.8 : 6.4; // room for the sealing: portal, shatter, shards into the belt
    if (!this.demo && this.chapter.defeatDur) this.downLen = Math.max(this.downLen, this.chapter.defeatDur); // room for the aftermath beat (story lines)
    this.downLine = 0;
    this.emit('bossDown', id);
  }

  stepDown(dt) {
    this.t += dt;
    const k = this.t - this.downAt;
    const L = this.chapter.defeatLines || [];
    while (this.downLine < L.length && k >= L[this.downLine].at) this.emit('line', L[this.downLine++]);
    if (k >= this.downLen) { this.emit('bossGone', this.chapter.id); this.next(); }
  }

  // ---------------------------------------------------------------- damage to the player
  strike(attackKey, { follow = false, damage = null, source = 'boss' } = {}) {
    const a = ATTACKS[attackKey] || ATTACKS.cleave;
    this.lastHitBy = { attack: (ATTACKS[attackKey] || ATTACKS.cleave).name, by: source === 'boss' ? (this.foe?.name || '') : (this.foe?.name || 'a wraith'), hint: a.hint || '' };
    if (this.dodging) { this.evade(attackKey, this.t - this.dodgeAt <= PERFECT_DODGE); return; }
    if (a.unblockable) { this.takeHit(attackKey, a.damage + (this.phase - 1) * 3, source); return; }
    if (this.guarding && a.perfectOnly && this.t - this.guardAt > this.stats.perfectWindow + 0.12) {
      // a late/early Shield only softens the Tailed Roar
      this.takeHit(attackKey, a.damage * 0.5, source); // still a hit: breaks a Seal startup, counts for grading and learning
      return;
    }
    if (this.guarding) {
      const perfect = this.t - this.guardAt <= this.stats.perfectWindow;
      if (source === 'boss') this.brain.observe(attackKey, perfect ? 'perfect' : 'blocked');
      this.run.blocks++;
      this.lastBlockAt = this.t;
      if (this.enc) { this.enc.avoided++; if (perfect) this.enc.perfects++; }
      this.score += perfect ? 300 : 75;
      this.energy = Math.min(100, this.energy + (perfect ? this.stats.perfectEnergy : this.stats.blockEnergy));
      if (perfect) {
        this.run.perfects++;
        this.health = Math.min(this.stats.maxHealth, this.health + PERFECT_HEAL);
        this.emit('block', { attack: attackKey, perfect, source });
        if (source === 'boss' && this.chapter.kind === 'boss') this.applyDamage('guard', 42, { counter: true, poise: 30 });
        else if (source === 'wraith') this.damageWraith('guard', 40);
      } else {
        this.emit('block', { attack: attackKey, perfect, source });
      }
      return;
    }
    const base = damage ?? (follow ? a.followDamage ?? 14 : a.damage + (this.phase - 1) * 3);
    this.takeHit(attackKey, base, source);
  }

  takeHit(attackKey, base, source) {
    if (!this.lastHitBy || this.lastHitBy.attack !== ATTACKS[attackKey]?.name) this.lastHitBy = { attack: ATTACKS[attackKey]?.name || 'a strike', by: this.foe?.name || '', hint: ATTACKS[attackKey]?.hint || '' };
    if (source === 'boss' && this.chapter.kind === 'boss') this.brain.observe(attackKey, 'hit');
    let dmg = Math.round(base * this.diff.taken * this.stats.armor);
    // LAST STAND: the first blow in a fight that would kill you from a healthy bar leaves you on a sliver instead.
    // A death should feel earned over several mistakes, never like one unlucky hit out of nowhere. Once per attempt.
    const lastStand = this.enc && !this.enc.stood && this.health - dmg <= 0 && this.health > this.stats.maxHealth * 0.2 && ['boss', 'waves'].includes(this.chapter?.kind);
    if (lastStand) { this.enc.stood = true; dmg = this.health - Math.max(4, Math.round(this.stats.maxHealth * 0.05)); this.run.lastStands = (this.run.lastStands || 0) + 1; }
    this.health = Math.max(0, this.health - dmg);
    this.run.hits++;
    if (this.enc) this.enc.hits++;
    const ak = ATTACKS[attackKey];
    this.lastHit = ak && !ak.unblockable && !ak.perfectOnly && dmg > 0 ? { t: this.t, dmg, attack: attackKey, source } : null;
    this.emit('hit', { attack: attackKey, dmg, source });
    if (lastStand) { this.energy = Math.min(100, this.energy + 40); this.emit('lastStand', { hp: this.health }); }
    // a hit during the Domain's startup breaks it: the Seal is spent
    if (this.domainActive && !this.domainBound && this.chapter.id !== 'final') {
      this.domainUntil = 0;
      this.domainStartUntil = 0;
      this.emit('domainBroken');
    }
    if (this.health <= 0) this.defeat();
  }

  defeat() {
    this.telegraph = null;
    this.followUp = null;
    this.lives--;
    if (this.lives > 0) {
      this.run.retries++;
      this.score = this.checkpointScore;
      const i = this.ci;
      this.mercy = i === this.mercyCi ? this.mercy + 1 : 1; this.mercyCi = i; // each retry of the same chapter is a little kinder
      const fell = { lives: this.lives, chapter: this.chapter?.title || '', by: this.lastHitBy };
      this.enter(i, { sealed: this.startSealed && i === this.startIdx });
      this.emit('retry', fell);
    } else {
      this.status = 'defeat';
      this.emit('defeat');
    }
  }

  win() {
    const time = this.t - this.run.startedAt;
    const timeBonus = Math.max(0, Math.round(900 - time * 1.6));
    const livesBonus = this.lives * 150;
    const domainBonus = this.run.domainFinish ? 800 : 0;
    const final = this.score + timeBonus + livesBonus + domainBonus;
    const best = Number(globalThis.localStorage?.getItem?.('domain2-best') || 0);
    if (!this.demo && final > best) try { globalThis.localStorage?.setItem('domain2-best', String(final)); } catch { /* ignore */ }
    this.status = 'won';
    this.summary = {
      score: final, base: this.score, timeBonus, livesBonus, domainBonus, time,
      blocks: this.run.blocks, perfects: this.run.perfects, kills: this.run.kills, hits: this.run.hits,
      rank: (RANKS.find((r) => final >= r.min) || RANKS.at(-1)),
      best: Math.max(best, final), newBest: final > best,
      ending: this.ending, endingName: ENDINGS[this.ending]?.name || '', endingText: ENDINGS[this.ending]?.end || '',
    };
    this.emit('won', this.summary);
  }

  // ---------------------------------------------------------------- the clock
  step(dt) {
    switch (this.status) {
      case 'story': this.stepStory(dt); break;
      case 'fight':
        this.stepFight(dt);
        // the circle sign is the whole move: once the Forbidden Boundary has settled it shatters the Abbot by itself
        if (this.status === 'fight' && this.finisherReady) this.cast('finisher');
        break;
      case 'finisher': this.stepFinisher(dt); break;
      case 'execution': this.stepExecution(dt); break;
      case 'down': this.stepDown(dt); break;
      default: this.t += dt; this.stepLines();
    }
  }

  stepStory(dt) {
    this.t += dt;
    this.stepLines();
    const ch = this.chapter;
    const st = this.stageTime;
    if (ch.landingAt && !this.hasLanded && st >= ch.landingAt) { this.hasLanded = true; this.emit('landing'); }
    if (st < ch.dur) return;
    if (ch.id === 'epilogue') {
      this.win();
      return;
    }
    this.next();
  }

  stepFinisher(dt) {
    this.t += dt;
    const k = this.t - this.finisherAt;
    if (!this.shattered && k >= FINISHER_SHATTER) { this.shattered = true; this.emit('shatter'); }
    if (k >= FINISHER_END) {
      this.score += 1000;
      this.emit('bossDown', 'final');
      // the boss rush skips the story, so it takes the default ending; the campaign asks
      if (this.demo) { this.ending = 'bell'; this.status = 'story'; this.next(); this.emit('bell'); return; }
      this.status = 'choice';
      this.choiceAt = this.t;
      this.emit('choice', CHOICE);
    }
  }

  /** Emits timed dialogue beats declared on the chapter. */
  stepLines() {
    const L = this.chapter?.lines;
    if (!L) return;
    while (this.lineIdx < L.length && this.stageTime >= L[this.lineIdx].at) this.emit('line', L[this.lineIdx++]);
  }

  stepFight(dt) {
    this.t += dt;
    if (this.bufDodge) { const b = this.bufDodge; if (this.t > b.until) this.bufDodge = null; else if (this.t >= this.dodgeCd) { this.bufDodge = null; this.dodge(b.dir); } }
    if (this.buffered) { const b = this.buffered; if (this.t > b.until) this.buffered = null; else if (!this.blockedReason(b.key)) { this.buffered = null; const ch0 = this.chapter; this.cast(b.key); if (this.status !== 'fight' || this.chapter !== ch0) return; } }
    this.stepLines();
    this.stepHeart(dt);
    const ch = this.chapter;
    if (this.streak && this.streak < SEAL_NEEDED && this.t >= this.streakUntil) {
      this.streak = 0;
      this.emit('streakLost');
    }
    if (ch.kind === 'waves') { this.stepWave(dt); return; }
    const regen = (ch.kind === 'tutorial' ? 21 : 13) * this.stats.regen * this.diff.regen;
    this.energy = Math.min(100, this.energy + dt * regen);
    if (ch.kind === 'tutorial') {
      if (this.telegraph && this.t >= this.telegraph.end) this.resolveWispStrike();
      if (this.drillEndAt && this.t >= this.drillEndAt) { this.drillEndAt = 0; this.emit('drillDone'); this.next(); }
      return;
    }
    // bosses
    const foe = this.foe;
    if (this.domainActive) {
      if (ch.id === 'final' || this.domainBound) return;
      if (this.t >= this.domainStartUntil) { this.bindDomain(); return; }
      // startup: the boss keeps fighting, and a hit now breaks the Domain
    }
    // poise regenerates when left alone
    if (foe.poiseMax && foe.breakUntil <= this.t && this.t - foe.lastPoiseHit > POISE_REGEN_DELAY) foe.poise = Math.min(foe.poiseMax, foe.poise + dt * 10);
    // an execution becomes available (possibly mid-stagger when health drops under the threshold)
    if (this.executionReady && !foe.execAnnounced) {
      foe.execAnnounced = true;
      foe.breakUntil = Math.max(foe.breakUntil, this.t + 3.5);
      foe.staggerUntil = Math.max(foe.staggerUntil, foe.breakUntil);
      this.emit('execReady');
    }
    if (foe.staggerUntil > this.t) return;
    if (foe.breakUntil && foe.breakUntil <= this.t) {
      foe.breakUntil = 0;
      foe.poise = foe.poiseMax;
      foe.adaptNext = true; // he recovers and changes tactics
      foe.execAnnounced = false;
      this.emit('poiseRecover');
    }
    if (foe.staggerUntil && foe.staggerUntil <= this.t) {
      foe.staggerUntil = 0;
      this.timeHit = this.t + 1.1;
      this.emit('recover');
    }
    if (this.followUp && this.t >= this.followUp.at) {
      const f = this.followUp;
      this.followUp = null;
      this.strike(f.key, { follow: true });
      if (this.status !== 'fight') return;
    }
    const tg = this.telegraph;
    if (tg && !tg.cued && this.t >= tg.end - STRIKE_CUE) { tg.cued = true; this.emit('strikeNear', { key: tg.key, lanes: tg.lanes || null }); }
    if (this.telegraph && this.t >= this.telegraph.end) {
      const { key, resist, lanes } = this.telegraph;
      const a = ATTACKS[key];
      this.telegraph = null;
      if (key === 'ward') { this.resist = resist; this.wardUntil = this.t + 5; }
      if (a.followUp) this.followUp = { key, at: this.t + a.followUp };
      const en = ENEMIES[foe.key];
      this.timeHit = this.t + this.brain.gap(en.intervals[this.phase], this, () => this.rand());
      if (lanes) {
        // Stormfall: only position matters
        this.emit('stormStrike', { lanes });
        if (lanes.includes(this.lane) && !this.dodging) this.strike(key);
        else this.evade(key, this.dodging && this.t - this.dodgeAt <= PERFECT_DODGE);
      } else this.strike(key);
    } else if (!this.telegraph && this.t >= this.timeHit && this.status === 'fight') {
      const { attack, resist, source } = this.tactic();
      if (this.brain.lastReason) this.emit('bossRead', { attack, reason: this.brain.lastReason });
      this.turns++;
      const a = ATTACKS[attack];
      const lead = Math.max(0.7, a.lead * this.diff.lead - 0.12 * (this.phase - 1));
      this.telegraph = { key: attack, resist, source, reason: this.brain.lastReason, start: this.t, end: this.t + lead + this.brain.delay(this, () => this.rand()) };
      if (attack === 'stormfall') {
        // two lanes are marked; the safe one is never the lane you are standing in
        const safeChoices = [-1, 0, 1].filter((l) => l !== this.lane);
        const safe = safeChoices[Math.floor((this.rng ? this.rng() : Math.random()) * safeChoices.length)];
        this.telegraph.lanes = [-1, 0, 1].filter((l) => l !== safe);
      }
      this.emit('telegraph', attack);
    }
  }

  bindDomain() {
    this.domainBound = true;
    this.telegraph = null;
    this.followUp = null;
    const foe = this.foe;
    foe.staggerUntil = Math.max(foe.staggerUntil, this.domainUntil);
    if (this.enc) this.enc.interrupts++;
    this.emit('domainBind');
    this.applyDamage('domain', 90, { counter: true });
    if (this.status === 'fight' && foe.breakUntil <= this.t) this.poiseHit(foe.poiseMax * 0.65 + 1, 'domain');
  }

  /** Next move of the training camp; after the last one, a short beat and the story begins. */
  advanceDrill() {
    const i = DRILL.indexOf(this.lesson) + 1;
    this.energy = 100; // the drill teaches signs, not energy management
    if (i >= DRILL.length) { this.drillEndAt = this.t + 1.4; this.lesson = 'done'; this.emit('lesson', 'done'); return; }
    this.lesson = DRILL[i];
    this.emit('lesson', this.lesson);
    if (this.lesson === 'guard') {
      // the wisp winds up a strike: Shield it as it lands
      this.telegraph = { key: 'cleave', start: this.t, end: this.t + 2.6, source: 'wisp', resist: 'none' };
      this.emit('telegraph', 'cleave');
    }
  }

  /** Skip the training camp (players who already know the signs). */
  skipDrill() {
    if (this.chapter?.kind !== 'tutorial') return false;
    this.telegraph = null;
    this.drillEndAt = 0;
    this.next();
    return true;
  }

  resolveWispStrike() {
    const tg = this.telegraph;
    this.telegraph = null;
    if (this.guarding) {
      const perfect = this.t - this.guardAt <= this.stats.perfectWindow;
      this.run.blocks++;
      this.score += 150;
      this.emit('block', { attack: tg.key, perfect, source: 'wisp' });
      this.emit('drillStep', 'guard');
      this.advanceDrill();
    } else {
      this.telegraph = { key: 'cleave', start: this.t, end: this.t + 2.5, source: 'wisp', resist: 'none' };
      this.emit('trainingRetry');
      this.emit('telegraph', 'cleave');
    }
  }

  stepWave(dt) {
    const w = this.wave;
    this.energy = Math.min(100, this.energy + dt * 21 * this.stats.regen * this.diff.regen);
    if (!w.active) {
      if (this.sprinting && this.stageTime > 2.5) w.spawnAt -= dt * 0.65;
      if (this.t >= w.spawnAt) this.spawnWraith();
      return;
    }
    if (!w.warned && this.t >= w.warnAt) { w.warned = true; this.emit('biteWarn'); }
    if (this.t >= w.biteAt) {
      const def = WRAITHS[w.wr.kind];
      w.biteAt = this.t + def.bite * this.diff.lead;
      w.warnAt = w.biteAt - 0.55;
      w.warned = false;
      this.strike('ward', { damage: def.damage, source: 'wraith' });
    }
  }

  spawnWraith() {
    const w = this.wave;
    const kind = this.chapter.waves[w.i];
    const def = WRAITHS[kind];
    w.active = true;
    w.wr = { kind, hp: def.hp, max: def.hp, shield: def.shield, shieldMax: def.shield };
    w.biteAt = this.t + def.firstBite * this.diff.lead;
    w.warnAt = w.biteAt - 0.55;
    w.warned = false;
    this.emit('wraithSpawn', kind);
  }

  // ---------------------------------------------------------------- boss brain
  profile() {
    // this encounter's habits, not the whole run's (tutorial and earlier bosses no longer skew a boss's script)
    const base = this.countsAtEnter || {};
    const counts = Object.fromEntries(Object.keys(this.counts).map((k) => [k, this.counts[k] - (base[k] || 0)]));
    const attacks = ATTACK_KEYS.reduce((n, k) => n + (counts[k] || 0), 0);
    const t = this.stageTime;
    return {
      counts, blocks: this.run.blocks - (this.blocksAtEnter || 0), health: Math.ceil(this.health),
      boss: Math.ceil((this.foe.hp / this.foe.max) * 100), phase: this.phase,
      recent: this.recent.slice(-8), pace: Math.round((60 * attacks) / Math.max(t, 8)),
    };
  }

  /** Reads how the player has fought and answers it. */
  adaptive() {
    const p = this.profile();
    const fav = [...ATTACK_KEYS].sort((a, b) => p.counts[b] - p.counts[a])[0];
    if (p.recent.slice(-3).filter((k) => k === fav).length >= 2) return { attack: 'ward', resist: fav, source: 'adaptive' };
    if (p.blocks >= 2 && p.counts.guard >= 3) return { attack: 'rapture', resist: 'none', source: 'adaptive' };
    if (p.health < 32 || p.pace < 6) return { attack: 'cleave', resist: 'none', source: 'adaptive' };
    return { attack: p.phase > 1 ? 'rapture' : 'descent', resist: 'none', source: 'adaptive' };
  }

  /**
   * Kagero: phase I tests timing and spacing, phase II adds Afterimages and reads habits,
   * phase III is faster lightning pressure. Recovery windows (intervals) always remain.
   */
  kageroBrain() {
    const foe = this.foe;
    const ph = this.phase;
    const src = 'rival';
    // after a poise break he recovers with a new answer: punish whatever the player leans on
    if (foe.adaptNext) {
      foe.adaptNext = false;
      const guards = this.recent.slice(-5).filter((k) => k === 'guard').length;
      return { attack: guards >= 3 && this.diff.adapt >= 0.6 ? 'stormfall' : ph >= 2 ? 'mirage' : 'splitter', resist: 'none', source: 'adaptive' };
    }
    // Shield spam meets lightning that cannot be blocked
    const recent = this.recent.slice(-4);
    if (ph >= 2 && this.diff.adapt >= 0.9 && recent.filter((k) => k === 'guard').length >= 2 && this.turns % 2 === 0) return { attack: 'stormfall', resist: 'none', source: 'adaptive' };
    const seq = ph === 1 ? ['dash', 'splitter', 'dash', 'stormfall']
      : ph === 2 ? ['dash', 'mirage', 'splitter', 'stormfall', 'dash']
        : ['stormfall', 'dash', 'mirage', 'splitter', 'dash', 'stormfall'];
    return { attack: seq[this.turns % seq.length], resist: 'none', source: src };
  }

  /** A plan from the cloud tactician arrived: hand it to the brain and let the boss voice it. */
  adoptPlan(plan) {
    this.brain.setPlan(plan);
    this.emit('tacticianPlan', plan);
  }

  /** The designer's script picks a move, then the learning brain may overrule it (see brain.js). */
  tactic() {
    if (this.foe?.forced) { const attack = this.foe.forced; this.foe.forced = null; return { attack, resist: attack === 'ward' ? [...ATTACK_KEYS].sort((a, b) => this.profile().counts[b] - this.profile().counts[a])[0] : 'none', source: 'beat' }; }
    return this.brain.decide(this.scriptTactic(), this, () => this.rand());
  }

  scriptTactic() {
    const id = this.foe.key;
    if (id === 'beast') {
      const ad = this.adaptive();
      if (ad.attack === 'ward' && this.turns % 2 === 0) return ad;
      if (this.phase >= 2 && this.turns % 3 === 2) return { attack: 'roar', resist: 'none', source: 'beast' };
      if (this.recent.slice(-5).filter((k) => k === 'guard').length >= 3) return { attack: 'rapture', resist: 'none', source: 'beast' }; // turtling right now
      return { attack: this.turns % 2 === 0 ? 'rapture' : 'descent', resist: 'none', source: 'beast' };
    }
    if (id === 'rival') return this.kageroBrain();
    if (this.turns % 3 === 2) return this.adaptive();
    const en = ENEMIES[id];
    if (id === 'abbot' && this.phase >= 3 && this.turns % 4 === 3) return { attack: 'toll', resist: 'none', source: 'abbot' };
    if (id === 'warden') {
      if (this.foe.staggerUntil === 0 && this.foe.shield > 0 && this.turns % 4 === 1) return { attack: 'sweep', resist: 'none', source: 'warden' };
    }
    const base = en.pattern[this.turns % en.pattern.length];
    const attack = this.phase > 1 && base === 'cleave' && Math.random() < 0.5 ? pick(['sweep', 'rapture']) : base;
    return { attack, resist: 'none', source: id };
  }
}
