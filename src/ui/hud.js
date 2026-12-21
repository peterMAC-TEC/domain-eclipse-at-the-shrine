import { signSVG } from './signs.js';
import { setupEnd, hideEnd as hideBoard } from './board.js';
import { TECHNIQUES, ATTACKS, WRAITHS, ENEMIES, CHAPTERS, BOONS, DIFFICULTY, COMBOS, ACTS, ACT_OF } from '../data/content.js';
import { PLACES, readTime } from '../data/story.js';

export const $ = (id) => document.getElementById(id);

// Training camp: one card per move. sign = how to make it, does = what it is for.
const DRILL_COACH = {
  red: { sign: 'Open palm ✋', key: '1', does: 'Hold to charge, push toward the camera to launch. Your main damage.' },
  blue: { sign: 'L-sign: index up, thumb out', key: '2', does: 'A gravity well. Cracks armour and shields that shrug off Fireball.' },
  slash: { sign: 'V-sign ✌', key: '4', does: 'A fast blade. Cheap, quick, and it cuts through illusions.' },
  guard: { sign: 'Fist ✊', key: '3', does: 'Wait for the red flare, then Shield as it lands. Late = Perfect Block.' },
  domain: { sign: 'Circle ◯: thumb tip on index tip', key: 'Space', does: 'The Forbidden Seal. In battle it needs a full Seal and binds a boss.' },
};
const COACH = {
  gate: { step: 'THE ROAD OPENS', title: 'Move on', text: 'Press <kbd>W</kbd>, tap <b>Run</b>, or show any hand sign. Hold <kbd>W</kbd> to run between fights.' },
  wraith: { step: 'WRAITHS', title: 'Banish them', text: 'Hit each wraith with any technique. They lunge on a timer — keep your <b>Shield</b> (fist ✊) ready.' },
  armored: { step: 'ARMOURED WRAITH', title: 'Break the plates', text: 'Amber armour shrugs off Fireball. Use <b>Singularity</b> or <b>Sever</b> first.' },
  rival: { step: 'KAGERO', title: 'Break him, then execute', text: 'Fill his <b>Poise</b> bar with combos, Sever and Perfect Blocks. Dodge Stormfall with <b>A / D</b>. Below 30% health, a broken Kagero can be <b>executed</b>.' },
  beast: { step: 'THE FOURFOLD BEAST', title: 'Hold the line', text: 'Raise the Shield a heartbeat before the Tailed Roar lands. A late block only halves it.' },
  warden: { step: 'THE LANTERN WARDEN', title: 'Crack the lantern', text: 'Its lantern shield resists Fireball. Sever and Singularity break it — then it kneels and takes extra damage.' },
  seal: { step: 'THE SEAL', title: 'Build the Seal', text: 'Land 7 techniques with under five seconds between hits. A full Seal unlocks the <b>Domain</b>.' },
  hollow: { step: 'THE HOLLOW', title: 'Only the Forbidden Seal ends him', text: 'Fill the Seal, then make the circle sign ◯ (<kbd>Space</kbd>). The seal does the rest.' },
};

// the climb, as the player sees it: where you are on the road to the summit bell
const JOURNEY = [
  { name: 'Woods', ids: ['wake', 'train', 'forestGate', 'forestRun'] },
  { name: 'Kagero', ids: ['rival', 'boon0'] },
  { name: 'Beast', ids: ['beast', 'boon1'] },
  { name: 'Warden', ids: ['stairGate', 'approach', 'reveal', 'warden', 'boon2'] },
  { name: 'Stairs', ids: ['stairs'] },
  { name: 'Abbot', ids: ['summitWalk', 'meditate', 'final', 'epilogue'] },
];

const EMBLEM = {
  rival: '<svg viewBox="0 0 64 64"><path d="M36 4 14 36h14l-6 24 28-34H35l7-22z"/></svg>',
  beast: '<svg viewBox="0 0 64 64"><path d="M32 4c4 12 16 16 16 32a16 16 0 0 1-32 0c0-8 4-12 8-16 0 8 4 10 6 10-2-10 2-18 2-26z"/></svg>',
  warden: '<svg viewBox="0 0 64 64"><path d="M26 6h12v6h-12zM20 14h24c4 10 4 26 0 36H20c-4-10-4-26 0-36zM26 52h12v6H26z"/><path d="M32 22c4 6 4 12 0 18-4-6-4-12 0-18z" style="fill:#000;opacity:.45"/></svg>',
  abbot: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26"/><circle cx="36" cy="28" r="22" style="fill:#000"/></svg>',
};

export class HUD {
  constructor(game) {
    this.game = game;
    this.cache = {};
    this.castCue = null;
    this.dialogueUntil = 0;
    this.coachKey = null;
    try { this.seen = new Set(JSON.parse(localStorage.getItem('domain2-seen') || '[]')); } catch { this.seen = new Set(); }
    this.buttons = {};
    this.refs = new Map();
    this.dialogueOn = false;
    this.buildHelp();
    this.buildChapterList();
    this.installDialogs();
    const intro = $('intro-settings');
    if (intro) intro.addEventListener('click', () => $('btn-settings').click());
  }

  // ---------------------------------------------------------------- dialog a11y (focus trap, restore focus, backdrop click)
  installDialogs() {
    this.dialogs = [...document.querySelectorAll('.screen[role="dialog"]')];
    this.lastOutside = null;
    const track = (e) => { const t = e.target.closest?.('button, input, select, summary'); if (t && !t.closest('.screen[role="dialog"]')) this.lastOutside = t; };
    document.addEventListener('focusin', track);
    document.addEventListener('click', track, true);
    const closers = { settings: 'settings-close', help: 'help-close', dojo: 'dojo-close', pause: 'pause-resume' };
    const obs = new MutationObserver((list) => {
      for (const m of list) {
        const el = m.target;
        if (el.hidden) {
          const back = this.lastOutside;
          if (back && back.isConnected && back.offsetParent !== null && !document.querySelector('.screen[role="dialog"]:not([hidden])')) back.focus({ preventScroll: true });
        } else {
          if (!el.contains(document.activeElement)) requestAnimationFrame(() => { if (!el.hidden && !el.contains(document.activeElement)) this.focusables(el)[0]?.focus({ preventScroll: true }); });
        }
      }
    });
    for (const d of this.dialogs) {
      obs.observe(d, { attributes: true, attributeFilter: ['hidden'] });
      const closeId = closers[d.id];
      // click on the dim backdrop closes the lightweight modals
      if (closeId && d.id !== 'pause') d.addEventListener('click', (e) => { if (e.target === d) $(closeId).click(); });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const open = this.dialogs.filter((d) => !d.hidden).pop();
      if (!open) return;
      const f = this.focusables(open);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (!open.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }, true);
  }

  focusables(root) {
    return [...root.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled && !n.hidden && n.offsetParent !== null);
  }

  ref(id) { let el = this.refs.get(id); if (!el) { el = document.getElementById(id); this.refs.set(id, el); } return el; }

  // ---------------------------------------------------------------- one-time builders
  buildAbilities(onCast) {
    for (const [key, t] of Object.entries(TECHNIQUES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ability';
      b.dataset.art = key;
      b.style.setProperty('--hue', t.color);
      b.title = `${t.sign} · ${t.cost} energy — ${t.blurb}`;
      b.setAttribute('aria-label', `${t.name}. Key ${t.key}. ${t.sign}. Costs ${t.cost} energy.`);
      b.innerHTML = `<kbd>${t.key === 'Space' ? 'SPC' : t.key}</kbd><mark aria-hidden="true">${signSVG(key, 46)}</mark><strong>${t.name}</strong><small data-m="cost"></small><i aria-hidden="true"></i>` +
        (key === 'domain' ? '<div class="seal">' + '<b></b>'.repeat(7) + '</div>' : '');
      // Fireball charges while the card is held and launches on release; everything else fires on press
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onCast(key, b, key === 'red' ? 'down' : 'tap'); });
      if (key === 'red') ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => onCast(key, b, 'up')));
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter') onCast(key, b); });
      $('abilities').append(b);
      this.buttons[key] = { el: b, cd: b.querySelector('i'), sub: b.querySelector('small'), pips: [...b.querySelectorAll('.seal b')] };
    }
  }

  /** Fireball charge meter on its ability card (0 hides it). */
  setCharge(level) {
    const el = this.buttons.red?.el;
    if (!el) return;
    const v = level ? Math.round(level * 100) : 0;
    if (el._charge === v) return;
    el._charge = v;
    el.style.setProperty('--charge', `${v}%`);
    // data attribute, not a class: the card's className is rebuilt every frame by update()
    el.dataset.charge = v >= 100 ? 'full' : v > 0 ? 'on' : '';
    // the same charge, big and centred, so it can't be missed whatever the screen shape
    this.show('charge-ring', v > 0);
    if (v > 0) {
      this.ref('charge-arc').style.strokeDashoffset = String(314.2 * (1 - v / 100));
      this.text('charge-pct', v >= 100 ? 'MAX' : `${v}%`);
      this.text('charge-tip', this.chargeTip || (v >= 100 ? 'Release — full power!' : 'Hold… release to launch'));
      this.ref('charge-ring').classList.toggle('full', v >= 100);
    }
  }

  /** A shockwave ring and flash that bursts out of the card when its technique fires. */
  castBurst(key) {
    const el = this.buttons[key]?.el;
    if (!el) return;
    const b = document.createElement('span');
    b.className = 'cast-burst';
    el.append(b);
    el.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-6px) scale(1.06)' }, { transform: 'translateY(0) scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.4)' });
    setTimeout(() => b.remove(), 600);
  }

  /** Hit streak: climbs with every landed blow, ranks up, and shatters when Ren is hit or goes quiet. */
  hitStreak(kind) {
    const el = this.ref('hits'); if (!el) return;
    clearTimeout(this.hitsFade);
    if (kind === 'reset' || kind === 'break') {
      const had = this.hits || 0;
      this.hits = 0;
      if (had >= 3 && kind === 'break') { el.classList.remove('pop'); el.classList.add('broken'); this.hitsFade = setTimeout(() => el.classList.remove('on', 'broken'), 650); }
      else el.classList.remove('on', 'broken');
      return;
    }
    this.hits = (this.hits || 0) + 1;
    const n = this.hits;
    this.text('hits-n', String(n));
    const rank = n >= 35 ? 'TRANSCENDENT' : n >= 20 ? 'BRUTAL' : n >= 10 ? 'GREAT' : n >= 5 ? 'GOOD' : '';
    const prev = el.dataset.rank || '';
    el.dataset.rank = rank;
    this.text('hits-rank', rank);
    el.classList.remove('broken');
    el.classList.toggle('on', n >= 2);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    if (rank && rank !== prev) { el.classList.remove('rankup'); void el.offsetWidth; el.classList.add('rankup'); }
    // the streak drains if you stop pressing the attack
    const bar = this.ref('hits-timer'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
    this.hitsFade = setTimeout(() => this.hitStreak('reset'), 4000);
  }

  /** Crosshair hit marker on the foe: four angled ticks that snap in. Gold and larger for counters. */
  hitMarker(pos, crit) {
    const box = this.ref('hitmarks'); if (!box || !pos) return;
    const el = document.createElement('div');
    el.className = 'hm' + (crit ? ' crit' : '');
    el.style.left = pos.x + 'px'; el.style.top = pos.y + 'px';
    el.innerHTML = '<i></i><i></i><i></i><i></i>';
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 420);
  }

  /** Angular kill banner when a boss falls. */
  killBanner(name, sub = 'ELIMINATED', hue = '#ff4655') {
    const el = this.ref('kill'); if (!el) return;
    this.text('kill-name', name || '');
    this.text('kill-sub', sub);
    el.style.setProperty('--kc', hue || '#ff4655');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.killT); this.killT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  clearNumbers() { (this.numEls || []).forEach((e) => e.remove()); this.numEls = []; this.numStack = []; }

  /** Floating damage number over the enemy: colour by technique, bigger and gold on a critical (stagger / counter). */
  damageNumber(amount, key, crit = false) {
    const layer = this.ref('fx-layer') || document.getElementById('game');
    const d = document.createElement('div');
    d.className = `hitnum${crit ? ' crit' : ''}`;
    d.style.setProperty('--hue', crit ? '#ffe27a' : (TECHNIQUES[key]?.color || '#fff'));
    // numbers that land together stack upward and fan out instead of printing over each other
    const now = performance.now();
    this.numStack = (this.numStack || []).filter((t) => now - t < 500).slice(-3);
    const n = this.numStack.length;
    this.numStack.push(now);
    d.style.setProperty('--x', `${(n % 2 ? 1 : -1) * (4 + n * 3) + (Math.random() - 0.5) * 6}vw`);
    d.style.setProperty('--y', `${-n * 2.6}rem`);
    d.style.setProperty('--drift', `${(Math.random() - 0.5) * 60}px`);
    d.textContent = Math.round(amount);
    layer.append(d);
    // never more than four numbers on screen: the newest pushes the oldest out
    this.numEls = (this.numEls || []).filter((e) => e.isConnected);
    this.numEls.push(d);
    while (this.numEls.length > 5) this.numEls.shift().remove();
    setTimeout(() => d.remove(), 1350);
  }

  buildHelp() {
    const rows = Object.entries(TECHNIQUES).map(([k, t]) => `<tr><td><b style="color:${t.color}">${t.name}</b></td><td><kbd>${t.key}</kbd></td><td><span class="row-ico" style="color:${t.color}">${signSVG(k, 34)}</span> ${t.sign}</td><td>${t.cost}</td><td>${t.blurb}</td></tr>`);
    const nm = (k) => TECHNIQUES[k].name;
    rows.push(...COMBOS.map((c) => `<tr><td colspan="2"><b style="color:${c.color}">COMBO · ${c.name}</b></td><td colspan="2">${c.seq.map(nm).join(' → ')}</td><td>${c.text}</td></tr>`));
    $('help-rows').innerHTML = rows.join('');
    const cards = ['red', 'blue', 'guard', 'slash', 'domain'].map((k) => {
      const t = TECHNIQUES[k];
      return `<div class="dojo-card" data-sign="${k}" style="--hue:${t.color}"><mark>${signSVG(k, 56)}</mark><b>${t.name}</b><small>${t.sign}</small></div>`;
    });
    $('dojo-cards').innerHTML = cards.join('');
    const strip = $('sign-strip');
    if (strip) {
      strip.innerHTML = ['guard', 'red', 'slash', 'blue', 'domain'].map((k, i) => {
        const t = TECHNIQUES[k];
        return `<div style="--hue:${t.color};--i:${i}" data-k="${k}" title="${t.sign}">${signSVG(k, 40)}<b>${t.name}</b><small>${t.short || ''}</small><kbd>${t.key === 'Space' ? 'SPC' : t.key}</kbd></div>`;
      }).join('');
      // the strip demonstrates itself: each sign lights up in turn
      let n = 0;
      clearInterval(this.stripTimer);
      this.stripTimer = setInterval(() => {
        if (document.getElementById('intro')?.hidden) return;
        [...strip.children].forEach((c, i) => c.classList.toggle('live', i === n % strip.children.length));
        n++;
      }, 1400);
    }
  }

  buildChapterList() {
    const picks = [
      ['wake', 'Prologue · The Night the Sun Went Out'], ['forestRun', 'Whispering Woods'], ['rival', 'Kagero, the Shadow Heir'], ['beast', 'The Fourfold Beast'],
      ['approach', 'Pilgrim’s Road'], ['warden', 'The Lantern Warden'], ['stairs', 'Stair Wraiths'], ['final', 'The Hollow Abbot'], ['final+', 'Abbot · sealed (practise Domain)'],
    ];
    $('chapter-list').innerHTML = picks.map(([id, name]) => `<button type="button" data-from="${id}">${name}</button>`).join('');
  }

  // ---------------------------------------------------------------- tiny cached DOM writers
  text(id, value) { if (this.cache[id] !== value) { this.cache[id] = value; this.ref(id).textContent = value; } }
  html(id, value) { if (this.cache[id] !== value) { this.cache[id] = value; this.ref(id).innerHTML = value; } }
  width(id, ratio) { const v = Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10; const k = id + 'w'; if (this.cache[k] !== v) { this.cache[k] = v; this.ref(id).style.width = v + '%'; } }
  show(id, on) { const k = id + 'h'; if (this.cache[k] !== on) { this.cache[k] = on; this.ref(id).hidden = !on; } }

  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    const box = $('toasts');
    // never repeat the line already on screen, and never more than two at once: the newest pushes the oldest out
    if ([...box.children].some((c) => c.textContent === text)) { el.remove(); return; }
    box.append(el);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => el.remove(), 1950);
  }

  /**
   * prio 0: enemy taunts (dropped if anything else is being read), 1: story and coaching (queued, never cut off
   * before ~2.6 s), 2: urgent (shown at once).
   */
  say(text, seconds = 4.5, prio = 1) {
    const now = performance.now();
    if (prio === 1) seconds = Math.max(seconds, readTime(text.replace(/^[A-Z][A-Z .'’]{1,20} · /, '')));
    if (this.dialogueOn && now < (this.dlgReadUntil || 0)) {
      if (prio === 0 || prio < (this.dlgPrio ?? 0)) return;
      if (prio === 1) {
        (this.dlgQueue ||= []).push([text, seconds]);
        if (this.dlgQueue.length > 2) this.dlgQueue.shift();
        clearTimeout(this.dlgT);
        this.dlgT = setTimeout(() => { const n = this.dlgQueue.shift(); if (n) { this.dlgReadUntil = 0; this.say(n[0], n[1], 1); } }, this.dlgReadUntil - now);
        return;
      }
    }
    this.dlgPrio = prio;
    this.dlgReadUntil = now + Math.min(seconds, Math.max(2.6, Math.min(readTime(text), 4.2))) * 1000;
    this.sayNow(text, seconds);
  }
  clearDialogue() { this.dlgQueue = []; clearTimeout(this.dlgT); this.dialogueUntil = 0; this.dlgReadUntil = 0; }

  sayNow(text, seconds) {
    // "WHO · line": the speaker becomes a small label above the line, like a film subtitle
    const m = /^([A-Z][A-Z .'’]{1,20}) · (.+)$/.exec(text);
    const el = $('dialogue');
    el.textContent = '';
    if (m) { const who = document.createElement('b'); who.className = 'who'; who.textContent = m[1]; el.append(who, m[2]); } else el.textContent = text;
    $('dialogue').hidden = false;
    this.dialogueOn = true;
    this.dialogueUntil = performance.now() + seconds * 1000;
  }

  caption(text) {
    const el = $('caption');
    el.textContent = '[' + text + ']';
    el.hidden = false;
    clearTimeout(this.capT);
    this.capT = setTimeout(() => { el.hidden = true; }, 1700);
  }

  titleCard(ch) {
    const en = ch.kind === 'boss' ? ENEMIES[ch.enemy] : null;
    const el = $('title-card');
    el.classList.toggle('boss', !!en);
    el.style.setProperty('--boss-hue', en?.hue || '#e4503a');
    const place = (PLACES[ch.id]?.place || '').toUpperCase(), kick = ACTS[ACT_OF[ch.id]]?.kicker || `LEVEL ${ch.level}`;
    $('tc-level').textContent = en ? `${place} · ${en.element}` : (place && place !== ch.title.toUpperCase() ? `${kick} · ${place}` : kick);
    $('tc-title').textContent = ch.title;
    $('tc-kanji').textContent = en?.kanji || '';
    $('tc-epithet').textContent = en?.epithet || '';
    $('tc-emblem').innerHTML = en ? EMBLEM[ch.enemy] || '' : '';
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    // the dialogue line waits until the card has faded, so the two never overprint each other
    document.body.classList.add('card-on'); clearTimeout(this.cardT);
    this.cardT = setTimeout(() => document.body.classList.remove('card-on'), en ? 2300 : 3000);
  }

  markSeen(key) { this.seen.add(key); try { localStorage.setItem('domain2-seen', JSON.stringify([...this.seen])); } catch { /* ignore */ } }
  resetSeen() { this.seen.clear(); try { localStorage.removeItem('domain2-seen'); } catch { /* ignore */ } }

  flashAbility(key) { const b = this.buttons[key]?.el; if (!b) return; b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); }

  setCastCue(key) {
    const t = TECHNIQUES[key];
    const domain = key === 'domain';
    if (!domain) return; // ordinary techniques speak through the hands and the hit; only the ultimate gets a banner
    this.castCue = { tag: domain ? 'ULTIMATE TECHNIQUE' : 'CURSED TECHNIQUE', title: domain ? 'Forbidden Boundary' : t.name, hint: domain ? 'SHRINE OF THE BROKEN SKY' : '', until: performance.now() + (domain ? 900 : 560), cls: domain ? 'domain' : '' };
  }

  // ---------------------------------------------------------------- overlays
  showBoon(offer, pick) {
    $('boon-cards').innerHTML = offer.map((id, i) => {
      const b = BOONS.find((x) => x.id === id);
      return `<button type="button" class="boon-card" data-i="${i}" aria-label="${b.name}: ${b.text} (key ${i + 1})"><kbd>${i + 1}</kbd><strong>${b.name}</strong><span>${b.text}</span></button>`;
    }).join('');
    $('boon-cards').querySelectorAll('button').forEach((el) => el.addEventListener('click', () => pick(+el.dataset.i)));
    $('boon').hidden = false;
    $('boon-cards').querySelector('button')?.focus({ preventScroll: true });
  }
  hideBoon() { $('boon').hidden = true; }

  /** The final choice at the bell: two cards, each chosen by its sign, its key or a tap. */
  showChoice(choice, pick) {
    $('choice-kicker').textContent = choice.kicker;
    $('choice-title').textContent = choice.title;
    const m = /^([A-Z]+) · (.+)$/.exec(choice.text);
    $('choice-text').innerHTML = m ? `<b class="who">${m[1]}</b> “${m[2]}”` : choice.text;
    $('choice-cards').innerHTML = choice.options.map((o, i) => `<button type="button" class="boon-card choice-card" data-i="${i}" aria-label="${o.name}: ${o.text} (key ${o.key}, or ${o.sign.toLowerCase()} sign)"><kbd>${o.key}</kbd><span class="choice-sign" style="--hue:${TECHNIQUES[o.pick].color}">${signSVG(o.pick, 40)}<small>${o.sign}</small></span><strong>${o.name}</strong><span>${o.text}</span></button>`).join('');
    $('choice-cards').querySelectorAll('button').forEach((el) => el.addEventListener('click', () => pick(+el.dataset.i)));
    $('choice').hidden = false;
    $('choice-cards').querySelector('button')?.focus({ preventScroll: true });
  }
  hideChoice() { $('choice').hidden = true; }

  showEnd(kind, g, data) {
    $('end').hidden = false;
    if (kind === 'won') {
      const s = data;
      $('end-kicker').textContent = s.endingName ? `DAWN · ENDING: ${s.endingName.toUpperCase()}` : 'DAWN';
      $('end-title').innerHTML = `<span class="rank">${s.rank.rank}</span>`;
      $('end-text').textContent = s.endingText ? `${s.endingText} ${s.rank.text}` : s.rank.text;
      // three numbers that matter, the charms you carried home, and one quiet line for the rest
      const time = Math.floor(s.time / 60) + ':' + String(Math.floor(s.time % 60)).padStart(2, '0');
      const charms = [...document.querySelectorAll('#belt .charm.on')].map((c) => `<i style="--hue:${c.style.getPropertyValue('--hue')}">${c.textContent}</i>`).join('');
      $('end-grid').innerHTML = `<div class="hero-stat"><b>${s.score.toLocaleString()}</b><small>${s.newBest ? '★ NEW BEST' : 'SCORE'}</small></div>`
        + `<div><b>${time}</b><small>TIME</small></div><div><b>${s.perfects}</b><small>PERFECT BLOCKS</small></div>`
        + (charms ? `<div class="end-charms">${charms}<small>SEALS CARRIED HOME</small></div>` : '')
        + `<p class="end-line">${s.hits} hits taken · ${g.lives} lives kept${s.domainBonus ? ' · Domain finish' : ''}${s.endingsFound ? ` · ${s.endingsFound}/2 endings` : ''}</p>`;
      $('restart').firstChild.textContent = 'Walk the road again ';
      $('retry-chapter').hidden = true;
    } else {
      $('end-kicker').textContent = 'THE CURSE HOLDS';
      $('end-title').textContent = 'You fall.';
      $('end-text').textContent = 'The bell stays silent. Press R to climb again.';
      $('end-grid').innerHTML = `<div><b>${g.score.toLocaleString()}</b><small>SCORE</small></div><div><b>${g.chapter?.title ?? ''}</b><small>FELL AT</small></div>`;
      $('restart').firstChild.textContent = 'Start over ';
      $('retry-chapter').hidden = !g.chapter?.id || g.chapter.id === 'train';
      if (!$('retry-chapter').hidden) $('end-text').textContent = 'The bell stays silent. Press C to retry this chapter, or R to climb from the start.';
      if (g.lastHitBy?.attack) $('end-text').textContent = `${g.lastHitBy.attack} landed the last blow. ${g.lastHitBy.hint ? g.lastHitBy.hint + '. ' : ''}Press C to retry this chapter, or R to climb from the start.`;
    }
    if (!g.demo) setupEnd({ score: kind === 'won' ? data.score : g.score, seconds: kind === 'won' ? data.time : Math.max(0, g.t - (g.run?.startedAt || 0)), difficulty: g.difficulty, ending: kind === 'won' ? data.ending : '' });
    else hideBoard();
    ($('retry-chapter').hidden ? $('restart') : $('retry-chapter')).focus({ preventScroll: true });
  }
  hideEnd() { $('end').hidden = true; hideBoard(); }

  /** A life was lost: say what landed the blow, how to answer it, where you restart and how many lives remain. */
  fallen(f) {
    const by = f?.by;
    $('fallen-title').textContent = by?.attack ? `${by.attack}${by.by ? ` · ${by.by.split(',')[0]}` : ''}` : 'Your guard broke';
    $('fallen-text').textContent = `${by?.hint ? `${by.hint}. ` : ''}Back to the start of ${f?.chapter || 'this chapter'} — your score returns to the checkpoint.`;
    $('fallen-lives').innerHTML = [0, 1, 2].map((i) => `<i class="${i < (f?.lives ?? 0) ? 'on' : ''}">♥</i>`).join('') + `<span>${f?.lives ?? 0} ${f?.lives === 1 ? 'life' : 'lives'} left</span>`;
    const el = $('fallen');
    el.hidden = false;
    document.body.classList.add('fell');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.fallenT);
    this.fallenT = setTimeout(() => { el.hidden = true; document.body.classList.remove('fell'); }, 4200);
  }

  // ---------------------------------------------------------------- per frame
  update(stage, now) {
    const g = this.game;
    const active = g.status !== 'idle' && g.status !== 'won' && g.status !== 'defeat';
    if (this.cache.inrun !== active) { this.cache.inrun = active; document.body.classList.toggle('in-run', active); }
    this.show('combat-ui', active && g.status !== 'story' && g.status !== 'down');
    this.show('run-hud', g.status !== 'idle' && g.status !== 'story');
    if (this.dialogueOn && now > this.dialogueUntil) { this.dialogueOn = false; this.ref('dialogue').hidden = true; }
    if (!active) { this.show('route', false); if (this.cache.routeOn) { this.cache.routeOn = false; document.body.classList.remove('route-on'); } this.show('boss-ui', false); this.show('foe-tag', false); this.show('cue', false); this.show('coach', false); this.show('move-button', false); return; }

    const ch = g.chapter;
    this.text('level-line', `LEVEL ${ch.level} / ${ch.title.toUpperCase()}`);
    this.text('run-line', `${'♥'.repeat(Math.max(0, g.lives))}${'♡'.repeat(Math.max(0, 3 - g.lives))}  ·  ${g.score.toLocaleString()} PTS`);
    this.text('boon-line', [...g.fragments.map((f) => `\u25C6 ${f.toUpperCase()} FRAGMENT`), ...g.boons.map((id) => BOONS.find((b) => b.id === id).name)].join(' · '));
    const cine = g.status === 'execution' || g.status === 'down';
    if (this.cache.cine !== cine) { this.cache.cine = cine; document.body.classList.toggle('cine', cine); }
    const hush = cine || g.status === 'finisher' || g.status === 'story'; // chips, tutorial cards and status read-outs step aside
    if (this.cache.hush !== hush) { this.cache.hush = hush; document.body.classList.toggle('hush', hush); }
    // lanes + dodge buttons (only meaningful in boss fights)
    const lanes = g.status === 'fight' && ch.kind === 'boss';
    this.show('lanes', lanes);
    this.show('dodge-left', lanes);
    this.show('dodge-right', lanes);
    if (lanes) {
      const danger = g.telegraph?.lanes || [];
      const lk = g.lane + '|' + danger.join(',');
      if (this.cache.lanes !== lk) {
        this.cache.lanes = lk;
        [...this.ref('lanes').children].forEach((el, i) => { el.className = `${i - 1 === g.lane ? 'you' : ''}${danger.includes(i - 1) ? ' danger' : ''}`; });
      }
    }
    // skip hint during an execution, once allowed
    const ex = g.exec;
    this.show('exec-skip', !!(ex && !ex.wait && ex.input && ex.time >= ex.def.protect));

    // vitals
    this.width('health-fill', g.health / g.stats.maxHealth);
    this.width('health-ghost', g.health / g.stats.maxHealth);
    this.width('energy-fill', g.energy / 100);
    document.body.classList.toggle('low-hp', g.status === 'fight' && g.health / g.stats.maxHealth < 0.3);
    this.text('health-val', `${Math.ceil(g.health)} / ${Math.round(g.stats.maxHealth)}`);
    this.text('energy-val', `${Math.floor(g.energy)} / 100`);

    // abilities
    for (const [key, b] of Object.entries(this.buttons)) {
      const tech = TECHNIQUES[key];
      const left = g.cooldownLeft(key);
      const total = tech.cooldown * g.stats.cdMul;
      const drill = ch.kind === 'tutorial';
      const locked = drill ? key !== g.lesson : key === 'domain' ? ch.kind !== 'boss' : false;
      const ready = drill ? key === g.lesson && g.status === 'fight' && (key === 'domain' || !g.blockedReason(key)) : !locked && !g.blockedReason(key) && g.status === 'fight';
      const sc = left > 0 ? Math.min(1, left / total) : 0;
      const k = key + 'c';
      if (this.cache[k] !== Math.round(sc * 100)) { this.cache[k] = Math.round(sc * 100); b.cd.style.transform = `scaleY(${sc})`; }
      const own = Math.max(0, (g.cd[key] || 0) - g.t); // the card's own cooldown; the short global cooldown only sweeps
      const onCd = own > 0.05;
      const sub = onCd ? own.toFixed(1) + 's' : key === 'domain' ? (drill ? (ready ? 'TRY IT' : '') : locked ? 'BOSSES' : g.sealFull ? 'READY' : `${Math.min(7, g.streak)}/7`) : `${tech.cost}`;
      if (this.cache[key + 's'] !== sub) { this.cache[key + 's'] = sub; b.sub.textContent = sub; }
      const m = onCd ? 'cd' : key === 'domain' ? 'seal' : 'cost';
      if (b.sub.dataset.m !== m) b.sub.dataset.m = m;
      const short = !locked && !onCd && g.energy < tech.cost;
      const cls = `ability${ready ? ' ready' : ''}${locked ? ' locked' : ''}${short ? ' short' : ''}${(key === 'domain' || drill) && ready ? ' pulse-ready' : ''}`;
      if (b.el.dataset.cls !== cls) { b.el.dataset.cls = cls; b.el.className = cls; b.el.setAttribute('aria-disabled', String(locked || short || onCd)); }
      if (key === 'domain') b.pips.forEach((p, i) => p.classList.toggle('on', i < g.streak));
    }

    // boss bar
    const isBoss = ch.kind === 'boss' && g.foe && g.status !== 'down';
    this.show('boss-ui', isBoss && g.status !== 'execution');
    if (isBoss) {
      const en = ENEMIES[g.foe.key];
      this.text('enemy-name', g.foe.name);
      const rounds = en.rounds ?? en.phaseNames.length;
      this.text('enemy-phase', rounds > 1 ? `${en.element ? en.element + ' · ' : ''}ROUND ${['I', 'II', 'III'][g.phase - 1]} OF III` : `${en.element ? en.element + ' · ' : ''}${(en.phaseNames?.[g.phase - 1] || 'ONE ROUND')}`);
      if (this.cache.bossHue !== en.hue) { this.cache.bossHue = en.hue; this.ref('boss-ui').style.setProperty('--boss-hue', en.hue || '#ff5a3a'); }
      this.updatePips(g.phase, Math.max(rounds, en.phaseNames?.length || 1)); // one round, still three phases: the pips show which
      this.width('boss-fill', g.foe.hp / g.foe.max);
      this.width('boss-ghost', g.foe.hp / g.foe.max);
      const hasShield = g.foe.shieldMax > 0 && g.foe.shield > 0;
      this.show('shield-wrap', hasShield);
      if (hasShield) this.width('shield-fill', g.foe.shield / g.foe.shieldMax);
      const pz = g.foe.poiseMax > 0;
      this.show('poise-wrap', pz);
      if (pz) {
        const broken = g.foe.breakUntil > g.t;
        this.width('poise-fill', broken ? Math.max(0, (g.foe.breakUntil - g.t) / 6.5) : g.foe.poise / g.foe.poiseMax);
        const pc = broken ? 'poise-row broken' : 'poise-row';
        if (this.cache.pc !== pc) { this.cache.pc = pc; this.ref('poise-wrap').className = pc; }
      }
      let note = '';
      if (g.executionReady) note = 'EXECUTION READY'; // the full instruction lives in the execution panel; don't repeat it here
      else if (g.foe.read && g.t < g.foe.read.until) note = '\u25C9 HE IS READING YOU — change your ritual';
      else if (g.foe.breakUntil > g.t) note = 'POISE BROKEN — strike now!';
      else if (g.status === 'execution') note = '';
      else if (g.hollowed && g.status === 'fight') note = g.sealFull ? 'SEAL FULL — make the circle sign ◯ (Space)' : 'The Hollow cannot die by hand. Fill the Seal: land 7 techniques in a row.';
      else if (hasShield) note = 'Shield up · Singularity and Sever break it';
      else if (g.foe.staggerUntil > g.t) note = 'STAGGERED — strike now!';
      else if (g.foe.key === 'abbot' && g.sealFull && !g.domainActive) note = 'Seal full — Domain ready';
      this.text('boss-note', note);
    }

    // foe tag (wraiths / wisp)
    const wr = ch.kind === 'waves' && g.wave?.wr;
    const pos = wr ? stage.projectFoe() : null;
    this.show('foe-tag', !!(wr && pos));
    if (wr && pos) {
      const def = WRAITHS[wr.kind];
      const tag = this.ref('foe-tag');
      const px = Math.round(pos.x), py = Math.round(Math.max(70, pos.y));
      if (this.cache.fx !== px) { this.cache.fx = px; tag.style.left = px + 'px'; }
      if (this.cache.fy !== py) { this.cache.fy = py; tag.style.top = py + 'px'; }
      this.text('foe-name', def.name.toUpperCase());
      this.width('foe-hp', wr.hp / wr.max);
      this.show('foe-shield-wrap', wr.shieldMax > 0 && wr.shield > 0);
      this.width('foe-shield', wr.shieldMax ? wr.shield / wr.shieldMax : 0);
      this.text('foe-hint', wr.shield > 0 ? def.tag : '');
      const fs = wr.shield > 0 ? 'blue' : 'red';
      if (this.cache.foesign !== fs) { this.cache.foesign = fs; const el = this.ref('foe-sign'); el.style.setProperty('--hue', TECHNIQUES[fs].color); el.innerHTML = `${signSVG(fs, 34)}<span>${TECHNIQUES[fs].name} · ${TECHNIQUES[fs].key}</span>${wr.shield > 0 ? `<span>or ${TECHNIQUES.slash.name} · 4</span>` : ''}`; }
    }

    this.updateCue(g, now);
    this.updateJourney(g);
    const fade = !!g.telegraph || g.status === 'finisher';
    if (this.cache.dlgfade !== fade) { this.cache.dlgfade = fade; this.ref('dialogue').classList.toggle('faded', fade); }
    if (this.cache.threat !== !!g.telegraph) { this.cache.threat = !!g.telegraph; document.body.classList.toggle('threat', !!g.telegraph); }
    this.setDanger(g.telegraph ? Math.max(0, Math.min(1, (g.t - g.telegraph.start) / Math.max(0.01, g.telegraph.end - g.telegraph.start))) : (ch.kind === 'waves' && g.wave?.warned ? 0.7 : 0));
    this.updateCoach(g);
    this.updateRoute(g);
    this.show('move-button', g.status === 'gate');
    if (this.dialogueOn && now > this.dialogueUntil) { this.dialogueOn = false; this.ref('dialogue').hidden = true; }
  }

  /** Screen-space feedback when the player is struck: claw slashes, edge flash, damage number. */
  hitFx({ dmg = 10 } = {}) {
    const l = this.ref('fx-layer');
    l.classList.remove('hit'); void l.offsetWidth; l.classList.add('hit');
    const n = dmg > 26 ? 4 : dmg > 16 ? 3 : 2;
    const flip = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i');
      c.className = 'claw';
      c.style.setProperty('--r', `${flip * (28 + Math.random() * 14)}deg`);
      c.style.top = `${22 + i * 15 + Math.random() * 8}%`;
      c.style.left = `${-6 + Math.random() * 14 + i * 6 * flip}%`;
      c.style.animationDelay = `${i * 45}ms`;
      l.append(c);
      setTimeout(() => c.remove(), 900);
    }
    const d = document.createElement('b');
    d.className = 'dmg';
    d.textContent = `-${Math.round(dmg)}`;
    l.append(d);
    setTimeout(() => d.remove(), 1100);
  }

  /** Burst when the Shield catches a strike. */
  blockFx(perfect) {
    const l = this.ref('fx-layer');
    const r = document.createElement('i');
    r.className = `shield-ring${perfect ? ' perfect' : ''}`;
    l.append(r);
    setTimeout(() => r.remove(), 800);
    const t = document.createElement('b');
    t.className = `block-word${perfect ? ' perfect' : ''}`;
    t.textContent = perfect ? 'PERFECT' : 'BLOCK';
    l.append(t);
    setTimeout(() => t.remove(), 900);
  }

  /** Red edge pressure that builds as a strike approaches. */
  setDanger(v) {
    const q = Math.round(v * 50) / 50;
    if (this.cache.danger !== q) { this.cache.danger = q; this.ref('fx-layer').style.setProperty('--danger', q); }
  }

  /** Defeat banner shown over the boss-death cinematic. */
  showDefeat(ch, g, wait = null) {
    const en = ch?.enemy ? ENEMIES[ch.enemy] : null;
    this.ref('defeat').style.setProperty('--boss-hue', en?.hue || '#ff5a3a');
    const d = ch?.defeat;
    if (!d) return;
    const executed = g?.executedBoss && g.lastExecution;
    const grade = g?.lastGrade;
    clearTimeout(this.defeatT);
    this.defeatT = setTimeout(() => {
      this.ref('defeat-kanji').textContent = d.kanji;
      this.ref('defeat-title').textContent = executed ? g.lastExecution.name.toUpperCase() : d.title;
      this.ref('defeat-sub').textContent = executed ? `${g.lastExecution.cls === 'elemental' ? 'Elemental execution' : 'Standard finisher'} · ${g.lastExecution.quality} ritual${g.fragments.includes('lightning') ? ' · Lightning Fragment' : ''}` : 'The way forward opens';
      this.show('defeat-grade', !!grade);
      if (grade) {
        this.ref('grade-letter').textContent = grade.letter;
        this.ref('grade-letter').dataset.g = grade.letter;
        this.ref('grade-parts').innerHTML = grade.parts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
      }
      this.ref('defeat').hidden = false;
    }, wait ?? (executed ? 400 : 900));
  }

  execStart(p) {
    this.hideDefeat();
    this.toast(p.name, 'good');
  }

  evadeFx(perfect) {
    const l = this.ref('fx-layer');
    const t = document.createElement('b');
    t.className = `block-word evade${perfect ? ' perfect' : ''}`;
    t.textContent = perfect ? 'PERFECT DODGE' : 'EVADED';
    l.append(t);
    setTimeout(() => t.remove(), 900);
  }
  hideDefeat() {
    clearTimeout(this.defeatT);
    this.ref('defeat').hidden = true;
  }

  updateJourney(g) {
    const at = JOURNEY.findIndex((j) => j.ids.includes(g.chapter?.id));
    if (this.cache.journey === at) return;
    this.cache.journey = at;
    const ol = this.ref('journey');
    if (!ol.children.length) ol.innerHTML = JOURNEY.map((j) => `<li><i></i><span>${j.name}</span></li>`).join('');
    [...ol.children].forEach((li, i) => { li.className = i < at ? 'done' : i === at ? 'now' : ''; });
  }

  updatePips(phase, count) {
    const k = phase + '/' + count;
    if (this.cache.pips === k) return;
    this.cache.pips = k;
    if (!this.pipEls) this.pipEls = [...this.ref('boss-pips').children];
    this.pipEls.forEach((p, i) => { p.hidden = i >= count; p.classList.toggle('on', i < phase); });
  }

  updateCue(g, now) {
    let cue = null;
    this.cueAction = null;
    const ex = g.exec;
    if (ex?.wait) {
      const T = TECHNIQUES[ex.wait.sign];
      const left = Math.max(0, (ex.wait.closes - g.t) / (ex.wait.closes - ex.wait.opens));
      const perfect = g.t <= ex.wait.perfectUntil;
      cue = { tag: ex.def.name.toUpperCase(), title: 'Finish the ritual', hint: perfect ? 'NOW — perfect window' : 'Quickly — he is breaking free', cls: perfect ? 'exec perfect' : 'exec', line: left,
        sign: ex.wait.sign, signLabel: `${T.name} · ${T.key}`, signNote: '', button: `${T.name} · ${T.key}`, action: ex.wait.sign };
    } else if (g.status === 'execution') cue = null;
    else if (g.executionReady) {
      const left = Math.max(0, Math.min(1, (g.foe.breakUntil - g.t) / 6.5));
      cue = { tag: 'HE IS OPEN', title: 'Execute him', hint: 'Show Shield ✊ before the bar runs out', cls: 'exec', line: left,
        sign: 'guard', signLabel: `${TECHNIQUES.guard.name} · 3`, signNote: '', button: 'Execute · 3', action: 'guard' };
    } else if (g.status === 'finisher') cue = { tag: 'FORBIDDEN SEAL', title: 'Shatter', hint: '', cls: 'domain' };
    else if (g.domainActive && !g.domainBound && g.chapter.id !== 'final') cue = { tag: 'THE FORBIDDEN BOUNDARY', title: 'Opening…', hint: 'Vulnerable — a hit now breaks it', cls: 'domain' };
    else if (g.domainActive) cue = { tag: 'ULTIMATE TECHNIQUE', title: 'Forbidden Boundary', hint: 'SHRINE OF THE BROKEN SKY', cls: 'domain' };
    else if (g.telegraph) {
      const a = ATTACKS[g.telegraph.key];
      const { start, end } = g.telegraph;
      const ctr = a.counter || 'guard';
      const T = TECHNIQUES[ctr];
      // the boss brain says why it chose this attack, so its learning is visible and counter-playable
      const tag = g.telegraph.reason ? `READ: ${g.telegraph.reason.toUpperCase()}` : g.telegraph.source === 'adaptive' ? 'HE HAS READ YOU' : 'INCOMING';
      cue = ctr === 'dodge'
        ? { tag, title: a.name, hint: a.hint, cls: 'warn', line: Math.max(0, (end - g.t) / (end - start)) }
        : { tag, title: a.name, hint: a.hint, cls: 'warn', line: Math.max(0, (end - g.t) / (end - start)),
          sign: ctr, signLabel: `${T.name} · ${T.key}`, signNote: ctr === 'guard' ? 'cast late = perfect' : '' };
    } else if (g.chapter.kind === 'waves' && g.wave?.active && g.wave.warned && g.t < g.wave.biteAt) {
      cue = { tag: 'IT LUNGES', title: 'Block!', hint: '', cls: 'warn', sign: 'guard', signLabel: `${TECHNIQUES.guard.name} · 3`, signNote: 'cast late = perfect' };
    } else if (g.status === 'gate') cue = { tag: 'THE PATH OPENS', title: 'Run', hint: 'W · tap Run · any hand sign', cls: 'good' };
    else if (this.castCue && now < this.castCue.until) cue = this.castCue;

    this.show('cue', !!cue);
    if (!cue) return;
    const sg = cue.sign ? `${cue.sign}|${cue.signLabel}|${cue.signNote || ''}` : '';
    if (this.cache.cuesign !== sg) {
      this.cache.cuesign = sg;
      const box = this.ref('cue-sign');
      box.hidden = !cue.sign;
      if (cue.sign) {
        box.style.setProperty('--hue', TECHNIQUES[cue.sign].color);
        box.innerHTML = `${signSVG(cue.sign, 64)}<b>SHOW</b><em>${cue.signLabel}</em>${cue.signNote ? `<small>${cue.signNote}</small>` : ''}`;
      }
    }
    this.text('cue-tag', cue.tag);
    this.text('cue-title', cue.title);
    this.text('cue-hint', cue.hint || '');
    const cls = `cue ${cue.cls || ''}${cue.sign ? ' has-sign' : ''}`;
    if (this.cache.cuecls !== cls) { this.cache.cuecls = cls; this.ref('cue').className = cls; }
    this.show('cue-line', cue.line !== undefined);
    if (cue.line !== undefined) { const lv = Math.round(cue.line * 200) / 200; if (this.cache.cueline !== lv) { this.cache.cueline = lv; this.ref('cue-line').style.transform = `scaleX(${lv})`; } }
    this.show('finisher-button', !!cue.button);
    if (cue.button) {
      this.cueAction = cue.action || 'finisher';
      const label = cue.button === true ? 'Cross the seal · F' : cue.button;
      if (this.cache.cuebtn !== label) { this.cache.cuebtn = label; this.ref('finisher-button').textContent = label; }
    }
  }

  /**
   * The finishing route for the current boss, as live steps (done / now / later), plus the combo the player can
   * complete right now from their last technique. Always on in boss fights, so "how do I end this?" never needs a guess.
   */
  /** Status of the cloud tactician (OpenRouter) and the habit its last plan targets. */
  setTactician(t, plan) {
    const box = document.getElementById('route-ai');
    if (!box) return;
    if (plan) this.tacticianRead = plan.insight || '';
    box.dataset.state = t.status;
    const label = { online: 'AI TACTICIAN · ONLINE', thinking: 'AI TACTICIAN · PLANNING…', offline: 'AI TACTICIAN · OFFLINE (local brain)', checking: 'AI TACTICIAN' }[t.status] || 'AI TACTICIAN';
    document.getElementById('route-ai-state').textContent = t.status === 'online' && t.lastMs ? `${label} · ${(t.lastMs / 1000).toFixed(1)}s` : label;
    document.getElementById('route-ai-read').textContent = this.tacticianRead ? `Read: ${this.tacticianRead}` : '';
  }

  updateRoute(g) {
    const ch = g.chapter, foe = g.foe;
    const on = ch?.kind === 'boss' && foe && g.status === 'fight' && !g.executionReady && !((g.introUntil || 0) > g.t); // the execution cue speaks for itself
    this.show('route', on);
    if (this.cache.routeOn !== on) { this.cache.routeOn = on; document.body.classList.toggle('route-on', on); }
    if (!on) return;
    const sg = (k) => `<i class="rk" style="--hue:${TECHNIQUES[k].color}">${TECHNIQUES[k].name} <kbd>${TECHNIQUES[k].key === 'Space' ? 'SPC' : TECHNIQUES[k].key}</kbd></i>`;
    const hpr = foe.hp / foe.max;
    const broken = foe.breakUntil > g.t;
    const seal = `${Math.min(7, g.streak)}/7`;
    let steps;
    if (foe.key === 'rival') {
      steps = [
        [hpr <= 0.3, `Wear him under 30% health <em>${Math.round(hpr * 100)}%</em>`],
        [broken || g.status === 'execution', 'Break his poise: empty the gold bar with combos and perfect blocks'],
        [g.status === 'execution', `Then show ${sg('guard')} or ${sg('slash')} to start his execution, and follow the prompt`],
      ];
    } else if (foe.key === 'abbot') {
      steps = [
        [g.hollowed, `Wear him down until he turns Hollow <em>${Math.round(hpr * 100)}%</em>`],
        [g.sealFull || g.domainActive, `Fill the Seal: land 7 techniques in a row <em>${seal}</em>`],
        [g.domainActive && g.hollowed, `Cast the ${sg('domain')} (circle: thumb tip on index tip). It shatters him`],
      ];
    } else {
      steps = [
        [broken, 'Break his poise (gold bar): stagger = ×1.5 damage'],
        [g.sealFull || g.domainActive, `Fill the Seal: land 7 techniques in a row <em>${seal}</em>`],
        [false, `Cast the ${sg('domain')} to bind him, then finish him`],
      ];
    }
    const cur = steps.findIndex(([done]) => !done);
    // only the step you are on is shown; the panel speaks up when it changes, then fades back out of the way
    const now = performance.now();
    if (this.routeStep !== `${foe.key}:${cur}`) { this.routeStep = `${foe.key}:${cur}`; this.routeFresh = now; }
    const html = steps.map(([done, txt], i) => `<li class="${done ? 'done' : i === cur ? 'now' : ''}">${txt}</li>`).join('');
    this.html('route-steps', html);
    this.text('route-boss', ENEMIES[foe.key]?.name?.split(',')[0] || '');
    // combo: the last technique starts a chain, the next one completes it
    let combo = '';
    const last = g.chain?.[g.chain.length - 1];
    if (last && g.status === 'fight') {
      const c = COMBOS.find((c) => c.seq[0] === last.key && g.t - last.t < c.window && (g.comboCd?.[c.id] || 0) <= g.t && (!c.needsBlock || g.lastBlockAt >= last.t));
      if (c) combo = `<b>COMBO NOW</b> ${sg(c.seq[1])} → <strong style="color:${c.color}">${c.name}</strong><span class="tl" style="--k:${(Math.round(Math.max(0, 1 - (g.t - last.t) / c.window) * 10) / 10).toFixed(1)}"></span>`;
    }
    this.show('route-combo', !!combo);
    this.html('route-combo', combo);
    const quiet = !combo && now - (this.routeFresh || 0) > 6000;
    if (this.cache.routeQuiet !== quiet) { this.cache.routeQuiet = quiet; $('route').classList.toggle('quiet', quiet); }
  }

  updateCoach(g) {
    let key = null;
    const ch = g.chapter;
    if (ch.kind === 'tutorial') key = g.lesson === 'done' ? null : `drill:${g.lesson}`;
    else if (g.status === 'gate') key = 'gate';
    else if (ch.kind === 'waves' && g.wave?.wr) key = g.wave.wr.kind === 'armored' ? 'armored' : 'wraith';
    else if (ch.id === 'final') key = g.hollowed ? 'hollow' : g.streak >= 3 || g.stageTime > 18 ? 'seal' : null;
    const drill = key?.startsWith('drill:');
    if (key && !drill && this.seen.has(key)) key = null;
    if (key && !drill && this.coachKey !== key) {
      clearTimeout(this.coachT);
      this.coachT = setTimeout(() => { this.markSeen(key); this.coachHide = true; }, 9000);
      this.coachHide = false;
    }
    if (key !== this.coachKey) { this.coachKey = key; this.coachHide = false; }
    const on = !!key && !this.coachHide && (drill || !g.telegraph);
    this.show('coach', on);
    document.getElementById('coach')?.classList.toggle('drill', !!drill);
    if (on && drill) {
      const k = key.slice(6), d = DRILL_COACH[k], t = TECHNIQUES[k];
      const i = ['red', 'blue', 'slash', 'guard', 'domain'].indexOf(k);
      this.text('coach-step', `TRAINING · ${i + 1} / 5`);
      this.html('coach-title', `<span class="drill-ico" style="--hue:${t.color}">${signSVG(k, 46)}</span>${t.name}`);
      this.html('coach-text', `<b>${d.sign}</b> · or <kbd>${d.key}</kbd> / tap the card<br>${d.does}<span class="drill-dots">${[0, 1, 2, 3, 4].map((j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('')}</span>`);
    } else if (on) {
      const c = COACH[key];
      this.text('coach-step', c.step);
      this.text('coach-title', c.title);
      this.html('coach-text', c.text);
    }
  }
}
