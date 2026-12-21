// Painted, ANIMATED face close-ups for the story interludes (Ren, Kagero, Sorai). Each face is drawn straight into the
// 1600 x 900 panel space with its own silhouette and pose, and moves: blinking lids, brows that lift and knit, eye glints
// that wander, a breathing chest, swaying hair / scarf / headband / charm, shaped lips that part. All motion is CSS classes
// (pf-*) defined in FACE_CSS, so body.reduced can switch it off in one rule.

let _f = 0; const fid = () => `pf${++_f}`;
const n1 = (v) => Math.round(v * 10) / 10;

export const FACE_CSS = `
.pf-breath{animation:pf-br 4.4s ease-in-out infinite}.pf-chest{animation:pf-ch 4.4s ease-in-out infinite}
@keyframes pf-br{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-5px) scale(1.006)}}
@keyframes pf-ch{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(-9px) scaleY(1.012)}}
.pf-lid{transform-box:fill-box;transform-origin:50% 0;transform:scaleY(var(--lid0,0));animation:pf-bl var(--blink,5.2s) infinite}
.pf-lidline{opacity:0;animation:pf-bl2 var(--blink,5.2s) infinite}
@keyframes pf-bl{0%,90%,100%{transform:scaleY(var(--lid0,0))}93.5%{transform:scaleY(1)}96.5%{transform:scaleY(var(--lid0,0))}}
@keyframes pf-bl2{0%,90%,100%{opacity:0}93.5%{opacity:1}96.5%{opacity:0}}
.pf-look{animation:pf-lk 7s ease-in-out infinite}
@keyframes pf-lk{0%,100%{transform:translate(0,0)}22%{transform:translate(var(--lx,5px),var(--ly,-2px))}46%{transform:translate(0,0)}70%{transform:translate(calc(var(--lx,5px) * -.8),var(--ly,-2px))}}
.pf-glint{animation:pf-gl 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
@keyframes pf-gl{0%,100%{opacity:.95;transform:scale(1)}50%{opacity:.55;transform:scale(.7)}}
.pf-zap{animation:pf-zp 5.5s steps(1,end) infinite}
@keyframes pf-zp{0%,61%,65%,100%{opacity:0}62%,64%{opacity:1}}
.pf-brow{transform-box:fill-box;transform-origin:50% 100%;animation:pf-bw 6s ease-in-out infinite}
.pf-brow.r{animation-delay:.18s}
@keyframes pf-bw{0%,100%{transform:translateY(0) rotate(0)}38%{transform:translateY(var(--by,-4px)) rotate(var(--br,-1.5deg))}62%{transform:translateY(calc(var(--by,-4px) * -.45)) rotate(calc(var(--br,-1.5deg) * -1.4))}}
.pf-sway{transform-box:view-box;animation:pf-sw var(--sw,5s) ease-in-out infinite;animation-delay:var(--sd,0s)}
@keyframes pf-sw{0%,100%{transform:rotate(var(--a0,-1.4deg))}50%{transform:rotate(var(--a1,1.8deg))}}
.pf-lip{animation:pf-lp 5.8s ease-in-out infinite}
@keyframes pf-lp{0%,100%{transform:translateY(0)}40%{transform:translateY(var(--lo,3px))}58%{transform:translateY(calc(var(--lo,3px) * .3))}}
.pf-tear{animation:pf-te 5.5s ease-in infinite;transform-box:fill-box;transform-origin:50% 0}
@keyframes pf-te{0%,18%{opacity:0;transform:translateY(-8px) scaleY(.3)}34%{opacity:.9;transform:translateY(0) scaleY(1)}86%{opacity:.85;transform:translateY(46px) scaleY(1.1)}100%{opacity:0;transform:translateY(64px) scaleY(1)}}
.pf-pulse{animation:pf-pu 2.8s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
@keyframes pf-pu{0%,100%{opacity:.75;transform:scale(1)}50%{opacity:1;transform:scale(1.18)}}
.pf-nostril{animation:pf-ns 4.4s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
@keyframes pf-ns{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}
body.reduced .pf *,.reduced .pf *{animation:none!important}
`;

/** shared gradient defs: skin lit from the left, rim glow */
function defsFor(id, skin, shade, rim) {
  return `<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${skin}"/><stop offset=".55" stop-color="${skin}"/><stop offset="1" stop-color="${shade}"/></linearGradient>`
    + `<linearGradient id="${id}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`
    + `<linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${rim}" stop-opacity=".85"/><stop offset=".18" stop-color="${rim}" stop-opacity="0"/></linearGradient>`;
}

/** an animated eye. (cx,cy) centre, w half width, h half height. tilt in degrees; flip mirrors (for the left eye). */
function eye(cx, cy, w, h, { iris = '#f0b050', ring = '#7a3a10', skin = '#d9ac86', tilt = 0, flip = false, blink = 5.2, lid0 = 0, lx = 5, ly = -2, zap = false, lash = 3.4, wing = 1, tone = '#0b0608' } = {}) {
  const id = fid(); const sg = flip ? -1 : 1;
  const up = `M${-w} ${n1(h * .25)} Q${n1(-w * .3)} ${n1(-h * 1.25)} ${n1(w * .95)} ${n1(-h * .1)}`;
  const op = `${up} Q${n1(w * .35)} ${n1(h * 1.05)} ${-w} ${n1(h * .25)}Z`;
  const ir = h * 1.02;
  return `<g transform="translate(${cx} ${cy}) rotate(${tilt}) scale(${sg} 1)" style="--blink:${blink}s;--lid0:${lid0};--lx:${lx}px;--ly:${ly}px">`
    + `<clipPath id="${id}"><path d="${op}"/></clipPath>`
    + `<path d="${op}" fill="#f0e6dc"/>`
    + `<g clip-path="url(#${id})">`
    + `<g class="pf-look"><circle cx="${n1(w * .06)}" cy="${n1(-h * .04)}" r="${n1(ir)}" fill="${iris}"/><circle cx="${n1(w * .06)}" cy="${n1(-h * .04)}" r="${n1(ir)}" fill="none" stroke="${ring}" stroke-width="${n1(h * .2)}"/>`
    + `<path d="M${n1(w * .06 - ir * .8)} ${n1(h * .55)} A${n1(ir * .85)} ${n1(ir * .85)} 0 0 0 ${n1(w * .06 + ir * .8)} ${n1(h * .55)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="${n1(h * .16)}"/>`
    + `<circle cx="${n1(w * .06)}" cy="${n1(-h * .04)}" r="${n1(ir * .44)}" fill="#07040a"/>`
    + `<circle class="pf-glint" cx="${n1(w * .06 - ir * .34)}" cy="${n1(-h * .04 - ir * .36)}" r="${n1(ir * .2)}" fill="#fff"/><circle cx="${n1(w * .06 + ir * .3)}" cy="${n1(-h * .04 + ir * .3)}" r="${n1(ir * .09)}" fill="#fff" opacity=".7"/>`
    + (zap ? `<path class="pf-zap" d="M${n1(w * .02)} ${n1(-h * .95)} L${n1(w * .2)} ${n1(-h * .1)} L${n1(w * .08)} ${n1(-h * .1)} L${n1(w * .26)} ${n1(h * .7)}" stroke="#eaffff" stroke-width="${n1(h * .16)}" fill="none"/>` : '')
    + `</g>`
    + `<rect x="${-w * 1.2}" y="${n1(-h * 1.6)}" width="${n1(w * 2.6)}" height="${n1(h * 1.6)}" fill="#000" opacity=".26"/>`
    + `<rect class="pf-lid" x="${-w * 1.2}" y="${n1(-h * 1.7)}" width="${n1(w * 2.6)}" height="${n1(h * 3)}" fill="${skin}"/>`
    + `</g>`
    + `<path d="${up}" fill="none" stroke="${tone}" stroke-width="${lash}" stroke-linecap="round"/>`
    + `<path d="M${n1(w * .95)} ${n1(-h * .1)} L${n1(w * (1.12 + .3 * wing))} ${n1(-h * (.35 + .35 * wing))}" stroke="${tone}" stroke-width="${n1(lash * .8)}" stroke-linecap="round"/>`
    + `<path class="pf-lidline" d="M${-w} ${n1(h * .25)} Q${n1(w * .05)} ${n1(h * .8)} ${n1(w * .95)} ${n1(-h * .1)}" fill="none" stroke="${tone}" stroke-width="${n1(lash * .85)}" stroke-linecap="round"/>`
    + `<path d="M${-w} ${n1(h * .3)} Q${n1(w * .1)} ${n1(h * 1.15)} ${n1(w * .9)} ${n1(h * .05)}" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="2.4"/>`
    + `<path d="M${n1(-w * .95)} ${n1(-h * 1.55)} Q${n1(w * .1)} ${n1(-h * 2.2)} ${n1(w * 1.05)} ${n1(-h * 1.3)}" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="3" stroke-linecap="round"/>`
    + `</g>`;
}

/** a tapered brow from (x0,y0) to (x1,y1) arched by `arch`; thick at the head (x0). cls r for the right brow */
function brow(x0, y0, x1, y1, thick, arch, col, cls = '', vars = '') {
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - arch;
  return `<path class="pf-brow ${cls}" style="${vars}" d="M${x0} ${n1(y0 - thick * .5)} Q${n1(mx)} ${n1(my - thick * .8)} ${x1} ${n1(y1)} Q${n1(mx)} ${n1(my + thick * .4)} ${x0} ${n1(y0 + thick * .5)}Z" fill="${col}"/>`;
}

/** shaped lips: cupid's-bow upper, fuller lower that drops when it parts. cl / cr = corner height (negative = lifted). */
function lips(cx, cy, w, { up = 9, lo = 14, cl = 0, cr = 0, open = 4, col = '#a8504a', dk = '#2a0a0c', hi = '#ffd0c0', lov = 3 } = {}) {
  const Lx = cx - w, Rx = cx + w, Ly = cy + cl, Ry = cy + cr, mid = (Ly + Ry) / 2;
  const upper = `M${Lx} ${Ly} C${n1(cx - w * .62)} ${n1(Ly - up * .25)} ${n1(cx - w * .4)} ${n1(cy - up)} ${n1(cx - w * .16)} ${n1(cy - up)} Q${n1(cx - w * .06)} ${n1(cy - up)} ${cx} ${n1(cy - up * .45)} Q${n1(cx + w * .06)} ${n1(cy - up)} ${n1(cx + w * .16)} ${n1(cy - up)} C${n1(cx + w * .4)} ${n1(cy - up)} ${n1(cx + w * .62)} ${n1(Ry - up * .25)} ${Rx} ${Ry} Q${cx} ${n1(mid + 3)} ${Lx} ${Ly}Z`;
  const lower = `M${Lx} ${Ly} Q${cx} ${n1(mid + 3)} ${Rx} ${Ry} C${n1(cx + w * .6)} ${n1(Ry + lo + open)} ${n1(cx - w * .6)} ${n1(Ly + lo + open)} ${Lx} ${Ly}Z`;
  const gap = `M${Lx} ${Ly} Q${cx} ${n1(mid + 3)} ${Rx} ${Ry} Q${cx} ${n1(mid + 3 + lov * 2 + open)} ${Lx} ${Ly}Z`;
  return `<path d="${gap}" fill="${dk}"/>`
    + `<g class="pf-lip" style="--lo:${lov}px"><path d="${lower}" fill="${col}"/><path d="M${n1(cx - w * .34)} ${n1(mid + lo * .55 + 2)} Q${cx} ${n1(mid + lo * .85 + 3)} ${n1(cx + w * .3)} ${n1(mid + lo * .55 + 2)}" stroke="${hi}" stroke-opacity=".5" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`
    + `<path d="${upper}" fill="${col}"/><path d="${upper}" fill="#000" opacity=".2"/>`
    + `<path d="M${Lx} ${Ly} Q${cx} ${n1(mid + 3)} ${Rx} ${Ry}" stroke="${dk}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
    + `<path d="M${n1(cx - w * .5)} ${n1(cy - up * .85)} Q${n1(cx - w * .2)} ${n1(cy - up * 1.05)} ${n1(cx - w * .08)} ${n1(cy - up * .9)}" stroke="${hi}" stroke-opacity=".35" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
}

const rimLine = (d, rim, w = 4, o = .8) => `<path d="${d}" fill="none" stroke="${rim}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;

// ------------------------------------------------------------------ REN: head bowed and tilted up toward the light, wet-eyed, jaw set
function ren() {
  const id = fid(), SK = '#dcae88', rim = '#ffd9a0';
  const hairBack = `<g class="pf-sway" style="transform-origin:1010px 300px;--a0:-2deg;--a1:5deg;--sw:3.4s"><path d="M984 296 C1060 290 1160 250 1280 168 C1226 244 1170 318 1086 372 C1050 392 1010 392 984 372Z" fill="#b3261e"/><path d="M1000 312 C1090 322 1190 330 1330 300 C1230 352 1130 392 1030 380Z" fill="#8a1a16"/><path d="M1096 290 C1180 252 1250 214 1290 150" stroke="#e0502a" stroke-width="3" fill="none" opacity=".5"/></g>`;
  const body = `<g class="pf-chest"><path d="M330 900 C340 790 430 742 580 724 L1030 724 C1170 744 1260 800 1270 900Z" fill="#17090c"/><path d="M330 900 C340 790 430 742 580 724 L640 724 C520 770 450 810 440 900Z" fill="${rim}" opacity=".32"/>`
    + `<path d="M690 724 L800 846 L910 724 L880 700 L720 700Z" fill="#7a1c18"/><path d="M690 724 L800 846 L840 790 L746 712Z" fill="#a32620"/><path d="M752 706 L800 760 L848 706Z" fill="#2a0c0c"/>`
    + `<path d="M560 760 C640 800 720 860 790 900 M1040 760 C960 800 880 860 810 900" stroke="#2a1014" stroke-width="3" fill="none" opacity=".8"/></g>`;
  const neck = `<path d="M722 560 L722 726 Q800 770 878 726 L878 560Z" fill="#b98562"/><path d="M722 640 Q800 700 878 650 L878 700 Q800 760 722 700Z" fill="#000" opacity=".3"/>`;
  const ears = `<ellipse cx="640" cy="468" rx="22" ry="36" fill="#b98562"/><path d="M638 448 Q648 468 640 492" stroke="#000" stroke-opacity=".28" stroke-width="3" fill="none"/><ellipse cx="960" cy="468" rx="22" ry="36" fill="#a87858"/>`;
  const face = `<path d="M628 390 C626 250 704 196 800 196 C896 196 974 250 972 390 C972 530 916 650 800 700 C684 650 630 530 628 390Z" fill="url(#${id}s)"/>`
    + `<path d="M628 390 C626 250 704 196 800 196 C896 196 974 250 972 390 C972 530 916 650 800 700 C684 650 630 530 628 390Z" fill="url(#${id}v)"/>`
    + `<path d="M628 390 C626 250 704 196 800 196 C896 196 974 250 972 390 C972 530 916 650 800 700 C684 650 630 530 628 390Z" fill="url(#${id}r)"/>`
    + `<ellipse cx="690" cy="548" rx="46" ry="26" fill="#d4604a" opacity=".22"/><ellipse cx="912" cy="548" rx="46" ry="26" fill="#d4604a" opacity=".16"/>`
    + `<path d="M690 590 q40 22 84 18" stroke="#3a2a28" stroke-width="3" opacity=".35" fill="none"/><path d="M944 520 l-30 8 M948 540 l-28 4" stroke="#2a1a18" stroke-width="5" stroke-linecap="round" opacity=".28"/>`;
  const hair = `<path d="M600 420 C580 230 690 150 800 150 C920 150 1030 230 1000 420 L968 330 C944 262 884 242 800 246 C716 242 656 262 632 330Z" fill="#0b0608"/><path d="M598 430 C566 214 690 128 800 128 C930 128 1038 220 1002 430 L968 330 C944 262 884 242 800 246 C716 242 656 262 632 330Z" fill="#0b0608"/>`
    + `<g class="pf-sway" style="transform-origin:800px 360px;--a0:-.8deg;--a1:.9deg;--sw:4.2s"><path d="M626 360 Q636 430 650 486 Q678 430 668 366Z M974 360 Q964 430 950 486 Q922 430 932 366Z M784 366 Q800 392 806 418 Q824 390 828 366Z" fill="#0b0608"/></g>`
    + rimLine('M606 400 C580 220 690 130 800 130', rim, 5, .9) + rimLine('M650 312 L690 378', rim, 3, .5)
    + `<ellipse cx="800" cy="112" rx="50" ry="42" fill="#0b0608"/><path d="M750 150 L850 150 L846 176 L754 176Z" fill="#7a1c18"/><path d="M770 70 C790 52 820 52 840 70" stroke="${rim}" stroke-width="3" fill="none" opacity=".7"/>`
    + `<path d="M600 318 Q800 264 1000 318 L1002 368 Q800 312 598 368Z" fill="#b3261e"/><path d="M600 318 Q800 264 1000 318" stroke="#e0502a" stroke-width="3" fill="none" opacity=".6"/><path d="M754 296 h92 v46 h-92z" fill="#d8d0c0" opacity=".9"/><path d="M766 308 l68 0 M766 320 l68 0 M766 332 l50 0" stroke="#7a6a58" stroke-width="2.5"/>`;
  const features = brow(662, 418, 764, 412, 15, 6, '#0b0608', '', '--by:-7px;--br:-2.5deg') + brow(938, 418, 836, 412, 15, 6, '#0b0608', 'r', '--by:-7px;--br:2.5deg')
    + eye(722, 468, 54, 36, { iris: '#f0b050', ring: '#8a4a10', skin: SK, blink: 4.8, lx: 5, ly: -3, flip: true, tilt: -3 }) + eye(878, 468, 54, 36, { iris: '#f0b050', ring: '#8a4a10', skin: SK, blink: 4.8, lx: 5, ly: -3, tilt: 3 })
    + `<path d="M700 506 q-16 24 -2 38" stroke="#000" stroke-opacity=".16" stroke-width="6" fill="none" stroke-linecap="round"/>`
    + `<path d="M792 480 Q780 540 770 568 Q790 584 812 580 Q826 576 828 566" stroke="#7a4a3a" stroke-opacity=".55" stroke-width="3.4" fill="none" stroke-linecap="round"/><ellipse cx="796" cy="566" rx="22" ry="10" fill="#000" opacity=".1"/>`
    + `<ellipse class="pf-nostril" cx="778" cy="574" rx="6" ry="3.4" fill="#2a1210" opacity=".8"/><ellipse class="pf-nostril" cx="816" cy="574" rx="6" ry="3.4" fill="#2a1210" opacity=".8"/><circle cx="802" cy="552" r="5" fill="#fff" opacity=".2"/>`
    + lips(800, 636, 46, { up: 13, lo: 22, cl: 5, cr: 4, lov: 4, col: '#b25a4e' })
    + `<path d="M762 674 Q800 690 838 674" stroke="#000" stroke-opacity=".12" stroke-width="5" fill="none"/>`
    + `<path d="M700 502 C694 540 690 560 696 580" class="pf-tear" stroke="#cfe8ff" stroke-width="7" stroke-linecap="round" fill="none" opacity="0"/><circle class="pf-tear" cx="696" cy="590" r="7" fill="#cfe8ff" opacity="0"/>`;
  return `<defs>${defsFor(id, SK, '#7a5240', rim)}</defs>${hairBack}${body}<g class="pf-breath" style="transform-origin:800px 700px"><g transform="rotate(-5 800 700)">${neck}${ears}${face}${features}${hair}</g></g>`;
}

// ------------------------------------------------------------------ KAGERO: sharp jaw, chin lowered, hard sideways stare, scarf, one scar, storm-lit
function kagero() {
  const id = fid(), SK = '#d0a684', rim = '#5ac8ff';
  const scarfTail = `<g class="pf-sway" style="transform-origin:1000px 700px;--a0:-3deg;--a1:6deg;--sw:2.6s"><path d="M980 690 C1100 690 1240 650 1420 560 C1330 660 1230 760 1070 790 C1020 800 980 780 960 760Z" fill="#7a1c18"/><path d="M1010 716 C1130 716 1260 690 1390 640" stroke="#ff6a50" stroke-width="3" fill="none" opacity=".45"/><path d="M1080 780 C1170 770 1260 748 1330 700" stroke="#2a0a0c" stroke-width="3" fill="none" opacity=".5"/></g>`;
  const body = `<g class="pf-chest"><path d="M360 900 C380 800 470 760 600 744 L1030 744 C1150 760 1240 800 1250 900Z" fill="#0c1018"/><path d="M360 900 C380 800 470 760 600 744 L650 744 C540 780 470 820 460 900Z" fill="${rim}" opacity=".38"/>`
    + `<path d="M640 744 L720 880 M960 744 L900 880" stroke="#1a2438" stroke-width="3" fill="none"/></g>`;
  const neck = `<path d="M744 580 L752 750 Q830 790 910 750 L912 580Z" fill="#a8825e"/><path d="M744 650 Q830 700 912 656 L912 720 Q830 770 748 720Z" fill="#000" opacity=".34"/>`;
  const shape = 'M640 392 C640 256 716 204 830 204 C944 204 1006 262 1004 392 C1004 500 950 600 870 668 L828 702 L788 680 C706 620 640 500 640 392Z';
  const ears = `<ellipse cx="656" cy="470" rx="20" ry="32" fill="#b48c6a"/><ellipse cx="990" cy="470" rx="20" ry="32" fill="#9a7452"/>`;
  const face = `<path d="${shape}" fill="url(#${id}s)"/><path d="${shape}" fill="url(#${id}v)"/><path d="${shape}" fill="url(#${id}r)"/>`
    + `<path d="M1004 392 C1004 500 950 600 870 668 L828 702 L860 600 C930 540 960 470 954 392Z" fill="#000" opacity=".25"/>`
    + `<path d="M700 540 C720 580 760 620 800 650" stroke="#000" stroke-opacity=".2" stroke-width="10" fill="none" stroke-linecap="round"/>`
    + `<path d="M930 520 l-34 6 M934 540 l-32 2" stroke="#1a1218" stroke-width="5" stroke-linecap="round" opacity=".3"/>`;
  const HP = 'M626 440 C598 366 612 300 632 270 L592 204 L672 244 L666 140 L738 218 L772 104 L812 212 L878 96 L898 206 L972 128 L962 250 L1056 212 L1012 330 L1038 440 L996 372 C950 312 904 300 830 306 L806 348 L776 300 L732 362 L702 304 L668 364Z';
  const hair = `<path d="${HP}" fill="#0f1526"/><path d="M700 230 L772 120 L760 300Z M880 108 L920 280 L850 290Z M600 210 L640 330 L660 250Z" fill="#1c2a44" opacity=".8"/>`
    + `<g class="pf-sway" style="transform-origin:830px 300px;--a0:-1.2deg;--a1:1.4deg;--sw:3.1s"><path d="M676 318 L694 440 L730 346Z M772 306 L790 410 L830 316Z M880 308 L904 400 L938 330Z" fill="#0f1526"/></g>`
    + rimLine('M626 440 C598 366 612 300 632 270 L592 204 L672 244 L666 140 L738 218 L772 104 L812 212 L878 96', rim, 4, .9) + rimLine('L898 206 L972 128 L962 250 L1056 212'.replace('L', 'M898 206 L'), rim, 3, .5) + rimLine('M632 270 L626 440', rim, 3, .5);
  const features = brow(672, 428, 772, 440, 19, -2, '#06070d', '', '--by:-5px;--br:-3deg') + brow(988, 424, 886, 438, 19, -2, '#06070d', 'r', '--by:-8px;--br:3.6deg')
    + eye(738, 474, 56, 22, { iris: '#5ac8ff', ring: '#12405e', skin: SK, blink: 6.4, lx: -9, ly: 0, flip: true, tilt: 8, zap: true, lash: 4.2, wing: 1.4, lid0: .12 }) + eye(912, 470, 56, 22, { iris: '#5ac8ff', ring: '#12405e', skin: SK, blink: 6.4, lx: -9, ly: 0, tilt: -8, zap: true, lash: 4.2, wing: 1.4, lid0: .12 })
    + `<path d="M944 396 L930 438 L918 500 L904 560" stroke="#7a3a3a" stroke-width="7" stroke-linecap="round" fill="none" opacity=".85"/><path d="M944 396 L930 438 L918 500 L904 560" stroke="#e8b8a8" stroke-width="2" stroke-linecap="round" fill="none" opacity=".5"/><path d="M928 430 l22 8 M918 470 l22 6 M908 520 l22 6" stroke="#7a3a3a" stroke-width="3" opacity=".6"/>`
    + `<path d="M816 490 Q800 546 790 580 Q812 598 836 592 Q846 588 848 578" stroke="#6a3a30" stroke-opacity=".6" stroke-width="3.4" fill="none" stroke-linecap="round"/>`
    + `<ellipse class="pf-nostril" cx="802" cy="588" rx="6" ry="3.2" fill="#2a1210" opacity=".8"/><ellipse class="pf-nostril" cx="838" cy="588" rx="6" ry="3.2" fill="#2a1210" opacity=".8"/>`
    + lips(826, 646, 42, { up: 8, lo: 15, cl: 6, cr: -7, lov: 2.4, col: '#9a504a', open: 1 })
    + `<path d="M866 638 q10 -8 14 -2" stroke="#000" stroke-opacity=".25" stroke-width="3" fill="none"/>`;
  const scarf = `<path d="M684 660 C740 724 900 740 986 656 L1010 762 C900 822 760 822 664 762Z" fill="#7a1c18"/><path d="M684 660 C740 724 900 740 986 656" stroke="#e0502a" stroke-width="4" fill="none" opacity=".6"/><path d="M730 730 C800 770 890 770 950 730" stroke="#2a0a0c" stroke-width="3" fill="none" opacity=".5"/>`;
  return `<defs>${defsFor(id, SK, '#5a4030', rim)}</defs>${scarfTail}${body}<g class="pf-breath" style="transform-origin:830px 720px"><g transform="rotate(5 830 720)">${neck}${ears}${face}${features}${hair}</g>${scarf}</g>`;
}

// ------------------------------------------------------------------ SORAI: upright, composed, long silver hair framing, heavy-lidded calm, a third-eye mark and a swinging charm
function sorai() {
  const id = fid(), SK = '#e6d6cf', rim = '#b878ff';
  const hairBack = `<g class="pf-sway" style="transform-origin:800px 220px;--a0:-.9deg;--a1:1.1deg;--sw:6s"><ellipse cx="800" cy="330" rx="202" ry="212" fill="#c8c3dc"/><path d="M650 300 L950 300 L950 720 L650 720Z" fill="#c8c3dc"/><path d="M800 120 C650 120 560 240 576 470 C586 640 560 780 520 900 L700 900 C676 760 690 600 690 420Z" fill="#cfcae0"/><path d="M800 120 C950 120 1040 240 1024 470 C1014 640 1040 780 1080 900 L900 900 C924 760 910 600 910 420Z" fill="#c4bedc"/><path d="M600 300 C590 520 610 760 590 900" stroke="#f4f0ff" stroke-width="4" fill="none" opacity=".55"/><path d="M1000 330 C1010 540 990 760 1010 900" stroke="#8a84a8" stroke-width="3" fill="none" opacity=".5"/></g>`;
  const body = `<g class="pf-chest"><path d="M410 900 C420 800 500 750 620 736 L980 736 C1100 750 1180 800 1190 900Z" fill="#150c20"/><path d="M410 900 C420 800 500 750 620 736 L664 736 C560 770 500 820 492 900Z" fill="${rim}" opacity=".4"/>`
    + `<path d="M690 736 L800 880 L910 736" stroke="${rim}" stroke-width="3" fill="none" opacity=".8"/><path d="M730 736 L800 842 L870 736Z" fill="#2a1840"/>`
    + `<g class="pf-sway" style="transform-origin:800px 790px;--a0:-5deg;--a1:5deg;--sw:3.6s"><line x1="800" y1="790" x2="800" y2="850" stroke="#d8c8a0" stroke-width="2.4"/><circle class="pf-pulse" cx="800" cy="868" r="17" fill="${rim}" opacity=".35"/><path d="M800 846 L812 868 L800 890 L788 868Z" fill="#ffe0a0" stroke="#0a0508" stroke-width="2"/></g></g>`;
  const neck = `<path d="M752 590 L752 740 Q800 776 848 740 L848 590Z" fill="#c4b0a8"/><path d="M752 650 Q800 690 848 656 L848 712 Q800 748 752 716Z" fill="#000" opacity=".22"/>`;
  const shape = 'M654 396 C652 262 712 210 800 210 C888 210 948 262 946 396 C946 516 896 632 800 706 C704 632 654 516 654 396Z';
  const face = `<path d="${shape}" fill="url(#${id}s)"/><path d="${shape}" fill="url(#${id}v)"/><path d="${shape}" fill="url(#${id}r)"/>`
    + `<ellipse cx="702" cy="548" rx="36" ry="20" fill="#d89aa0" opacity=".2"/><ellipse cx="898" cy="548" rx="36" ry="20" fill="#d89aa0" opacity=".14"/>`;
  const fringe = `<path d="M652 400 C640 240 720 190 800 190 C880 190 960 240 948 400 C940 330 910 270 800 262 C690 270 660 330 652 400Z" fill="#d8d4e4"/>`
    + `<g class="pf-sway" style="transform-origin:800px 230px;--a0:-.7deg;--a1:.8deg;--sw:5s"><path d="M664 300 C672 352 686 396 692 440 C676 412 660 360 656 306Z M936 300 C928 352 914 396 908 440 C924 412 940 360 944 306Z" fill="#cfcae0"/></g>`
    + rimLine('M652 410 C640 250 720 194 800 194', '#f4f0ff', 5, .85) + `<path d="M652 400 C640 250 720 194 800 194" fill="none" stroke="${rim}" stroke-width="3" opacity=".5"/>`;
  const features = brow(676, 424, 772, 416, 8, 10, '#4a3a5a', '', '--by:-5px;--br:-1.5deg') + brow(924, 424, 828, 416, 8, 10, '#4a3a5a', 'r', '--by:-5px;--br:1.5deg')
    + eye(726, 474, 58, 28, { iris: '#b878ff', ring: '#3a1a6a', skin: SK, blink: 5.6, lx: 3, ly: 1, flip: true, tilt: -2, lid0: .34, tone: '#2a1a36', lash: 3.2, wing: .8 }) + eye(874, 474, 58, 28, { iris: '#b878ff', ring: '#3a1a6a', skin: SK, blink: 5.6, lx: 3, ly: 1, tilt: 2, lid0: .34, tone: '#2a1a36', lash: 3.2, wing: .8 })
    + `<g transform="translate(800 330)"><circle class="pf-pulse" r="30" fill="${rim}" opacity=".32"/><path d="M0 -17 L10 0 L0 17 L-10 0Z" fill="#05030a" stroke="${rim}" stroke-width="2.4"/><circle r="3" fill="#fff" class="pf-glint"/></g>`
    + `<path d="M800 486 Q794 548 790 574 Q800 588 812 574" stroke="#8a6a70" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse class="pf-nostril" cx="789" cy="580" rx="4.6" ry="2.6" fill="#5a3a3a" opacity=".7"/><ellipse class="pf-nostril" cx="811" cy="580" rx="4.6" ry="2.6" fill="#5a3a3a" opacity=".7"/>`
    + lips(800, 640, 42, { up: 12, lo: 20, cl: -4, cr: -4, lov: 2, col: '#b8707c', open: 0, hi: '#fff0f0' })
    + `<path d="M772 640 q-6 -4 -8 -10 M828 640 q6 -4 8 -10" stroke="#8a5a64" stroke-width="2" fill="none" stroke-linecap="round" opacity=".5"/>`;
  const side = `<g class="pf-sway" style="transform-origin:650px 300px;--a0:1deg;--a1:-1.6deg;--sw:5.4s"><path d="M650 360 C610 480 614 640 640 780 L690 780 C672 640 676 500 690 404Z" fill="#dcd8ea"/><path d="M650 360 C610 480 614 640 640 780" stroke="#f4f0ff" stroke-width="4" fill="none" opacity=".6"/></g>`
    + `<g class="pf-sway" style="transform-origin:950px 300px;--a0:-1deg;--a1:1.6deg;--sw:5.8s;--sd:-1.2s"><path d="M950 360 C990 480 986 640 960 780 L910 780 C928 640 924 500 910 404Z" fill="#c4bedc"/></g>`;
  return `<defs>${defsFor(id, SK, '#a8989e', rim)}</defs>${hairBack}${body}<g class="pf-breath" style="transform-origin:800px 720px"><g transform="rotate(3 800 720)">${neck}${face}${features}${fringe}${side}</g></g>`;
}

const PAINT = { REN: ren, KAGERO: kagero, SORAI: sorai };
export const hasFace = (who) => !!PAINT[String(who || '').toUpperCase()];
/** the face markup for a speaker in 1600 x 900 panel space (a class "pf" group), or '' */
export const paintFace = (who) => { const f = PAINT[String(who || '').toUpperCase()]; return f ? `<g class="pf">${f()}</g>` : ''; };
