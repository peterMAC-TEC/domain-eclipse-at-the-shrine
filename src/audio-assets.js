// File-based audio: manifest lookup, lazy loading, variation pools, voice caps and music stems.
//
// public/assets/audio/audio-manifest.json maps stable IDs (MUS_004_BASE, SFX_PLAYER_DODGE, ...) to files and to the
// game cues that trigger them ("cast:red", "storm", "telegraph:splitter", ...). Entries marked status "missing" are
// never requested: the procedural synth in audio.js stays in charge of them (a TEMPORARY fallback) and one
// development warning lists the exact files still needed. Adding a licensed file + setting status "present" is
// all it takes to swap a sound in; no gameplay code changes.

const BASE = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
const XFADE = 1.4; // seconds for musical crossfades

/** Cue keys for a play(type, arg) call, most specific first. */
export function cueKeys(type, arg) {
  const subs = [];
  if (typeof arg === 'string' || typeof arg === 'number') subs.push(arg);
  else if (arg && typeof arg === 'object') {
    if (arg.perfect) subs.push('perfect');
    for (const k of ['quality', 'id', 'attack', 'sign']) if (typeof arg[k] === 'string') subs.push(arg[k]);
  }
  return [...subs.map((s) => `${type}:${s}`), type];
}

export class AudioAssets {
  constructor() {
    this.entries = new Map();   // id -> entry
    this.byCue = new Map();     // cue key -> entry
    this.buffers = new Map();   // file -> AudioBuffer | null (failed)
    this.loading = new Map();   // file -> Promise
    this.voices = new Map();    // id -> live count
    this.lastPlay = new Map();  // id -> ctx time
    this.lastVar = new Map();   // id -> last variation index
    this.missing = [];
    this.ready = false;
    this.stems = { group: null, nodes: new Map(), target: {} };
  }

  async init(ctx, buses, { probe = false } = {}) {
    this.ctx = ctx;
    this.buses = buses;
    this.probeAll = probe;
    let doc;
    try {
      const res = await fetch(`${BASE}/assets/audio/audio-manifest.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(res.status);
      doc = await res.json();
    } catch (e) {
      console.warn('[audio] audio-manifest.json could not be loaded — all audio is the TEMPORARY procedural synth.', e);
      return;
    }
    this.base = `${BASE}/${doc.base || 'assets/audio/'}`;
    for (const e of doc.assets) {
      this.entries.set(e.id, e);
      for (const c of e.cues || []) if (!this.byCue.has(c)) this.byCue.set(c, e);
      if (e.status === 'missing' && !probe) this.missing.push(e);
    }
    // a development note only: players never see a list of files we have not supplied yet
    if (this.missing.length && import.meta.env?.DEV) {
      const slice = this.missing.filter((e) => e.priority === 'slice');
      console.warn(`[audio] ${this.missing.length} of ${doc.assets.length} audio assets are not supplied yet; the procedural synth stands in (TEMPORARY). `
        + `Vertical-slice files still needed:\n${slice.map((e) => `  ${e.id}: ${e.files.join(', ')}`).join('\n')}\nFull list: ASSET_MANIFEST.md`);
    }
    // preload short essential cues; everything else loads on first use
    for (const e of this.entries.values()) if (e.preload && this.usable(e)) e.files.forEach((f) => this.load(f));
    this.ready = true;
  }

  usable(e) { return e && (e.status !== 'missing' || this.probeAll); }
  get stats() { return { total: this.entries.size, supplied: [...this.entries.values()].filter((e) => e.status !== 'missing').length }; }

  load(file) {
    if (this.buffers.has(file)) return Promise.resolve(this.buffers.get(file));
    if (this.loading.has(file)) return this.loading.get(file);
    const url = this.base + file;
    const p = fetch(url)
      .then((r) => {
        const type = r.headers.get('content-type') || '';
        if (!r.ok || type.includes('text/html')) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((ab) => this.ctx.decodeAudioData(ab))
      .then((buf) => { this.buffers.set(file, buf); return buf; })
      .catch((err) => {
        console.warn(`[audio] missing or undecodable file ${url} (${err.message}) — using the procedural fallback.`);
        this.buffers.set(file, null);
        return null;
      })
      .finally(() => this.loading.delete(file));
    this.loading.set(file, p);
    return p;
  }

  /** Plays the asset for the first matching cue. Returns the entry if a file played, else null (caller synthesises). */
  play(keys, { pan = 0, gainMul = 1 } = {}) {
    if (!this.ready) return null;
    let e = null;
    for (const k of keys) { e = this.byCue.get(k); if (e) break; }
    if (!this.usable(e)) return null;
    return this.playEntry(e, { pan, gainMul });
  }

  playId(id, opts) { const e = this.entries.get(id); return this.usable(e) ? this.playEntry(e, opts) : null; }

  playEntry(e, { pan = 0, gainMul = 1 } = {}) {
    const ctx = this.ctx;
    // variation pool: never the same take twice in a row
    let vi = 0;
    if (e.files.length > 1) {
      vi = Math.floor(Math.random() * e.files.length);
      if (vi === this.lastVar.get(e.id)) vi = (vi + 1) % e.files.length;
    }
    const file = e.files[vi];
    const buf = this.buffers.get(file);
    if (!buf) { if (!this.buffers.has(file)) this.load(file); return null; } // first use: synth now, file next time
    // overlap guard: cap voices per sound and swallow machine-gun retriggers
    const now = ctx.currentTime;
    const live = this.voices.get(e.id) || 0;
    if (live >= (e.maxVoices || 3) || now - (this.lastPlay.get(e.id) ?? -1) < 0.03) return e;
    this.lastVar.set(e.id, vi);
    this.lastPlay.set(e.id, now);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!e.loop;
    src.playbackRate.value = e.files.length > 1 ? 1 : 0.97 + Math.random() * 0.06; // slight pitch variation
    const g = ctx.createGain();
    g.gain.value = (e.gain ?? 1) * gainMul / Math.sqrt(1 + live);
    let tail = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); tail = p; }
    tail.connect(this.buses[e.bus] || this.buses.sfx);
    src.connect(g);
    this.voices.set(e.id, live + 1);
    src.onended = () => { this.voices.set(e.id, Math.max(0, (this.voices.get(e.id) || 1) - 1)); try { tail.disconnect(); g.disconnect(); } catch (_) { /* gone */ } };
    src.start();
    return e;
  }

  /** Start a looping asset (ambience). Returns a stop(fade) function, or null if the file is not supplied/loaded. */
  async loop(id, gain = 1) {
    const e = this.entries.get(id);
    if (!this.usable(e)) return null;
    const buf = await this.load(e.files[0]);
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0;
    src.connect(g); g.connect(this.buses[e.bus] || this.buses.ambience);
    src.start();
    g.gain.setTargetAtTime((e.gain ?? 1) * gain, this.ctx.currentTime, 0.8);
    return (fade = 1.5) => { const t = this.ctx.currentTime; g.gain.setTargetAtTime(0, t, fade / 3); try { src.stop(t + fade * 2); } catch (_) { /* stopped */ } };
  }

  // ---------------------------------------------------------------- music stems
  /** True when every stem of the group is supplied (they may still be loading). */
  hasGroup(group) {
    const stems = [...this.entries.values()].filter((e) => e.group === group);
    return stems.length > 0 && stems.every((e) => this.usable(e));
  }

  /**
   * Mix a stem group: levels is { STEM_ID: gain }. Stems start together, sample-aligned and looped, and only
   * their gains move afterwards, so state changes are crossfades, never restarts. Returns false if not supplied.
   */
  async setStems(group, levels) {
    if (!group || !this.hasGroup(group)) { this.fadeOutStems(); return false; }
    const stems = [...this.entries.values()].filter((e) => e.group === group);
    if (this.stems.group !== group) {
      const bufs = await Promise.all(stems.map((e) => this.load(e.files[0])));
      if (bufs.some((b) => !b)) return false;
      this.fadeOutStems();
      const when = this.ctx.currentTime + 0.08;
      this.stems.group = group;
      stems.forEach((e, i) => {
        const src = this.ctx.createBufferSource();
        src.buffer = bufs[i]; src.loop = true;
        const g = this.ctx.createGain(); g.gain.value = 0;
        src.connect(g); g.connect(this.buses.music);
        src.start(when);
        this.stems.nodes.set(e.id, { src, g });
      });
    }
    const t = this.ctx.currentTime;
    for (const [id, n] of this.stems.nodes) n.g.gain.setTargetAtTime((levels[id] ?? 0) * (this.entries.get(id).gain ?? 1), t, XFADE / 3);
    return true;
  }

  fadeOutStems() {
    if (!this.stems.nodes.size) return;
    const t = this.ctx.currentTime;
    for (const { src, g } of this.stems.nodes.values()) { g.gain.setTargetAtTime(0, t, XFADE / 3); try { src.stop(t + XFADE * 2); } catch (_) { /* stopped */ } }
    this.stems.nodes = new Map();
    this.stems.group = null;
  }
}
