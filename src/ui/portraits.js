// Painted speaker portraits (inline SVG, no image files): a small bust for every voice in the story, so the name plate
// shows a FACE, not just an emblem. Flat-shaded with a coloured rim light, drawn in a 100 x 100 box.
// portrait('REN') -> '<svg ...>' ; unknown names return '' (caller falls back to the emblem).

const eyeG = (x, y, w, h, iris, { glint = true, pupil = '#0a0508', lid = '#120808' } = {}) =>
  `<path d="M${x - w} ${y} Q${x} ${y - h * 1.5} ${x + w} ${y} Q${x} ${y + h} ${x - w} ${y}Z" fill="#e9ddd2"/>`
  + `<circle cx="${x}" cy="${y - h * .1}" r="${h * .95}" fill="${iris}"/><circle cx="${x}" cy="${y - h * .1}" r="${h * .44}" fill="${pupil}"/>`
  + (glint ? `<circle cx="${x - h * .32}" cy="${y - h * .42}" r="${h * .26}" fill="#fff"/>` : '')
  + `<path d="M${x - w - 1} ${y + .3} Q${x} ${y - h * 1.75} ${x + w + 1} ${y + .3}" fill="none" stroke="${lid}" stroke-width="${h * .7}" stroke-linecap="round"/>`;

const BUST = {
  REN: (c) => `
    <path d="M6 100 Q8 74 32 69 L68 69 Q92 74 94 100Z" fill="#17090c"/><path d="M6 100 Q8 74 32 69 L38 69 Q16 78 15 100Z" fill="${c}" opacity=".55"/>
    <path d="M36 74 L50 92 L64 74 L62 69 L38 69Z" fill="#7a1c18"/>
    <rect x="43" y="58" width="14" height="14" fill="#a87858"/>
    <path d="M26 40 Q26 70 50 74 Q74 70 74 40 Q74 18 50 18 Q26 18 26 40Z" fill="#d9ac86"/>
    <path d="M50 18 Q74 18 74 40 Q74 70 50 74 Q64 62 64 42 Q64 26 50 18Z" fill="#2a0f12" opacity=".3"/>
    <path d="M24 44 Q20 12 50 12 Q80 12 76 44 L72 34 Q70 24 50 24 Q30 24 28 34Z" fill="#0b0608"/>
    <ellipse cx="50" cy="8" rx="8" ry="7" fill="#0b0608"/><path d="M45 12 L55 12 L54 17 L46 17Z" fill="#7a1c18"/>
    <path d="M25 33 Q50 25 75 33 L75 39 Q50 31 25 39Z" fill="#b3261e"/><path d="M75 34 L90 44 L82 46 L76 40Z" fill="#b3261e"/>
    <path d="M32 45 Q39 41 45 45" stroke="#0b0608" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M55 45 Q61 41 68 45" stroke="#0b0608" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${eyeG(38.5, 50, 6.4, 4.2, '#f0b050')}${eyeG(61.5, 50, 6.4, 4.2, '#f0b050')}
    <path d="M30 58 L33 66" stroke="#8a4a40" stroke-width="1.6" stroke-linecap="round"/><path d="M44.5 65.5 Q50 64 55.5 65.5" stroke="#7a3a34" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M52 54 Q51 59 48.5 60 Q50 61.4 53 60" stroke="#a87858" stroke-width="1" fill="none" stroke-linecap="round" opacity=".8"/>`,
  KAGERO: (c) => `
    <path d="M4 100 Q6 76 30 70 L70 70 Q94 76 96 100Z" fill="#0c1018"/><path d="M4 100 Q6 76 30 70 L36 70 Q12 80 12 100Z" fill="${c}" opacity=".6"/>
    <path d="M28 64 Q50 84 72 64 L74 76 Q50 92 26 76Z" fill="#17203a"/><path d="M28 64 Q50 84 72 64" stroke="${c}" stroke-width="1.4" fill="none" opacity=".8"/>
    <path d="M27 40 Q27 64 50 70 Q73 64 73 40 Q73 20 50 20 Q27 20 27 40Z" fill="#cfa684"/>
    <path d="M50 20 Q73 20 73 40 Q73 64 50 70 Q62 58 62 40 Q62 28 50 20Z" fill="#0a1020" opacity=".34"/>
    <path d="M22 46 L19 22 L30 30 L28 8 L40 24 L48 6 L54 24 L66 8 L68 28 L80 20 L78 46 L72 34 Q50 22 28 34Z" fill="#06070d"/>
    <path d="M34 32 L38 40 M60 30 L64 38" stroke="#06070d" stroke-width="3" stroke-linecap="round"/>
    <path d="M31 44 L45 49" stroke="#06070d" stroke-width="3.4" stroke-linecap="round"/><path d="M69 44 L55 49" stroke="#06070d" stroke-width="3.4" stroke-linecap="round"/>
    ${eyeG(38.5, 53, 6, 2.6, '#5ac8ff')}${eyeG(61.5, 53, 6, 2.6, '#5ac8ff')}
    <path d="M66 36 L72 58" stroke="#8a4a4a" stroke-width="1.8" stroke-linecap="round"/><path d="M63 42 L70 44" stroke="#8a4a4a" stroke-width="1.2"/>
    <path d="M44 66 L56 66" stroke="#7a3a3a" stroke-width="1.6" stroke-linecap="round"/>`,
  SORAI: (c) => `
    <path d="M10 100 Q12 74 34 70 L66 70 Q88 74 90 100Z" fill="#150c20"/><path d="M10 100 Q12 74 34 70 L40 70 Q20 80 19 100Z" fill="${c}" opacity=".5"/>
    <path d="M36 74 L50 96 L64 74" stroke="${c}" stroke-width="1.6" fill="none" opacity=".7"/>
    <path d="M22 100 Q10 60 24 30 Q34 8 50 8 Q66 8 76 30 Q90 60 78 100 L68 100 Q74 60 68 40 L32 40 Q26 60 32 100Z" fill="#d8d4e4"/>
    <path d="M22 100 Q10 60 24 30 Q34 8 50 8 L50 14 Q36 16 30 36 Q22 62 32 100Z" fill="#f4f0ff" opacity=".5"/>
    <rect x="43" y="58" width="14" height="14" fill="#b8a8a8"/>
    <path d="M30 42 Q30 68 50 72 Q70 68 70 42 Q70 22 50 22 Q30 22 30 42Z" fill="#e2d4cc"/>
    <path d="M50 22 Q70 22 70 42 Q70 68 50 72 Q62 60 62 42 Q62 30 50 22Z" fill="#241430" opacity=".3"/>
    <path d="M30 40 Q38 22 50 24 Q62 22 70 40 Q60 30 50 30 Q40 30 30 40Z" fill="#d8d4e4"/>
    <circle cx="50" cy="32" r="3.6" fill="#05030a" stroke="${c}" stroke-width="1"/><circle cx="50" cy="32" r="6.4" fill="none" stroke="${c}" stroke-width=".6" opacity=".6"/>
    <path d="M33 46 Q39 44 45 47" stroke="#4a3a5a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M55 47 Q61 44 67 46" stroke="#4a3a5a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M32 52 Q39 47 46 52 Q39 55 32 52Z" fill="#d9d0e0"/><path d="M54 52 Q61 47 68 52 Q61 55 54 52Z" fill="#d9d0e0"/>
    <circle cx="39" cy="51.6" r="2.8" fill="${c}"/><circle cx="61" cy="51.6" r="2.8" fill="${c}"/><circle cx="39" cy="51.6" r="1.1" fill="#fff"/><circle cx="61" cy="51.6" r="1.1" fill="#fff"/>
    <path d="M32 51.6 Q39 47.4 46 51.6" fill="none" stroke="#2a1a36" stroke-width="1.6" stroke-linecap="round"/><path d="M54 51.6 Q61 47.4 68 51.6" fill="none" stroke="#2a1a36" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M45 65 Q50 67 55 65" stroke="#8a6a70" stroke-width="1.4" fill="none" stroke-linecap="round"/>`,
  WARDEN: (c) => `
    <path d="M4 100 Q6 72 30 66 L70 66 Q94 72 96 100Z" fill="#071410"/><path d="M4 100 Q6 72 30 66 L36 66 Q12 78 12 100Z" fill="${c}" opacity=".5"/>
    <path d="M18 70 Q14 20 50 8 Q86 20 82 70 L70 62 Q74 30 50 26 Q26 30 30 62Z" fill="#0b2018"/>
    <path d="M30 62 Q28 38 50 34 Q72 38 70 62 Q60 74 50 74 Q40 74 30 62Z" fill="#050a08"/>
    <path d="M36 50 L46 52 L44 56 L35 54Z" fill="${c}"/><path d="M64 50 L54 52 L56 56 L65 54Z" fill="${c}"/>
    <path d="M40 66 L60 66 M43 70 L57 70" stroke="#16382c" stroke-width="1.6"/>
    <g transform="translate(50 88)"><rect x="-6" y="-8" width="12" height="16" rx="3" fill="#ffe0a0" opacity=".95"/><rect x="-6" y="-8" width="12" height="16" rx="3" fill="none" stroke="#0a0508" stroke-width="1.4"/><circle cx="0" cy="0" r="14" fill="${c}" opacity=".22"/></g>`,
  BEAST: (c) => `
    <path d="M20 58 L8 18 L34 34Z" fill="#2a0806"/><path d="M80 58 L92 18 L66 34Z" fill="#2a0806"/><path d="M8 18 L16 40 L20 58" stroke="${c}" stroke-width="1.6" fill="none" opacity=".8"/>
    <path d="M16 56 Q16 24 50 22 Q84 24 84 56 Q84 90 50 96 Q16 90 16 56Z" fill="#1a0707"/>
    <path d="M50 22 Q84 24 84 56 Q84 90 50 96 Q70 80 70 56 Q70 34 50 22Z" fill="#000" opacity=".35"/>
    <path d="M26 54 L44 60 L42 66 L24 62Z" fill="#ffd596"/><path d="M74 54 L56 60 L58 66 L76 62Z" fill="#ffd596"/><circle cx="34" cy="59" r="12" fill="${c}" opacity=".35"/><circle cx="66" cy="59" r="12" fill="${c}" opacity=".35"/>
    <path d="M30 80 L36 90 L42 80 L50 92 L58 80 L64 90 L70 80" stroke="#f1d8a8" stroke-width="2" fill="none" stroke-linejoin="round"/>
    <path d="M44 38 L50 28 L56 38" stroke="${c}" stroke-width="2" fill="none" opacity=".7"/>`,
  FLAME: (c) => `
    <path d="M50 4 C54 26 84 38 84 66 A34 34 0 0 1 16 66 C16 48 28 40 34 26 C40 34 42 40 44 46 C50 34 50 20 50 4Z" fill="#7a2208"/>
    <path d="M50 22 C54 38 74 46 74 68 A24 24 0 0 1 26 68 C26 54 36 48 40 38 C44 44 46 48 48 52 C52 44 50 32 50 22Z" fill="${c}"/>
    <path d="M50 44 C52 54 64 58 64 70 A14 14 0 0 1 36 70 C36 62 42 60 44 54 C47 58 48 60 49 62 C52 56 50 50 50 44Z" fill="#fff2c8"/>
    <path d="M38 68 Q44 64 48 68" stroke="#3a1006" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M52 68 Q56 64 62 68" stroke="#3a1006" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
};
BUST.ABBOT = BUST.SORAI;

const RIM = { REN: '#ffd9a0', KAGERO: '#5ac8ff', SORAI: '#b878ff', ABBOT: '#b878ff', WARDEN: '#40ff9a', BEAST: '#ff6a30', FLAME: '#ffb060' };

/** inline SVG bust for a speaker key (REN, KAGERO, SORAI, ABBOT, WARDEN, BEAST, FLAME), or '' when there is none */
export function portrait(who) {
  const k = String(who || '').toUpperCase(); const f = BUST[k]; if (!f) return '';
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="100" height="100" fill="#07040a"/><circle cx="50" cy="46" r="52" fill="${RIM[k]}" opacity=".16"/>${f(RIM[k])}</svg>`;
}
/** the bust's raw shapes (100 x 100 space) for painted close-up scenes */
export const bustInner = (who) => { const k = String(who || '').toUpperCase(); return BUST[k] ? BUST[k](RIM[k]) : ''; };
export const hasPortrait = (who) => !!BUST[String(who || '').toUpperCase()];
