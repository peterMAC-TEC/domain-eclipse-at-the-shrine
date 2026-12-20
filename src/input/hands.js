// Camera hand-sign recognition. Landmark maths and hold times come from the original build,
// which was tuned by hand, so the thresholds are intentionally unchanged.
import { n as HandLandmarker, t as FilesetResolver } from '../vendor/mediapipe-tracking.js';

const BASE = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.64);

/** how straight a 3-segment finger chain starting at landmark i is (1 = dead straight) */
function straightness(l, i) {
  const total = dist(l[i], l[i + 1]) + dist(l[i + 1], l[i + 2]) + dist(l[i + 2], l[i + 3]);
  return total > 1e-6 ? dist(l[i], l[i + 3]) / total : 0;
}

/**
 * Classify one hand's 21 landmarks (gesture spec v1.0, "4 + 1"). Works on either hand: every test is a distance
 * or angle ratio, so a mirrored image or a left hand classifies the same as a right hand.
 * Returns 'circle' | 'fist' | 'palm' | 'v' | 'l' | ''.
 */
export function classify(l, sensitivity = 0.5) { return analyze(l, sensitivity).gesture; }

const clamp01 = (v) => Math.max(0, Math.min(1, v));
/**
 * classify() plus the numbers behind it: per-finger curl (0 = straight, 1 = fully folded; all relative to palm size, so
 * distance from the camera does not matter), thumb openness and the chosen gesture. Feeds the debug overlay (window.__gesture).
 */
export function analyze(l, sensitivity = 0.5) {
  const scale = Math.max(dist(l[0], l[9]), dist(l[5], l[17]));
  if (scale < 1e-5) return { gesture: '', curl: [1, 1, 1, 1], thumb: 0 };
  const fingers = [5, 9, 13, 17].map((b) => {
    const straight = straightness(l, b);
    const reach = (dist(l[b + 3], l[0]) - dist(l[b + 1], l[0])) / scale;
    return {
      extended: straight > 0.78 && reach > 0.14,
      curled: reach < 0.055 || straight < 0.66,
      // half-curled: a loose fist or a lazy index. Not a clear point, so it still counts toward a fist.
      soft: reach < 0.14 || straight < 0.72,
      relaxed: straight > 0.68 + sensitivity * 0.18 && reach > 0.055 + sensitivity * 0.11,
      curl: clamp01((0.36 - reach) / 0.5),
    };
  });
  const thumbOutV = dist(l[4], l[9]) / scale;
  return { gesture: decide(l, scale, fingers, sensitivity), curl: fingers.map((f) => +f.curl.toFixed(2)), thumb: +thumbOutV.toFixed(2) };
}

function decide(l, scale, fingers, sensitivity) {
  const [index, middle, ring, pinky] = fingers;
  const thumbOut = straightness(l, 1) > 0.75 && dist(l[4], l[9]) / scale > 0.72 && (dist(l[4], l[9]) - dist(l[3], l[9])) / scale > 0.055;
  const pinch = dist(l[4], l[8]) / scale < 0.22;
  // Circle (Forbidden Seal): thumb tip touches index tip with a clear ring between them ("OK" / "O" hand).
  // The ring is what separates it from a fist, where the thumb lies flat across the folded fingers.
  if (isCircle(l, scale)) return 'circle';
  // V: index + middle up and apart, ring + pinky folded (thumb may rest on them or stick out)
  if (index.extended && middle.extended && ring.curled && pinky.curled) return dist(l[8], l[12]) / scale > 0.16 ? 'v' : '';
  // L: index up, thumb out at an angle, the other three folded
  if (index.extended && middle.curled && ring.curled && pinky.curled && thumbOut && !pinch) return 'l';
  if (fingers.every((f) => f.curled)) return 'fist';
  // loose or near-fist: every finger at least half folded, three of them clearly, and no finger pointing out
  if (fingers.every((f) => f.soft) && fingers.filter((f) => f.curled).length >= 3 && !fingers.some((f) => f.extended)) return 'fist';
  const relaxed = fingers.filter((f) => f.relaxed).length;
  return relaxed === 4 || (relaxed === 3 && thumbOut && fingers.every((f) => !f.curled)) ? 'palm' : '';
}

/**
 * Circle (Forbidden Seal), either of two everyday shapes:
 *  - "OK" hand: thumb tip on index tip, at least two of the other fingers up or relaxed (a fist has them all folded);
 *  - "O" hand: thumb tip on index tip with a hole between them, the index arched out from the palm.
 * Both were made more forgiving after players' circles went unrecognised (the hole is often small on camera).
 */
export function isCircle(l, scale = Math.max(dist(l[0], l[9]), dist(l[5], l[17]))) {
  if (scale < 1e-5) return false;
  const touch = dist(l[4], l[8]) / scale;
  if (touch > 0.38) return false;
  const reach = (b) => (dist(l[b + 3], l[0]) - dist(l[b + 1], l[0])) / scale;
  const othersUp = [9, 13, 17].filter((b) => reach(b) > 0.1 && straightness(l, b) > 0.7).length;
  const tipOut = dist(l[8], l[0]) > dist(l[5], l[0]) * 1.06;          // index tip is out at the ring, not tucked in the palm (fist)
  if (othersUp >= 2 && tipOut) return true;                          // OK sign
  const hole = Math.min(dist(l[6], l[3]), dist(l[7], l[2])) / scale; // ring opening, across the circle
  const bent = straightness(l, 5) < 0.95;                             // index curves round (not a straight point)
  return touch < 0.32 && hole > 0.18 && tipOut && bent;               // O sign
}

// Final gesture system v1.0: fist = Shield, open palm = Fireball, V = Sever, L = Singularity (either hand);
// a one-hand circle (thumb and index tips touching) = Forbidden Seal. Every move is one-handed (phone friendly). Internal technique ids are kept stable for save data and tests.
const SIGN_OF = { fist: 'guard', palm: 'red', v: 'slash', l: 'blue', circle: 'domain' };
export const toTechnique = (s) => SIGN_OF[s] ?? '';

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
/**
 * Diamond Seal: two hands, index fingertips touching, thumb tips touching, a diamond-shaped opening between them.
 * Image-space landmarks (aspect-corrected). Returns 'seal' (formed), 'forming' (hands converging) or ''.
 */
export function diamond(a, b) {
  if (!a || !b) return '';
  const s = (dist(a[0], a[9]) + dist(b[0], b[9])) / 2;
  if (s < 1e-4) return '';
  const idx = dist(a[8], b[8]) / s;
  const th = dist(a[4], b[4]) / s;
  const opening = dist(mid(a[8], b[8]), mid(a[4], b[4])) / s;
  const straightIdx = straightness(a, 5) > 0.7 && straightness(b, 5) > 0.7;
  if (idx < 0.42 && th < 0.48 && opening > 0.45 && straightIdx) return 'seal';
  // both hands L-shaped (index straight, middle folded) and converging: the player is building the seal
  const lShaped = (h) => straightness(h, 9) < 0.7 || dist(h[12], h[0]) < dist(h[9], h[0]) * 1.25;
  if (straightIdx && lShaped(a) && lShaped(b) && idx < 2.8 && th < 3) return 'forming';
  return '';
}

/** index + middle finger crossed: the segments 6-8 and 10-12 intersect, or the two tips have swapped sides */
export function crossedFingers(l) {
  const scale = dist(l[0], l[9]);
  if (scale < 0.001) return false;
  const ext = (b) => dist(l[b + 3], l[0]) - dist(l[b + 1], l[0]) > scale * 0.1;
  if (!ext(5) || !ext(9) || ext(13) || ext(17)) return false;
  const [a, b, c, d] = [l[6], l[8], l[10], l[12]];
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
  // across the hand's own width axis (index knuckle -> pinky knuckle), the index tip ends up past the middle tip
  const ax = { x: l[17].x - l[5].x, y: l[17].y - l[5].y };
  const along = (p) => (p.x - l[5].x) * ax.x + (p.y - l[5].y) * ax.y;
  const w = Math.hypot(ax.x, ax.y) || 1;
  return (along(l[8]) - along(l[12])) / w > 0.04 && dist(l[8], l[12]) / scale < 0.5;
}

/**
 * Debounce: a sign must be held a short time before it fires, with a tiny tolerance for dropped frames.
 * A held sign fires once: the hand must change or drop before the same sign can fire again.
 */
export class HoldGate {
  constructor() { this.candidate = undefined; this.stable = undefined; this.since = 0; this.lastSeen = 0; this.progress = 0; }
  update(sign, now, holdScale = 1) {
    if (!sign && this.candidate && now - this.lastSeen < 110) return undefined;
    if (sign) this.lastSeen = now;
    if (sign !== this.candidate) { this.candidate = sign; this.since = now; }
    const base = sign === 'domain' ? 220 : sign === 'finisher' ? 290 : sign === 'red' ? 70 : sign === 'guard' ? 70 : sign ? 100 : 92;
    const hold = base * holdScale;
    this.progress = sign ? Math.min(1, (now - this.since) / hold) : 0;
    if (now - this.since < hold) return undefined;
    if (sign === this.stable) return undefined;
    this.stable = sign;
    this.firedAt = now;
    return sign;
  }
}

const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]];

/** A fired technique stays disarmed until no hand has shown it for this long (the neutral reset). */
const REARM_MS = 160;
/** landmark smoothing time constant, and the largest per-frame movement (in palm sizes) still treated as jitter rather than a real pose change */
const SMOOTH_TAU = 40, SNAP_DISP = 0.2, VOTE_FRAMES = 5, VOTE_NEED = 3;
const MIN_HANDEDNESS = 0.55;
/** phones: smaller camera frames and a slower inference rate keep the game smooth and the phone cool */
export const PHONE = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 820));
const INFER_MS = PHONE ? 45 : 32;
/** Fireball: hold the palm to charge, thrust it toward the camera (or drop it) to launch. */
// a thrust only counts after a short real charge, and needs a clear push: landmark jitter alone used to launch it at ~0%
// Thrust: the palm gets bigger in the frame. Measured on smoothed, palm-size-normalised samples with a median filter, so landmark jitter
// cannot fake it, and two ways to qualify: a quick push (growth over the last ~320 ms) or a slow one (growth against the resting size).
const CHARGE_FULL = 1.1, CHARGE_MAX_HOLD = 1.8, THRUST_FAST = 1.2, THRUST_SLOW = 1.28, THRUST_MS = 340, THRUST_MIN_HOLD = 0.26;
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

/** exponential smoothing of one hand's landmarks; snaps to the raw pose when the hand genuinely moves fast */
function smoothHand(t, slot, pts, now) {
  const st = (t._sm ||= {});
  const prev = st[slot];
  if (!prev || now - prev.t > 250 || prev.pts.length !== pts.length) { st[slot] = { t: now, pts: pts.map((p) => ({ ...p })) }; return pts; }
  const scale = Math.max(1e-5, dist(pts[0], pts[9]));
  let disp = 0;
  for (let i = 0; i < pts.length; i++) disp += dist(pts[i], prev.pts[i]);
  disp /= pts.length * scale;
  const a = disp > SNAP_DISP ? 1 : 1 - Math.exp(-Math.max(8, now - prev.t) / SMOOTH_TAU);
  const out = pts.map((p, i) => { const q = prev.pts[i]; return { x: q.x + (p.x - q.x) * a, y: q.y + (p.y - q.y) * a, z: q.z + (p.z - q.z) * a }; });
  st[slot] = { t: now, pts: out };
  return out;
}
/** a sign must win VOTE_NEED of the last VOTE_FRAMES frames to take over; flicker between frames no longer resets the hold */
function vote(t, slot, tech) {
  const v = ((t._votes ||= {})[slot] ||= { hist: [], cur: '' });
  v.hist.push(tech); if (v.hist.length > VOTE_FRAMES) v.hist.shift();
  const counts = {};
  v.hist.forEach((x) => { counts[x] = (counts[x] || 0) + 1; });
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1] || (b[0] === v.cur) - (a[0] === v.cur))[0];
  if (best !== v.cur && n >= Math.min(best === '' ? 2 : VOTE_NEED, v.hist.length)) v.cur = best; // losing a sign is quicker to notice than gaining one
  return v.cur;
}

export class HandTracker {
  /** opts: { video, canvas, onFrame(info), onError(err), finisherReady(), domainReady() } */
  constructor(opts) {
    Object.assign(this, { threshold: 0.5, holdScale: 1, lastFrame: -1, lastTick: 0, running: false }, opts);
    this.reset();
    this.ctx = this.canvas.getContext('2d');
  }

  reset() {
    this.gates = { left: new HoldGate(), right: new HoldGate(), both: new HoldGate() };
    this.lastSeen = {};     // technique -> last time any hand showed it
    this.disarmed = new Set();
    this.charge = null;     // { hand, since, sizes: [{t, s}] }
  }

  async start() {
    const fileset = await FilesetResolver.forVisionTasks(`${BASE}/tracking`);
    const options = {
      baseOptions: { modelAssetPath: `${BASE}/tracking/hand_landmarker.task`, delegate: 'GPU' },
      runningMode: 'VIDEO', numHands: 1, // every sign is one-handed: half the tracking work, steadier on phones
      minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.42, minTrackingConfidence: 0.42, // tolerant: dim rooms and webcams score low
    };
    try { this.model = await HandLandmarker.createFromOptions(fileset, options); }
    catch { options.baseOptions.delegate = 'CPU'; this.model = await HandLandmarker.createFromOptions(fileset, options); }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: PHONE
          ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } }
          : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
      });
      this.video.srcObject = this.stream;
      await this.video.play();
      this.running = true;
      this.lastFrame = -1;
      this.lastAdvance = performance.now();
      // the camera can stop mid-fight (unplugged, taken by another app, permission revoked, OS kills it in the background)
      const ended = () => { if (!this.running) return; this.stop(); this.onError?.(Object.assign(new Error('camera ended'), { name: 'TrackEnded' })); };
      this.stream.getVideoTracks().forEach((tr) => tr.addEventListener('ended', ended));
      this.stream.addEventListener?.('inactive', ended);
      this.reset();
      this.tick();
    } catch (e) { this.stop(); throw e; }
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.model?.close();
    this.model = null;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /**
   * Which of the player's hands this is. MediaPipe labels handedness as if the image were mirrored (selfie view);
   * the raw webcam frame is not, so the label is swapped. Falls back to screen side when the label is unsure.
   */
  static playerHand(handedness, wrist) {
    const h = handedness?.[0];
    if (h && h.score >= MIN_HANDEDNESS) return h.categoryName === 'Left' ? 'right' : 'left';
    return wrist.x < 0.5 ? 'right' : 'left'; // unmirrored frame: the player's right hand appears on the left
  }

  tick = (now = performance.now()) => {
    if (!this.running) return;
    try {
      if (this.video.currentTime !== this.lastFrame) this.lastAdvance = now;
      else if (now - this.lastAdvance > 2500 && !document.hidden) { // frames stopped arriving without an 'ended' event
        this.stop(); this.onError?.(Object.assign(new Error('camera stalled'), { name: 'TrackEnded' })); return;
      }
      if (now - this.lastTick > INFER_MS && this.video.readyState >= 2 && this.video.currentTime !== this.lastFrame) {
        this.lastTick = now;
        this.lastFrame = this.video.currentTime;
        const res = this.model.detectForVideo(this.video, now);
        const inferMs = performance.now() - now;
        const aspect = this.video.videoHeight / Math.max(1, this.video.videoWidth);
        const info = HandTracker.interpret(this, res, aspect, now);
        if (info.fired) this.latency = Math.round(info.heldMs + inferMs);
        const swipe = this.swipe(res.landmarks, now, info.sign);
        this.draw(res.landmarks, info.sign);
        this.onFrame?.({ ...info, swipe, latency: this.latency, inferMs: Math.round(inferMs) });
      }
      requestAnimationFrame(this.tick);
    } catch (e) { this.stop(); this.onError?.(e); }
  };

  /**
   * One frame of recognition, separated from the camera so it can be tested with recorded landmarks.
   * res: { landmarks, worldLandmarks, handedness }. Returns { sign, fired, charge, hand, hands, raw, perHand, progress, heldMs }.
   */
  static interpret(t, res, aspect, now) {
    const { landmarks = [], worldLandmarks = [], handedness = [] } = res;
    const img = landmarks.map((lm, i) => smoothHand(t, `i${i}`, lm.map(({ x, y, z }) => ({ x, y: y * aspect, z })), now));
    if (!landmarks.length) { t._votes = {}; t._sm = {}; }
    const world = worldLandmarks.map((w, i) => (w ? smoothHand(t, `w${i}`, w, now) : w));
    // low light / bad camera: the tracker's own confidence stays low. Be more tolerant of loose shapes instead of dropping the hand.
    const confNow = handedness.length ? handedness.reduce((a, h) => a + (h?.[0]?.score ?? 1), 0) / handedness.length : 1;
    if (landmarks.length) t.conf = (t.conf ?? 1) * 0.9 + confNow * 0.1;
    t.lowLight = (t.conf ?? 1) < 0.72;
    const sens = Math.max(0, t.threshold - (t.lowLight ? 0.12 : 0));
    // per hand: classify on 3D world landmarks first (pose-invariant), image landmarks as a fallback.
    // Handedness confidence only decides which side a hand is, never whether its sign counts (it used to, and dropped every sign in dim light).
    const perHand = landmarks.map((lm, i) => {
      const aw = world[i] && analyze(world[i], sens), ai = analyze(img[i], sens);
      const raw0 = (aw && aw.gesture) || ai.gesture;
      const raw = vote(t, i, raw0);
      const a = aw && aw.gesture ? aw : ai;
      return { hand: HandTracker.playerHand(handedness[i], lm[0]), raw, raw0, tech: toTechnique(raw), curl: a.curl, size: (dist(img[i][0], img[i][9]) + dist(img[i][5], img[i][17])) / 2 };
    });
    // two hands reported as the same side (tracking glitch): split them by screen position
    if (perHand.length === 2 && perHand[0].hand === perHand[1].hand) {
      const r = landmarks[0][0].x < landmarks[1][0].x ? 0 : 1;
      perHand[r].hand = 'right'; perHand[1 - r].hand = 'left';
    }
    perHand.forEach((h) => { if (h.tech) t.lastSeen[h.tech] = now; });
    // neutral reset: a technique re-arms once no hand has shown it for REARM_MS
    for (const k of [...t.disarmed]) if (now - (t.lastSeen[k] || 0) > REARM_MS) t.disarmed.delete(k);

    let sign = '', fired, firedHand = '', heldMs = 0, charge = 0, note = '';
    // one-hand circle = Forbidden Seal, only while the Seal is full; otherwise say why instead of firing
    for (const h of perHand) if (h.tech === 'domain' && !t.domainReady?.()) { h.tech = ''; note = 'seal-locked'; }
    // legacy two-hand Diamond Seal (only if two hands are tracked; numHands is 1 now, so this stays off)
    const d = img.length === 2 ? diamond(img[0], img[1]) : '';
    let seal = '';
    if (d === 'seal') { seal = t.domainReady?.() ? 'domain' : ''; note = seal ? '' : 'seal-locked'; }
    const both = t.gates.both;
    const fb = both.update(seal, now, t.holdScale);
    if (seal) sign = 'domain';
    if (fb === 'domain' && !t.disarmed.has('domain')) { fired = 'domain'; firedHand = 'both'; heldMs = now - both.since; t.disarmed.add('domain'); }
    if (seal) t.lastSeen.domain = now;
    const twoHandPose = d === 'seal' || d === 'forming';
    if (twoHandPose && t.charge) t.charge = null;

    // finisher (crossed fingers) overrides single signs while it is available
    if (!twoHandPose && t.finisherReady?.() && landmarks.some(crossedFingers)) {
      sign = 'finisher';
      const fg = t.gates.right.update('finisher', now, t.holdScale);
      if (fg === 'finisher' && !t.disarmed.has('finisher')) { fired = 'finisher'; heldMs = now - t.gates.right.since; t.disarmed.add('finisher'); t.lastSeen.finisher = now; }
      else if (sign) t.lastSeen.finisher = now;
    } else {
      for (const side of ['left', 'right']) {
        const h = perHand.find((x) => x.hand === side);
        const tech = twoHandPose ? '' : h?.tech || '';
        const gate = t.gates[side];
        const out = gate.update(tech, now, t.holdScale);
        if (tech && !sign) sign = tech;
        if (!out || fired) continue;
        // just launched a Fireball by closing or dropping the hand: that motion is not a new sign
        if (now < (t.quietUntil || 0)) { t.disarmed.add(out); continue; }
        // mid-charge, a different sign on the charging hand ends the charge (the Fireball launches) rather than
        // casting too; the one exception is the circle, which cancels the charge and opens the Seal
        if (t.charge && out !== 'red' && (side === t.charge.hand || perHand.length === 1)) {
          if (out === 'domain') t.charge = null;
          else { t.disarmed.add(out); t.charge.released = true; continue; }
        }
        // duplicate guard: the same technique already fired and not yet released by every hand
        if (t.disarmed.has(out)) continue;
        if (out === 'red') {
          // Fireball does not fire on recognition: it starts charging (launch below). When it cannot launch
          // (recharging, no energy) it fires at once instead, so the game explains why rather than charging for nothing.
          if (t.redReady && !t.redReady()) { fired = 'red'; firedHand = side; heldMs = now - gate.since; t.disarmed.add('red'); t.lastCharge = 0; continue; }
          if (!t.charge) t.charge = { hand: side, since: now, sizes: [] };
          continue;
        }
        fired = out; firedHand = side; heldMs = now - gate.since;
        t.disarmed.add(out);
      }
    }

    // Fireball charge: launch on a forward thrust (palm grows in frame), on release, or at the hold limit
    if (t.charge && !fired) {
      const c = t.charge;
      // one hand is tracked: if its left/right label flips mid-charge, it is still the same hand
      const h = perHand.find((x) => x.hand === c.hand) || (perHand.length === 1 ? perHand[0] : null);
      const held = (now - c.since) / 1000;
      charge = Math.min(1, held / CHARGE_FULL);
      const seen = h?.tech === 'red';
      if (seen) c.lastPalm = now;
      // a single misread frame is not a release: the palm must be gone for ~150 ms (tracking drops out in dim light)
      const palmUp = seen || now - (c.lastPalm || c.since) < 150;
      // touching thumb to index from an open palm is the way into the Seal: cancel the charge, do not fire
      if (h?.raw === 'circle') { t.charge = null; charge = 0; }
      else if (palmUp && seen) {
        c.all = (c.all || []).filter((p) => now - p.t < 900);
        c.all.push({ t: now, s: h.size });
        if (held < 0.3) (c.rest ||= []).push(h.size);        // the palm's resting size while it charges
        const med3 = c.all.map((p, k) => median(c.all.slice(Math.max(0, k - 2), k + 1).map((q) => q.s)));
        const cur = med3[med3.length - 1];
        const recent = med3.filter((_, k) => now - c.all[k].t < THRUST_MS);
        const fast = cur / Math.max(1e-4, Math.min(...recent));
        const slow = c.rest?.length >= 3 ? cur / Math.max(1e-4, median(c.rest)) : 1;
        c.growth = Math.max(fast, slow);
        c.thrust = held > THRUST_MIN_HOLD && c.all.length >= 4 && (fast > THRUST_FAST || slow > THRUST_SLOW);
      }
      if (t.charge && (c.thrust || !palmUp || c.released || held >= CHARGE_MAX_HOLD)) {
        fired = 'red'; firedHand = c.hand; heldMs = now - c.since;
        t.disarmed.add('red');
        t.charge = null;
        t.lastCharge = charge;
        if (!palmUp || c.released) t.quietUntil = now + 450;
      }
    }
    if (fired === 'red') charge = t.lastCharge ?? 0;
    const progress = Math.max(t.gates.both.progress || 0, t.gates.left.progress || 0, t.gates.right.progress || 0);
    const raw = perHand.find((h) => h.raw)?.raw || '';
    const rearm = !fired && !t.charge && sign && sign !== 'finisher' && t.disarmed.has(sign) ? sign : '';
    const dbg = { t: Math.round(now), hands: landmarks.length, gesture: raw, raw: perHand.map((h) => h.raw0), voted: perHand.map((h) => h.raw), curl: perHand.map((h) => h.curl), conf: +(t.conf ?? 1).toFixed(2), lowLight: !!t.lowLight, size: perHand.map((h) => +h.size.toFixed(3)), growth: t.charge?.growth ? +t.charge.growth.toFixed(2) : 1, charge: +charge.toFixed(2), sign, fired: fired || '' };
    t.debug = dbg;
    if (typeof window !== 'undefined' && t.exposeDebug !== false) window.__gesture = dbg; // tuning overlay hook: per-frame finger curls and the chosen gesture
    return { rearm, sign, fired, hand: firedHand, charge, charging: t.charge ? charge : 0, chargeHand: t.charge?.hand || '', hands: landmarks.length, raw, perHand, progress, heldMs, note, diamond: d };
  }

  /**
   * Swipe to dodge: a fast sideways sweep of one hand (wrist travels > 22% of the frame in < 220 ms)
   * that is not already holding a sign. Returns -1 / 1 in the player's frame of reference, or 0.
   */
  swipe(hands, now, sign) {
    const w = hands[0]?.[0];
    if (!w || sign) { this.track = []; return 0; }
    this.track = (this.track || []).filter((p) => now - p.t < 220);
    this.track.push({ x: w.x, t: now });
    if (now - (this.swipeAt || 0) < 450) return 0;
    const dx = w.x - this.track[0].x;
    if (Math.abs(dx) < 0.22) return 0;
    this.swipeAt = now;
    this.track = [];
    // the camera image is not mirrored: moving your hand to your right lowers x
    return dx < 0 ? 1 : -1;
  }

  draw(hands, sign) {
    const { canvas: c, ctx: g } = this;
    g.clearRect(0, 0, c.width, c.height);
    g.lineWidth = 1.5;
    g.strokeStyle = sign ? '#f59b9a' : '#86b8ba';
    for (const h of hands) {
      for (const bone of BONES) {
        g.beginPath();
        bone.forEach((i, k) => g[k ? 'lineTo' : 'moveTo'](h[i].x * c.width, h[i].y * c.height));
        g.stroke();
      }
    }
  }
}
