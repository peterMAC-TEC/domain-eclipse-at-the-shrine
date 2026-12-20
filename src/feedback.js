// Playtest feedback. Paste your Google Form's pre-filled link into FEEDBACK_URL (see docs/playtest-kit.md):
// make the link with the answer "STATS" in the "Play stats" question, and the game swaps that word for this
// session's anonymous stats. Leave it empty to hide the feedback buttons.
// Only gameplay numbers are sent: no name, no camera frames, no device identifiers.
export const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdon5mnAUt7XPb8WtEx6cQjfYbXBM4pZxh8DLnqel2fM7VoSw/viewform?usp=pp_url&entry.1328029401=STATS';

const session = { started: Date.now(), runs: 0, furthest: '', deaths: 0, won: false, input: 'touch/keys', chapters: new Set(), feel: {} };
export function noteRun() { session.runs++; }
export function noteChapter(id) { session.chapters.add(id); session.furthest = id; }
export function noteDeath() { session.deaths++; }
export function noteWin() { session.won = true; }
export function noteCamera() { session.input = 'camera'; }
/** Feel counters for tuning: how often the late-guard grace saved a hit. Counts only, no content. */
export function noteFeel(kind) { session.feel[kind] = (session.feel[kind] || 0) + 1; }

export function statsLine() {
  const mins = Math.round((Date.now() - session.started) / 60000);
  const device = matchMedia('(pointer: coarse)').matches ? 'phone/tablet' : 'computer';
  return `${mins} min · ${session.runs} run(s) · furthest: ${session.furthest || 'title'} · ${session.chapters.size} chapters seen · deaths: ${session.deaths} · finished: ${session.won ? 'yes' : 'no'} · late guards: ${session.feel.late || 0} · input: ${session.input} · ${device}`;
}

export function openFeedback() {
  if (!FEEDBACK_URL) return false;
  const url = FEEDBACK_URL.includes('STATS') ? FEEDBACK_URL.replace('STATS', encodeURIComponent(statsLine())) : FEEDBACK_URL;
  window.open(url, '_blank', 'noopener');
  return true;
}
