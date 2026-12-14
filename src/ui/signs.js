// Stylised hand-sign pictograms (inline SVG, drawn with currentColor) so the player can see
// exactly which sign to make. One icon per technique.

const FINGER_X = { index: 24, middle: 31, ring: 38, pinky: 45 };
const TOPS = { index: 13, middle: 8, ring: 13, pinky: 20 };

function finger(name, up) {
  const x = FINGER_X[name];
  return up
    ? `<line x1="${x}" y1="38" x2="${x}" y2="${TOPS[name]}" class="f"/>`
    : `<line x1="${x}" y1="38" x2="${x}" y2="43" class="f c"/>`;
}

const palm = '<rect x="18" y="34" width="32" height="22" rx="9" class="p"/>';

// Gesture system v1.0: ✊ Shield, ✋ Fireball, ✌ Sever, L Singularity, ◯ Forbidden Seal (circle). All one-handed.
const HANDS = {
  // closed fist
  guard: '<rect x="13" y="22" width="38" height="32" rx="12" class="p"/><path d="M23 24 V38 M32 24 V38 M41 24 V38" class="f c"/><path d="M17 47 H42" class="f t"/>',
  // open palm: four fingers up, thumb out
  red: `${palm}${['index', 'middle', 'ring', 'pinky'].map((n) => finger(n, true)).join('')}<line x1="19" y1="48" x2="8" y2="36" class="f t"/>`,
  // L: index up, thumb out sideways
  blue: `${palm}${finger('index', true)}${['middle', 'ring', 'pinky'].map((n) => finger(n, false)).join('')}<line x1="20" y1="50" x2="5" y2="50" class="f t"/>`,
  // V: index and middle spread apart
  slash: `${palm}<line x1="25" y1="38" x2="19" y2="11" class="f"/><line x1="32" y1="38" x2="38" y2="8" class="f"/>${finger('ring', false)}${finger('pinky', false)}<line x1="21" y1="49" x2="36" y2="45" class="f t"/>`,
  // Circle: thumb tip and index tip touch in a ring, the other three fingers up (one hand)
  domain: `${palm}${finger('middle', true)}${finger('ring', true)}${finger('pinky', true)}<circle cx="17" cy="27" r="9" class="f c" fill="none"/><line x1="20" y1="47" x2="11" y2="34" class="f t"/>`,
  // crossed fingers
  finisher: `${palm}<line x1="23" y1="38" x2="33" y2="9" class="f"/><line x1="40" y1="38" x2="28" y2="10" class="f"/>`,
};

export function signSVG(key, size = 44) {
  const body = HANDS[key];
  if (!body) return '';
  return `<svg class="hand-ico" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false">${body}</svg>`;
}
