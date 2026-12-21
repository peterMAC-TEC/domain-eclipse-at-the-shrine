// =====================================================================================
// DOMAIN — procedural audio (WebAudio only, zero asset files).
//
// Signal flow:
//   music voices -> musicDuck -> musicBus -> master
//   sfx voices   -> sfxBus                 -> master
//   reverb sends (musicSend / sfxSend) -> revIn -> ConvolverNode(generated IR) -> wet -> master
//   master -> compressor -> limiter -> out -> destination        (peak ~ -3 dB, no clipping)
//
// PUBLIC API (existing, unchanged contracts):
//   unlock()                    async; call from a user gesture (creates/resumes the context)
//   setVolumes({master,music,sfx}) / setMuted(bool) / applyVolumes()
//   setIntensity(0..3)          0 calm, 1 fight, 2 boss, 3 climax (modulates every music layer)
//   tick(dt)                    call every frame; drives the lookahead music scheduler
//   play(type, arg)             types: cast(red|blue|slash|guard|domain) telegraph hit block(arg.perfect)
//                               impact shieldBreak wraithSpawn wraithDown biteWarn phase bossDown finisher
//                               shatter landing bell chapter retry defeat boon sealReady fail ui win
//   speak(text), caption(text), audio.captions = (text)=>void
//   low-level (kept): tone, hiss, bell, taiko, pluck
//
// NEW API (wire up from main.js when ready; all are safe no-ops before unlock()):
//   setTheme(name)   'title' 'village' 'forest' 'beast' 'rival' 'warden' 'abbot' 'final' 'victory'
//                    (cross-fades tempo / root / scale / instrument weights; returns nothing)
//   getTheme()       current theme name
//   handSeal()       cloth rustle + tiny wood clack  (also play('seal'))
//   substitute()     poof + wood log clack            (also play('substitute'))
//   cloneAppear(n=4) several quick poofs              (also play('cloneAppear'))
//   cloneDispel()    soft pop + falling shimmer       (also play('cloneDispel'))
//   roar()           beast roar                       (also play('roar'))
//   charge(dur=1)    rasengan/chidori style charge-up (also play('charge'))
//   eyeFlash()       short high shimmer (sharingan)   (also play('eyeFlash'))
//   stinger(kind)    story beats: 'reveal' | 'betrayal' | 'dawn'   (also play('stinger', kind))
//   uiClick() / uiHover()   wood ticks                (also play('ui') / play('ui','hover'))
//   victory()        fanfare                          (alias of play('win'))
//   duck(depth=0.45, hold=0.3, release=0.9)  momentarily lowers the music under big sfx
// =====================================================================================

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const D4 = 293.66;
const SCALES = {
  hirajoshi: [0, 2, 3, 7, 8],
  insen: [0, 1, 5, 7, 10],
  miyako: [0, 1, 5, 7, 8],
  yo: [0, 2, 5, 7, 9],
};

// w = instrument weights. root = semitones above D4.
const THEMES = {
  title:   { bpm: 58,  root: 0,  scale: 'hirajoshi', w: { drone: 0.9, taiko: 0.45, flute: 1.0, koto: 0.7, sham: 0.0, pad: 0.5, bell: 0.6, wind: 0.5 } },
  village: { bpm: 72,  root: 5,  scale: 'hirajoshi', w: { drone: 0.5, taiko: 0.3,  flute: 0.6, koto: 1.0, sham: 0.3, pad: 0.1, bell: 0.8, wind: 0.3 } },
  forest:  { bpm: 64,  root: 2,  scale: 'insen',     w: { drone: 0.8, taiko: 0.25, flute: 0.7, koto: 0.5, sham: 0.0, pad: 0.3, bell: 0.2, wind: 1.3 } },
  beast:   { bpm: 96,  root: -2, scale: 'insen',     w: { drone: 1.1, taiko: 1.1,  flute: 0.3, koto: 0.3, sham: 0.8, pad: 0.2, bell: 0.0, wind: 0.5 } },
  rival:   { bpm: 104, root: -5, scale: 'hirajoshi', w: { drone: 0.8, taiko: 0.9,  flute: 0.5, koto: 0.6, sham: 1.1, pad: 0.1, bell: 0.3, wind: 0.3 } },
  warden:  { bpm: 84,  root: -7, scale: 'miyako',    w: { drone: 1.2, taiko: 1.0,  flute: 0.4, koto: 0.4, sham: 0.7, pad: 0.5, bell: 0.5, wind: 0.4 } },
  abbot:   { bpm: 66,  root: 0,  scale: 'insen',     w: { drone: 1.0, taiko: 0.7,  flute: 0.8, koto: 0.5, sham: 0.2, pad: 1.0, bell: 1.0, wind: 0.3 } },
  final:   { bpm: 112, root: 0,  scale: 'hirajoshi', w: { drone: 1.3, taiko: 1.3,  flute: 0.6, koto: 0.6, sham: 1.2, pad: 1.0, bell: 0.4, wind: 0.4 } },
  victory: { bpm: 76,  root: 0,  scale: 'yo',        w: { drone: 0.5, taiko: 0.5,  flute: 1.0, koto: 1.0, sham: 0.0, pad: 1.0, bell: 1.0, wind: 0.2 } },
};

// 16-step taiko patterns per intensity level (velocity per 16th step)
const TAIKO = [
  null, // 0 handled specially (ma: sparse)
  [1, 0, 0, 0, 0, 0, 0.5, 0, 0.7, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 0.45, 0, 0.7, 0, 0.5, 0.4, 1, 0, 0.45, 0, 0.7, 0, 0.6, 0.5],
  [1, 0.4, 0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 1, 0.4, 0.6, 0.4, 0.9, 0.5, 0.8, 0.6],
];
// shamisen ostinato (1 = root octave-down accent, 2 = fifth, 3 = octave)
const SHAM = [
  null,
  [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 2, 0, 1, 0, 2, 3, 1, 0, 2, 0, 1, 0, 3, 2],
  [1, 3, 2, 3, 1, 3, 2, 3, 1, 3, 2, 3, 1, 2, 3, 2],
];

import { AudioAssets, cueKeys } from './audio-assets.js';

/**
 * Music states -> stem mixes (when the stems are supplied) or the procedural score (TEMPORARY fallback).
 * Stems change by crossfading gains only, so a state change never restarts the music.
 */
const MUSIC_STATES = {
  // recorded CC0 tracks (see public/assets/audio/CREDITS.md); each falls back to the procedural score if missing
  shrine:   { group: 'MUS_SHRINE', stems: { MUS_SHRINE: 1 }, theme: 'village', intensity: 0 },
  explore:  { group: 'MUS_WOODS', stems: { MUS_WOODS: 1 }, theme: 'forest', intensity: 0 },
  combat:   { group: 'MUS_WOODS', stems: { MUS_WOODS: 1.15 }, theme: 'forest', intensity: 1 },
  summit:   { group: 'MUS_SUMMIT', stems: { MUS_SUMMIT: 1 }, theme: 'abbot', intensity: 0 },
  boss:     { group: 'MUS_BOSS', stems: { MUS_BOSS: 1 }, theme: 'final', intensity: 2 },
  beast:    { group: 'MUS_RIVAL', stems: { MUS_RIVAL: 1 }, theme: 'beast', intensity: 2 },
  kagero1:  { group: 'MUS_RIVAL', stems: { MUS_RIVAL: 0.85 }, theme: 'rival', intensity: 1 },
  kagero2:  { group: 'MUS_RIVAL', stems: { MUS_RIVAL: 0.95 }, theme: 'rival', intensity: 2 },
  kagero3:  { group: 'MUS_RIVAL', stems: { MUS_RIVAL: 1.05 }, theme: 'rival', intensity: 3 },
  // story-state beds: grief = the summit track pulled low and dark; dawn = the shrine track lifted. Both fall back to the quiet procedural score.
  grief:    { group: 'MUS_SUMMIT', stems: { MUS_SUMMIT: 0.5 }, theme: 'abbot', intensity: 0, hush: 0.4 },
  dawn:     { group: 'MUS_SHRINE', stems: { MUS_SHRINE: 0.95 }, theme: 'victory', intensity: 0, hush: 0.9 },
  silent:   { group: null, stems: {}, hush: 0 },
  finisher: { group: 'keep', stems: {}, intensity: 0, hush: 0.08 },
  resolve:  { group: 'keep', stems: {}, theme: 'victory', intensity: 0, hush: 0.35 },
};

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.7, ambience: 0.8, sfx: 0.9, ui: 0.7 };
    this.reducedIntensity = false;
    this.assets = new AudioAssets();
    this.musicState = null;
    this.ambience = { name: null, stop: null };
    this.muted = false;
    this.intensity = 0; // 0 calm, 1 fight, 2 boss, 3 climax
    this.captions = null; // set by UI: (text) => void
    this.beat = 0;
    this.active = 0; // live voice count (leak guard)
    this.themeName = 'title';
    this.theme = THEMES.title;
    this.stepIdx = 0;
    this.nextT = 0;
    this.fIdx = 3;
    this.kIdx = 2;
    this.ksCache = new Map();
    this.timers = { note: 2, drum: 1, wind: 0 }; // legacy field
    // mobile-safe: fewer simultaneous voices and a shorter reverb tail on small / low-core devices
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    this.lite = ((nav.hardwareConcurrency || 8) <= 4) || /Android|iPhone|iPad|Mobile/i.test(nav.userAgent || '');
    this.duckState = { until: 0, depth: 1 };
    this.walk = { kind: null, next: 0, paused: false };
    this.lastStep = 0;
  }

  // ----------------------------------------------------------------- context / buses
  ok() { return !!this.ctx && this.ctx.state === 'running'; }
  full(prio = false) { return this.active > (this.lite ? (prio ? 90 : 52) : (prio ? 150 : 90)); }

  async unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.build(new AC());
      }
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch (e) { /* autoplay blocked or unsupported: stay silent */ }
  }

  build(ctx) {
    this.ctx = ctx;
    const sr = ctx.sampleRate;
    // output chain: master -> compressor -> limiter -> out
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.knee.value = 18; this.comp.ratio.value = 3;
    this.comp.attack.value = 0.005; this.comp.release.value = 0.25;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -4; this.limiter.knee.value = 0; this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001; this.limiter.release.value = 0.1;
    this.outGain = ctx.createGain(); this.outGain.gain.value = 0.92;
    this.master = ctx.createGain();
    // sub-bass guard (nothing useful below ~22 Hz, only headroom thieves) before the dynamics
    this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 22; this.hp.Q.value = 0.5;
    this.master.connect(this.hp); this.hp.connect(this.comp); this.comp.connect(this.limiter); this.limiter.connect(this.outGain); this.outGain.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicDuck = ctx.createGain();
    this.procMusic = ctx.createGain(); // procedural score (TEMPORARY) — silenced when supplied stems play
    this.sfxBus = ctx.createGain();
    this.ambienceBus = ctx.createGain();
    this.uiBus = ctx.createGain();
    this.procMakeup = ctx.createGain(); this.procMakeup.gain.value = 2.2; // the procedural score measured ~-40 dBFS RMS: lift it to sit with the stems
    this.procMusic.connect(this.procMakeup); this.procMakeup.connect(this.musicDuck);
    this.musicDuck.connect(this.musicBus); this.musicBus.connect(this.master); this.sfxBus.connect(this.master);
    this.ambienceBus.connect(this.master); this.uiBus.connect(this.master);
    this.assets.init(ctx, { music: this.musicDuck, sfx: this.sfxBus, ambience: this.ambienceBus, ui: this.uiBus }, { probe: /probeAssets/.test(location.search) })
      .then(() => { if (this.musicState) this.setMusicState(this.musicState, true); if (this.ambience.name) this.setAmbience(this.ambience.name, true); });

    // white noise (shared)
    const len = sr * 2;
    this.noise = ctx.createBuffer(1, len, sr);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = (Math.random() * 2 - 1) * 0.7;

    // generated reverb: stereo, decaying + progressively darker tail
    const rl = Math.floor(sr * (this.lite ? 1.9 : 3.0)), pre = Math.floor(sr * 0.012);
    const ir = ctx.createBuffer(2, rl, sr);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < rl; i++) {
        const t = (i - pre) / (rl - pre);
        const a = 0.12 + 0.82 * Math.sqrt(t);
        lp += ((Math.random() * 2 - 1) - lp) * (1 - a);
        ch[i] = lp * Math.pow(1 - t, 2.6) * (1 + 0.6 * (1 - t));
      }
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    this.revIn = ctx.createGain();
    this.wet = ctx.createGain(); this.wet.gain.value = 0.55;
    this.musicSend = ctx.createGain();
    this.sfxSend = ctx.createGain();
    this.musicSend.connect(this.revIn); this.sfxSend.connect(this.revIn);
    this.revIn.connect(this.reverb); this.reverb.connect(this.wet); this.wet.connect(this.master);

    this.applyVolumes();
    this.buildDrone();
    this.applyTheme(true);
    this.nextT = ctx.currentTime + 0.1;
    this.stepIdx = 0;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const m = this.muted ? 0 : this.vol.master * 0.85;
    const ri = this.reducedIntensity ? 0.6 : 1;
    // measured offline: single hits peaked ~-14 dBFS and UI ticks ~-38 dBFS, so sfx/ui get makeup; the limiter below catches pile-ups
    const mu = this.vol.music * 0.32, sf = this.vol.sfx * 0.9 * 1.45 * ri;
    this.ambienceBus.gain.setTargetAtTime(this.vol.ambience * 0.8, t, 0.05);
    this.uiBus.gain.setTargetAtTime(this.vol.ui * 0.8 * 2.2, t, 0.05);
    this.limiter.threshold.setTargetAtTime(this.reducedIntensity ? -10 : -4, t, 0.05);
    this.master.gain.setTargetAtTime(m, t, 0.05);
    this.musicBus.gain.setTargetAtTime(mu, t, 0.05);
    this.musicSend.gain.setTargetAtTime(mu, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(sf, t, 0.05);
    this.sfxSend.gain.setTargetAtTime(sf, t, 0.05);
  }
  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  setMuted(m) { this.muted = m; this.applyVolumes(); }
  setReducedIntensity(r) { this.reducedIntensity = !!r; this.applyVolumes(); }

  /** Adaptive music: see MUSIC_STATES. Uses supplied stems when present, else steers the procedural score. */
  async setMusicState(name, force = false) {
    const st = MUSIC_STATES[name];
    if (!st || (!force && name === this.musicState)) return;
    this.musicState = name;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    let stems = false;
    if (st.group === 'keep') {
      // finisher / resolution: pull the current bed down instead of switching tracks
      const g = this.assets.stems.group;
      if (g) for (const [id, n] of this.assets.stems.nodes) n.g.gain.setTargetAtTime((st.hush ?? 0.2) * (this.assets.entries.get(id).gain ?? 1), t, 0.6);
      stems = !!g;
    } else stems = await this.assets.setStems(st.group, st.stems);
    if (this.musicState !== name) return; // superseded while loading
    this.procMusic.gain.setTargetAtTime(stems ? 0 : st.hush ?? 1, t, 0.8);
    if (!stems) { if (st.theme) this.setTheme(st.theme); this.setIntensity(st.intensity ?? 0); }
  }

  clearMusicState() {
    if (!this.musicState) return;
    this.musicState = null;
    this.assets.fadeOutStems();
    if (this.ctx) this.procMusic.gain.setTargetAtTime(1, this.ctx.currentTime, 0.8);
  }

  /** Ambience beds on their own bus: supplied loops when present, else procedural rain / wind. */
  async setAmbience(name, force = false) {
    if (!force && name === this.ambience.name) return;
    this.ambience.stop?.();
    this.ambience = { name, stop: null };
    if (!this.ctx || !name) return;
    const ID = { rain: 'AMB_RAIN', forest: 'AMB_FOREST_WIND', summit: 'AMB_SUMMIT_WIND' }[name];
    const stop = ID ? await this.assets.loop(ID) : null;
    if (this.ambience.name !== name) { stop?.(0.1); return; }
    this.ambience.stop = stop || (name === 'rain' ? this.proceduralRain() : this.proceduralBed(name));
  }

  /** TEMPORARY procedural rain bed (filtered noise with slow gusts) used until AMB_RAIN is supplied. */
  proceduralRain() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500;
    const g = ctx.createGain(); g.gain.value = 0;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.02;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.ambienceBus);
    src.start(); lfo.start();
    g.gain.setTargetAtTime(0.07, ctx.currentTime, 1);
    return (fade = 1.5) => { const t = ctx.currentTime; g.gain.setTargetAtTime(0, t, fade / 3); try { src.stop(t + fade * 2); lfo.stop(t + fade * 2); } catch (_) { /* stopped */ } };
  }

  /** TEMPORARY procedural beds for the acts that have no supplied loop: village night, forest, summit wind. */
  proceduralBed(name) {
    if (!['forest', 'summit', 'village'].includes(name)) return null;
    const ctx = this.ctx, nodes = [], oscs = [];
    const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(this.ambienceBus);
    const noiseSrc = ctx.createBufferSource(); noiseSrc.buffer = this.noise; noiseSrc.loop = true;
    oscs.push(noiseSrc);
    const lfo = (rate, depth, param) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); oscs.push(o); nodes.push(g); return o; };
    if (name === 'summit') { // thin whistling wind over a low rumble
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 760; bp.Q.value = 5;
      const g = ctx.createGain(); g.gain.value = 0.55; lfo(0.09, 320, bp.frequency); lfo(0.13, 0.25, g.gain);
      const lo = ctx.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 140; const lg = ctx.createGain(); lg.gain.value = 0.9;
      noiseSrc.connect(bp); bp.connect(g); g.connect(bus); noiseSrc.connect(lo); lo.connect(lg); lg.connect(bus); nodes.push(bp, g, lo, lg);
    } else { // forest / village: leaf wash + a sparse cricket shimmer
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = name === 'forest' ? 1500 : 700; const g = ctx.createGain(); g.gain.value = 0.6; lfo(0.07, 0.3, g.gain);
      noiseSrc.connect(lp); lp.connect(g); g.connect(bus); nodes.push(lp, g);
      const cr = ctx.createOscillator(); cr.type = 'sine'; cr.frequency.value = 4300; const cg = ctx.createGain(); cg.gain.value = 0.012;
      const gate = ctx.createGain(); gate.gain.value = 0; lfo(17, 0.5, gate.gain); lfo(0.4, 0.4, cg.gain); // fast chirp pulse, slow swell
      cr.connect(gate); gate.connect(cg); cg.connect(bus); oscs.push(cr); nodes.push(cg, gate);
    }
    const t = ctx.currentTime;
    for (const o of oscs) o.start(t, o === noiseSrc ? Math.random() * 1.5 : 0);
    bus.gain.setTargetAtTime(name === 'summit' ? 0.09 : 0.06, t, 1.2);
    return (fade = 1.5) => {
      const n = ctx.currentTime; bus.gain.setTargetAtTime(0, n, fade / 3);
      for (const o of oscs) { try { o.stop(n + fade * 2); } catch (_) { /* stopped */ } }
      setTimeout(() => { try { bus.disconnect(); for (const x of nodes) x.disconnect(); } catch (_) { /* gone */ } }, fade * 2200 + 200);
    };
  }

  /** Footsteps during story walks. kind: 'forest' | 'stone' | 'wood' | null. Driven by tick(); pause while a cutscene card is up. */
  setWalk(kind) { this.walk.kind = kind || null; this.walk.next = 0; }
  walkPause(p) { this.walk.paused = !!p; }
  footstep(kind = 'stone') {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    if (t - this.lastStep < 0.12) return;
    this.lastStep = t;
    const side = Math.random() < 0.5 ? -0.15 : 0.15, v = rnd(0.85, 1.1);
    if (kind === 'stone') {
      this.tone({ f: rnd(150, 185), f2: 62, dur: 0.1, gain: 0.07 * v, attack: 0.002, pan: side, bus: 'ui', send: 0.12 });
      this.hiss({ dur: 0.05, f: rnd(1700, 2500), q: 1.2, gain: 0.05 * v, pan: side, bus: 'ui', send: 0.1 });
    } else if (kind === 'wood') {
      this.woodClack(0.05 * v, rnd(520, 700), t, side);
      this.tone({ f: 95, f2: 55, dur: 0.09, gain: 0.06 * v, attack: 0.002, bus: 'ui', pan: side });
    } else { // forest: soft earth + dry leaf crunch
      this.tone({ f: rnd(110, 140), f2: 55, dur: 0.09, gain: 0.05 * v, attack: 0.003, pan: side, bus: 'ui' });
      this.hiss({ dur: 0.11, f: rnd(2600, 3800), q: 0.6, gain: 0.04 * v, pan: side, bus: 'ui', attack: 0.015 });
    }
  }

  setIntensity(i) {
    this.intensity = clamp(Number(i) || 0, 0, 3);
    this.refreshLevels();
  }

  setTheme(name) {
    if (!THEMES[name] || name === this.themeName) return;
    this.themeName = name;
    this.theme = THEMES[name];
    this.applyTheme(false);
  }
  getTheme() { return this.themeName; }

  applyTheme(initial) {
    if (!this.ctx) return;
    const th = this.theme, t = this.ctx.currentTime;
    const base = D4 * Math.pow(2, th.root / 12) / 4; // drone fundamental
    if (this.droneOscs) {
      for (const d of this.droneOscs) d.o.frequency.setTargetAtTime(base * d.mul, t, initial ? 0.01 : 1.6);
    }
    this.fIdx = 3; this.kIdx = 2;
    this.refreshLevels();
  }

  refreshLevels() {
    if (!this.ctx || !this.droneGain) return;
    const t = this.ctx.currentTime, w = this.theme.w, i = this.intensity;
    this.droneGain.gain.setTargetAtTime((0.5 + 0.18 * i) * w.drone * 0.22, t, 0.9);
    this.windGain.gain.setTargetAtTime(0.05 * w.wind * (1 - i * 0.18), t, 1.2);
  }

  duck(depth = 0.45, hold = 0.3, release = 0.9) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime, p = this.musicDuck.gain, ds = this.duckState;
    if (t < ds.until) { depth = Math.min(depth, ds.depth); hold = Math.max(hold, ds.until - t); } // overlapping ducks: keep the deepest and longest
    ds.depth = depth; ds.until = t + hold;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(depth, t, 0.03); // 30 ms constant: fast, but no click
    p.setTargetAtTime(1, t + hold, release / 3);
  }

  /** Music sits under the storyteller while a line is spoken, and breathes back up between lines. */
  voiceBed(on) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime, p = this.musicDuck.gain;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(on ? 0.2 : 0.55, t, on ? 0.25 : 0.6);
    if (!on) p.setTargetAtTime(1, t + 1.6, 0.8); // no further line: the music returns
  }

  /** A held breath: the music drops almost to nothing for `hold` seconds, then returns slowly. */
  hush(depth = 0.05, hold = 1.2, release = 2.2) { this.duck(depth, hold, release); }

  buildDrone() {
    const ctx = this.ctx;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.0;
    this.droneGain.connect(this.procMusic);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 210; lp.Q.value = 0.7;
    const mix = ctx.createGain(); mix.gain.value = 0.16;
    mix.connect(lp); lp.connect(this.droneGain);
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.06; lfoG.gain.value = 70;
    lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    this.droneOscs = [];
    // [type, freq multiplier, level]
    for (const [type, mul, lv] of [['sine', 0.5, 1.2], ['sawtooth', 1, 0.7], ['sawtooth', 1.5, 0.35], ['sawtooth', 2, 0.3], ['sine', 1, 0.9]]) {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.detune.value = det; o.frequency.value = 73.42 * mul; g.gain.value = lv * 0.5;
        o.connect(g); g.connect(mix); o.start();
        this.droneOscs.push({ o, mul });
      }
    }
    // wind bed
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    const wl = ctx.createOscillator(), wlg = ctx.createGain();
    wl.frequency.value = 0.11; wlg.gain.value = 260;
    wl.connect(wlg); wlg.connect(bp.frequency); wl.start();
    src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.ambienceBus); src.start();
  }

  // ----------------------------------------------------------------- building blocks
  out(bus, pan = 0, send = 0) {
    const ctx = this.ctx, nodes = [];
    const g = ctx.createGain(); nodes.push(g);
    let tail = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); tail = p; nodes.push(p); }
    tail.connect(bus === 'music' ? this.procMusic : bus === 'ui' ? this.uiBus : bus === 'ambience' ? this.ambienceBus : this.sfxBus);
    if (send) {
      const s = ctx.createGain(); s.gain.value = send;
      tail.connect(s); s.connect(bus === 'music' ? this.musicSend : this.sfxSend); nodes.push(s);
    }
    g._n = nodes;
    return g;
  }

  // register a voice: cleanup + leak guard
  reg(srcs, nodes) {
    this.active++;
    let done = false;
    srcs[0].onended = () => {
      if (done) return; done = true;
      this.active = Math.max(0, this.active - 1);
      for (const n of nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } }
    };
  }

  startTime(at, delay) { return at != null ? at : this.ctx.currentTime + delay; }

  tone({ type = 'sine', f = 220, f2 = null, dur = 0.5, gain = 0.2, attack = 0.01, rel = 0, pan = 0, bus = 'sfx', lp = 0, send = 0, delay = 0, det = 0, at = null, prio = false, dist = null }) {
    if (!this.ok() || this.full(prio) || gain <= 0) return;
    const ctx = this.ctx, t = this.startTime(at, delay);
    const o = ctx.createOscillator();
    o.type = type; o.detune.value = det;
    o.frequency.setValueAtTime(Math.max(1, f), t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    const g = this.out(bus, pan, send), nodes = [o, ...g._n];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(attack, dur * 0.9));
    if (rel > 0) g.gain.setValueAtTime(Math.max(0.0002, gain), t + Math.max(attack, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let head = o;
    if (dist) { const ws = ctx.createWaveShaper(); ws.curve = this.distCurve(dist); o.connect(ws); head = ws; nodes.push(ws); }
    if (lp) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp; head.connect(l); l.connect(g); nodes.push(l); } else head.connect(g);
    this.reg([o], nodes);
    o.start(t); o.stop(t + dur + 0.05);
  }

  hiss({ dur = 0.4, f = 1200, f2 = null, q = 1, gain = 0.2, type = 'bandpass', pan = 0, bus = 'sfx', attack = 0.01, send = 0, delay = 0, at = null, prio = false }) {
    if (!this.ok() || this.full(prio) || gain <= 0) return;
    const ctx = this.ctx, t = this.startTime(at, delay);
    const s = ctx.createBufferSource();
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = rnd(0.9, 1.1);
    const flt = ctx.createBiquadFilter();
    flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f, t);
    if (f2) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = this.out(bus, pan, send);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(attack, dur * 0.9));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt); flt.connect(g);
    this.reg([s], [s, flt, ...g._n]);
    s.start(t, Math.random() * 1.8); s.stop(t + dur + 0.05);
  }

  distCurve(k) {
    this._dc = this._dc || {};
    if (this._dc[k]) return this._dc[k];
    const n = 512, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
    return (this._dc[k] = c);
  }

  // Karplus-Strong plucked string (koto / shamisen). Buffers cached per tuning.
  ks({ f, gain = 0.1, pan = 0, at = null, bus = 'music', bright = 0.4, decay = 0.9965, send = 0.6, lp = 5000, dur = 2.0, prio = false }) {
    if (!this.ok() || this.full(prio)) return;
    const ctx = this.ctx, sr = ctx.sampleRate, t = this.startTime(at, 0);
    f = clamp(f, 50, 3000);
    const N = Math.max(2, Math.round(sr / f));
    const key = `${N}|${bright}|${decay}`;
    let buf = this.ksCache.get(key);
    if (!buf) {
      if (this.ksCache.size > 120) this.ksCache.clear();
      const len = Math.floor(sr * 2.4);
      buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < N; i++) { prev = bright * (Math.random() * 2 - 1) + (1 - bright) * prev; d[i] = prev; }
      for (let i = N; i < len; i++) d[i] = decay * 0.5 * (d[i - N] + (i > N ? d[i - N - 1] : d[i - N]));
      this.ksCache.set(key, buf);
    }
    const s = ctx.createBufferSource();
    s.buffer = buf; s.playbackRate.value = (f * N) / sr;
    const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp;
    const g = this.out(bus, pan, send);
    g.gain.setValueAtTime(0.0002, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.setValueAtTime(Math.max(0.0002, gain), t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(l); l.connect(g);
    this.reg([s], [s, l, ...g._n]);
    s.start(t); s.stop(t + dur + 0.05);
  }

  // koto-ish pluck (kept name; original signature pluck(f, gain, pan))
  pluck(f, gain = 0.12, pan = 0, at = null) {
    this.ks({ f, gain: gain * 1.4, pan, at, bright: 0.35, decay: 0.9972, lp: 3800, send: 0.7, dur: 2.0 });
  }
  shamisen(f, gain = 0.1, pan = 0, at = null) {
    this.ks({ f, gain: gain * 1.3, pan, at, bright: 0.95, decay: 0.993, lp: 6500, send: 0.35, dur: 1.1 });
    this.hiss({ dur: 0.04, f: 3200, q: 0.8, gain: gain * 0.5, bus: 'music', pan, at: at ?? undefined });
  }

  // shakuhachi: scooped sine/triangle + breath noise + delayed vibrato
  shaku(f, dur = 2, gain = 0.1, at = null, pan = 0, bus = 'music') {
    if (!this.ok() || this.full()) return;
    const ctx = this.ctx, t = this.startTime(at, 0);
    const g = this.out(bus, pan, 0.6);
    const a = Math.min(0.18, dur * 0.3), rel = Math.min(0.4, dur * 0.4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(gain * 0.75, Math.max(t + a + 0.01, t + dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, f * 4); lp.Q.value = 0.5;
    lp.connect(g);
    const nodes = [lp, ...g._n], oscs = [];
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = rnd(4.8, 5.6);
    lfoG.gain.setValueAtTime(0, t);
    lfoG.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.6, dur * 0.6));
    lfo.connect(lfoG); nodes.push(lfo, lfoG);
    for (const [type, mul, lv] of [['sine', 1, 0.7], ['triangle', 1, 0.3], ['sine', 2, 0.07]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f * mul * 0.93, t);
      o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.12);
      lfoG.connect(o.frequency);
      og.gain.value = lv;
      o.connect(og); og.connect(lp);
      oscs.push(o); nodes.push(o, og);
    }
    // breath
    const ns = ctx.createBufferSource(); ns.buffer = this.noise; ns.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.5; bp.Q.value = 4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.9, t); ng.gain.linearRampToValueAtTime(0.3, t + 0.2);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500;
    const hg = ctx.createGain(); hg.gain.value = 0.06;
    ns.connect(bp); bp.connect(ng); ng.connect(lp);
    ns.connect(hp); hp.connect(hg); hg.connect(lp);
    nodes.push(ns, bp, ng, hp, hg);
    this.reg(oscs, nodes);
    const end = t + dur + 0.05;
    for (const o of oscs) { o.start(t); o.stop(end); }
    lfo.start(t); lfo.stop(end); ns.start(t, Math.random() * 1.5); ns.stop(end);
  }

  // choir-ish pad: detuned saws through vowel formants, slow swell
  choir(freqs, dur = 3, gain = 0.05, at = null, bus = 'sfx') {
    if (!this.ok() || this.full()) return;
    const ctx = this.ctx, t = this.startTime(at, 0);
    const g = this.out(bus, 0, 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const mix = ctx.createGain(); mix.gain.value = 1 / Math.max(1, freqs.length);
    const nodes = [mix, ...g._n], oscs = [];
    for (const [fc, q, lv] of [[700, 5, 1], [1150, 6, 0.6], [2600, 8, 0.25]]) {
      const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fc; b.Q.value = q;
      const bg = ctx.createGain(); bg.gain.value = lv;
      mix.connect(b); b.connect(bg); bg.connect(g); nodes.push(b, bg);
    }
    for (const f of freqs) for (const det of [-9, 9]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      o.connect(mix); oscs.push(o); nodes.push(o);
    }
    this.reg(oscs, nodes);
    for (const o of oscs) { o.start(t); o.stop(t + dur + 0.05); }
  }

  // inharmonic gong
  gong(f = 80, dur = 4, gain = 0.4, at = null, bus = 'sfx') {
    const t = this.startTime(at, 0);
    [[1, 1, 1], [1.47, 0.7, 0.85], [2.09, 0.5, 0.75], [2.56, 0.38, 0.6], [3.01, 0.28, 0.5], [4.17, 0.18, 0.35]].forEach(([m, a, d], k) => {
      this.tone({ f: f * m * 1.015, f2: f * m, dur: dur * d, gain: gain * a * 0.5, attack: 0.01 + k * 0.012, send: 0.5, at: t, bus });
    });
    this.hiss({ dur: 0.25, f: 600, f2: 150, gain: gain * 0.5, type: 'lowpass', at: t, bus });
  }

  bell(f = 132, gain = 1, dur = 1, at = null) {
    const t = this.startTime(at, 0);
    for (const [mul, a, d] of [[1, 0.2, 4], [2.0, 0.08, 3], [2.36, 0.12, 3.2], [3.92, 0.07, 2.4], [5.88, 0.04, 1.6]]) {
      this.tone({ f: f * mul, dur: d * dur, gain: a * gain, attack: 0.008, send: 0.6, at: t });
    }
    this.hiss({ dur: 0.05, f: 4500, q: 1, gain: 0.08 * gain, at: t });
  }

  sparkle(n = 4, gain = 0.05, at = null, span = 0.25) {
    const t = this.startTime(at, 0);
    for (let k = 0; k < n; k++) this.tone({ f: rnd(2400, 5200), dur: rnd(0.2, 0.45), gain, attack: 0.004, send: 0.7, pan: rnd(-0.6, 0.6), at: t + rnd(0, span) });
  }

  thump(f0 = 120, f1 = 40, dur = 0.4, gain = 0.5, at = null, send = 0.2) {
    this.tone({ f: f0, f2: f1, dur, gain, attack: 0.003, send, at, prio: true });
  }

  woodClack(gain = 0.15, f = 1100, at = null, pan = 0) {
    const t = this.startTime(at, 0);
    this.tone({ f, f2: f * 0.8, dur: 0.06, gain, attack: 0.002, at: t, pan, send: 0.15 });
    this.tone({ type: 'triangle', f: f * 1.6, dur: 0.035, gain: gain * 0.6, attack: 0.001, at: t, pan });
    this.hiss({ dur: 0.03, f: 2600, q: 1.5, gain: gain * 0.7, at: t, pan });
  }

  poof(gain = 0.25, at = null, pan = 0) {
    const t = this.startTime(at, 0);
    this.hiss({ dur: 0.3, f: 1600, f2: 300, q: 0.7, gain, attack: 0.008, at: t, pan, send: 0.25 });
    this.tone({ f: 130, f2: 50, dur: 0.16, gain: gain * 0.9, attack: 0.003, at: t, pan });
    this.hiss({ dur: 0.1, f: 5000, type: 'highpass', gain: gain * 0.4, at: t, pan });
  }

  // ----------------------------------------------------------------- music scheduler
  taikoHit(t, v, kind = 'don', pan = 0) {
    if (v <= 0.02) return;
    if (kind === 'don') {
      this.tone({ f: 150, f2: 50, dur: 0.5, gain: 0.34 * v, attack: 0.002, bus: 'music', pan, send: 0.3, at: t });
      this.tone({ type: 'triangle', f: 230, f2: 90, dur: 0.14, gain: 0.14 * v, attack: 0.002, bus: 'music', pan, at: t });
      this.hiss({ dur: 0.1, f: 1800, f2: 200, gain: 0.16 * v, type: 'lowpass', bus: 'music', pan, at: t });
    } else {
      this.hiss({ dur: 0.06, f: 2200, q: 2, gain: 0.14 * v, bus: 'music', pan, at: t });
      this.tone({ f: 390, f2: 260, dur: 0.08, gain: 0.07 * v, attack: 0.002, bus: 'music', pan, at: t });
    }
  }
  taiko(power = 1, pan = 0) { if (this.ok()) this.taikoHit(this.ctx.currentTime, power, 'don', pan); }

  scaleFreq(idx) {
    const sc = SCALES[this.theme.scale], n = sc.length;
    const oct = Math.floor(idx / n), deg = ((idx % n) + n) % n;
    return D4 * Math.pow(2, (this.theme.root + sc[deg] + 12 * oct) / 12);
  }

  step(i, t, sd) {
    const th = this.theme, w = th.w, lv = this.intensity, I = Math.round(lv);
    const s = i % 16, bar = Math.floor(i / 16);

    // taiko ensemble
    if (w.taiko > 0.03) {
      let v = 0;
      if (I === 0) { if (s === 0 && bar % 2 === 0) v = 0.8; else if (s === 10 && bar % 4 === 3) v = 0.4; else if (s === 8 && bar % 4 === 1 && Math.random() < 0.4) v = 0.35; }
      else {
        v = TAIKO[I][s];
        if (I >= 2 && bar % 4 === 3 && s >= 12) v = Math.max(v, 0.5 + (s - 12) * 0.14);
        if (v > 0 && Math.random() < 0.06 && s % 4 !== 0) v = 0;
      }
      if (v > 0) this.taikoHit(t, v * w.taiko, s % 4 === 0 || v >= 0.8 ? 'don' : 'ka', (s % 2) * 0.2 - 0.1);
    }

    // shakuhachi phrase every two bars
    if (s === 0 && bar % 2 === 0 && w.flute > 0.05) {
      const p = w.flute * (I <= 1 ? 0.9 : I === 2 ? 0.5 : 0.3);
      if (Math.random() < p) {
        const n = 2 + Math.floor(Math.random() * 3);
        let st = Math.random() < 0.5 ? 0 : 2;
        for (let k = 0; k < n && st < 28; k++) {
          const len = k === n - 1 ? 12 : pick([5, 7, 9]);
          this.fIdx = clamp(this.fIdx + pick([-2, -1, -1, 0, 1, 1, 2]), 0, 9);
          this.shaku(this.scaleFreq(this.fIdx), len * sd * 0.96, 0.1 * (0.85 + 0.3 * Math.random()), t + st * sd, rnd(-0.25, 0.25));
          st += len;
        }
      }
    }

    // koto arpeggios
    if (s % 2 === 0 && w.koto > 0.05) {
      let p = w.koto * (0.1 + 0.07 * I);
      if (s === 0) p += 0.3 * w.koto;
      if (Math.random() < p) {
        const run = Math.random() < 0.22 ? 3 : 1, dir = Math.random() < 0.5 ? 1 : -1;
        for (let k = 0; k < run; k++) {
          this.kIdx = clamp(this.kIdx + (run > 1 ? dir : pick([-2, -1, 1, 2, 3])), -5, 8);
          this.pluck(this.scaleFreq(this.kIdx), 0.085 * (0.8 + 0.4 * Math.random()), rnd(-0.6, 0.6), t + k * sd * 0.5);
        }
      }
    }

    // shamisen ostinato in combat
    if (w.sham > 0.05 && I >= 1) {
      const c = SHAM[I][s];
      if (c) {
        const len = SCALES[th.scale].length;
        const idx = c === 1 ? -len : c === 2 ? 3 - len : 0;
        this.shamisen(this.scaleFreq(idx), 0.085 * w.sham * (c === 1 ? 1 : 0.75), -0.15, t);
      }
    }

    // temple bell
    if (s === 8 && bar % 4 === 2 && w.bell > 0.05 && Math.random() < 0.5 * w.bell) {
      this.tone({ f: this.scaleFreq(pick([0, 3, 5]) + 5), dur: 3, gain: 0.07, attack: 0.005, bus: 'music', send: 0.9, at: t });
      this.tone({ f: this.scaleFreq(pick([0, 3, 5]) + 5) * 2.76, dur: 1.5, gain: 0.025, attack: 0.005, bus: 'music', send: 0.9, at: t });
    }

    // choral pad
    if (s === 0 && bar % 8 === 0 && w.pad > 0.05) {
      const dur = Math.min(13, sd * 16 * 4);
      this.choir([this.scaleFreq(-5), this.scaleFreq(-2)], dur, 0.05 * w.pad * (0.7 + 0.15 * I), t, 'music');
    }
  }

  tick(dt) {
    if (!this.ok()) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (this.walk.kind && !this.walk.paused && dt > 0) {
      if (this.walk.next < now - 1) this.walk.next = now + 0.2;
      if (now >= this.walk.next) { this.footstep(this.walk.kind); this.walk.next = now + 0.52 * rnd(0.95, 1.06); }
    }
    if (this.nextT < now - 0.3) this.nextT = now + 0.05; // tab was suspended
    let guard = 0;
    while (this.nextT < now + 0.2 && guard++ < 8) {
      const sd = 60 / this.theme.bpm / 4;
      try { this.step(this.stepIdx, this.nextT, sd); } catch (e) { /* never break the frame loop */ }
      this.nextT += sd;
      this.stepIdx++;
    }
  }

  caption(text) { this.captions?.(text); }

  // ----------------------------------------------------------------- sfx
  handSeal() {
    if (!this.ok()) return;
    for (let k = 0; k < 3; k++) this.hiss({ dur: 0.06, f: 4200 + k * 600, q: 0.6, type: 'bandpass', gain: 0.1, delay: k * 0.04, pan: rnd(-0.2, 0.2) });
    this.woodClack(0.14, 1250, this.ctx.currentTime + 0.11);
  }

  /** A short rhythmic stinger per sign: each ritual has its own pulse, so the hands can be heard as well as seen. */
  signStinger(key) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.02, b = 0.085;
    switch (key) {
      case 'red': // palm: don-don-DON, rising weight
        this.taikoHit(t, 0.7, 'don'); this.taikoHit(t + b * 1.5, 0.8, 'don'); this.taikoHit(t + b * 3, 1.1, 'don');
        this.tone({ f: 330, f2: 660, dur: 0.3, gain: 0.05, attack: 0.02, at: t + b * 3, send: 0.4 });
        break;
      case 'blue': // L: pull inward, a falling sweep then a tick
        this.tone({ f: 1100, f2: 180, dur: 0.32, gain: 0.07, attack: 0.01, at: t, send: 0.5, type: 'triangle' });
        this.hiss({ dur: 0.26, f: 3200, f2: 400, q: 1.2, gain: 0.09, at: t });
        this.woodClack(0.12, 1500, t + b * 3);
        break;
      case 'guard': // fist: two dull knocks, a bright ring
        this.woodClack(0.2, 700, t); this.woodClack(0.2, 700, t + b);
        this.tone({ type: 'triangle', f: 880, dur: 0.5, gain: 0.05, attack: 0.004, at: t + b * 2, send: 0.5 });
        break;
      case 'slash': // V: two quick cuts
        this.hiss({ dur: 0.07, f: 7000, f2: 2500, type: 'highpass', gain: 0.12, at: t });
        this.hiss({ dur: 0.09, f: 8000, f2: 2000, type: 'highpass', gain: 0.14, at: t + b });
        this.woodClack(0.1, 1900, t + b * 1.1);
        break;
      case 'domain': // circle: gong, then the choir opens
        this.gong(70, 3, 0.3, t);
        this.choir([220, 330, 440], 2.2, 0.04, t + b * 2);
        break;
      case 'finisher':
        this.taikoHit(t, 1.2, 'don'); this.taikoHit(t + b, 1.2, 'don'); this.gong(60, 3.5, 0.35, t + b * 2);
        this.sparkle(6, 0.05, t + b * 2, 0.4);
        break;
      default: break;
    }
  }

  /** The rule of the fight changes mid-battle: a low bell and a rising pulse, felt before it is read. */
  ruleShift() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.02;
    this.bell(98, 0.7, 1.6, t);
    this.taikoHit(t + 0.18, 0.8, 'don'); this.taikoHit(t + 0.36, 0.9, 'don'); this.taikoHit(t + 0.54, 1.1, 'don');
    this.tone({ f: 110, f2: 330, dur: 0.9, gain: 0.06, attack: 0.1, at: t + 0.1, send: 0.5 });
  }

  substitute() {
    if (!this.ok()) return;
    this.poof(0.3);
    const t = this.ctx.currentTime + 0.03;
    this.tone({ f: 240, f2: 150, dur: 0.1, gain: 0.3, attack: 0.002, at: t, send: 0.2 });
    this.woodClack(0.22, 900, t);
    this.woodClack(0.12, 760, t + 0.07);
  }

  cloneAppear(n = 4) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    for (let k = 0; k < clamp(n, 1, 8); k++) this.poof(0.2, t + k * rnd(0.035, 0.06), rnd(-0.7, 0.7));
    this.sparkle(2, 0.03, t, 0.2);
  }

  cloneDispel() {
    if (!this.ok()) return;
    this.poof(0.2);
    this.tone({ f: 900, f2: 200, dur: 0.22, gain: 0.07, attack: 0.004, send: 0.5 });
    this.hiss({ dur: 0.3, f: 6000, f2: 1500, type: 'highpass', gain: 0.07, delay: 0.02 });
  }

  roar() {
    if (!this.ok()) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = 1.5;
    this.duck(0.35, dur * 0.7, 1.2);
    // growl: saw with FM wobble through shaper and a sweeping formant
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(85, t); o.frequency.linearRampToValueAtTime(110, t + 0.25); o.frequency.exponentialRampToValueAtTime(52, t + dur);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 31; lg.gain.value = 22; lfo.connect(lg); lg.connect(o.frequency);
    const ws = ctx.createWaveShaper(); ws.curve = this.distCurve(6);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(380, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.35); bp.frequency.exponentialRampToValueAtTime(300, t + dur);
    const g = this.out('sfx', 0, 0.35);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.4, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(ws); ws.connect(bp); bp.connect(g);
    if (!this.full(true)) {
      this.reg([o], [o, lfo, lg, ws, bp, ...g._n]);
      o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    }
    this.hiss({ dur: dur * 0.9, f: 700, f2: 200, q: 1.2, gain: 0.35, attack: 0.05, send: 0.3 });
    this.thump(110, 35, 0.6, 0.6);
    this.gong(60, 2.2, 0.18);
  }

  charge(dur = 1) {
    if (!this.ok()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    // swirling noise with accelerating tremolo
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(4800, t + dur);
    const tg = ctx.createGain(); tg.gain.value = 0.55;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.setValueAtTime(6, t); lfo.frequency.exponentialRampToValueAtTime(40, t + dur);
    lg.gain.value = 0.45; lfo.connect(lg); lg.connect(tg.gain);
    const g = this.out('sfx', 0, 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + dur * 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    s.connect(bp); bp.connect(tg); tg.connect(g);
    if (!this.full()) {
      this.reg([s], [s, bp, tg, lfo, lg, ...g._n]);
      s.start(t, Math.random()); lfo.start(t); s.stop(t + dur + 0.15); lfo.stop(t + dur + 0.15);
    }
    this.tone({ f: 200, f2: 1700, dur, gain: 0.14, attack: dur * 0.5, send: 0.3 });
    this.tone({ type: 'triangle', f: 100, f2: 850, dur, gain: 0.1, attack: dur * 0.5 });
    // chidori-like chirps
    for (let k = 0; k < Math.floor(dur * 9); k++) {
      const at = t + (k / (dur * 9)) * dur;
      this.tone({ f: rnd(3000, 4800), f2: rnd(2000, 3500), dur: 0.05, gain: 0.025 + 0.035 * (k / (dur * 9)), attack: 0.002, at, pan: rnd(-0.5, 0.5) });
    }
  }

  eyeFlash() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    [2400, 3200, 4300].forEach((f, k) => this.tone({ f, f2: f * 1.5, dur: 0.35, gain: 0.05, attack: 0.01, send: 0.7, at: t + k * 0.02 }));
    this.hiss({ dur: 0.18, f: 7000, f2: 11000, type: 'highpass', gain: 0.07 });
    this.tone({ f: 120, f2: 60, dur: 0.15, gain: 0.12, attack: 0.003 });
  }

  stinger(kind = 'reveal') {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    if (kind === 'betrayal') {
      this.duck(0.2, 2.0, 1.2);
      this.thump(90, 30, 0.8, 0.7, t);
      this.hiss({ dur: 0.12, f: 1800, f2: 200, gain: 0.35, type: 'lowpass', at: t });
      // dissonant minor-2nd shamisen cluster
      for (const f of [196, 207.65, 392, 415.3]) this.ks({ f, gain: 0.14, bus: 'sfx', at: t + 0.02, bright: 0.95, decay: 0.994, lp: 5000, send: 0.5, dur: 1.6 });
      this.tone({ type: 'sawtooth', f: 220, f2: 70, dur: 1.8, gain: 0.12, lp: 700, send: 0.5, at: t + 0.1, attack: 0.1 });
      this.gong(55, 3.5, 0.3, t + 0.05);
    } else if (kind === 'toll') { // story interlude: one deep temple bell, a long tail
      this.duck(0.25, 2.2, 1.6);
      this.gong(66, 5, 0.26, t);
      this.bell(196, 0.55, 2.8, t + 0.02);
      this.sparkle(2, 0.03, t + 0.4, 0.4);
    } else if (kind === 'hush') { // story interlude: breath of wind, a low drone swell, one far plucked string
      this.duck(0.3, 2.6, 1.8);
      this.hiss({ dur: 2.4, f: 300, f2: 1500, q: 1.2, gain: 0.07, attack: 1.4, send: 0.5, at: t });
      this.tone({ type: 'sine', f: 55, f2: 62, dur: 3, gain: 0.12, attack: 1.4, send: 0.5, at: t });
      this.ks({ f: 196, gain: 0.07, bus: 'sfx', at: t + 1.2, bright: 0.3, decay: 0.997, lp: 2600, send: 0.8, dur: 2.4 });
    } else if (kind === 'ink') { // story interlude: a brush stroke across paper, a soft wood tick
      this.hiss({ dur: 0.45, f: 900, f2: 4200, q: 0.8, gain: 0.09, attack: 0.05, at: t });
      this.woodClack(0.07, 1200);
    } else if (kind === 'rumble') { // story interlude: something knocks from behind the door, three times
      this.duck(0.2, 2.2, 1.4);
      [0, 0.55, 1.2].forEach((d, i) => this.thump(70 - i * 8, 24, 0.7, 0.55 + i * 0.12, t + d));
      this.tone({ type: 'sawtooth', f: 48, f2: 38, dur: 2.2, gain: 0.08, lp: 300, attack: 0.3, at: t });
    } else if (kind === 'swell') { // story interlude: a choir rises and a shaku line answers
      this.duck(0.35, 3, 2);
      this.choir([D4 * 0.5, D4 * 0.75, D4], 4, 0.05, t);
      this.shaku(D4, 3, 0.08, t + 0.6, 0, 'sfx');
      this.bell(587, 0.4, 1.4, t + 2.2);
    } else if (kind === 'dawn') {
      this.duck(0.55, 3, 2);
      this.gong(98, 4.5, 0.18, t);
      [0, 2, 3, 7].forEach((deg, k) => this.shaku(D4 * Math.pow(2, [0, 2, 3, 7][k] / 12) * (k === 3 ? 1 : 1), 2.6 - k * 0.1, 0.1, t + 0.4 + k * 0.7, 0, 'sfx'));
      this.choir([D4 * 0.5, D4 * 0.75, D4], 5, 0.06, t + 0.2);
      [0, 2, 3, 7, 8, 12, 14, 15].forEach((s, k) => this.ks({ f: D4 * Math.pow(2, s / 12), gain: 0.1, bus: 'sfx', at: t + 0.5 + k * 0.13, bright: 0.35, decay: 0.9972, lp: 3800, send: 0.7, dur: 2 }));
      this.bell(587, 0.7, 1.4, t + 2.4);
      this.sparkle(6, 0.04, t + 2.4, 1.2);
    } else { // reveal
      this.duck(0.3, 1.8, 1.2);
      this.gong(73, 4, 0.28, t);
      this.tone({ f: 300, f2: 1800, dur: 1.3, gain: 0.1, attack: 1.0, send: 0.6, at: t });
      this.hiss({ dur: 1.2, f: 400, f2: 6000, q: 2, gain: 0.14, attack: 0.9, at: t });
      this.thump(100, 36, 0.6, 0.55, t + 1.15);
      this.eyeFlash();
      this.shaku(D4 * 2 * Math.pow(2, 1 / 12), 2.5, 0.09, t + 1.2, 0, 'sfx');
    }
  }

  uiClick() {
    if (!this.ok()) return;
    this.woodClack(0.1, 1500);
  }
  uiConfirm() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    this.woodClack(0.1, 1300, t);
    this.tone({ type: 'triangle', f: 784, dur: 0.35, gain: 0.05, attack: 0.004, send: 0.5, at: t + 0.04, bus: 'ui' });
  }
  uiBack() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime;
    this.woodClack(0.08, 900, t);
    this.tone({ type: 'triangle', f: 440, f2: 330, dur: 0.18, gain: 0.04, attack: 0.004, send: 0.3, at: t + 0.02, bus: 'ui' });
  }
  uiHover() {
    if (!this.ok()) return;
    this.tone({ f: 2100, f2: 1800, dur: 0.03, gain: 0.035, attack: 0.002 });
    this.hiss({ dur: 0.02, f: 3500, q: 1, gain: 0.02 });
  }

  victory() { this.play('win'); }

  // ----------------------------------------------------------------- dispatch
  play(type, arg) {
    if (!this.ok()) return;
    try {
      // a supplied, licensed file wins; otherwise the procedural synth below is the TEMPORARY stand-in
      const e = this.assets.play(cueKeys(type, arg), { pan: typeof arg?.dir === 'number' ? arg.dir * 0.4 : 0 });
      if (e) { if (e.caption) this.caption(e.caption); return; }
      this.playInner(type, arg);
    } catch (e) { /* sound must never crash the game */ }
  }

  playInner(type, arg) {
    const t = this.ctx.currentTime;
    switch (type) {
      case 'cast':
        if (arg === 'red') {
          this.handSeal();
          this.duck(0.55, 0.3);
          this.thump(170, 42, 0.38, 0.65, t + 0.1);
          this.hiss({ dur: 0.36, f: 3200, f2: 260, q: 0.8, gain: 0.42, type: 'lowpass', pan: 0.15, delay: 0.1, send: 0.2 });
          this.tone({ type: 'sine', f: 800, f2: 110, dur: 0.28, gain: 0.2, delay: 0.1, send: 0.3 });
          this.hiss({ dur: 0.05, f: 3500, q: 0.8, gain: 0.25, delay: 0.1 });
          this.caption('Fireball — a rushing flame');
        } else if (arg === 'blue') {
          this.handSeal();
          this.duck(0.5, 0.8);
          this.hiss({ dur: 0.55, f: 200, f2: 4200, q: 3, gain: 0.3, attack: 0.5, delay: 0.1, send: 0.2 });
          this.tone({ f: 120, f2: 1100, dur: 0.55, gain: 0.2, attack: 0.5, delay: 0.1, send: 0.3 });
          this.tone({ type: 'triangle', f: 60, f2: 420, dur: 0.55, gain: 0.16, attack: 0.5, delay: 0.1 });
          this.thump(95, 30, 0.8, 0.8, t + 0.68);
          this.hiss({ dur: 0.35, f: 5000, f2: 250, gain: 0.3, type: 'lowpass', at: t + 0.66 });
          this.bell(196, 0.25, 0.6, t + 0.68);
          this.caption('Singularity — a rising pull');
        } else if (arg === 'slash') {
          this.duck(0.7, 0.2);
          this.hiss({ dur: 0.22, f: 4500, f2: 10000, q: 2, gain: 0.4, type: 'bandpass', pan: -0.35 });
          this.hiss({ dur: 0.1, f: 7000, type: 'highpass', gain: 0.3, pan: -0.3, delay: 0.04 });
          [2200, 3310, 4950, 6600].forEach((f, k) => this.tone({ f, f2: f * 1.01, dur: 0.6 - k * 0.1, gain: 0.07 / (1 + k * 0.4), attack: 0.003, delay: 0.05, send: 0.55, pan: -0.2 }));
          this.thump(200, 90, 0.12, 0.2, t + 0.05);
          this.caption('Sever — a bright cut');
        } else if (arg === 'guard') {
          this.handSeal();
          this.bell(528, 0.7, 0.9, t + 0.1);
          [792, 1056, 1320].forEach((f, k) => this.tone({ f, dur: 1.2, gain: 0.06, attack: 0.02, at: t + 0.14 + k * 0.05, send: 0.7 }));
          this.hiss({ dur: 0.4, f: 2400, f2: 5000, q: 1.5, gain: 0.1, delay: 0.1, send: 0.4 });
          this.sparkle(4, 0.03, t + 0.2, 0.3);
          this.caption('Shield — a chime');
        } else if (arg === 'domain') {
          this.handSeal();
          this.duck(0.25, 2.4, 1.6);
          this.gong(62, 5.5, 0.55, t + 0.12);
          this.thump(70, 22, 1.8, 0.75, t + 0.12, 0.4);
          this.choir([98, 147, 196, 294], 3.6, 0.1, t + 0.1);
          this.tone({ type: 'sawtooth', f: 98, f2: 147, dur: 2.4, gain: 0.07, attack: 0.9, lp: 900, send: 0.6, delay: 0.1 });
          this.hiss({ dur: 1.5, f: 200, f2: 5000, q: 1.2, gain: 0.3, attack: 0.9, delay: 0.1, send: 0.4 });
          this.bell(131, 0.6, 2.2, t + 0.6);
          this.caption('Forbidden Seal — the air collapses');
        }
        break;
      case 'seal': this.handSeal(); break;
      // ---- movement, poise and executions (all synthesised here: original sound only)
      case 'dodge':
        this.hiss({ dur: 0.18, f: 900, f2: 3800, q: 1.4, gain: 0.18, pan: (arg?.dir || 0) * 0.5 });
        this.woodClack(0.05, 700, t + 0.02, (arg?.dir || 0) * 0.4);
        break;
      case 'evade':
        if (arg?.perfect) { this.sparkle(5, 0.05, t, 0.2); this.bell(880, 0.25, 0.5, t); this.caption('Perfect dodge'); }
        else this.hiss({ dur: 0.12, f: 2600, gain: 0.08 });
        break;
      case 'storm':
        this.duck(0.5, 0.3);
        this.hiss({ dur: 0.06, f: 6000, type: 'highpass', gain: 0.4 });
        this.thump(120, 30, 0.9, 0.7, t + 0.03, 0.5);
        this.hiss({ dur: 1.2, f: 1400, f2: 120, gain: 0.35, type: 'lowpass', at: t + 0.04, send: 0.5 });
        this.caption('Thunder strikes the marked ground');
        break;
      case 'poiseBreak':
        this.duck(0.4, 0.5);
        this.thump(180, 40, 0.5, 0.6);
        [330, 495, 660].forEach((f, k) => this.tone({ type: 'triangle', f, f2: f * 0.5, dur: 0.6, gain: 0.08, at: t + k * 0.03, send: 0.4 }));
        this.woodClack(0.2, 900, t);
        this.caption('Poise broken');
        break;
      case 'execReady':
        this.bell(392, 0.5, 1.2, t);
        this.bell(588, 0.35, 1.2, t + 0.12);
        this.caption('Execution ready');
        break;
      case 'execStart':
        this.duck(0.15, 3, 1.5);
        this.taikoHit(t, 1, 'don');
        this.hiss({ dur: 0.6, f: 300, f2: 6000, q: 1, gain: 0.2, attack: 0.3 });
        break;
      case 'sealCatch':
        this.bell(523, 0.8, 1.6, t);
        this.bell(784, 0.5, 1.6, t + 0.08);
        this.tone({ f: 2093, dur: 1.4, gain: 0.05, attack: 0.01, send: 0.8 });
        this.thump(160, 60, 0.2, 0.4);
        this.caption('Golden seals catch the blade');
        break;
      case 'silence':
        this.duck(0.02, 0.9, 0.5);
        this.tone({ f: 1760, dur: 1.2, gain: 0.025, attack: 0.3, send: 0.9 });
        this.caption('The rain stops in the air');
        break;
      case 'execPrompt':
        this.woodClack(0.18, 1300, t);
        this.woodClack(0.18, 1300, t + 0.18);
        break;
      case 'execInput':
        this.handSeal();
        if (arg?.quality === 'perfect') { this.bell(659, 0.6, 1, t); this.sparkle(6, 0.05, t, 0.3); }
        break;
      case 'thunderReverse':
        this.hiss({ dur: 1.2, f: 150, f2: 7000, q: 2, gain: 0.3, attack: 1.0, send: 0.4 });
        this.tone({ type: 'sawtooth', f: 40, f2: 400, dur: 1.2, gain: 0.08, attack: 1, lp: 1500 });
        this.caption('Lightning runs back up the blade');
        break;
      case 'afterimage':
        for (let k = 0; k < 4; k++) this.tone({ f: 880 - k * 110, f2: 220, dur: 0.3, gain: 0.05, at: t + k * 0.22, send: 0.5 });
        this.caption('The afterimages fold into him');
        break;
      case 'goldenPulse':
        this.duck(0.2, 1.2, 1);
        this.gong(73, 4, 0.55, t);
        this.thump(110, 28, 1.3, 0.8, t, 0.4);
        this.choir([147, 220, 294, 440], 2.6, 0.08, t + 0.05);
        break;
      case 'release':
        this.choir([196, 247, 294, 392], 4.5, 0.06, t);
        this.sparkle(10, 0.035, t + 0.2, 2.0);
        this.shaku(392, 3.5, 0.07, t + 0.4);
        this.caption('He comes apart into blue light');
        break;
      case 'lastSpark':
        this.hiss({ dur: 0.08, f: 6500, type: 'highpass', gain: 0.18, at: t + 1.3 });
        this.bell(1046, 0.25, 2.2, t + 1.32);
        break;
      case 'combo': this.playInner('sealReady'); break;
      case 'thunderFar': {
        // distant thunder: low filtered noise roll, quiet, on the ambience bus
        this.hiss({ dur: 2.2, f: 160, f2: 70, q: 0.7, gain: 0.12, type: 'lowpass', bus: 'ambience', attack: 0.25, pan: Math.random() - 0.5 });
        this.thump(60, 28, 1.1, 0.16);
        this.caption('Distant thunder');
        break;
      }
      case 'arc':
        this.hiss({ dur: 0.07, f: 5200, q: 4, gain: 0.05, pan: Math.random() - 0.5 });
        this.tone({ type: 'square', f: 90 + Math.random() * 60, dur: 0.06, gain: 0.02, lp: 2500 });
        break;
      case 'buffered': this.woodClack(0.04, 1500, t); break;
      case 'drillStep': { // training camp: a bright two-note temple chime per learned move
        const k = ['red', 'blue', 'slash', 'guard', 'domain'].indexOf(arg);
        const base = 523.25 * Math.pow(2, (k < 0 ? 0 : [0, 2, 4, 7, 9][k]) / 12);
        this.tone({ type: 'triangle', f: base, dur: 0.5, gain: 0.12, attack: 0.004, send: 0.5, at: t + 0.12 });
        this.tone({ type: 'sine', f: base * 1.5, dur: 0.8, gain: 0.08, attack: 0.004, send: 0.6, at: t + 0.22 });
        this.sparkle(3, 0.035, t + 0.18, 0.2);
        break;
      }
      case 'interlude': { // chapter card: the music dips, a low gong, then each act's own voice; silence is left under the narrator
        this.duck(0.45, 1.2, 2.4);
        this.gong(73.4, 4.5, 0.16, t + 0.05);
        if (arg === 'PROLOGUE') { // cold, empty: one pluck, a held fifth
          this.ks({ f: 293.7, gain: 0.07, bus: 'sfx', at: t + 0.9, bright: 0.4, decay: 0.997, lp: 3200, send: 0.7, dur: 2.5 });
          this.tone({ f: 146.8, dur: 4, gain: 0.03, attack: 1.4, send: 0.8 });
        } else if (arg === 'CHAPTER I') { // rain and a drawn blade
          this.hiss({ dur: 2.5, f: 6000, f2: 3000, type: 'highpass', gain: 0.04, attack: 0.8, send: 0.5 });
          this.ks({ f: 233, gain: 0.08, bus: 'sfx', at: t + 0.8, bright: 0.95, decay: 0.994, lp: 5000, send: 0.5, dur: 1.8 });
        } else if (arg === 'CHAPTER II') { // a distant roar-drum
          this.thump(70, 26, 1.0, 0.3, t + 0.7, 0.5);
          this.taikoHit(t + 1.3, 0.6, 'don');
        } else if (arg === 'CHAPTER III') { // lantern bells on the stair
          this.bell(131, 0.5, 1.6, t + 0.7); this.bell(196, 0.3, 1.6, t + 1.5);
        } else if (arg === 'FINAL CHAPTER') { // choir swell under the gong
          this.choir([98, 147, 196], 4.2, 0.06, t + 0.3);
          this.thump(60, 22, 1.2, 0.35, t + 0.3, 0.4);
        } else if (arg === 'EPILOGUE') { // dawn: flute and bell
          this.shaku(D4 * 2, 2.8, 0.07, t + 0.8, 0, 'sfx'); this.bell(587, 0.4, 1.4, t + 2.2);
        } else this.ks({ f: 293.7, gain: 0.07, bus: 'sfx', at: t + 0.9, bright: 0.4, decay: 0.997, lp: 3200, send: 0.7, dur: 2.5 });
        break;
      }
      case 'drillDone': this.bell(261.6, 0.7, 2.2, t + 0.1); this.choir([261.6, 329.6, 392], 2.4, 0.04, t + 0.1); break;
      case 'read':
        this.tone({ f: 1318, f2: 1975, dur: 0.25, gain: 0.08, send: 0.4 });
        this.caption('Kagero is reading you');
        break;
      case 'domainBind':
        this.gong(55, 4, 0.5, t);
        this.choir([110, 165, 220], 2.4, 0.07, t);
        break;
      case 'substitute': this.substitute(); break;
      case 'cloneAppear': this.cloneAppear(arg); break;
      case 'cloneDispel': this.cloneDispel(); break;
      case 'roar': this.roar(); break;
      case 'charge': this.charge(arg); break;
      case 'eyeFlash': this.eyeFlash(); break;
      case 'stinger': this.stinger(arg); break;
      case 'telegraph':
        if (arg === 'toll') { this.bell(98, 0.8, 1.2, t); this.caption('A bell begins to toll'); break; }
        if (arg === 'dash') { this.hiss({ dur: 0.5, f: 800, f2: 5000, q: 2, gain: 0.08, attack: 0.4 }); this.tone({ f: 600, f2: 2400, dur: 0.6, gain: 0.04, attack: 0.5 }); this.caption('He coils to dash'); break; }
        if (arg === 'stormfall') { this.hiss({ dur: 1.6, f: 140, f2: 60, q: 0.7, gain: 0.14, type: 'lowpass', attack: 0.3, send: 0.4 }); this.caption('The sky darkens'); break; }
        if (arg === 'splitter' || arg === 'descent') { this.tone({ type: 'sawtooth', f: 55, f2: 130, dur: 1.4, gain: 0.1, attack: 0.9, lp: 400, send: 0.4 }); this.caption('A heavy blow gathers'); break; }
        // rising shamisen tremolo + low horn
        for (let k = 0; k < 8; k++) this.ks({ f: 196 * Math.pow(2, (k * 1.3) / 12), gain: 0.05 + k * 0.006, bus: 'sfx', at: t + k * 0.07, bright: 0.95, decay: 0.99, lp: 5500, send: 0.3, dur: 0.5, pan: 0.1 });
        this.tone({ type: 'sawtooth', f: 70, f2: 150, dur: 0.9, gain: 0.12, attack: 0.4, lp: 450, send: 0.4 });
        this.hiss({ dur: 0.5, f: 300, f2: 1600, gain: 0.06, attack: 0.3 });
        this.caption('The enemy gathers power');
        break;
      case 'hit':
        this.duck(0.5, 0.25);
        this.hiss({ dur: 0.16, f: 900, f2: 8000, q: 1.6, type: 'bandpass', gain: 0.38, send: 0.1 });
        this.hiss({ dur: 0.02, f: 6000, q: 0.6, gain: 0.5 });
        this.tone({ type: 'square', f: 420, f2: 90, dur: 0.14, gain: 0.1, lp: 1800 });
        this.thump(100, 34, 0.45, 0.8);
        this.hiss({ dur: 0.26, f: 2600, f2: 140, gain: 0.45, type: 'lowpass', send: 0.15 });
        this.hiss({ dur: 0.035, f: 3200, q: 0.7, gain: 0.3 });
        this.tone({ type: 'sawtooth', f: 210, f2: 70, dur: 0.22, gain: 0.14, lp: 650 });
        this.caption('You are struck');
        break;
      case 'block':
        this.duck(0.7, 0.15);
        this.hiss({ dur: 0.14, f: 5000, f2: 1500, q: 1.2, gain: 0.35, type: 'bandpass' });
        [520, 1170, 1820, 2640].forEach((f, k) => this.tone({ f, dur: 0.55 - k * 0.08, gain: 0.12 / (k + 1), attack: 0.002, send: 0.45 }));
        this.thump(150, 70, 0.1, 0.25);
        if (arg?.perfect) {
          this.bell(880, 0.8, 0.7);
          this.bell(1320, 0.4, 0.6, t + 0.05);
          this.sparkle(7, 0.045, t, 0.3);
          this.hiss({ dur: 0.35, f: 8000, f2: 11000, type: 'highpass', gain: 0.1, send: 0.4 });
          this.caption('Perfect Block!');
        } else this.caption('Blocked');
        break;
      case 'strikeNear':
        // the strike lands in half a second: a short, dry two-note tick (distinct from the telegraph swell), higher for a dodge
        this.tone({ type: 'triangle', f: arg?.lanes ? 1180 : 880, dur: 0.07, gain: 0.07, attack: 0.002, send: 0.1 });
        this.tone({ type: 'triangle', f: arg?.lanes ? 1480 : 1320, dur: 0.09, gain: 0.06, attack: 0.002, delay: 0.09, send: 0.15 });
        // wind-up cue: a bright upward blade-whistle plus a hard high ping, cutting above the arena music
        this.tone({ type: 'sawtooth', f: 700, f2: 2600, dur: 0.38, gain: 0.05, attack: 0.05, lp: 5200, send: 0.2 });
        this.tone({ type: 'square', f: 2093, dur: 0.1, gain: 0.05, attack: 0.001, send: 0.25 });
        this.hiss({ dur: 0.3, f: 2000, f2: 9000, type: 'bandpass', q: 1.5, gain: 0.07, attack: 0.2 });
        break;
      case 'heartbeat':
        // lub-dub, louder and lower the closer to death
        { const g = 0.16 + 0.14 * (1 - Math.min(1, arg?.hp ?? 0.3));
          this.thump(70, 38, 0.16, g, t + 0.12, 0.05);
          this.thump(58, 34, 0.2, g * 0.75, t + 0.38, 0.05); }
        break;
      case 'lastStand':
        // the blow that should have ended it: everything drops out, a deep heart-thump, then one bright breath of bell
        this.duck(0.3, 0.9);
        this.thump(52, 28, 0.5, 0.7);
        this.thump(64, 30, 0.35, 0.5, t + 0.3, 0.05);
        this.hiss({ dur: 0.5, f: 600, f2: 3400, q: 0.8, gain: 0.16, type: 'bandpass', attack: 0.35 });
        this.tone({ f: 880, dur: 1.1, gain: 0.1, attack: 0.02, send: 0.5, delay: 0.55 });
        this.tone({ f: 1320, dur: 0.9, gain: 0.06, attack: 0.02, send: 0.5, delay: 0.6 });
        this.caption('Not yet');
        break;
      case 'lateGuard':
        // the Shield caught most of it: a muffled block, no bell
        this.duck(0.8, 0.1);
        this.hiss({ dur: 0.12, f: 3000, f2: 900, q: 1, gain: 0.25, type: 'bandpass' });
        this.tone({ f: 360, f2: 240, dur: 0.3, gain: 0.12, attack: 0.002, send: 0.3 });
        this.caption('Late guard');
        break;
      case 'impact':
        this.thump(140, 42, 0.3, 0.55);
        this.hiss({ dur: 0.2, f: 2200, f2: 260, gain: 0.3, type: 'lowpass' });
        this.hiss({ dur: 0.03, f: 3000, gain: 0.2 });
        break;
      case 'shieldBreak':
        this.duck(0.4, 0.6);
        this.hiss({ dur: 0.8, f: 9000, f2: 1800, type: 'highpass', gain: 0.4, q: 0.5, send: 0.3 });
        [880, 1320, 1760, 2210, 3100].forEach((f, k) => this.tone({ f, f2: f * 0.97, dur: 0.8, gain: 0.07, attack: 0.002, delay: k * 0.025, send: 0.55, pan: rnd(-0.5, 0.5) }));
        this.sparkle(8, 0.04, t, 0.4);
        this.gong(90, 2.4, 0.4, t + 0.02);
        this.thump(90, 30, 0.6, 0.6);
        this.caption('The shield shatters');
        break;
      case 'wraithSpawn':
        this.hiss({ dur: 1, f: 500, f2: 2200, q: 4, gain: 0.14, attack: 0.5, pan: rnd(-0.6, 0.6), send: 0.6 });
        this.tone({ f: 233, f2: 246, dur: 1.2, gain: 0.07, attack: 0.6, send: 0.7 });
        this.tone({ f: 220, f2: 233, dur: 1.2, gain: 0.07, attack: 0.6, send: 0.7 });
        this.tone({ f: 55, f2: 80, dur: 1.1, gain: 0.2, attack: 0.5 });
        this.caption('A wraith rises');
        break;
      case 'wraithDown':
        this.tone({ f: 990, f2: 190, dur: 0.9, gain: 0.1, send: 0.7 });
        this.tone({ f: 1480, f2: 280, dur: 0.7, gain: 0.05, send: 0.7 });
        this.hiss({ dur: 0.5, f: 5000, f2: 500, gain: 0.14, send: 0.3 });
        this.bell(294, 0.3, 0.7, t + 0.1);
        break;
      case 'biteWarn':
        for (let k = 0; k < 5; k++) this.ks({ f: 233 * Math.pow(2, k / 12), gain: 0.06, bus: 'sfx', at: t + k * 0.06, bright: 0.95, decay: 0.99, lp: 5000, send: 0.2, dur: 0.35 });
        this.tone({ type: 'triangle', f: 200, f2: 330, dur: 0.5, gain: 0.07, attack: 0.2 });
        break;
      case 'phase':
        this.duck(0.3, 1.2, 1.2);
        this.roar();
        this.tone({ type: 'sawtooth', f: 220, f2: 50, dur: 1.4, gain: 0.2, lp: 900, send: 0.4 });
        this.hiss({ dur: 1.2, f: 600, f2: 90, gain: 0.3, attack: 0.1 });
        this.caption('The enemy changes form');
        break;
      case 'charm':
        // the shards click home: a bright bell over a soft low knock
        this.bell(1046, 0.5, 1.4, t);
        this.bell(1568, 0.25, 1.0, t + 0.06);
        this.thump(180, 90, 0.25, 0.35, t, 0.1);
        break;
      case 'bossDown':
        this.duck(0.2, 2.5, 1.5);
        this.thump(100, 26, 1.6, 0.8, t, 0.4);
        this.gong(65, 5, 0.5, t + 0.05);
        this.bell(98, 1.0, 1.6, t + 0.3);
        this.hiss({ dur: 1.0, f: 4000, f2: 200, gain: 0.25, type: 'lowpass' });
        // the body meets the ground as the camera comes round, then the embers lift away
        this.thump(70, 22, 0.9, 0.7, t + 2.35, 0.3);
        this.hiss({ dur: 2.2, f: 300, f2: 2400, gain: 0.08, attack: 1.2, type: 'bandpass' });
        break;
      case 'finisher':
        this.handSeal();
        this.charge(1.5);
        this.tone({ f: 200, f2: 1600, dur: 1.6, gain: 0.12, attack: 1.2, send: 0.4 });
        this.caption('The Crossed Seal');
        break;
      case 'shatter':
        this.duck(0.15, 3, 1.5);
        this.thump(80, 20, 2.4, 0.9, t, 0.5);
        this.hiss({ dur: 1.8, f: 10000, f2: 400, gain: 0.5, type: 'highpass', send: 0.5 });
        this.gong(55, 6, 0.6, t);
        this.bell(110, 1.1, 1.6, t + 0.1);
        this.sparkle(10, 0.04, t, 1.2);
        this.choir([110, 165, 220], 3.5, 0.08, t + 0.2);
        this.caption('The Domain shatters');
        break;
      case 'landing':
        this.duck(0.35, 1.2);
        this.thump(90, 24, 1.4, 0.85, t, 0.3);
        this.hiss({ dur: 0.9, f: 1000, f2: 70, gain: 0.45, type: 'lowpass' });
        this.hiss({ dur: 0.4, f: 4000, f2: 800, gain: 0.12, delay: 0.05 });
        this.caption('You land on the summit');
        break;
      case 'bell':
        this.bell(130, 1.4, 1.4); this.bell(196, 0.7, 1.4);
        this.caption('The bell tolls');
        break;
      case 'chapter':
        if (arg === 'boss') { // boss intro: a held breath of near-silence, a rising dread, then the gong lands as the name appears
          this.hush(0.04, 1.5, 2.6);
          this.tone({ type: 'sawtooth', f: 55, f2: 110, dur: 1.5, gain: 0.07, attack: 1.3, lp: 420, send: 0.5, at: t });
          this.hiss({ dur: 1.4, f: 300, f2: 3200, q: 2, gain: 0.08, attack: 1.2, at: t });
          this.thump(70, 28, 0.9, 0.55, t + 1.4, 0.4);
          this.gong(65.4, 5, 0.3, t + 1.45);
          this.shaku(D4 * 0.5, 2.8, 0.07, t + 1.9, 0, 'sfx');
          break;
        }
        if (arg === 'story') { this.gong(98, 3.5, 0.1, t); this.tone({ f: 196, dur: 3, gain: 0.03, attack: 0.8, send: 0.9 }); break; } // quieter: the narration carries the scene
        this.gong(98, 3.5, 0.2, t);
        this.shaku(D4, 2.4, 0.07, t + 0.15, 0, 'sfx');
        this.tone({ f: 196, dur: 2.2, gain: 0.04, attack: 0.4, send: 0.8 });
        break;
      case 'choiceHush': // the choice at the bell: everything stops, one heartbeat, one far bell
        this.hush(0.03, 6, 3);
        this.thump(60, 30, 0.7, 0.4, t + 0.3, 0.3);
        this.thump(60, 30, 0.7, 0.3, t + 0.9, 0.3);
        this.bell(98, 0.35, 3.5, t + 1.6);
        break;
      case 'ending': // payoff, layered under the 'dawn' stinger: alone = one clear bell tolling into silence; together = two bells in unison
        if (arg === 'mercy') { this.bell(196, 0.9, 2.6, t + 0.1); this.bell(294, 0.7, 2.6, t + 0.1); this.sparkle(5, 0.03, t + 0.8, 1.2); }
        else { this.bell(130, 1.3, 4, t + 0.1); this.gong(65.4, 6, 0.2, t + 0.1); }
        break;
      case 'retry':
        this.duck(0.3, 1.0);
        this.thump(120, 35, 0.9, 0.55);
        this.woodClack(0.18, 600, t + 0.02);
        this.shaku(220, 1.6, 0.07, t + 0.2, 0, 'sfx');
        this.caption('You fall — and stand again');
        break;
      case 'defeat':
        this.duck(0.15, 3.5, 2);
        this.gong(55, 6, 0.5, t);
        this.thump(100, 24, 2.2, 0.6, t, 0.5);
        this.bell(82, 1.0, 2.0, t + 0.2);
        this.shaku(196, 3.4, 0.09, t + 0.6, 0, 'sfx');
        break;
      case 'boon':
        [0, 2, 3, 7].forEach((s, k) => this.ks({ f: D4 * 2 * Math.pow(2, s / 12), gain: 0.1, bus: 'sfx', at: t + k * 0.08, bright: 0.35, decay: 0.9972, lp: 4000, send: 0.7, dur: 1.8 }));
        this.bell(784, 0.35, 0.8, t + 0.3);
        this.sparkle(5, 0.04, t + 0.2, 0.5);
        break;
      case 'sealReady':
        this.bell(392, 0.8, 0.9);
        this.sparkle(4, 0.04, t + 0.1, 0.3);
        this.choir([196, 294], 1.8, 0.05, t);
        this.caption('The Seal is full');
        break;
      case 'fail':
        this.tone({ f: 220, f2: 140, dur: 0.1, gain: 0.1, lp: 700, attack: 0.002 });
        this.woodClack(0.07, 520);
        break;
      case 'ui':
        if (arg === 'hover') this.uiHover(); else if (arg === 'confirm') this.uiConfirm(); else if (arg === 'back') this.uiBack(); else this.uiClick();
        break;
      case 'win': {
        this.duck(0.3, 6, 2);
        this.gong(98, 6, 0.4, t);
        this.bell(130, 1.2, 2, t + 0.1);
        this.bell(260, 0.6, 2, t + 0.3);
        for (let k = 0; k < 8; k++) this.thump(150, 60, 0.25, 0.28 * (0.5 + k / 14), t + 0.05 + k * 0.09, 0.3); // drum roll
        this.thump(130, 36, 1.2, 0.7, t + 0.85, 0.4);
        [0, 2, 3, 7, 8, 12, 14, 15, 19].forEach((s, k) => this.ks({ f: D4 * Math.pow(2, s / 12), gain: 0.11, bus: 'sfx', at: t + 0.9 + k * 0.14, bright: 0.35, decay: 0.9972, lp: 4000, send: 0.7, dur: 2.2 }));
        [[0, 2.4], [7, 2.2], [3, 2.0], [0, 4.0]].forEach(([s, d], k) => this.shaku(D4 * 2 * Math.pow(2, s / 12), d, 0.1, t + 1.0 + k * 1.3, 0, 'sfx'));
        this.choir([D4 * 0.5, D4 * 0.75, D4], 7, 0.07, t + 0.8);
        this.sparkle(8, 0.035, t + 2.4, 2);
        break;
      }
      // ---- cues the game triggers that previously had no synth
      case 'strike': this.strikeCue(arg, t); break;
      case 'recognised': { // a quiet confirm chime per sign (pentatonic, so any order sounds musical)
        const k = ['red', 'blue', 'slash', 'guard', 'domain'].indexOf(arg);
        const f = 659.25 * Math.pow(2, [0, 2, 4, 7, 9][k < 0 ? 0 : k] / 12);
        this.tone({ type: 'triangle', f, dur: 0.3, gain: 0.05, attack: 0.003, send: 0.5, bus: 'ui' });
        this.tone({ f: f * 2, dur: 0.18, gain: 0.02, attack: 0.002, send: 0.6, bus: 'ui', delay: 0.02 });
        break;
      }
      case 'dissolve':
        this.sparkle(12, 0.03, t, 1.6);
        this.hiss({ dur: 1.6, f: 5200, f2: 900, type: 'highpass', gain: 0.07, attack: 0.3, send: 0.6 });
        this.tone({ f: 1320, f2: 330, dur: 2.0, gain: 0.04, attack: 0.5, send: 0.8 });
        break;
      case 'bossEnter': this.bossEnter(arg, t); break;
      case 'footstep': this.footstep(typeof arg === 'string' ? arg : 'stone'); break;
      case 'grief': // low, held, almost no motion: a stinger for loss
        this.duck(0.18, 3.5, 2.5);
        this.tone({ f: 98, dur: 4.5, gain: 0.07, attack: 1.2, send: 0.8, lp: 600 });
        this.tone({ f: 103.8, dur: 4.5, gain: 0.05, attack: 1.4, send: 0.8, lp: 600 });
        this.shaku(196, 3.2, 0.06, t + 0.8, 0, 'sfx');
        break;
      case 'silenceBreak': this.thump(70, 30, 0.5, 0.3); this.woodClack(0.1, 800); break;
      default: break;
    }
  }

  /** Per-attack strike layer (the impact itself is the 'hit' cue): each enemy attack gets its own sonic family. */
  strikeCue(id, t) {
    const lay = (fn) => fn();
    switch (id) {
      case 'cleave': lay(() => { this.hiss({ dur: 0.2, f: 600, f2: 3200, q: 1.2, gain: 0.22 }); this.tone({ f: 130, f2: 55, dur: 0.25, gain: 0.16, attack: 0.004 }); }); break;
      case 'descent': lay(() => { this.hiss({ dur: 0.4, f: 3500, f2: 200, q: 0.8, gain: 0.26, type: 'lowpass', send: 0.2 }); this.thump(80, 26, 0.7, 0.4, t + 0.05, 0.3); }); break;
      case 'rapture': lay(() => { for (let k = 0; k < 2; k++) { this.hiss({ dur: 0.12, f: 1800, f2: 6000, q: 1.5, gain: 0.2, at: t + k * 0.12 }); this.tone({ f: 330, f2: 110, dur: 0.12, gain: 0.1, at: t + k * 0.12 }); } }); break;
      case 'ward': lay(() => { this.bell(311, 0.45, 0.9, t); this.tone({ type: 'sawtooth', f: 160, f2: 90, dur: 0.5, gain: 0.07, lp: 600, send: 0.3 }); }); break;
      case 'sweep': lay(() => { this.hiss({ dur: 0.3, f: 1200, f2: 4200, q: 1.8, gain: 0.2, pan: -0.4 }); this.tone({ type: 'triangle', f: 1400, f2: 1100, dur: 0.35, gain: 0.05, send: 0.5, pan: 0.3 }); }); break;
      case 'toll': lay(() => { this.bell(98, 1.1, 1.3, t); this.bell(196, 0.4, 1.0, t); this.thump(70, 28, 0.6, 0.4, t, 0.4); }); break;
      case 'dash': lay(() => { this.hiss({ dur: 0.09, f: 3000, f2: 9000, q: 2, gain: 0.26 }); this.tone({ type: 'square', f: 1800, f2: 400, dur: 0.08, gain: 0.05, lp: 3000 }); }); break;
      case 'mirage': lay(() => { this.sparkle(5, 0.035, t, 0.15); this.hiss({ dur: 0.25, f: 2400, f2: 800, q: 1, gain: 0.12, send: 0.5 }); }); break;
      case 'splitter': lay(() => { this.hiss({ dur: 0.5, f: 700, f2: 7000, q: 1.5, gain: 0.3, send: 0.3 }); this.thump(70, 22, 1.0, 0.5, t + 0.1, 0.4); this.gong(80, 2, 0.18, t + 0.1); }); break;
      case 'stormfall': lay(() => { this.hiss({ dur: 0.05, f: 7000, type: 'highpass', gain: 0.3 }); this.thump(90, 28, 0.8, 0.45, t + 0.02, 0.5); }); break;
      case 'roar': lay(() => { this.hiss({ dur: 0.8, f: 900, f2: 120, q: 0.9, gain: 0.25, type: 'lowpass', send: 0.4 }); this.thump(60, 20, 1.2, 0.5, t, 0.5); }); break;
      default: this.hiss({ dur: 0.14, f: 1200, f2: 4000, gain: 0.12 });
    }
  }

  /** Boss entrance stings, one per boss. */
  bossEnter(boss, t) {
    this.duck(0.25, 2.2, 1.6);
    if (boss === 'kagero' || boss === 'rival') { // rain-soaked blade draw
      this.hiss({ dur: 0.5, f: 3000, f2: 9000, q: 3, gain: 0.18, type: 'bandpass' });
      this.tone({ f: 4200, f2: 4300, dur: 1.4, gain: 0.03, attack: 0.02, send: 0.9 });
      this.ks({ f: 196, gain: 0.1, bus: 'sfx', at: t + 0.35, bright: 0.95, decay: 0.994, lp: 5000, send: 0.5, dur: 1.4 });
      this.thump(90, 30, 0.7, 0.4, t + 0.35, 0.4);
    } else if (boss === 'beast') { this.roar(); }
    else if (boss === 'warden') { // three slow lantern bells
      for (let k = 0; k < 3; k++) this.bell(110 * (k === 2 ? 1.5 : 1), 0.8, 1.6, t + k * 0.7);
      this.thump(70, 24, 1.2, 0.5, t + 1.4, 0.4);
    } else { // abbot (and any unknown boss): gong, choir, rising pull
      this.gong(55, 5, 0.35, t);
      this.choir([110, 165, 220], 3.6, 0.07, t + 0.2);
      this.hiss({ dur: 1.5, f: 200, f2: 3000, q: 1.2, gain: 0.14, attack: 1.1, send: 0.4 });
    }
  }

  speak(text) {
    if (this.muted || !('speechSynthesis' in window)) return;
    const v = speechSynthesis.getVoices().find((x) => x.localService && x.lang.startsWith('en'));
    if (!v) return;
    this.duck(0.5, 4, 1.5);
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.rate = 0.86; u.pitch = 0.6; u.volume = Math.min(1, this.vol.master * this.vol.sfx);
    speechSynthesis.speak(u);
  }
}
