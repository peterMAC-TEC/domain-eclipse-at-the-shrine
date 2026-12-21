import './styles.css';
import { Game } from './game/engine.js';
import { Tactician } from './game/tactician.js';
import { Stage } from './render/stage.js';
import { GameAudio } from './audio.js';
import { HUD, $ } from './ui/hud.js';
import { Narrator } from './narrator.js';
import { FEEDBACK_URL, openFeedback, noteRun, noteChapter, noteDeath, noteWin, noteCamera, noteFeel } from './feedback.js';
import { setTracking, trackSession, trackRun, trackCamera, trackChapter, trackFinished, fightStart, fightEnd } from './progress.js';
// the hand tracker (and the MediaPipe runtime it pulls in) loads only when the camera is switched on
const loadTracker = () => import('./input/hands.js');
import { loadAllCharacters, loadCharacterManifest, loadCharacter, loadProp } from './render/characters.js';
import { TECHNIQUES, CHAPTERS, ATTACKS, BOONS, ENEMIES, DIFFICULTY, DIFFICULTY_ALIAS, ACTS, ACT_OF } from './data/content.js';
import { loadSculptPack } from './render/sculpt.js';
import { SCULPTS } from './render/sculpts.js';
import { initBoot, dismissBoot, initHero } from './ui/title.js';
import { initMotion } from './ui/motion.js';
import { initDemo } from './ui/demo.js';
import { initSubtitles } from './ui/subtitles.js';
import { initStory, showLine, plain, chapterProgress, hideStoryHud, placeCard } from './ui/story.js';
import { initProof } from './ui/proof.js';
import { createPanels } from './ui/panels.js';
import { TRIGGERS } from './data/interludes.js';
import './ui/ux.css';
import './ui/title-min.css';
import { renderBoard } from './ui/board.js';
import './ui/story.css';
import './ui/panels.css';
import './ui/r2.css';
import './ui/r4.css';
import './ui/phone.css'; // last, so these win over the other sheets

// ------------------------------------------------------------------ settings
const DEFAULTS = {
  ambience: 0.8, uivol: 0.7, audioReduced: false,
  master: 0.8, music: 0.7, sfx: 0.9, ui: 1, look: 1, hold: 1, quality: 'medium',
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, flash: false, contrast: false,
  captions: false, voice: true, narrator: true, shareStats: true, assist: false, difficulty: 'mid', sensitivity: 0.45,
};
let settings = { ...DEFAULTS };
try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('domain2-settings') || '{}') }; } catch { /* ignore */ }
settings.difficulty = DIFFICULTY_ALIAS[settings.difficulty] || (DIFFICULTY[settings.difficulty] ? settings.difficulty : 'mid');
// v2: older builds saved an automatic drop to 'low' (0.75x resolution, no outlines) as if the player chose it
const saveSettings = () => { try { localStorage.setItem('domain2-settings', JSON.stringify(settings)); } catch { /* ignore */ } };
if ((settings.v || 1) < 2) { if (settings.quality === 'low') settings.quality = 'medium'; settings.v = 2; saveSettings(); }

// Sculpted character meshes, baked at build time (scripts/bake-sculpts.mjs). Fetch first so they arrive while the
// scene is set up; the actors hold shared placeholder geometries that fill in when the pack lands.
let packP = 0, packCb = null;
const sculptsReady = loadSculptPack(`${(import.meta.env?.BASE_URL || '/').replace(/\/$/, '')}/assets/sculpts.bin`, SCULPTS, (p) => { packP = p; packCb?.(p); });
// ------------------------------------------------------------------ core objects
const audio = new GameAudio();
audio.setMusicState('shrine'); // title theme until a run starts
const game = new Game((type, payload) => route(type, payload));
let tactician = null; // created after the HUD exists
const hud = new HUD(game);
let proof = null; // AI proof panel (press I, or the AI chip): what the boss sees, the bounded plan, and its reply
tactician = new Tactician((t) => { hud.setTactician(t); proof?.onTactician(); });
{
  const req = tactician.request.bind(tactician);
  tactician.request = (g, ev) => { if (g.chapter?.kind === 'boss' && g.foe && tactician.status !== 'offline') proof?.onRequest(); return req(g, ev); };
}
let stage;
try {
  stage = new Stage($('arena'), { quality: settings.quality, reduced: settings.reduced });
  stage.onCharm = earnCharm; stage.charmTarget = charmTarget;
} catch (err) {
  console.error(err);
  $('entry-note').textContent = 'Graphics are unavailable on this device (WebGL failed). The rules still run, but the scene cannot be drawn.';
  stage = { on() {}, update() {}, timeScale: () => 1, projectFoe: () => null, look() {}, setHint() {}, setQuality() {}, hands: { play() {} }, flashScale: 1, reduced: false };
}
audio.captions = (t) => { if (settings.captions) hud.caption(t); };

// ------------------------------------------------------------------ opening: loading screen, then the title hero
initBoot({
  tasks: [
    { weight: 7, run: (on) => { packCb = on; on(packP); return sculptsReady; } },
    { weight: 1, run: () => document.fonts?.ready },
    { weight: 2, run: () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))) }, // first frames drawn
  ],
  // "press any key" is a user gesture, so sound can start with the title
  onEnter: () => audio.unlock().then(() => { try { if (audio.ok()) { audio.gong(73, 3.5, 0.2); audio.thump(100, 36, 0.5, 0.35); } } catch { /* silent is fine */ } }),
});
initHero({ stage, audio, isOpen: () => !$('intro').hidden });

// ------------------------------------------------------------------ asset pipeline (GLB characters + audio files)
// Supplied assets replace the TEMPORARY procedural ones; missing ones are reported, never faked. ?probeAssets ignores
// manifest status and tries every file (for checking a fresh drop of assets).
const PROBE = /probeAssets/.test(location.search);
let charStatus = null;
stage.onThunder = () => audio.play('thunderFar');
stage.onImpact = (p) => { if (['fight', 'down', 'execution'].includes(game.status)) hud.hitMarker(stage.projectFoe(), p.crit || p.combo); };
loadAllCharacters(stage, { probe: PROBE }).then((r) => { charStatus = r; }).finally(() => { if (game.status === 'idle') requestAnimationFrame(() => setTimeout(() => stage.warmUp?.(), 0)); });
function assetStatusText() {
  const a = audio.assets.ready ? audio.assets.stats : null;
  const c = charStatus?.manifest ? `${charStatus.loaded.length}/${Object.keys(charStatus.manifest.characters).length} character models supplied` : 'character manifest loading';
  const au = a ? `${a.supplied}/${a.total} audio files supplied` : 'audio manifest loads on first sound';
  const temp = (!a || a.supplied < a.total || !charStatus || charStatus.missing.length) ? ' — the rest use TEMPORARY procedural stand-ins (see ASSET_MANIFEST.md).' : '.';
  return `Assets: ${c}, ${au}${temp}`;
}

let paused = false;
let lastStart = { from: 'train', sealed: false, demo: false };
let tracker = null;
let trackingWanted = false;
let startingTracker = false; // between pressing 'camera on' and the stream going live
const keys = new Set();

// ------------------------------------------------------------------ apply settings
function applySettings() {
  setTracking(settings.shareStats);
  audio.setVolumes({ master: settings.master, music: settings.music, sfx: settings.sfx, ambience: settings.ambience, ui: settings.uivol });
  audio.setReducedIntensity(settings.audioReduced);
  document.documentElement.style.setProperty('--ui', settings.ui);
  document.body.classList.toggle('contrast', settings.contrast);
  document.body.classList.toggle('reduced', settings.reduced);
  stage.reduced = settings.reduced;
  stage.flashScale = settings.flash ? 0.15 : 1;
  stage.setQuality?.(settings.quality);
  game.assist = settings.assist;
  game.difficulty = settings.difficulty;
  if (tracker) { tracker.threshold = 0.95 - settings.sensitivity; tracker.holdScale = settings.hold; }
  $('sensitivity').value = settings.sensitivity;
  document.querySelectorAll('input[name=diff]').forEach((r) => { r.checked = r.value === settings.difficulty; });
}
function syncSettingsForm() {
  const set = (id, k) => { const el = $(id); if (el.type === 'checkbox') el.checked = !!settings[k]; else el.value = settings[k]; };
  [['set-master', 'master'], ['set-music', 'music'], ['set-sfx', 'sfx'], ['set-ambience', 'ambience'], ['set-uivol', 'uivol'], ['set-audio-reduced', 'audioReduced'], ['set-ui', 'ui'], ['set-look', 'look'], ['set-hold', 'hold'], ['set-quality', 'quality'],
    ['set-reduced', 'reduced'], ['set-flash', 'flash'], ['set-contrast', 'contrast'], ['set-captions', 'captions'], ['set-voice', 'voice'], ['set-narrator', 'narrator'], ['set-share', 'shareStats'], ['set-assist', 'assist']].forEach(([id, k]) => {
    set(id, k);
    $(id).addEventListener('input', () => {
      const el = $(id);
      settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
      saveSettings();
      applySettings();
    });
  });
}
syncSettingsForm();
applySettings();
trackSession(settings.difficulty);

// ------------------------------------------------------------------ event routing
const INTENSITY = { story: 0, gate: 0, boon: 0, tutorial: 1, waves: 1, boss: 2 };
const BOSS_SHORT = { rival: 'KAGERO', beast: 'THE BEAST', warden: 'THE WARDEN', abbot: 'SORAI' };
function route(type, payload) {
  stage.on(type, payload, game);
  tactician?.note(type, payload, game.charging);
  // the cloud tactician plans at a few key moments only; the local brain plays every frame in between
  if (type === 'chapter') { game.brain.setPlan(null); if (game.chapter.kind === 'boss') setTimeout(() => tactician?.request(game, 'intro'), 0); }
  else if (type === 'phase') tactician?.request(game, 'phase');
  else if (type === 'retry') setTimeout(() => tactician?.request(game, 'retry'), 0);
  else if (type === 'tacticianPlan') { proof?.onPlan(payload); if (payload.taunt && game.status === 'fight') hud.say(`${BOSS_SHORT[game.foe?.key] || 'BOSS'} · ${payload.taunt}`, 4, 0); hud.setTactician(tactician, payload); }
  switch (type) {
    case 'start': hud.hideEnd(); hud.hideBoon(); break;
    case 'chapter': hud.hideDefeat(); hud.clearNumbers(); hud.hitStreak('reset'); pendingDefeat = false; onChapter(payload); syncBelt(payload); break;
    case 'cast': audio.handSeal?.(); audio.play('cast', payload); audio.signStinger?.(payload); hud.setCastCue(payload); hud.castBurst(payload); break;
    case 'damage': setTimeout(() => { audio.play('impact'); if (payload.amount && ['fight', 'down', 'execution'].includes(game.status)) { hud.damageNumber(payload.amount, payload.key, payload.crit); hud.hitStreak('add'); } }, (stage.lastDelay || 0.1) * 1000); break;
    case 'telegraph':
      proof?.onTelegraph(payload);
      audio.play('telegraph', payload);
      if (payload === 'mirage') audio.cloneAppear?.();
      else if (payload === 'roar') audio.roar?.();
      else audio.charge?.(0.8);
      break;
    case 'hit': audio.play('hit'); audio.play('strike', payload.attack); hud.hitFx(payload); hud.hitStreak('break'); break;
    case 'block': audio.play('block', payload); hud.blockFx(payload.perfect); if (payload.perfect) impactFrame(0.5); break;
    case 'biteWarn': audio.play('biteWarn'); break;
    case 'strikeNear': if (game.chapter?.kind === 'boss') { audio.play('strikeNear', payload); const b = document.body; b.classList.remove('windup'); void b.offsetWidth; b.classList.add('windup'); clearTimeout(route.wt); route.wt = setTimeout(() => b.classList.remove('windup'), 480); } break;
    case 'heartbeat': audio.play('heartbeat', payload); break;
    case 'lateGuard': audio.play('lateGuard', payload); hud.toast(`Late guard · -${payload.back} saved`, 'good'); noteFeel('late'); break;
    case 'lastStand': audio.play('lastStand', payload); hud.toast('Not yet · one breath left', 'good'); noteFeel('lastStand'); break;
    case 'wraithSpawn': audio.play('wraithSpawn'); break;
    case 'wraithDown': audio.play('wraithDown'); break;
    case 'shieldBreak': audio.play('shieldBreak'); hud.toast('Shield shattered', 'good'); break;
    case 'recover': break;
    case 'phase': if (game.chapter.id === 'rival') audio.setMusicState(`kagero${payload}`); { const en = ENEMIES[game.foe?.key]; audio.play('phase'); hud.toast((en?.rounds ?? 3) > 1 ? `Round ${['', 'I', 'II', 'III'][payload]}` : (en?.phaseNames?.[payload - 1] || '').replace('/', '·')); } if (game.chapter.id === 'final') audio.setIntensity(payload === 3 ? 3 : 2); break;
    case 'sealReady': audio.play('sealReady'); hud.toast('Seal ready · circle ◯', 'good'); break;
    case 'streakLost': break; // the Seal meter emptying says it; a toast here was jargon
    case 'hollowed': hud.toast('The Hollow endures', 'good'); break;
    case 'bossDown': hud.clearDialogue(); // a taunt from the fight must not hang over the death
      if (payload !== 'final') killCine(game.executedBoss); fightEnd(game, tactician, 'won'); audio.setMusicState('resolve'); audio.play(game.executedBoss ? 'release' : 'bossDown'); { const en = ENEMIES[game.chapter.enemy]; hud.killBanner(en?.name || 'Boss', game.executedBoss ? 'EXECUTED' : 'ELIMINATED', en?.hue); } if (payload !== 'final') { if (game.executedBoss) hud.showDefeat(game.chapter, game); else pendingDefeat = true; } break;
    case 'bossGone': hud.hideDefeat(); break;
    case 'finisher': audio.play('finisher'); audio.signStinger?.('finisher'); impactFrame(0.9); break;
    case 'ruleBeat': audio.ruleShift?.(); impactFrame(0.6); hud.toast(payload.text, 'good'); hud.say(payload.text, 4, 0); break;
    case 'shatter': audio.play('shatter'); break;
    case 'landing': audio.play('landing'); if (settings.voice) audio.speak('The mountain let you climb. I decide what comes back down.'); break;
    case 'bell': audio.play('bell'); break;
    case 'retry': audio.play('retry'); hud.fallen(payload); break;
    case 'defeat': noteDeath(); fightEnd(game, tactician, 'lost'); audio.setMusicState('silent'); audio.play('defeat'); audio.setIntensity(0); later(() => hud.showEnd('defeat', game), 1400); break;
    case 'boonOffer': hud.showBoon(payload, (i) => game.chooseBoon(i)); break;
    case 'choice': audio.setIntensity(0); audio.play('choiceHush'); { const showIt = () => { if (game.status === 'choice') hud.showChoice(payload, (i) => game.chooseEnding(i)); }; if (!game.demo && TRIGGERS.choice) panels.play(TRIGGERS.choice, showIt); else showIt(); } break;
    case 'ending': if (!game.demo && TRIGGERS.ending[payload]) setTimeout(() => hud.hideChoice(), 450); else hud.hideChoice(); /* the ending cutscene fades in over the choice, not over the bare world */ audio.play('ending', payload); noteEnding(payload); break;
    case 'boonPick': hud.hideBoon(); audio.play('boon'); hud.toast(BOONS.find((b) => b.id === payload).name, 'good'); break;
    case 'won': if (!game.demo) { try { localStorage.removeItem(CONTINUE_KEY); } catch { /* ignore */ } } syncContinue(); noteWin(); trackFinished(); if (payload && runWall0 && !game.demo) payload.time = Math.max(payload.time || 0, (performance.now() - runWall0 - pausedMs) / 1000); if (payload && payload.ending) payload.endingsFound = endingsSeen().length;
      if (game.demo && rushStarted) { const secs = (performance.now() - rushStarted) / 1000; if (!rushBest() || secs < rushBest()) { try { localStorage.setItem('domain2-rush-best', String(Math.round(secs))); } catch { /* ignore */ } hud.toast(`New best rush · ${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`, 'good'); } rushStarted = 0; } audio.play('win'); audio.setIntensity(0); later(() => hud.showEnd('won', game, payload), 1500); break;
    case 'lesson': break;
    case 'drillStep': audio.play('drillStep', payload); hud.toast(`${TECHNIQUES[payload].name} ✓`, 'good'); break;
    case 'drillDone': audio.play('drillDone'); hud.toast('Training complete. The story begins.', 'good'); $('drill-skip').hidden = true; break;
    case 'combo': impactFrame(0.7); audio.play('combo', payload); audio.eyeFlash?.(); hud.toast(`COMBO · ${payload.name}`, 'good'); if (!hud.seen.has(`combo:${payload.id}`)) { hud.markSeen(`combo:${payload.id}`); hud.say(`${payload.name} — ${payload.text}`, 2.4); } break;
    case 'line': hud.say(`${payload.who} · ${payload.text}`, 5); break;
    case 'substitute': audio.substitute?.(); hud.toast('Substitution — pull him out with Singularity', ''); break;
    case 'cloneDispel': audio.cloneDispel?.(); hud.toast('Clones dispelled', 'good'); break;
    case 'trainingRetry': hud.toast('Guard just as it strikes', 'bad'); break;
    // movement, poise and executions
    case 'dodge': audio.play('dodge', payload); break;
    case 'evade': audio.play('evade', payload); hud.evadeFx(payload.perfect); break;
    case 'stormStrike': audio.play('storm'); break;
    case 'poiseBreak': audio.play('poiseBreak'); hud.toast(payload.eligible ? 'Poise broken — execute!' : 'Poise broken — strike now', 'good'); break;
    case 'poiseRecover': hud.toast('He recovers — and changes tactics'); break;
    case 'execReady': audio.play('execReady'); break;
    case 'execHint': hud.toast('He will not fall to damage alone — break his poise', ''); break;
    case 'execStart': audio.setMusicState('finisher'); audio.play('execStart'); hud.execStart(payload); break;
    case 'beat': [].concat(payload.beat.audio || []).forEach((a) => audio.play(a)); if (payload.beat.text && payload.beat.type !== 'input') hud.say(payload.beat.text, 3.2); break;
    case 'execInput': audio.play('execInput', payload); hud.toast(payload.quality === 'perfect' ? 'Perfect ritual' : 'Ritual complete', 'good'); break;
    case 'execFail': audio.setMusicState(game.chapter.id === 'rival' ? `kagero${game.phase}` : chapterMusic(game.chapter)); audio.play('fail'); hud.toast('Too slow — he broke free!', 'bad'); break;
    case 'reward': hud.toast(`${payload.name} obtained`, 'good'); break;
    case 'readStart': audio.play('read'); break;
    case 'read': hud.toast(`Kagero read your ${payload.name} — vary your rituals`, 'bad'); break;
    case 'interrupt': hud.toast('Interrupted!', 'good'); break;
    case 'domainBind': audio.play('domainBind'); hud.toast('The Forbidden Boundary binds him', 'good'); break;
    case 'domainBroken': hud.toast('Domain broken — you were hit during the startup', 'bad'); break;
    default: break;
  }
}

// Continue: the last chapter a story run reached, kept across reloads (cleared when the story is finished)
const CONTINUE_KEY = 'domain2-continue';
function saveContinue(id) {
  const ch = CHAPTERS.find((c) => c.id === id);
  if (game.demo || !ch || ['tutorial', 'boon'].includes(ch.kind) || id === 'epilogue') return;
  try { localStorage.setItem(CONTINUE_KEY, id); } catch { /* ignore */ }
}
function syncContinue() {
  let id = null; try { id = localStorage.getItem(CONTINUE_KEY); } catch { /* ignore */ }
  const ch = id && CHAPTERS.find((c) => c.id === id && c.id !== 'wake');
  $('continue').hidden = !ch;
  if (ch) { $('continue-name').textContent = ch.title; $('continue').dataset.from = ch.id; }
}
function onChapter(id) {
  saveContinue(id);
  noteChapter(id);
  const base = CHAPTERS.find((c) => c.id === id);
  const ch = game.chapter?.id === id ? game.chapter : base; // the epilogue carries the chosen ending's text
  $('drill-skip').hidden = ch.kind !== 'tutorial';
  document.body.classList.toggle('drill', ch.kind === 'tutorial');
  const idx = CHAPTERS.indexOf(base);
  if (!game.demo) { trackChapter(id, idx); if (ch.kind === 'boss') fightStart(tactician); }
  const prev = CHAPTERS[idx - 1];
  const cinematic = ['wake', 'reveal', 'meditate', 'epilogue'].includes(id);
  document.body.classList.toggle('cinematic', cinematic);
  audio.play('chapter', ch.kind === 'boss' ? 'boss' : ch.kind === 'story' ? 'story' : undefined);
  if (ch.kind === 'boss') audio.play('bossEnter', ch.enemy);
  audio.setWalk?.({ forestGate: 'forest', stairGate: 'stone', summitWalk: 'stone' }[id] || null);
  let intensity = INTENSITY[ch.kind] ?? 0;
  if (ch.kind === 'boss' && ch.enemy !== 'abbot') intensity = ch.enemy === 'beast' ? 2 : 1 + (ch.enemy === 'warden' ? 1 : 0);
  if (id === 'final') intensity = 2;
  audio.setIntensity(intensity);
  // adaptive music + ambience for the vertical slice (other chapters keep the procedural themes)
  audio.setMusicState(chapterMusic(ch));
  audio.setAmbience(id === 'rival' ? 'rain' : ['forestGate', 'forestRun', 'train', 'wake'].includes(id) ? 'forest' : ['final', 'meditate', 'summitWalk', 'epilogue'].includes(id) ? 'summit' : null);
  const firstHold = ch.lines?.[0] ? Math.max(2.5, ch.lines[0].at - 0.2) : null;
  const act = ACT_OF[id];
  // the training camp is a drill, not a story beat: the cold-open hook has just played, so the act's narrated flyover waits for the story chapter that follows it
  const opening = act && act !== shownAct && !game.demo && ch.kind !== 'tutorial' ? act : null;
  if (act && ch.kind !== 'tutorial') shownAct = act;
  const beats = () => {
    chapterProgress(id, { objective: ch.kind !== 'boon' && ch.kind !== 'boss', bar: ch.kind !== 'boss' });
    if (ch.line) hud.say(ch.line, firstHold ?? (ch.kind === 'story' ? Math.max(4, ch.dur - 0.5) : 5));
    if (ch.kind !== 'story' && ch.kind !== 'boon' && (!prev || prev.title !== ch.title)) { if (ch.kind === 'boss') hud.titleCard(ch); else placeCard(id, ACTS[act]?.kicker, act); }
    // the control hint waits until the boss title card has faded, so the two never overprint each other
    if (id === 'final') { setTimeout(() => { if (game.chapter?.id !== 'final') return; $('objective').hidden = false; $('objective').textContent = 'Ring the bell. The Abbot cannot die by hand alone — end him with the Forbidden Seal.'; setTimeout(() => { $('objective').hidden = true; }, 7000); }, 3000); }
  };
  const THEME = { wake: 'village', train: 'village', forestGate: 'forest', forestRun: 'forest', rival: 'rival', boon0: 'forest', beast: 'beast', boon1: 'forest', stairGate: 'forest', approach: 'forest', reveal: 'warden', warden: 'warden', boon2: 'warden', stairs: 'warden', summitWalk: 'abbot', meditate: 'abbot', final: 'final', epilogue: 'victory' };
  audio.setTheme?.(THEME[id] || 'forest');
  if (id === 'reveal') audio.stinger?.('reveal'); else if (id === 'meditate') audio.stinger?.('betrayal'); else if (id === 'epilogue') audio.stinger?.('dawn');
  if (ch.kind === 'boon') { $('boon-title').textContent = ch.title; $('boon-text').textContent = ch.line; }
  $('objective').hidden = true;
  const afterPanel = () => { if (opening) showInterlude(ACTS[opening], beats); else beats(); };
  // a silent story panel interlude plays at natural breaks (data/interludes.js TRIGGERS), then the act flyover / chapter beats follow
  let pid = game.demo ? null : (id === 'epilogue' ? TRIGGERS.ending[game.ending] : TRIGGERS.chapter[id]);
  if (pid === 'hook') { if (hookShown) pid = null; hookShown = true; } // the cold open sells the story once per visit; a restart goes straight back to the drill
  if (pid) panels.play(pid, afterPanel); else afterPanel();
}

// ------------------------------------------------------------------ story cinematics
// Before each act the camera flies over the place it happens while the storyteller reads the narration (subtitled
// at the bottom, letterboxed). Game time is frozen behind it, so nothing attacks. Tap or press a key to skip.
const narrator = new Narrator();
narrator.onState = (on) => audio.voiceBed?.(on);
const panels = createPanels({ audio, isPaused: () => paused, reduced: () => settings.reduced });
let shownAct = null, interlude = null, hookShown = false;
// distinct voices for speakers (pitch / rate of the device voice)
const VOICE = { REN: { pitch: 0.95, rate: 0.88 }, KAGERO: { pitch: 1.15, rate: 1.0 }, BEAST: { pitch: 0.2, rate: 0.78 }, WARDEN: { pitch: 0.55, rate: 0.82 }, SORAI: { pitch: 0.7, rate: 0.8 } };
const SPOKEN_KICKER = { PROLOGUE: 'Prologue', 'CHAPTER I': 'Chapter one', 'CHAPTER II': 'Chapter two', 'CHAPTER III': 'Chapter three', 'FINAL CHAPTER': 'The final chapter', EPILOGUE: 'Epilogue' };
// pause-aware waiting for the story interludes: Esc freezes the narration timers and the voice too
const wait = (ms) => new Promise((r) => { let left = ms; const t = setInterval(() => { if (!paused) left -= 100; if (left <= 0) { clearInterval(t); r(); } }, 100); });
const whilePaused = async () => { while (paused) await new Promise((r) => setTimeout(r, 120)); };
// end-of-run cards are delayed; a restart or the title must cancel them (stale callbacks never fire into a new run)
let runEpoch = 0; const endTimers = new Set();
function later(fn, ms) { const e = runEpoch; const id = setTimeout(() => { endTimers.delete(id); if (e === runEpoch) fn(); }, ms); endTimers.add(id); }
function cancelEndTimers() { runEpoch++; endTimers.forEach(clearTimeout); endTimers.clear(); }
const ilSeenKey = (a) => `domain-il-${a.shot}`;
const ilSeen = (a) => { try { return localStorage.getItem(ilSeenKey(a)) === '1'; } catch { return false; } };
async function showInterlude(a, then) {
  const el = $('interlude');
  if (interlude) endInterlude();
  const me = interlude = { then, started: performance.now() };
  $('il-kicker').textContent = a.kicker; $('il-title').textContent = a.title; $('il-text').textContent = '';
  el.hidden = false; el.classList.remove('out', 'in', 'lines'); void el.offsetWidth; el.classList.add('in');
  document.body.classList.add('storytime');
  const est = a.lines.reduce((t, l) => t + Narrator.estimate(plain(l)) + 0.5, 3.2);
  stage.playCine?.(a.shot, est);
  narrator.enabled = settings.narrator && !audio.muted;
  narrator.volume = settings.master;
  audio.play('interlude', a.kicker);
  audio.walkPause?.(true);
  audio.duck?.(0.35, est, 2.5);
  const live = () => interlude === me;
  // an interlude the player has already watched plays tighter: no voice, shorter title, lines held for reading time only
  const seen = ilSeen(a); try { localStorage.setItem(ilSeenKey(a), '1'); } catch { /* ignore */ }
  if (seen) narrator.enabled = false;
  await Promise.all([narrator.say(`${SPOKEN_KICKER[a.kicker] || a.kicker}. ${a.title}.`), wait(seen ? 1100 : 2300)]);
  if (!live()) return;
  el.classList.add('lines');
  for (const line of a.lines) {
    showLine(line);
    await narrator.say(plain(line), { ...(typeof line === 'string' ? {} : (VOICE[line.who] || {})), fast: seen });
    await whilePaused();
    if (!live()) return;
    await wait(300);
    if (!live()) return;
  }
  await wait(600);
  if (live()) endInterlude();
}
function endInterlude() {
  if (!interlude) return;
  const { then } = interlude;
  interlude = null;
  narrator.stop();
  stage.stopCine?.();
  audio.walkPause?.(false);
  document.body.classList.remove('storytime');
  const el = $('interlude');
  el.classList.add('out');
  setTimeout(() => { if (!interlude) el.hidden = true; }, 900);
  then?.();
}
function cancelInterlude() { audio.walkPause?.(false); if (interlude) { interlude = null; narrator.stop(); stage.stopCine?.(); document.body.classList.remove('storytime'); } $('interlude').hidden = true; }
const canSkip = () => interlude && performance.now() - interlude.started > 700;
$('interlude').addEventListener('pointerdown', () => { if (canSkip()) endInterlude(); });
// any key skips, except Esc (that opens the pause menu), modifiers, a held-down key (the Enter that started the run) and anything pressed while a menu is open
const NO_SKIP = ['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'];
addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || NO_SKIP.includes(e.key) || paused || !$('settings').hidden || !$('help').hidden) return; if (canSkip()) endInterlude(); });

// ------------------------------------------------------------------ run control
let wiping = false;
async function begin({ from = 'train', sealed = false, camera = false, demo = false } = {}) {
  panels.cancel(); cancelInterlude(); // a restart from the pause menu must not leave the old cutscene (or its pending callback) alive
  cancelEndTimers(); pendingDefeat = false; hud.hideEnd();
  dismissBoot(true);
  await audio.unlock();
  lastStart = { from, sealed, demo };
  runWall0 = performance.now(); pausedMs = 0; pauseAt = 0;
  // ink wipe from the title into the run
  // the title stays up until the ink has covered the screen (about 0.45 s into the 1.1 s wipe), and only then does the run start behind it:
  // no hard cut from the title to the arena, and the cold-open cutscene fades in over the black
  const wipe = $('wipe');
  if (wipe && !$('intro').hidden) {
    if (wiping) return; // a second tap on Play during the wipe must not start the run twice
    wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
    const ms = parseFloat(getComputedStyle(wipe).animationDuration) * 1000 * 0.42 || 0;
    if (ms > 50) { wiping = true; await new Promise((r) => setTimeout(r, ms)); wiping = false; }
  }
  $('intro').hidden = true;
  $('end').hidden = true;
  closeDojo(true);
  paused = false;
  $('pause').hidden = true;
  game.difficulty = settings.difficulty;
  game.assist = settings.assist;
  game.start({ from, sealed, demo });
  document.body.classList.add('running');
  keepAwake(true);
  $('btn-pause').hidden = false;
  noteRun();
  if (!demo) trackRun(from, camera);
  if (camera) startTracking();
}

// which recorded track plays in each chapter (CC0, see public/assets/audio/CREDITS.md)
const CHAPTER_MUSIC = { train: 'shrine', wake: 'shrine', boon0: 'shrine', epilogue: 'dawn', rival: 'kagero1', beast: 'beast',
  warden: 'boss', final: 'boss', reveal: 'summit', summitWalk: 'summit', meditate: 'grief' };
function chapterMusic(ch) { return CHAPTER_MUSIC[ch.id] || (ch.kind === 'waves' ? 'combat' : 'explore'); }

// Screen Wake Lock: you play with hand signs, not touch, so without this the phone dims and locks mid-fight.
// Held while a run or the camera is live; the browser drops it when the tab is hidden, so it is re-taken on return.
let wakeLock = null, wantAwake = false;
async function keepAwake(on) {
  wantAwake = on;
  if (!on) { const l = wakeLock; wakeLock = null; try { await l?.release(); } catch (_) { /* already released */ } return; }
  if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch (_) { /* refused (battery saver): play on */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantAwake) keepAwake(true); });
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (wantAwake && !wakeLock) keepAwake(true); }, { passive: true }); // retry if a phone refused it once

function toTitle() {
  cancelEndTimers(); pendingDefeat = false;
  cancelInterlude(); panels.cancel(); shownAct = null;
  keepAwake(!!tracker);
  audio.setMusicState('shrine');
  document.body.classList.remove('running', 'drill');
  paused = false;
  $('pause').hidden = true;
  $('btn-pause').hidden = true;
  hud.hideEnd(); hud.hideBoon();
  document.body.classList.remove('cinematic');
  game.reset();
  stage.on('start', null, game);
  audio.setIntensity(0);
  $('intro').hidden = false;
  updateBest();
}

// wall-clock play time for the end card: the rules clock (game.t) stands still behind story panels, cinematics and slow-motion, so it under-reads what the player lived
let runWall0 = 0, pausedMs = 0, pauseAt = 0;
function setPaused(p) {
  if (game.status === 'idle' || game.status === 'won' || game.status === 'defeat') return;
  if (p && !paused) pauseAt = performance.now(); else if (!p && paused && pauseAt) { pausedMs += performance.now() - pauseAt; pauseAt = 0; }
  paused = p;
  try { if (p) speechSynthesis.pause(); else speechSynthesis.resume(); } catch { /* no speech */ }
  $('pause').hidden = !p;
  if (p) $('pause-resume').focus({ preventScroll: true });
}

function updateBest() {
  const best = Number(localStorage.getItem('domain2-best') || 0);
  $('best-line').textContent = best ? `Best run · ${best.toLocaleString()} pts` : '';
}
updateBest();

// ------------------------------------------------------------------ actions (shared by keys, taps and hand signs)
let buffered = null;
const failAt = {}; // last refusal feedback per ability
const sheetOpen = () => !$('help').hidden || !$('settings').hidden; // the run is frozen behind these
function act(action, source = 'key', opts = {}) {
  if (paused || interlude || panels.active() || game.status === 'idle' || sheetOpen()) return false;
  if ((action === 'dodgeL' || action === 'dodgeR') && game.status !== 'fight') return false;
  // any single-hand sign moves Ren on when the road opens
  if (game.status === 'gate' && source === 'sign' && ['red', 'blue', 'guard', 'slash'].includes(action)) action = 'move';
  const ok = game.cast(action, opts);
  if (!ok && game.lastFail === 'intro') {
    // pressed during the boss's entrance: hold the move and release it the instant the duel begins
    buffered = { action, source, opts, until: performance.now() + (game.introUntil - game.t) * 1000 + 400 };
    return false;
  }
  if (!ok && (game.lastFail === 'gcd' || (game.lastFail === 'cooldown' && game.cooldownLeft(action) < 0.45))) {
    // input buffer: a press during the global cooldown, or just before a cooldown ends, is remembered instead of
    // dropped. The latest press wins, and the cue sounds once, so mashing stays quiet and still feels responsive.
    // one soft cue per queued move, and never more than every 0.4 s, however many keys are mashed
    if (!buffered && performance.now() - (failAt.cue || 0) > 400) { failAt.cue = performance.now(); audio.play('buffered'); }
    buffered = { action, source, opts, until: performance.now() + 600 };
    return false;
  }
  if (!ok && game.lastFail) {
    // mashing: a refused press gives feedback at most every 0.45 s per ability, so spam never turns into a buzz-storm
    const nowMs = performance.now();
    if (nowMs - (failAt[action] || 0) < 450) return false;
    failAt[action] = nowMs;
    const want = game.exec?.wait ? TECHNIQUES[game.exec.wait.sign].name : '';
    const msg = { energy: 'Not enough Cursed Energy', cooldown: 'Still recharging', seal: 'The Seal is not full — land 7 techniques', locked: 'The Forbidden Seal only opens against a boss', domain: 'The Forbidden Boundary is already open', lesson: game.lesson === 'guard' ? 'Wait for the flare, then Shield (fist ✊)' : `Try ${TECHNIQUES[game.lesson]?.name || 'the next move'} now`, finisher: 'The Forbidden Boundary is not open yet', execSign: `Show ${want}`, skip: 'Finish the ritual first' }[game.lastFail];
    if (msg && action !== 'finisher') hud.toast(msg, 'bad');
    if (!['finisher', 'dodgeL', 'dodgeR', 'skip'].includes(action) && game.lastFail !== 'exec') { hud.flashAbility(action); audio.play('fail'); }
  }
  return ok;
}
// Fireball charge from keys and the touch card: hold to charge, release to launch (camera charge lives in the tracker)
const CHARGE_FULL = 1.1;
let keyCharge = null; // { since, source }
function chargeLevel() { return keyCharge ? Math.min(1, (performance.now() - keyCharge.since) / 1000 / CHARGE_FULL) : 0; }
function startCharge(source) {
  if (keyCharge || game.status === 'idle' || paused || sheetOpen()) return;
  // outside a fight (rituals, gates) the palm acts on press, so a ritual's timing is measured when you press
  if (game.status !== 'fight') { act('red', source); return; }
  // can't launch right now (recharging / no energy): don't pretend to charge, give the reason at once
  const why = game.status === 'fight' ? game.blockedReason('red') : '';
  if (why && why !== 'gcd' && why !== 'intro') { act('red', source); return; }
  keyCharge = { since: performance.now(), source };
}
function releaseCharge() {
  if (!keyCharge) return;
  const c = chargeLevel(); const src = keyCharge.source; keyCharge = null;
  if (game.status !== 'fight') return; // the fight ended while it charged (e.g. into the ending choice): lifting the key is not a choice
  act('red', src, { charge: c });
}
hud.buildAbilities((key, _b, phase) => {
  if (key !== 'red' || !phase) { act(key, 'tap'); return; } // Enter on a focused card is a plain tap
  if (phase === 'down') startCharge('tap'); else releaseCharge();
});
$('finisher-button').addEventListener('pointerdown', (e) => { e.preventDefault(); act(hud.cueAction || 'finisher', 'tap'); });
$('dodge-left').addEventListener('pointerdown', (e) => { e.preventDefault(); act('dodgeL', 'tap'); });
$('dodge-right').addEventListener('pointerdown', (e) => { e.preventDefault(); act('dodgeR', 'tap'); });
$('exec-skip').addEventListener('click', () => act('skip', 'tap'));
const moveBtn = $('move-button');
moveBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.add('w'); act('move'); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => moveBtn.addEventListener(ev, () => keys.delete('w')));

// ------------------------------------------------------------------ keyboard
// endings the player has reached on this device (shown as "1 / 2 endings found")
function endingsSeen() { try { return JSON.parse(localStorage.getItem('domain2-endings') || '[]'); } catch { return []; } }
function noteEnding(id) { const seen = endingsSeen(); if (!seen.includes(id)) { seen.push(id); try { localStorage.setItem('domain2-endings', JSON.stringify(seen)); } catch { /* ignore */ } } }
// open sheets (How to play, Settings, Practice) scroll with PageUp/PageDown, Home/End and the arrow keys
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, select, textarea')) return;
  const sheet = ['help', 'settings', 'dojo'].map((id) => $(id)).find((el) => el && !el.hidden)?.querySelector('.sheet');
  if (!sheet) return;
  const page = sheet.clientHeight * 0.85;
  const by = { PageDown: page, PageUp: -page, ArrowDown: 60, ArrowUp: -60, Home: -1e6, End: 1e6, ' ': e.shiftKey ? -page : page }[e.key];
  if (by === undefined || (e.key === ' ' && e.target.matches?.('button'))) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  sheet.scrollBy({ top: by, behavior: settings.reduced ? 'auto' : 'smooth' });
}, true);
const KEYMAP = { '1': 'red', '2': 'blue', '3': 'guard', '4': 'slash', ' ': 'domain', f: 'finisher', a: 'dodgeL', d: 'dodgeR', ArrowLeft: 'dodgeL', ArrowRight: 'dodgeR', x: 'skip' };
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, select, textarea')) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'Escape') {
    if (!$('settings').hidden) { closeSettings(); return; }
    if (!$('help').hidden) { closeHelp(); return; }
    if (!$('dojo').hidden) { closeDojo(); return; }
    if (!$('rush').hidden) { $('rush').hidden = true; return; }
    if (!$('intro').hidden) return;
    setPaused(!paused);
    return;
  }
  if (k === 'c' && game.status === 'defeat' && game.chapter?.id) { begin({ ...lastStart, from: game.chapter.id, camera: false }); return; }
  if (k === 'm') { toggleSound(); return; }
  if (k === 'c') { toggleCamera(); return; }
  if (k === 'h') { $('help').hidden ? openHelp() : closeHelp(); return; }
  if (k === 'r' && (game.status === 'defeat' || game.status === 'won')) { begin({ ...lastStart, camera: false }); return; }
  if (!$('intro').hidden || paused || !$('settings').hidden || !$('help').hidden || interlude || panels.active()) return;
  if (e.repeat) return; // a held key is one input, like a held sign (and a held key never picks a boon or an ending)
  if (game.status === 'boon' && ['1', '2', '3'].includes(k)) { game.chooseBoon(+k - 1); return; }
  if (game.status === 'choice') { if (k === '1') game.chooseEnding(0); else if (k === '3') game.chooseEnding(1); return; }
  if (k === 'w') { keys.add('w'); if (game.status === 'gate') act('move'); return; }
  if (k === ' ') e.preventDefault();
  if (k === '1') { startCharge('key'); return; }
  if (KEYMAP[k]) { act(KEYMAP[k]); return; }
  if (k === 'ArrowUp' || k === 'ArrowDown') { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys.delete(k); if (k === '1') releaseCharge(); });
addEventListener('blur', () => { keys.clear(); keyCharge = null; if (['fight', 'gate', 'execution'].includes(game.status)) setPaused(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && ['fight', 'gate', 'boon'].includes(game.status)) setPaused(true); });

// ------------------------------------------------------------------ look (drag / touch)
let drag = null;
$('arena').addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; audio.unlock(); });
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  if (game.canLook) stage.look(dx * 0.0035 * settings.look, dy * 0.0035 * settings.look);
});
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointercancel', () => { drag = null; });

// ------------------------------------------------------------------ hand tracking
const SIGN_LABEL = {
  red: 'Fireball · open palm ✋', blue: 'Singularity · L', guard: 'Shield · fist ✊', slash: 'Sever · V ✌',
  domain: 'Forbidden Seal · Circle ◯', finisher: 'Crossed Seal',
};
async function startTracking() {
  noteCamera();
  trackCamera();
  keepAwake(true);
  if (tracker?.running || startingTracker) return; // a second press while starting must not open a second camera
  startingTracker = true;
  trackingWanted = true;
  $('tracking').hidden = false;
  $('tracking-state').textContent = 'STARTING';
  $('btn-camera').textContent = 'Camera starting…';
  // an unanswered permission prompt must never leave the player staring at STARTING
  const slow = setTimeout(() => { if ($('tracking-state').textContent === 'STARTING') { $('tracking-state').textContent = 'WAITING FOR PERMISSION'; showNotice('Waiting for camera permission — check your browser\'s prompt. You can play with taps and keys meanwhile.'); } }, 9000);
  try {
    const { HandTracker } = await loadTracker();
    tracker = new HandTracker({
      video: $('video'), canvas: $('landmarks'),
      // Fireball only charges when it could launch; otherwise the press goes straight through so the refusal is explained
      // outside a fight (rituals, gates, the ending choice) the palm fires at once: no charge, no timing penalty
      redReady: () => game.status === 'fight' && ['', 'gcd', 'intro'].includes(game.blockedReason('red')),
      domainReady: () => (game.chapter?.kind === 'tutorial' && game.lesson === 'domain') || (game.chapter?.kind === 'boss' && game.status === 'fight' && game.sealFull && !game.domainActive) || !$('dojo').hidden,
      onFrame: onSign,
      onError: (err) => {
        console.error(err);
        if (['fight', 'gate', 'execution'].includes(game.status)) setPaused(true); // never leave the player signing into nothing
        trackingFailed(err?.name === 'TrackEnded' ? 'The camera stopped. Use the camera button to restart it, or keep playing with keys and taps.' : 'Tracking stopped. Keys and taps still work.');
      },
    });
    tracker.threshold = 0.95 - settings.sensitivity;
    tracker.holdScale = settings.hold;
    const me = tracker;
    await me.start();
    if (!trackingWanted || tracker !== me) { me.stop(); return; } // cancelled (camera turned off) while it was starting
    $('tracking-state').textContent = 'LIVE';
    $('notice').hidden = true;
    $('btn-camera').textContent = 'Camera on';
    $('btn-camera').setAttribute('aria-pressed', 'true');
    hud.toast('Hand tracking on', 'good');
  } catch (err) {
    console.error(err);
    trackingFailed(cameraMessage(err));
  } finally { clearTimeout(slow); startingTracker = false; }
}
/** A plain-language reason for a camera failure (the player always has keys and taps to fall back on). */
function cameraMessage(err) {
  const n = err?.name || '';
  if (n === 'NotAllowedError' || n === 'PermissionDeniedError') return 'Camera access was blocked. Allow the camera in your browser\'s address bar, then use the camera button — or just play with taps and keys.';
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return 'No camera was found on this device. Play with taps and keys — every chapter works without one.';
  if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'The camera is busy in another app or tab. Close it and use the camera button to retry, or keep playing with taps and keys.';
  if (n === 'SecurityError') return 'The camera needs a secure (https) page. Play with taps and keys here.';
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser cannot use the camera. Play with taps and keys.';
  return 'Hand tracking could not load on this device. Play with taps and keys — every chapter works without the camera.';
}
/** A notice that stays until dismissed, above cinematics, so a camera problem is never missed. */
function showNotice(msg) {
  const el = $('notice');
  $('notice-text').textContent = msg;
  el.hidden = false;
  clearTimeout(showNotice.t);
  showNotice.t = setTimeout(() => { el.hidden = true; }, 14000);
}
$('notice-ok').addEventListener('click', () => { $('notice').hidden = true; });
function trackingFailed(msg) {
  trackingWanted = false;
  tracker = null;
  if (!document.body.classList.contains('running')) keepAwake(false);
  $('tracking').hidden = true;
  $('btn-camera').textContent = 'Camera off';
  $('btn-camera').setAttribute('aria-pressed', 'false');
  stage.setHint?.('');
  hud.toast(msg, 'bad');
  showNotice(msg);
}
function stopTracking() {
  trackingWanted = false;
  startingTracker = false;
  tracker?.stop();
  tracker = null;
  if (!document.body.classList.contains('running')) keepAwake(false);
  $('tracking').hidden = true;
  $('btn-camera').textContent = 'Camera off';
  $('btn-camera').setAttribute('aria-pressed', 'false');
  stage.setHint?.('');
}
function toggleCamera() { tracker?.running || startingTracker ? stopTracking() : startTracking(); } // a press while starting cancels

let camCharge = 0;
let camHold = null;
function onSign({ rearm, sign, fired, hand, charge, charging, chargeHand, hands, raw, perHand, progress, swipe, latency, note, diamond }) {
  // recognition state: recognised / low confidence (hand seen, no sign) / no hands. Shows which hand made the sign.
  const side = (h) => (h === 'left' ? 'L' : h === 'right' ? 'R' : '');
  const per = (perHand || []).filter((h) => h.tech).map((h) => `${side(h.hand)} ${TECHNIQUES[h.tech].name}`).join(' · ');
  $('detected').textContent = !hands ? 'Show your hands'
    : charging ? `Fireball charging ${Math.round(charging * 100)}% · ${chargeHand} hand — push toward the camera or close your hand to launch`
    : rearm ? `${TECHNIQUES[rearm]?.name || rearm} used — lower your hand, then sign again`
    : note === 'seal-locked' ? 'Circle sign — the Seal is not full yet'
    : sign ? `${SIGN_LABEL[sign] || sign}${per && sign !== 'domain' ? ` (${per})` : ''}`
    : raw ? 'Unclear — hold the pose' : 'Hand seen · no sign';
  // hold-to-keep Shield: while the fist is held the guard stays up (engine caps it at 3.5 s)
  if ((raw === 'fist' || sign === 'guard') && hands && !paused) game.holdGuard?.();
  camCharge = charging || 0;
  // every sign shows its charge-up while it is being held, until it fires
  camHold = !fired && sign && sign !== 'red' && TECHNIQUES[sign] ? { key: sign, level: Math.max(0.15, progress || 0) } : null;
  $('tracking').dataset.state = sign ? 'ok' : hands ? 'low' : 'none';
  if (latency) $('tracking-state').textContent = `LIVE · ${latency} ms`;
  if (swipe && !paused) act(swipe < 0 ? 'dodgeL' : 'dodgeR', 'sign');
  $('sign-hold').value = progress || 0;
  stage.setHint(hands && game.status !== 'idle' ? raw : '');
  if (!$('dojo').hidden) {
    document.querySelectorAll('.dojo-card').forEach((c) => c.classList.toggle('hit', c.dataset.sign === sign));
    if (fired) $('dojo-cards').querySelector(`[data-sign="${fired}"]`)?.classList.add('done');
  }
  if (fired && demo?.onSign(fired)) return;
  if (fired && !paused) { const ok = act(fired, 'sign', fired === 'red' ? { charge } : {}); if (ok || !$('dojo').hidden || game.status === 'fight') audio.play('recognised', fired); } // no chime into a cutscene
}

// ------------------------------------------------------------------ buttons & panels
$('drill-skip').addEventListener('click', () => { if (game.skipDrill()) $('drill-skip').hidden = true; });
function toggleSound() {
  audio.setMuted(!audio.muted);
  $('btn-sound').textContent = audio.muted ? 'Sound off' : 'Sound on';
  $('btn-sound').setAttribute('aria-pressed', String(!audio.muted));
}
$('btn-sound').addEventListener('click', () => { audio.unlock(); toggleSound(); });
$('btn-camera').addEventListener('click', () => { audio.unlock(); toggleCamera(); });
$('btn-pause').addEventListener('click', () => setPaused(!paused));
// the technique demonstration plays once before the first story run (and any time from the title); never blocks QA/debug begin()
let demoThen = null;
const demo = initDemo({ audio, getStage: () => stage, getGame: () => game, onClose: () => { const go = demoThen; demoThen = null; go?.(); } });
const offerDemo = (go) => { if (!demo.seen() && !navigator.webdriver) { demoThen = go; demo.open(); } else go(); };
$('start-camera').addEventListener('click', () => offerDemo(() => begin({ camera: true })));
$('start-keyboard').addEventListener('click', () => offerDemo(() => begin({})));
$('open-demo')?.addEventListener('click', () => { audio.unlock(); demoThen = null; demo.open(); });
initStory();
initSubtitles({ getStatus: () => game.status, reduced: () => settings.reduced });
proof = initProof({ getGame: () => game, getTactician: () => tactician });
$('ai-chip')?.addEventListener('click', () => proof.toggle());
$('continue').addEventListener('click', () => begin({ from: $('continue').dataset.from, camera: !!tracker?.running }));
syncContinue();
// Boss Rush: a short briefing first (who you will face, the rules, your best time), then the four fights
const rushBest = () => Number(localStorage.getItem('domain2-rush-best') || 0);
$('start-demo').addEventListener('click', () => {
  const b = rushBest();
  $('rush-best').textContent = b ? `Your best rush: ${Math.floor(b / 60)}:${String(Math.round(b % 60)).padStart(2, '0')}` : '';
  $('rush').hidden = false;
  $('rush-go').focus({ preventScroll: true });
});
$('rush-back').addEventListener('click', () => { $('rush').hidden = true; });
$('rush-go').addEventListener('click', () => { $('rush').hidden = true; rushStarted = performance.now(); begin({ from: 'rival', demo: true }); });
let rushStarted = 0;
$('restart').addEventListener('click', () => begin({ ...lastStart }));
// after a defeat: pick up again at the chapter you fell in (a fresh set of lives), instead of from the very start
$('retry-chapter').addEventListener('click', () => { const id = game.chapter?.id; if (id) begin({ ...lastStart, from: id }); });
$('to-title').addEventListener('click', toTitle);
$('pause-resume').addEventListener('click', () => setPaused(false));
$('pause-settings').addEventListener('click', openSettings);
$('pause-help').addEventListener('click', openHelp);
// playtest feedback (Google Form, see src/feedback.js); hidden until a form link is set
for (const id of ['end-feedback', 'pause-feedback']) { $(id).hidden = !FEEDBACK_URL; $(id).addEventListener('click', openFeedback); }
// sound and camera live in the pause menu during a run (the top bar keeps only Pause)
const syncPauseToggles = () => { $('pause-sound').textContent = $('btn-sound').getAttribute('aria-pressed') === 'true' ? 'Sound: on' : 'Sound: off'; $('pause-camera').textContent = tracker?.running ? 'Camera: on' : 'Camera: off'; };
$('pause-sound').addEventListener('click', () => { $('btn-sound').click(); syncPauseToggles(); });
$('pause-camera').addEventListener('click', () => { $('btn-camera').click(); setTimeout(syncPauseToggles, 300); });
new MutationObserver(() => { if (!$('pause').hidden) syncPauseToggles(); }).observe($('pause'), { attributes: true, attributeFilter: ['hidden'] });
$('pause-restart').addEventListener('click', () => begin({ ...lastStart }));
$('pause-title-btn').addEventListener('click', toTitle);

$('help-toggle').addEventListener('click', () => ($('help').hidden ? openHelp() : closeHelp()));
$('open-help-intro').addEventListener('click', openHelp);
$('help-close').addEventListener('click', closeHelp);
$('open-dojo').addEventListener('click', openDojo);
$('dojo-close').addEventListener('click', () => closeDojo());
$('dojo-camera').addEventListener('click', () => { audio.unlock(); toggleCamera(); });
$('btn-settings').addEventListener('click', openSettings);
$('settings-close').addEventListener('click', closeSettings);
$('settings-reset').addEventListener('click', () => { settings = { ...DEFAULTS, difficulty: settings.difficulty, v: 2 }; saveSettings(); hud.resetSeen(); applySettings(); [...document.querySelectorAll('#settings input, #settings select')].forEach(() => {}); syncValues(); hud.toast('Settings and tips reset'); });
function syncValues() {
  [['set-master', 'master'], ['set-music', 'music'], ['set-sfx', 'sfx'], ['set-ui', 'ui'], ['set-look', 'look'], ['set-hold', 'hold'], ['set-quality', 'quality'],
    ['set-reduced', 'reduced'], ['set-flash', 'flash'], ['set-contrast', 'contrast'], ['set-captions', 'captions'], ['set-voice', 'voice'], ['set-narrator', 'narrator'], ['set-share', 'shareStats'], ['set-assist', 'assist']].forEach(([id, k]) => {
    const el = $(id); if (el.type === 'checkbox') el.checked = !!settings[k]; else el.value = settings[k];
  });
}
function openSettings() { const as = $('asset-status'); as.hidden = !import.meta.env.DEV; as.textContent = import.meta.env.DEV ? assetStatusText() : ''; /* developer note only */ syncValues(); $('settings').hidden = false; $('set-master').focus({ preventScroll: true }); }
function closeSettings() { $('settings').hidden = true; }
function openHelp() { $('help').hidden = false; $('help-close').focus({ preventScroll: true }); }
function closeHelp() { $('help').hidden = true; }
function openDojo() { $('dojo').hidden = false; $('dojo-close').focus({ preventScroll: true }); document.querySelectorAll('.dojo-card').forEach((c) => c.classList.remove('done', 'hit')); }
function closeDojo(silent) {
  if ($('dojo').hidden) return;
  $('dojo').hidden = true;
  if (!silent && game.status === 'idle' && tracker?.running) stopTracking();
}
$('sensitivity').addEventListener('input', () => { settings.sensitivity = Number($('sensitivity').value); saveSettings(); if (tracker) tracker.threshold = 0.95 - settings.sensitivity; });
document.querySelectorAll('input[name=diff]').forEach((r) => r.addEventListener('change', () => { settings.difficulty = r.value; saveSettings(); applySettings(); }));
$('chapter-list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-from]');
  if (!b) return;
  const from = b.dataset.from;
  begin(from === 'final+' ? { from: 'final', sealed: true } : { from });
});
addEventListener('pointerdown', () => audio.unlock(), { once: true });

// ------------------------------------------------------------------ main loop
let last = performance.now();
let dtSmooth = 0;
let fpsFrames = 0, fpsT = 0, fpsSlow = 0, fpsHitch = false;
const DYN = [1, 0.85, 0.72, 0.62];
let dynEma = 0.0166, dynHold = 4, dynUp = 0;
function frame(now) {
  requestAnimationFrame(frame);
  tick(now);
}
/** one frame of the game: input buffer, simulation, render, HUD (split from the rAF loop so tests can drive it) */
function tick(now) {
  const raw = Math.min(0.05, (now - last) / 1000);
  last = now;
  // rAF jitter filter: ordinary frame-to-frame wobble is low-passed so motion has no micro-stutter; real hitches pass through untouched
  const real = dtSmooth > 0 && Math.abs(raw - dtSmooth) < dtSmooth * 0.5 ? (dtSmooth += (raw - dtSmooth) * 0.4) : (dtSmooth = raw);
  const modal = paused || !!interlude || panels.active() || !$('settings').hidden || !$('help').hidden;
  const running = !modal && !['idle', 'won', 'defeat'].includes(game.status);
  // Kagero's body crackles with small arcs while he fights
  if (running && game.stage === 'rival' && game.status === 'fight' && Math.random() < real * 0.5) audio.play('arc');
  // continuous look with arrow keys (left / right now dodge)
  if (running && game.canLook) {
    const k = real * 1.6 * settings.look;
    if (keys.has('ArrowUp')) stage.look(0, k);
    if (keys.has('ArrowDown')) stage.look(0, -k);
  }
  if (buffered) {
    if (now > buffered.until || !running) buffered = null;
    else if (game.cooldownLeft(buffered.action) <= 0 && !((game.introUntil || 0) > game.t)) { const b = buffered; buffered = null; act(b.action, b.source, b.opts); }
  }
  const sprint = running && keys.has('w');
  game.sprinting = sprint && game.status === 'fight';
  stage.sprinting = sprint;
  if (running) game.step(real * stage.timeScale());
  const chg = Math.max(camCharge, chargeLevel());
  game.charging = chg; // the boss brain sees a Fireball being charged
  const live = game.status === 'fight' || game.status === 'execution';
  if (chg) stage.setCharge(live ? chg : 0, 'red');
  else stage.setCharge(live && camHold && tracker?.running ? camHold.level : 0, camHold?.key || 'red');
  if (chg) hud.setCharge?.(chg); else hud.setCharge?.(0);
  stage.update(modal && !interlude ? 0.0001 : real, game); // the story cinematic keeps the world moving
  audio.tick(modal ? 0 : real);
  hud.update(stage, now);

  // auto-quality: if the frame rate collapses, drop a graphics tier once
  // only for sustained slowness (two windows in a row, no single hitch such as the camera model loading),
  // only for this session (never saved), and never while the tab is hidden
  fpsFrames++; fpsT += real;
  if (real > 0.25 || document.hidden) fpsHitch = true;
  // adaptive resolution first (cheap, invisible), visual tier only if the lowest render scale still cannot hold ~30 fps
  if (running && game.status === 'fight' && !paused && !document.hidden && real < 0.25) {
    dynEma += (real - dynEma) * 0.06;
    dynHold -= real;
    if (dynHold <= 0) {
      const i = DYN.indexOf(stage.dynRes || 1);
      if (dynEma > 0.0215 && i < DYN.length - 1) { stage.setDynRes?.(DYN[i + 1]); dynHold = 2.5; dynUp = 0; }
      else if (dynEma < 0.0165 && i > 0) { dynUp += real; if (dynUp > 6) { stage.setDynRes?.(DYN[i - 1]); dynHold = 3; dynUp = 0; dynEma = 0.0166; } }
      else dynUp = 0;
    }
  }
  if (fpsT > 3) {
    const fps = fpsFrames / fpsT;
    const slow = fps < 30 && !fpsHitch && !paused && running && game.status === 'fight' && (stage.dynRes || 1) <= DYN[DYN.length - 1];
    fpsSlow = slow ? fpsSlow + 1 : 0;
    if (fpsSlow >= 3 && stage.quality !== 'low') {
      const q = stage.quality === 'high' ? 'medium' : 'low';
      stage.setQuality(q); fpsSlow = 0; /* silent: players should feel smoothness, not read about it */
    }
    fpsFrames = 0; fpsT = 0; fpsHitch = false;
  }
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ UI sound: every button, card and menu option ticks on hover and clicks on press
{
  const SEL = 'button, .ability, .diff-card, label:has(input[type=radio]), .sign-strip > div, summary, .boon-card, [role=button]';
  let lastHover = null, lastHoverAt = 0;
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.(SEL);
    if (!el || el === lastHover || el.disabled || e.pointerType === 'touch') return;
    lastHover = el;
    const now = performance.now();
    if (now - lastHoverAt < 45) return; // a fast sweep across a row should not machine-gun
    lastHoverAt = now;
    audio.play('ui', 'hover');
  });
  document.addEventListener('pointerout', (e) => { if (e.target.closest?.(SEL) === lastHover && !lastHover?.contains(e.relatedTarget)) lastHover = null; });
  document.addEventListener('click', (e) => { const el = e.target.closest?.(SEL); if (el && !el.closest('.ability')) audio.play('ui', 'click'); }, true);
}

initMotion(); // buttons, text and screen motion (src/ui/motion.js)

// ---- the belt: each beaten guardian becomes a seal charm hanging at Ren's waist (shards fly into the slot, see render/seal.js)
const BOSS_ORDER = ['rival', 'beast', 'warden', 'abbot'];
function beltSlot(key) { return document.querySelector(`#belt .charm[data-k="${key}"]`); }
function syncBelt(chapterId) {
  // a guardian is on the belt if its fight comes before the current chapter
  const idx = CHAPTERS.findIndex((c) => c.id === chapterId);
  for (const key of BOSS_ORDER) {
    const at = CHAPTERS.findIndex((c) => c.kind === 'boss' && c.enemy === key);
    beltSlot(key)?.classList.toggle('on', at >= 0 && idx > at);
  }
  document.body.classList.toggle('has-belt', !!document.querySelector('#belt .charm.on'));
}
let pendingDefeat = false; // the end card waits until the charm has landed, so it never covers the sealing
function earnCharm(key) {
  if (!game.demo) { try { const had = new Set(JSON.parse(localStorage.getItem('domain-seals') || '[]')); had.add(key); localStorage.setItem('domain-seals', JSON.stringify([...had])); } catch { /* private mode */ } markRoad(); }
  if (pendingDefeat) { pendingDefeat = false; hud.showDefeat(game.chapter, game, 250); }
  const el = beltSlot(key);
  if (!el) return;
  el.classList.remove('earned'); void el.offsetWidth;
  el.classList.add('on', 'earned');
  document.body.classList.add('has-belt');
  audio.play('charm');
  setTimeout(() => el.classList.remove('earned'), 1600);
}
function charmTarget() {
  const el = beltSlot(stage.charmKey) || document.getElementById('belt');
  const r = el?.getBoundingClientRect();
  if (!r || !r.width) return null;
  return { x: ((r.left + r.width / 2) / innerWidth) * 2 - 1, y: -((r.top + r.height / 2) / innerHeight) * 2 + 1 };
}

/** The title's road: guardians you have sealed in the story glow; the bell lights once the story is finished. */
function markRoad() {
  let had = []; try { had = JSON.parse(localStorage.getItem('domain-seals') || '[]'); } catch { /* ignore */ }
  document.querySelectorAll('.road li[data-k]').forEach((li) => li.classList.toggle('sealed', had.includes(li.dataset.k)));
  document.querySelector('.road .bell')?.classList.toggle('sealed', had.includes('abbot'));
}
markRoad();

// ---- anime-style punctuation: speed lines and a one-frame ink inversion on big moments (both skip under Reduce motion)
function impactFrame(strength = 1) {
  if (settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const b = document.body;
  b.style.setProperty('--impact', String(strength));
  b.classList.remove('impact'); void b.offsetWidth; b.classList.add('impact');
  clearTimeout(impactFrame.t); impactFrame.t = setTimeout(() => b.classList.remove('impact'), 560);
}
/** The killing blow on a boss: ink frame, world drained of colour, letterbox, speed lines (cleared on the next chapter). */
function killCine(executed) {
  const b = document.body;
  b.classList.add('cinematic');
  if (executed || settings.reduced) return;
  b.classList.remove('kill-cine'); void b.offsetWidth; b.classList.add('kill-cine');
  impactFrame(1);
  clearTimeout(killCine.t); killCine.t = setTimeout(() => b.classList.remove('kill-cine'), 4200);
}

// small debugging / testing hook
// test hook: only in dev builds or with ?qa in the URL (never exposed to normal players)
if (import.meta.env.DEV || /[?&]qa\b/.test(location.search)) window.__domain = { panels, onSign, demo, proof, hud, game, stage, audio, settings, begin, act, tick, sculptsReady };
if (window.__domain && import.meta.env.DEV) window.__domain.assets = { loadCharacterManifest, loadCharacter, loadProp, status: () => ({ chars: charStatus, audio: audio.assets.stats }) };

// Top Pilgrims on the title: fill when opened (open by default on roomy screens)
{ const tb = document.getElementById('title-board'); if (tb) { const fill = () => renderBoard(document.getElementById('title-board-list'), { limit: 10 }); tb.addEventListener('toggle', () => { if (tb.open) fill(); }); if (matchMedia('(min-width: 701px) and (min-height: 600px) and (pointer: fine)').matches) tb.open = true; } }
