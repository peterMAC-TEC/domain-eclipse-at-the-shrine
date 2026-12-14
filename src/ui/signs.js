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

// Gesture system v1.0: ✊ Shield, ✋ Fireball, ✌ Sever, L Singularity, ◇ Forbidden Seal (two hands).
const HANDS = {
  // closed fist
  guard: '<rect x="13" y="22" width="38" height="32" rx="12" class="p"/><path d="M23 24 V38 M32 24 V38 M41 24 V38" class="f c"/><path d="M17 47 H42" class="f t"/>',
  // open palm: four fingers up, thumb out
  red: `${palm}${['index', 'middle', 'ring', 'pinky'].map((n) => finger(n, true)).join('')}<line x1="19" y1="48" x2="8" y2="36" class="f t"/>`,
  // L: index up, thumb out sideways
  blue: `${palm}${finger('index', true)}${['middle', 'ring', 'pinky'].map((n) => finger(n, false)).join('')}<line x1="20" y1="50" x2="5" y2="50" class="f t"/>`,
  // V: index and middle spread apart
  slash: `${palm}<line x1="25" y1="38" x2="19" y2="11" class="f"/><line x1="32" y1="38" x2="38" y2="8" class="f"/>${finger('ring', false)}${finger('pinky', false)}<line x1="21" y1="49" x2="36" y2="45" class="f t"/>`,
  // Diamond Seal: two hands, index tips meet at the top, thumb tips meet at the bottom
  domain: '<g class="p2"><rect x="2" y="24" width="18" height="24" rx="7" class="p"/><path d="M16 26 L31 9" class="f"/><path d="M16 44 L31 55" class="f t"/></g><g class="p2"><rect x="44" y="24" width="18" height="24" rx="7" class="p"/><path d="M48 26 L33 9" class="f"/><path d="M48 44 L33 55" class="f t"/></g><path d="M32 13 L45 32 L32 51 L19 32 Z" class="f c" fill="none"/>',
  // crossed fingers
  finisher: `${palm}<line x1="23" y1="38" x2="33" y2="9" class="f"/><line x1="40" y1="38" x2="28" y2="10" class="f"/>`,
};

export function signSVG(key, size = 44) {
  const body = HANDS[key];
  if (!body) return '';
  return `<svg class="hand-ico" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false">${body}</svg>`;
}
