// The storyteller: reads the chapter narration aloud with the device's own speech voices (Web Speech API).
// Nothing is downloaded and no text leaves the device. Picks the calmest, most natural English voice available
// (neural / "natural" voices first, British storyteller voices next) and falls back to silent timed subtitles
// when the device has no voice or speech is switched off.

const PREFER = [/natural/i, /neural/i, /premium|enhanced/i, /daniel|arthur|oliver|george|ryan|thomas/i, /google uk english male/i, /en-gb/i, /google us english/i];

export class Narrator {
  constructor() {
    this.ok = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    this.voice = null;
    this.enabled = true;
    this.volume = 1;
    this.token = 0;
    this.onState = null; // (speaking:boolean) => void, lets the music sit under the voice
    if (!this.ok) return;
    const pick = () => { this.voice = this.pickVoice(); };
    pick();
    speechSynthesis.addEventListener?.('voiceschanged', pick);
    // iOS only lets a page speak after a user gesture has spoken once: prime it on the first touch or key
    const prime = () => {
      removeEventListener('pointerdown', prime, true); removeEventListener('keydown', prime, true);
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (_) { /* ignore */ }
    };
    addEventListener('pointerdown', prime, true); addEventListener('keydown', prime, true);
  }

  pickVoice() {
    const all = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
    if (!all.length) return null;
    const score = (v) => {
      let s = 0;
      PREFER.forEach((re, i) => { if (re.test(`${v.name} ${v.lang}`)) s += (PREFER.length - i) * 10; });
      if (/female|zira|samantha|karen|moira|tessa|susan|hazel/i.test(v.name)) s -= 5; // a low storyteller voice reads best
      if (/novelty|whisper|bad news|bells|boing|bubbles|cellos|zarvox|trinoids|organ|hysterical|deranged|albert|jester|wobble|superstar|grandma|grandpa|junior|ralph|fred|kathy/i.test(v.name)) s -= 500;
      if (v.localService) s += 3;
      return s;
    };
    return all.sort((a, b) => score(b) - score(a))[0];
  }

  /** Estimated reading time in seconds, used when there is no voice and as a safety net if a voice never ends. */
  static estimate(text) { return 0.9 + text.split(/\s+/).length * 0.4; }

  /** Speak one line; resolves when it has been said (or its subtitle time has passed). */
  say(text, opts = {}) {
    const token = ++this.token;
    const est = opts.fast ? Math.max(1.4 + text.length * 0.05, Narrator.estimate(text) * 0.62) : Narrator.estimate(text);
    return new Promise((resolve) => {
      let done = false;
      const t0 = performance.now();
      const minMs = (1.4 + text.length * 0.05) * 1000; // a line is never on screen for less than this, even if speech fails or ends at once
      const finish = () => {
        if (done) return; done = true; clearTimeout(guard);
        const mine = token === this.token;
        if (mine) this.onState?.(false);
        // a breath after the line: short punchy lines and trailing-off lines land harder with silence after them
        const words = text.split(/\s+/).length, tail = opts.fast ? 0 : (/\.\.\.|\u2026/.test(text) ? 900 : words <= 2 ? 1100 : words <= 7 ? 700 : /[?!]$/.test(text) ? 450 : 0);
        if (tail && mine) setTimeout(() => resolve(token === this.token), tail); else resolve(mine);
      };
      const soon = () => { const left = minMs - (performance.now() - t0); if (left <= 30) finish(); else { clearTimeout(guard); guard = setTimeout(finish, left); } };
      if (this.enabled && !opts.fast) this.onState?.(true);
      const speaking = this.ok && this.enabled && this.voice && this.volume > 0.01;
      let guard = setTimeout(finish, (speaking ? est * 1.9 + 2 : est) * 1000);
      if (!speaking) return;
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.voice = this.voice; u.lang = this.voice.lang;
        u.rate = opts.rate ?? (/\.\.\.|\u2026/.test(text) ? 0.84 : 0.9); u.pitch = opts.pitch ?? (/^[A-Z ]{6,}[.!,]/.test(text) ? 0.7 : 0.82); // trailing-off lines slow down, shouted ones sit lower
        u.volume = Math.min(1, this.volume);
        u.onend = soon; u.onerror = () => { clearTimeout(guard); guard = setTimeout(finish, Math.max(minMs, est * 1000)); };
        speechSynthesis.speak(u);
      } catch (_) { /* fall back to the subtitle timer */ }
    });
  }

  stop() { this.token++; this.onState?.(false); if (this.ok) try { speechSynthesis.cancel(); } catch (_) { /* ignore */ } }
}
