// Twin Night Market scene painter.
// buildScene(level, side, t) returns a list of drawing primitives for one
// panel (608x392) plus the level's difference list. Side 0 is the original;
// side 1 is the twin, identical except for the level's mutations. The same
// primitive list is painted by the browser canvas and by the offline
// screenshot rasterizer, so screenshots are true renders of the game's own
// code. t is animation time in seconds; both panels always get the same t,
// so twinkling stars, flickering lanterns, chasing ferris bulbs, drifting
// fireflies and fireworks never create accidental differences.
import { LEVELS, PANEL_W, PANEL_H } from './config.js';
import { makeRng } from './random.js';

// Primitive helpers. Every prim is a plain object the painters understand:
// rect, grad (vertical), circ, ellipse, poly, line, ring, text.
const R = (x, y, w, h, c, a) => ({ t: 'rect', x, y, w, h, c, a });
const G = (x, y, w, h, c1, c2) => ({ t: 'grad', x, y, w, h, c1, c2 });
const C = (x, y, r, c, a) => ({ t: 'circ', x, y, r, c, a });
const E = (x, y, rx, ry, c, a) => ({ t: 'ellipse', x, y, rx, ry, c, a });
const P = (pts, c, a) => ({ t: 'poly', pts, c, a });
const L = (x1, y1, x2, y2, w, c, a) => ({ t: 'line', x1, y1, x2, y2, w, c, a });
const Ring = (x, y, r, w, c, a) => ({ t: 'ring', x, y, r, w, c, a });
const T = (x, y, s, size, c, align) => ({ t: 'text', x, y, s, size, c, align: align || 'center' });

// Five palettes, golden dusk to grand festival. fireworks/festive switch on
// the extra celebration layers in the last two levels.
const PALETTES = [
  { skyTop: '#2a1e5e', skyBot: '#8c4a6e', glow: '#e88a5a', ground: '#453258', path: '#64466e',
    roof: '#241a44', hill: '#332257', wall: ['#4a2c40', '#3c284e', '#4a2c40'], wood: '#6b4226', woodDark: '#4c2c18',
    awning: [['#c93b4a', '#f3e2c2'], ['#1f8a8c', '#f3e2c2'], ['#e08a2e', '#f3e2c2']] },
  { skyTop: '#22103e', skyBot: '#66224f', glow: '#d97a4a', ground: '#4a2c50', path: '#663e60',
    roof: '#200f33', hill: '#2c1745', wall: ['#46203c', '#3a1c44', '#46203c'], wood: '#74452a', woodDark: '#52301c',
    awning: [['#8c3ba8', '#f6dfc0'], ['#c93b6e', '#f6dfc0'], ['#2e7ab8', '#f6dfc0']] },
  { skyTop: '#060c2c', skyBot: '#22306e', glow: '#7a4a8c', ground: '#2d2d52', path: '#424272',
    roof: '#0d1233', hill: '#161c44', wall: ['#2c1e44', '#241a3e', '#2c1e44'], wood: '#5c3a22', woodDark: '#402814',
    awning: [['#b83a5e', '#ead9b8'], ['#2e6e8c', '#ead9b8'], ['#7a4ab8', '#ead9b8']] },
  { skyTop: '#04182e', skyBot: '#14425e', glow: '#2e8c9c', ground: '#24384e', path: '#33506a',
    roof: '#0a2036', hill: '#102c46', wall: ['#2c3049', '#243a4a', '#2c3049'], wood: '#6b4226', woodDark: '#4c2c18',
    awning: [['#1f9e9c', '#f6dfc0'], ['#e86a3a', '#f6dfc0'], ['#e8b83a', '#f6dfc0']], fireworks: true },
  { skyTop: '#1c0a3e', skyBot: '#5e1e5e', glow: '#c94a7a', ground: '#3d2450', path: '#5c3464',
    roof: '#1a0c33', hill: '#2a1445', wall: ['#46203c', '#381c44', '#46203c'], wood: '#74452a', woodDark: '#52301c',
    awning: [['#c93b9c', '#f6dfc0'], ['#e8a03a', '#f6dfc0'], ['#1f9e9c', '#f6dfc0']],
    fireworks: true, festive: true },
];
const BULB_COLORS = ['#ffc95e', '#ff7a9c', '#4ad8c8', '#ffe9b8', '#ff9a4a'];
const LANTERN_COLORS = ['#e84a4a', '#ffb03a', '#2ec8b8', '#ff7a9c', '#ffd95e'];
const FRUIT_COLORS = ['#ff9a2e', '#e84a5e', '#8cd84a'];
const CLOTH_COLORS = ['#2ec8b8', '#ff7a9c', '#ffd95e', '#7a5ee8', '#4a9ae8', '#e86a3a'];
const BUNTING_COLORS = ['#e84a5e', '#ffb03a', '#2ec8b8', '#7a5ee8', '#ffd95e', '#4a9ae8'];

// The differences, per level: 5 / 7 / 9 / 11 / 13. x/y/r are panel
// coordinates: the click target. The mutation itself is applied in the
// drawing code below, keyed by id. Kinds covered: colour change, vanished
// object, extra object, moved object, bigger object, mirrored object,
// count change, text change, light switched off, pattern change, tilted
// sign, changed clock hands.
export const LEVEL_DIFFS = [
  [
    { id: 'moonColor', x: 534, y: 50, r: 38, label: 'the moon turned orange' },
    { id: 'bigLantern', x: 30, y: 200, r: 40, label: 'the big lantern changed colour' },
    { id: 'flagMissing', x: 558, y: 92, r: 34, label: 'the stall flag vanished' },
    { id: 'balloonBig', x: 496, y: 270, r: 38, label: 'the balloon grew bigger' },
    { id: 'crateMove', x: 136, y: 362, r: 42, label: 'a crate slid sideways' },
  ],
  [
    { id: 'bulbColor', x: 192, y: 58, r: 32, label: 'one string bulb changed colour' },
    { id: 'cabinColor', x: 361, y: 64, r: 36, label: 'a ferris cabin changed colour' },
    { id: 'awningStripe', x: 360, y: 148, r: 36, label: 'an awning stripe changed colour' },
    { id: 'signStar', x: 276, y: 192, r: 32, label: 'the sign lost its star' },
    { id: 'fruitColor', x: 104, y: 232, r: 38, label: 'the fruit changed colour' },
    { id: 'catMissing', x: 58, y: 294, r: 38, label: 'the cat slipped away' },
    { id: 'bagColor', x: 224, y: 348, r: 34, label: 'her bag changed colour' },
  ],
  [
    { id: 'starMissing', x: 128, y: 34, r: 30, label: 'a bright star went out' },
    { id: 'moonCrater', x: 526, y: 42, r: 32, label: 'a moon crater faded' },
    { id: 'bulbMissing', x: 416, y: 120, r: 30, label: 'one string bulb went dark' },
    { id: 'lanternShade', x: 272, y: 228, r: 34, label: 'a lantern changed shade' },
    { id: 'clothColor', x: 448, y: 244, r: 36, label: 'a folded cloth changed colour' },
    { id: 'hatShade', x: 408, y: 290, r: 32, label: 'his cap changed shade' },
    { id: 'flowerColor', x: 162, y: 344, r: 32, label: 'the flowers changed colour' },
    { id: 'crateMark', x: 54, y: 356, r: 36, label: 'a crate lost its cross brace' },
    { id: 'jarStripe', x: 562, y: 362, r: 36, label: 'the big jar lost its stripe' },
  ],
  [
    { id: 'kiteMirror', x: 158, y: 80, r: 36, label: 'the kite flipped around' },
    { id: 'clockHands', x: 42, y: 142, r: 32, label: 'the tower clock shows a new time' },
    { id: 'priceText', x: 104, y: 250, r: 32, label: 'the price tag changed' },
    { id: 'melonMissing', x: 172, y: 246, r: 34, label: 'the watermelons vanished' },
    { id: 'jarCount', x: 266, y: 248, r: 32, label: 'a candle jar vanished' },
    { id: 'menuText', x: 371, y: 207, r: 34, label: 'the menu board changed a word' },
    { id: 'shirtColor', x: 443, y: 202, r: 34, label: 'a hanging shirt changed colour' },
    { id: 'buntingMissing', x: 304, y: 282, r: 32, label: 'a bunting flag vanished' },
    { id: 'lampOff', x: 228, y: 352, r: 30, label: 'a path lantern went out' },
    { id: 'guitarColor', x: 344, y: 344, r: 36, label: 'the guitar changed colour' },
    { id: 'dogMissing', x: 512, y: 366, r: 36, label: 'the dog wandered off' },
  ],
  [
    { id: 'shootingStar', x: 238, y: 32, r: 32, label: 'the shooting star vanished' },
    { id: 'hotBalloon', x: 452, y: 56, r: 36, label: 'the sky balloon changed pattern' },
    { id: 'cabinMissing', x: 224, y: 118, r: 34, label: 'a ferris cabin vanished' },
    { id: 'chiliMissing', x: 188, y: 206, r: 32, label: 'the hanging chilies vanished' },
    { id: 'lanternCount', x: 336, y: 228, r: 34, label: 'a hanging lantern vanished' },
    { id: 'chimeMissing', x: 404, y: 200, r: 32, label: 'the wind chime vanished' },
    { id: 'signTilt', x: 504, y: 192, r: 36, label: 'the KAIN sign tilted' },
    { id: 'clothPattern', x: 504, y: 240, r: 36, label: 'the cloth pattern changed' },
    { id: 'arrowFlip', x: 112, y: 332, r: 34, label: 'the signpost arrow flipped' },
    { id: 'iceCream', x: 282, y: 320, r: 30, label: 'her ice cream changed flavour' },
    { id: 'parasolColor', x: 338, y: 292, r: 36, label: 'the parasol changed colour' },
    { id: 'whiteCat', x: 537, y: 314, r: 34, label: 'the white cat slipped away' },
    { id: 'rugDiamond', x: 304, y: 372, r: 34, label: 'a rug diamond vanished' },
  ],
];

function bezier(p0, pc, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * pc.y + t * t * p1.y,
  };
}

function starPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
  }
  return pts;
}

// A paper lantern with a gently flickering glow.
function lantern(prims, x, y, rx, ry, color, t) {
  const flicker = 0.14 + 0.045 * Math.sin((t || 0) * 7 + x * 0.35 + y * 0.2);
  prims.push(C(x, y, rx * 1.9, color, flicker)); // glow
  prims.push(L(x, y - ry - 14, x, y - ry, 2, '#1a1430'));
  prims.push(R(x - rx * 0.45, y - ry - 4, rx * 0.9, 5, '#8c6a2e'));
  prims.push(E(x, y, rx, ry, color));
  prims.push(E(x - rx * 0.35, y - ry * 0.3, rx * 0.32, ry * 0.45, '#ffffff', 0.28));
  for (const f of [-0.62, -0.3, 0, 0.3, 0.62]) {
    const dx = f * rx;
    const dy = ry * Math.sqrt(Math.max(0, 1 - f * f)) * 0.92;
    prims.push(L(x + dx, y - dy, x + dx, y + dy, 1.6, '#000000', 0.22));
  }
  prims.push(R(x - rx * 0.45, y + ry - 1, rx * 0.9, 5, '#8c6a2e'));
  prims.push(L(x, y + ry + 4, x, y + ry + 13, 2.4, '#e8b84a'));
  prims.push(C(x, y + ry + 15, 3, '#e8b84a'));
}

function jar(prims, x, baseY, s, color, stripe) {
  prims.push(E(x, baseY - 16 * s, 15 * s, 17 * s, color));
  prims.push(R(x - 6 * s, baseY - 40 * s, 12 * s, 12 * s, color));
  prims.push(R(x - 8 * s, baseY - 44 * s, 16 * s, 5 * s, '#000000', 0.25));
  prims.push(E(x - 5 * s, baseY - 22 * s, 4 * s, 9 * s, '#ffffff', 0.22));
  if (stripe) prims.push(R(x - 14 * s, baseY - 20 * s, 28 * s, 4.5 * s, '#f3e2c2', 0.85));
}

function crate(prims, x, y, w, h, wood, woodDark, cross) {
  prims.push(R(x, y, w, h, wood));
  prims.push(R(x, y, w, 5, woodDark));
  prims.push(R(x, y + h - 5, w, 5, woodDark));
  prims.push(R(x, y, 5, h, woodDark));
  prims.push(R(x + w - 5, y, 5, h, woodDark));
  if (cross) {
    prims.push(L(x + 4, y + 4, x + w - 4, y + h - 4, 4, woodDark, 0.8));
    prims.push(L(x + w - 4, y + 4, x + 4, y + h - 4, 4, woodDark, 0.8));
  }
}

function person(prims, x, baseY, h, shirt, skin, opts) {
  const headR = h * 0.105;
  const headY = baseY - h + headR;
  const shoulderY = headY + headR + h * 0.06;
  const hipY = baseY - h * 0.42;
  prims.push(E(x, baseY + 2, h * 0.24, 5, '#000000', 0.3)); // shadow
  prims.push(L(x - h * 0.07, hipY, x - h * 0.1, baseY, h * 0.085, opts.pants));
  prims.push(L(x + h * 0.07, hipY, x + h * 0.12, baseY, h * 0.085, opts.pants));
  prims.push(P([[x - h * 0.17, shoulderY], [x + h * 0.17, shoulderY],
    [x + h * 0.13, hipY + 4], [x - h * 0.13, hipY + 4]], shirt));
  prims.push(L(x - h * 0.16, shoulderY + 4, x - h * 0.26, hipY - 2, h * 0.07, shirt));
  prims.push(L(x + h * 0.16, shoulderY + 4, x + h * (opts.armOut ? 0.3 : 0.24), hipY - h * 0.04, h * 0.07, shirt));
  prims.push(C(x - h * 0.26, hipY, h * 0.045, skin));
  prims.push(C(x + h * (opts.armOut ? 0.3 : 0.24), hipY - h * 0.05, h * 0.045, skin));
  prims.push(C(x, headY, headR, skin));
  if (opts.bun) {
    prims.push(E(x, headY - headR * 0.55, headR * 1.02, headR * 0.72, opts.hair));
    prims.push(C(x + headR * 0.8, headY - headR * 0.95, headR * 0.42, opts.hair));
  } else if (opts.cap) {
    prims.push(E(x, headY - headR * 0.45, headR * 1.05, headR * 0.62, opts.cap));
    prims.push(R(x + headR * 0.2, headY - headR * 0.5, headR * 1.25, headR * 0.28, opts.cap));
  } else if (opts.peci) {
    prims.push(R(x - headR * 0.85, headY - headR * 1.35, headR * 1.7, headR * 0.95, opts.peci));
    prims.push(R(x - headR * 0.85, headY - headR * 0.55, headR * 1.7, headR * 0.22, '#e8b84a'));
  } else {
    prims.push(E(x, headY - headR * 0.5, headR * 0.98, headR * 0.66, opts.hair || '#2a1a2e'));
  }
  if (opts.bag) {
    prims.push(L(x - h * 0.14, shoulderY + 2, x + h * 0.24, hipY - 4, 3, '#2a1a2e', 0.7));
    prims.push(R(x + h * 0.16, hipY - 6, h * 0.2, h * 0.24, opts.bag));
    prims.push(R(x + h * 0.16, hipY - 6, h * 0.2, h * 0.07, '#000000', 0.25));
  }
  if (opts.scarf) prims.push(R(x - headR, shoulderY - 3, headR * 2, 6, opts.scarf));
}

// A sitting cat. flip mirrors the tail and face to the other side.
function cat(prims, x, baseY, s, body, collar, flip) {
  const f = flip ? -1 : 1;
  prims.push(E(x, baseY - 12 * s, 15 * s, 14 * s, body));
  prims.push(C(x + 9 * s * f, baseY - 28 * s, 10.5 * s, body));
  prims.push(P([[x + 1 * s * f, baseY - 35 * s], [x + 4 * s * f, baseY - 45 * s], [x + 9 * s * f, baseY - 37 * s]], body));
  prims.push(P([[x + 11 * s * f, baseY - 37 * s], [x + 16 * s * f, baseY - 45 * s], [x + 18 * s * f, baseY - 34 * s]], body));
  prims.push(L(x - 13 * s * f, baseY - 4 * s, x - 26 * s * f, baseY - 16 * s, 5 * s, body));
  prims.push(L(x - 26 * s * f, baseY - 16 * s, x - 24 * s * f, baseY - 30 * s, 5 * s, body));
  prims.push(C(x + 6 * s * f, baseY - 29 * s, 1.9 * s, '#ffd95e'));
  prims.push(C(x + 13 * s * f, baseY - 29 * s, 1.9 * s, '#ffd95e'));
  if (collar) prims.push(R(x + 2 * s * f - (flip ? 14 * s : 0), baseY - 20 * s, 14 * s, 4 * s, collar));
}

export function buildScene(levelIdx, side, t) {
  const level = LEVELS[levelIdx];
  const pal = PALETTES[level.palette];
  const diffs = LEVEL_DIFFS[levelIdx];
  const mut = (id) => side === 1 && diffs.some((d) => d.id === id);
  const time = t || 0;
  const rng = makeRng(level.seed);
  const prims = [];

  // Seeded scatter, generated unconditionally so both sides match exactly.
  const stars = [];
  for (let i = 0; i < 150; i++) {
    stars.push({ x: rng() * PANEL_W, y: 4 + rng() * 170, r: 0.7 + rng() * 1.4,
      a: 0.35 + rng() * 0.6, ph: rng() * 6.28 });
  }
  const cobbles = [];
  for (let i = 0; i < 80; i++) cobbles.push({ x: 8 + rng() * (PANEL_W - 16), y: 326 + rng() * 60, rx: 9 + rng() * 15, a: 0.1 + rng() * 0.16 });
  const petals = [];
  for (let i = 0; i < 46; i++) petals.push({ x: 10 + rng() * (PANEL_W - 20), y: 330 + rng() * 56, c: rng() });
  const fireflies = [];
  for (let i = 0; i < 26; i++) fireflies.push({ x: rng() * PANEL_W, y: 205 + rng() * 165, a: 0.3 + rng() * 0.6, ph: rng() * 6.28 });
  const windows = [];
  for (let i = 0; i < 30; i++) windows.push({ x: 10 + rng() * (PANEL_W - 20), y: 156 + rng() * 54, on: rng() > 0.35 });
  const bulbOffset = Math.floor(rng() * BULB_COLORS.length);

  // Sky, horizon glow, hills, clouds, twinkling stars.
  prims.push(G(0, 0, PANEL_W, 268, pal.skyTop, pal.skyBot));
  prims.push(E(304, 270, 350, 76, pal.glow, 0.32));
  prims.push(P([[0, 196], [70, 158], [150, 184], [238, 150], [330, 182], [420, 152],
    [505, 186], [608, 160], [608, 268], [0, 268]], pal.hill, 0.85));
  const clouds = [[104, 40, 1], [428, 26, 0.8], [252, 88, 0.62], [556, 118, 0.7]];
  clouds.forEach(([cx, cy, s], i) => {
    const dx = Math.sin(time * 0.07 + i * 1.7) * 7;
    prims.push(E(cx + dx, cy, 44 * s, 13 * s, '#ffffff', 0.1));
    prims.push(E(cx - 26 * s + dx, cy + 5 * s, 28 * s, 10 * s, '#ffffff', 0.09));
    prims.push(E(cx + 28 * s + dx, cy + 5 * s, 30 * s, 10 * s, '#ffffff', 0.09));
    prims.push(E(cx + dx, cy + 9 * s, 40 * s, 8 * s, pal.glow, 0.16));
  });
  for (const s of stars) {
    const tw = 0.62 + 0.38 * Math.sin(time * 2.2 + s.ph);
    prims.push(C(s.x, s.y, s.r, '#fff6d8', s.a * tw));
  }
  if (!mut('starMissing')) {
    const tw = 0.8 + 0.2 * Math.sin(time * 3.1);
    prims.push(C(128, 34, 3.2, '#fff6d8', tw));
    prims.push(L(118, 34, 138, 34, 1.8, '#fff6d8', 0.8 * tw));
    prims.push(L(128, 24, 128, 44, 1.8, '#fff6d8', 0.8 * tw));
  }
  // Shooting star with a fading tail.
  if (!mut('shootingStar')) {
    const tw = 0.75 + 0.25 * Math.sin(time * 4.3);
    prims.push(L(210, 46, 248, 26, 2.2, '#fff6d8', 0.35 * tw));
    prims.push(L(222, 41, 250, 26, 2.6, '#fff6d8', 0.6 * tw));
    prims.push(C(252, 25, 3.4, '#fff6d8', tw));
    prims.push(L(244, 25, 260, 25, 1.6, '#fff6d8', 0.7 * tw));
    prims.push(L(252, 17, 252, 33, 1.6, '#fff6d8', 0.7 * tw));
  }
  // Moon with craters.
  const moonColor = mut('moonColor') ? '#ff9a3c' : '#f6e7b8';
  prims.push(C(534, 50, 44, moonColor, 0.14));
  prims.push(C(534, 50, 25, moonColor));
  if (!mut('moonCrater')) prims.push(C(526, 42, 6, '#000000', 0.13));
  prims.push(C(543, 58, 4.5, '#000000', 0.13));
  prims.push(C(536, 64, 3, '#000000', 0.11));
  const birds = [[96, 84], [206, 100], [262, 58], [330, 36], [486, 96]];
  for (const [bx, by] of birds) {
    const flap = Math.sin(time * 5 + bx) * 2.2;
    prims.push(L(bx - 10, by - 4 - flap, bx, by + 2, 2.4, '#14102e'));
    prims.push(L(bx, by + 2, bx + 10, by - 4 - flap, 2.4, '#14102e'));
  }

  // Fireworks for the last two levels: two bursts on a slow loop, identical
  // on both panels because they share the same clock.
  if (pal.fireworks) {
    const bursts = [
      { x: 138, y: 112, r: 40, c: '#ff7a9c', ph: 0 },
      { x: 470, y: 108, r: 34, c: '#4ad8c8', ph: 1.9 },
      { x: 304, y: 44, r: 30, c: '#ffd95e', ph: 3.4 },
    ];
    for (const b of bursts) {
      const cyc = ((time * 0.24 + b.ph) % 1 + 1) % 1;
      const rr = b.r * (0.25 + 0.75 * cyc);
      const alpha = Math.max(0, 0.95 - cyc * 1.05);
      if (alpha <= 0.03) continue;
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + b.ph;
        const sx = b.x + Math.cos(ang) * rr;
        const sy = b.y + Math.sin(ang) * rr + cyc * cyc * 14;
        prims.push(L(b.x + Math.cos(ang) * rr * 0.55, b.y + Math.sin(ang) * rr * 0.55 + cyc * cyc * 8,
          sx, sy, 2.2, b.c, alpha * 0.75));
        prims.push(C(sx, sy, 2.4, b.c, alpha));
      }
      prims.push(C(b.x, b.y, 3.4, '#fff6d8', alpha));
    }
  }

  // Kite with a bow tail; the twin flies it mirrored.
  {
    const kx = 158, ky = 78 + Math.sin(time * 1.1) * 3;
    const f = mut('kiteMirror') ? -1 : 1;
    prims.push(L(kx, ky + 22, kx - 34 * f, ky + 62, 1.6, '#f3e2c2', 0.55));
    for (let i = 1; i <= 3; i++) {
      const bx = kx - 11 * i * f, by = ky + 22 + 13 * i;
      prims.push(P([[bx - 6, by], [bx, by - 4], [bx, by + 4]], BUNTING_COLORS[i % 6]));
      prims.push(P([[bx + 6, by], [bx, by - 4], [bx, by + 4]], BUNTING_COLORS[(i + 2) % 6]));
    }
    prims.push(P([[kx, ky - 24], [kx + 17 * f, ky], [kx, ky + 24]], '#e84a5e'));
    prims.push(P([[kx, ky - 24], [kx - 17 * f, ky], [kx, ky + 24]], '#ffb03a'));
    prims.push(L(kx, ky - 24, kx, ky + 24, 1.8, '#5c2e1e', 0.6));
    prims.push(C(kx, ky, 3.4, '#f3e2c2'));
  }

  // Little hot-air balloon drifting over the rooftops; the twin repaints
  // its stripes as spots.
  {
    const bx = 452, by = 54 + Math.sin(time * 0.6) * 3;
    prims.push(E(bx, by, 21, 24, '#c93b6e'));
    if (mut('hotBalloon')) {
      for (const [dx, dy] of [[-11, -10], [0, -15], [11, -9], [-13, 4], [2, 0], [13, 5], [-5, 13], [8, 14]]) {
        prims.push(C(bx + dx, by + dy, 4.2, '#ffd95e'));
      }
    } else {
      prims.push(E(bx - 11, by, 6.5, 22, '#ffd95e'));
      prims.push(E(bx + 11, by, 6.5, 22, '#2ec8b8'));
      prims.push(E(bx, by, 5.5, 23.5, '#f3e2c2'));
    }
    prims.push(E(bx - 7, by - 10, 5, 9, '#ffffff', 0.35));
    prims.push(L(bx - 12, by + 20, bx - 7, by + 32, 1.8, '#5c2e1e'));
    prims.push(L(bx + 12, by + 20, bx + 7, by + 32, 1.8, '#5c2e1e'));
    prims.push(R(bx - 8, by + 32, 16, 11, '#8a5a34'));
    prims.push(R(bx - 8, by + 32, 16, 3.4, '#5c3a22'));
  }

  // Ferris wheel silhouette behind the stalls, rim bulbs chasing.
  const fx = 304, fy = 104, fr = 80;
  prims.push(L(fx, fy, fx - 46, 244, 6, pal.roof));
  prims.push(L(fx, fy, fx + 46, 244, 6, pal.roof));
  prims.push(Ring(fx, fy, fr, 5, '#4a3d80'));
  prims.push(Ring(fx, fy, fr * 0.72, 3, '#4a3d80', 0.8));
  const chase = Math.floor(time * 2.4);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const color = BULB_COLORS[(i + chase) % BULB_COLORS.length];
    prims.push(C(fx + Math.cos(ang) * fr, fy + Math.sin(ang) * fr, 3.4, color, 0.95));
  }
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 4;
    const cx = fx + Math.cos(ang) * fr;
    const cy = fy + Math.sin(ang) * fr;
    prims.push(L(fx, fy, cx, cy, 2.6, '#4a3d80', 0.85));
    if (i === 6 && mut('cabinMissing')) continue;
    let cabin = BULB_COLORS[(i + levelIdx) % BULB_COLORS.length];
    if (i === 1 && mut('cabinColor')) cabin = '#7a5ee8';
    prims.push(L(cx, cy, cx, cy + 7, 2.4, '#2a2050'));
    prims.push(P([[cx - 11, cy + 15], [cx + 11, cy + 15], [cx, cy + 6]], '#2a2050'));
    prims.push(R(cx - 9, cy + 15, 18, 13, cabin));
    prims.push(R(cx - 5, cy + 18, 10, 7, '#fff3c8', 0.9));
  }
  prims.push(C(fx, fy, 9, '#ffd95e', 0.25 + 0.1 * Math.sin(time * 3)));
  prims.push(C(fx, fy, 8, '#ffd95e'));
  prims.push(P(starPoints(fx, fy, 5), '#8c6a2e'));

  // Rooftops and the little clock tower.
  prims.push(R(0, 196, PANEL_W, 76, pal.roof));
  const houses = [[-10, 168, 92], [76, 182, 84], [158, 160, 78], [392, 164, 86], [472, 180, 80], [544, 166, 76]];
  for (const [hx, hy, hw] of houses) {
    prims.push(R(hx, hy, hw, 210 - hy, pal.roof));
    prims.push(P([[hx - 6, hy], [hx + hw + 6, hy], [hx + hw / 2, hy - 26]], pal.roof));
    prims.push(R(hx + hw / 2 - 6, hy - 18, 12, 12, '#ffca6a', 0.85)); // dormer window
    prims.push(P([[hx + hw / 2 - 9, hy - 18], [hx + hw / 2 + 9, hy - 18], [hx + hw / 2, hy - 28]], pal.roof));
  }
  prims.push(R(24, 104, 36, 110, pal.roof));
  prims.push(E(42, 104, 24, 18, pal.roof));
  prims.push(L(42, 88, 42, 66, 3.4, pal.roof));
  prims.push(C(42, 63, 4, '#ffd95e'));
  prims.push(R(35, 112, 14, 16, '#ffd95e', 0.92)); // tower window
  // Clock face: ten past ten, or twenty to five on the twin.
  prims.push(C(42, 146, 14.5, '#f3e2c2'));
  prims.push(Ring(42, 146, 14.5, 2.6, '#8c6a2e'));
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    prims.push(C(42 + Math.cos(ang) * 11, 146 + Math.sin(ang) * 11, 1.7, '#5c2e1e'));
  }
  const hands = mut('clockHands') ? [4.66, 8] : [10.17, 2]; // hour, minute (in twelfths)
  const hAng = (hands[0] / 12) * Math.PI * 2 - Math.PI / 2;
  const mAng = (hands[1] / 12) * Math.PI * 2 - Math.PI / 2;
  prims.push(L(42, 146, 42 + Math.cos(hAng) * 7.5, 146 + Math.sin(hAng) * 7.5, 3, '#33204a'));
  prims.push(L(42, 146, 42 + Math.cos(mAng) * 11, 146 + Math.sin(mAng) * 11, 2.2, '#33204a'));
  prims.push(C(42, 146, 2, '#c93b4a'));
  for (const w of windows) if (w.on) prims.push(R(w.x, w.y, 7, 9, '#ffca6a', 0.85));

  // String lights: three sagging swags.
  const swags = [
    { p0: { x: 6, y: 20 }, pc: { x: 304, y: 86 }, p1: { x: 602, y: 16 }, n: 17, r: 4.6 },
    { p0: { x: 6, y: 84 }, pc: { x: 304, y: 150 }, p1: { x: 602, y: 80 }, n: 17, r: 4.6 },
    { p0: { x: 6, y: 122 }, pc: { x: 304, y: 172 }, p1: { x: 602, y: 118 }, n: 15, r: 3.7 },
  ];
  swags.forEach((swag, si) => {
    let prev = null;
    for (let i = 0; i < swag.n; i++) {
      const pt = bezier(swag.p0, swag.pc, swag.p1, i / (swag.n - 1));
      if (prev) prims.push(L(prev.x, prev.y, pt.x, pt.y, 1.8, '#14102e', 0.9));
      prev = pt;
      if (si === 1 && i === 11 && mut('bulbMissing')) continue;
      let color = BULB_COLORS[(i + si * 2 + bulbOffset) % BULB_COLORS.length];
      if (si === 0 && i === 5 && mut('bulbColor')) color = '#7a5ee8';
      const glow = 0.15 + 0.06 * Math.sin(time * 5 + i * 1.3 + si * 2);
      prims.push(L(pt.x, pt.y, pt.x, pt.y + 5, 1.8, '#14102e'));
      prims.push(C(pt.x, pt.y + 10, swag.r * 2, color, glow));
      prims.push(C(pt.x, pt.y + 10, swag.r, color));
      prims.push(C(pt.x - 1.4, pt.y + 8.4, 1.5, '#ffffff', 0.85));
    }
  });

  // The three stalls.
  const stallCenters = [104, 304, 504];
  const stallNames = ['BUAH', 'PASAR', 'KAIN'];
  stallCenters.forEach((cx, si) => {
    const [awnA, awnB] = pal.awning[si];
    prims.push(R(cx - 88, 166, 176, 156, pal.wall[si]));
    prims.push(R(cx - 88, 166, 176, 10, '#000000', 0.25));
    // Interior shelf glow so the stalls feel lit from inside.
    prims.push(E(cx, 222, 78, 52, '#ffb03a', 0.13));
    // Awning with stripes and a scalloped hem.
    prims.push(P([[cx - 100, 170], [cx + 100, 170], [cx + 80, 128], [cx - 80, 128]], awnA));
    for (let sIdx = 0; sIdx < 7; sIdx += 2) {
      const bx0 = cx - 100 + (200 * sIdx) / 7;
      const bx1 = cx - 100 + (200 * (sIdx + 1)) / 7;
      const tx0 = cx - 80 + (160 * sIdx) / 7;
      const tx1 = cx - 80 + (160 * (sIdx + 1)) / 7;
      prims.push(P([[bx0, 170], [bx1, 170], [tx1, 128], [tx0, 128]], awnB));
    }
    if (si === 1 && mut('awningStripe')) {
      const bx0 = cx - 100 + (200 * 5) / 7;
      const bx1 = cx - 100 + (200 * 6) / 7;
      const tx0 = cx - 80 + (160 * 5) / 7;
      const tx1 = cx - 80 + (160 * 6) / 7;
      prims.push(P([[bx0, 170], [bx1, 170], [tx1, 128], [tx0, 128]], '#c93b9c'));
    }
    for (let i = 0; i < 9; i++) {
      prims.push(C(cx - 88 + i * 22, 170, 11.5, i % 2 === 0 ? awnA : awnB));
    }
    prims.push(L(cx - 80, 128, cx + 80, 128, 4, '#000000', 0.3));
    // Posts and counter.
    prims.push(R(cx - 92, 150, 10, 176, pal.woodDark));
    prims.push(R(cx + 82, 150, 10, 176, pal.woodDark));
    prims.push(R(cx - 94, 268, 188, 54, pal.wood));
    for (let i = 1; i < 6; i++) prims.push(L(cx - 94 + i * 31, 272, cx - 94 + i * 31, 318, 2, pal.woodDark, 0.65));
    prims.push(R(cx - 98, 258, 196, 12, '#8a5a34'));
    prims.push(R(cx - 98, 258, 196, 3.4, '#c98d54'));
    // Bunting garland strung along the counter front.
    prims.push(L(cx - 90, 272, cx + 90, 272, 1.8, '#14102e', 0.8));
    for (let i = 0; i < 9; i++) {
      const bx = cx - 80 + i * 20;
      if (si === 1 && i === 4 && mut('buntingMissing')) continue;
      const sway = Math.sin(time * 2 + i + si * 3) * 1.6;
      prims.push(P([[bx - 8, 272], [bx + 8, 272], [bx + sway, 288]],
        BUNTING_COLORS[(i + si * 2) % BUNTING_COLORS.length]));
    }
    // Hanging sign. The KAIN sign tilts on the twin in the last level.
    const signW = si === 1 ? 92 : 66;
    const tilt = si === 2 && mut('signTilt') ? 7 : 0;
    prims.push(L(cx - signW / 2 + 8, 170, cx - signW / 2 + 8, 180 - tilt / 2, 2, '#14102e'));
    prims.push(L(cx + signW / 2 - 8, 170, cx + signW / 2 - 8, 180 + tilt / 2, 2, '#14102e'));
    prims.push(P([[cx - signW / 2, 180 - tilt / 2], [cx + signW / 2, 180 + tilt / 2],
      [cx + signW / 2, 204 + tilt / 2], [cx - signW / 2, 204 - tilt / 2]], '#f3e2c2'));
    prims.push(P([[cx - signW / 2, 180 - tilt / 2], [cx + signW / 2, 180 + tilt / 2],
      [cx + signW / 2, 184 + tilt / 2], [cx - signW / 2, 184 - tilt / 2]], '#e8b84a'));
    if (tilt) {
      // Letters step down the slope of the tilted board.
      const word = stallNames[si];
      word.split('').forEach((ch, i) => {
        prims.push(T(cx - 21 + i * 14, 193 + (i - 1.5) * 2.6, ch, 14, '#5c2e1e'));
      });
    } else {
      prims.push(T(cx + (si === 1 ? 12 : 0), 193, stallNames[si], si === 1 ? 15 : 14, '#5c2e1e'));
    }
    if (si === 1 && !mut('signStar')) prims.push(P(starPoints(cx - 28, 192, 8), '#e8a03a'));
  });

  // Stall flags on poles.
  prims.push(L(32, 132, 32, 84, 3.4, '#2a2050'));
  prims.push(P([[32, 84], [62, 92], [32, 102]], '#2ec8b8'));
  prims.push(C(42, 93, 4, '#f3e2c2'));
  prims.push(L(576, 132, 576, 80, 3.4, '#2a2050'));
  if (!mut('flagMissing')) {
    prims.push(P([[576, 80], [540, 90], [576, 102]], '#ffb03a'));
    prims.push(C(564, 91, 4.4, '#c93b4a'));
  }

  // Left stall: spice shelf, fruit piles, price tag, bananas, watermelons,
  // a string of hanging chilies.
  prims.push(R(16, 214, 54, 5, pal.woodDark));
  [24, 35, 46, 57].forEach((bx, bi) => {
    const bc = ['#e84a5e', '#ffb03a', '#2ec8b8', '#7a5ee8'][bi];
    prims.push(R(bx - 4, 196, 8, 18, bc, 0.92));
    prims.push(R(bx - 2.6, 190, 5.2, 7, '#8c6a2e'));
    prims.push(R(bx - 4, 204, 8, 4, '#f3e2c2', 0.85));
  });
  [64, 104, 144].forEach((fx2, pi) => {
    crate(prims, fx2 - 21, 238, 42, 24, pal.wood, pal.woodDark, false);
    let color = FRUIT_COLORS[(pi + levelIdx) % 3];
    if (pi === 1 && mut('fruitColor')) color = '#7a5ee8';
    const rows = [[-13, 0], [0, -2], [13, 0], [-7, -11], [7, -11], [0, -19]];
    for (const [dx, dy] of rows) {
      prims.push(C(fx2 + dx, 238 + dy, 8, color));
      prims.push(C(fx2 + dx - 2.4, 235 + dy, 2.4, '#ffffff', 0.5));
    }
    prims.push(L(fx2, 212, fx2 + 3, 206, 2.4, '#3a7a3a'));
  });
  // Price tag pinned to the middle fruit crate.
  prims.push(R(89, 242, 30, 17, '#f3e2c2'));
  prims.push(R(89, 242, 30, 4, '#e84a5e'));
  prims.push(T(104, 252, mut('priceText') ? '9K' : '5K', 12, '#5c2e1e'));
  for (let i = 0; i < 5; i++) {
    prims.push(E(168 + (i - 2) * 5, 222 + Math.abs(i - 2) * 3, 4.4, 13, '#ffd95e'));
  }
  prims.push(L(168, 204, 168, 212, 3, '#3a7a3a'));
  if (!mut('melonMissing')) {
    prims.push(E(172, 252, 19, 11, '#2e7a4a'));
    prims.push(E(172, 250, 15, 8, '#e84a5e'));
    for (const dx of [-9, -3, 3, 9]) prims.push(C(172 + dx, 250, 1.5, '#33204a'));
    prims.push(E(160, 238, 13, 8, '#35945a'));
    prims.push(L(154, 232, 166, 244, 2, '#1e5c38', 0.7));
    prims.push(L(166, 232, 154, 244, 2, '#1e5c38', 0.7));
  }
  if (!mut('chiliMissing')) {
    prims.push(L(188, 182, 188, 228, 1.8, '#3a7a3a'));
    for (let i = 0; i < 6; i++) {
      const cy = 190 + i * 7;
      const sway = Math.sin(time * 1.8 + i) * 1.4;
      prims.push(P([[186 + sway, cy], [192 + sway, cy], [189 + sway, cy + 11]], '#e83a3a'));
      prims.push(C(189 + sway, cy, 2.6, '#2e7a4a'));
    }
  }

  // Centre stall: hanging lanterns, candle jars, drink jars, menu board.
  [240, 272, 304, 336, 368].forEach((lx, li) => {
    if (li === 3 && mut('lanternCount')) return;
    let color = LANTERN_COLORS[(li + levelIdx) % LANTERN_COLORS.length];
    if (li === 1 && mut('lanternShade')) color = '#ffe9a8';
    lantern(prims, lx, 228, 13, 16, color, time);
  });
  [238, 266, 294, 322].forEach((jx, ji) => {
    if (ji === 1 && mut('jarCount')) return;
    prims.push(R(jx - 8, 240, 16, 20, '#3a4a6e', 0.9));
    const flick = 0.85 + 0.15 * Math.sin(time * 9 + ji * 2.1);
    prims.push(C(jx, 248, 4.6 * flick, BULB_COLORS[(ji + 1) % BULB_COLORS.length]));
    prims.push(C(jx, 248, 10, '#ffc95e', 0.18 * flick));
  });
  [342, 364, 386].forEach((jx, ji) => {
    const dc = ['#e84a5e', '#ffb03a', '#2ec8b8'][ji];
    prims.push(P([[jx - 9, 234], [jx + 9, 234], [jx + 7, 258], [jx - 7, 258]], dc, 0.88));
    prims.push(P([[jx - 9, 234], [jx + 9, 234], [jx + 8.4, 241], [jx - 8.4, 241]], '#f3e2c2', 0.75));
    prims.push(L(jx + 3, 234, jx + 9, 220, 3, '#f3e2c2'));
    prims.push(C(jx - 3, 248, 2.2, '#ffffff', 0.5));
  });
  // Menu board; the twin swaps KOPI for SUSU.
  prims.push(R(348, 186, 52, 42, '#241a33'));
  prims.push(L(348, 186, 400, 186, 2.4, '#c98d54'));
  prims.push(L(348, 228, 400, 228, 2.4, '#c98d54'));
  prims.push(T(374, 197, mut('menuText') ? 'SUSU' : 'KOPI', 12, '#ffd95e'));
  prims.push(T(374, 210, 'TEH 4K', 11, '#e8e0ff'));
  prims.push(T(374, 222, 'SATE 10K', 11, '#e8e0ff'));
  // Wind chime in the gap between the centre and right stalls.
  if (!mut('chimeMissing')) {
    const sway = Math.sin(time * 1.6) * 2;
    prims.push(L(404, 176, 404 + sway, 186, 1.8, '#14102e'));
    prims.push(R(392 + sway, 186, 24, 5, '#8a5a34'));
    [396, 402, 408, 414].forEach((tx, ti) => {
      const len = 20 - Math.abs(ti - 1.5) * 4;
      prims.push(L(tx + sway, 191, tx + sway, 191 + len, 3.4, '#c9d4e8', 0.92));
      prims.push(C(tx + sway, 193 + len, 2.2, '#ffd95e'));
    });
    prims.push(P([[400 + sway, 216], [408 + sway, 216], [404 + sway, 226]], '#e84a5e'));
  }

  // Right stall: shirts on a rail, folded cloth stacks, a hanging drape.
  prims.push(L(414, 186, 472, 186, 3, '#8a5a34'));
  [424, 443, 462].forEach((sx, si2) => {
    let color = CLOTH_COLORS[(si2 * 2 + 1 + levelIdx) % CLOTH_COLORS.length];
    if (si2 === 1 && mut('shirtColor')) color = '#e83a3a';
    prims.push(L(sx, 186, sx, 192, 2, '#c9d4e8'));
    prims.push(P([[sx - 9.5, 196], [sx - 4.5, 191], [sx + 4.5, 191], [sx + 9.5, 196],
      [sx + 7, 204], [sx + 7, 218], [sx - 7, 218], [sx - 7, 204]], color));
    prims.push(R(sx - 7, 212, 14, 3, '#ffffff', 0.3));
  });
  [448, 504, 556].forEach((sx, si2) => {
    for (let layer = 0; layer < 4; layer++) {
      let color = CLOTH_COLORS[(si2 * 2 + layer + levelIdx) % CLOTH_COLORS.length];
      if (si2 === 0 && layer === 2 && mut('clothColor')) color = '#3a5ee8';
      const ly = 254 - layer * 9;
      prims.push(R(sx - 20, ly, 40, 9, color));
      if (si2 === 1 && mut('clothPattern')) {
        for (const dx of [-13, 0, 13]) prims.push(C(sx + dx, ly + 4.5, 2.6, '#f3e2c2', 0.9));
      } else {
        prims.push(R(sx - 20, ly, 40, 2.6, '#ffffff', 0.3));
      }
    }
  });
  {
    const dx = 580;
    const color = CLOTH_COLORS[(2 + levelIdx) % CLOTH_COLORS.length];
    prims.push(P([[dx - 11, 176], [dx + 11, 176], [dx + 8, 232], [dx, 224], [dx - 8, 232]], color, 0.92));
    prims.push(L(dx, 180, dx, 222, 2, '#000000', 0.2));
  }
  prims.push(R(530, 244, 32, 16, '#f3e2c2'));
  prims.push(R(530, 244, 32, 4, '#2ec8b8'));
  prims.push(T(546, 254, '25K', 11, '#5c2e1e'));

  // Big corner lanterns.
  lantern(prims, 30, 202, 16, 20, mut('bigLantern') ? '#2ec8b8' : '#e84a4a', time);
  lantern(prims, 578, 202, 16, 20, '#ffb03a', time);

  // Ground, path, cobbles, petals, puddles with light reflections, rug.
  prims.push(R(0, 322, PANEL_W, PANEL_H - 322, pal.ground));
  prims.push(P([[238, 322], [370, 322], [428, 392], [180, 392]], pal.path, 0.85));
  for (const cb of cobbles) prims.push(E(cb.x, cb.y, cb.rx, cb.rx * 0.32, '#ffffff', cb.a * 0.5));
  for (const pt of petals) {
    prims.push(E(pt.x, pt.y, 3.4, 1.8, pt.c > 0.5 ? '#ff7a9c' : '#ffd95e', 0.5));
  }
  prims.push(E(120, 378, 44, 8, '#5e7ac8', 0.4));
  prims.push(E(492, 382, 52, 9, '#5e7ac8', 0.36));
  for (let i = 0; i < 4; i++) {
    const shimmer = 0.4 + 0.2 * Math.sin(time * 3 + i * 1.7);
    prims.push(L(96 + i * 16, 374 + (i % 2) * 5, 112 + i * 16, 374 + (i % 2) * 5, 2.4, '#ffe9b8', shimmer));
    prims.push(L(462 + i * 18, 378 + (i % 2) * 5, 480 + i * 18, 378 + (i % 2) * 5, 2.4, '#ffe9b8', shimmer));
  }
  prims.push(P([[246, 346], [362, 346], [396, 392], [212, 392]], '#8c2e4a'));
  prims.push(P([[258, 354], [350, 354], [372, 388], [236, 388]], '#c93b5e'));
  [258, 281, 304, 327, 350].forEach((dx, i) => {
    if (i === 2 && mut('rugDiamond')) return;
    prims.push(P([[dx, 363], [dx + 8, 372], [dx, 381], [dx - 8, 372]], '#ffd95e', 0.85));
  });

  // Path lanterns flanking the rug; one goes out on the twin.
  const pathLantern = (x, y, lit) => {
    prims.push(L(x, y + 16, x, y + 34, 3.4, '#2a2050'));
    if (lit) prims.push(C(x, y, 17, '#ffb03a', 0.2 + 0.05 * Math.sin(time * 6 + x)));
    prims.push(R(x - 8, y - 11, 16, 22, lit ? '#ffb03a' : '#4a4258'));
    prims.push(R(x - 10, y - 15, 20, 5, '#2a2050'));
    prims.push(R(x - 10, y + 11, 20, 4, '#2a2050'));
    if (lit) prims.push(C(x, y, 4.4, '#fff3c8'));
  };
  pathLantern(228, 352, !mut('lampOff'));
  pathLantern(372, 350, true);

  // Foreground props: crate stack with cat, loose crate, signpost, barrel
  // with the white cat, jars, flower pots.
  crate(prims, 22, 336, 64, 44, pal.wood, pal.woodDark, !mut('crateMark'));
  crate(prims, 34, 306, 46, 32, '#7a4e2c', pal.woodDark, false);
  if (!mut('catMissing')) cat(prims, 58, 306, 1, '#463362', '#e84a5e', false);
  const looseX = mut('crateMove') ? 128 : 100;
  crate(prims, looseX, 346, 44, 34, '#7a4e2c', pal.woodDark, true);
  prims.push(E(looseX + 22, 344, 17, 9, '#c9a86a')); // sack on the loose crate
  prims.push(E(looseX + 22, 338, 8, 6, '#b8935a'));

  prims.push(R(520, 330, 34, 52, '#6b4226')); // barrel
  prims.push(E(537, 330, 17, 6, '#8a5a34'));
  prims.push(R(520, 342, 34, 5, '#3a3a4a'));
  prims.push(R(520, 364, 34, 5, '#3a3a4a'));
  if (!mut('whiteCat')) cat(prims, 532, 330, 0.85, '#f3e9d8', '#2ec8b8', true);
  jar(prims, 562, 386, 1.25, '#b85e3a', !mut('jarStripe'));
  jar(prims, 588, 386, 0.9, '#2e8c8c', true);

  const plant = (px, flowerColor) => {
    prims.push(P([[px - 14, 362], [px + 14, 362], [px + 10, 388], [px - 10, 388]], '#a84a32'));
    prims.push(R(px - 15, 356, 30, 8, '#c25e3e'));
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI / 2 + (i - 3) * 0.42;
      const sway = Math.sin(time * 1.7 + i + px) * 1.2;
      prims.push(L(px, 358, px + Math.cos(ang) * 26 + sway, 358 + Math.sin(ang) * 26, 5, '#2e7a4a'));
      prims.push(C(px + Math.cos(ang) * 27 + sway, 358 + Math.sin(ang) * 27, 4.6, flowerColor));
    }
  };
  plant(162, mut('flowerColor') ? '#f3e2c2' : '#ff7a9c');
  plant(446, '#ffd95e');

  // Wooden signpost in front of the crates; the top arrow flips on the twin.
  prims.push(R(109, 316, 6, 72, '#5c3a22'));
  prims.push(C(112, 314, 5, '#8a5a34'));
  const arrow = (y, dir, label, color) => {
    const x0 = 112, x1 = 112 + 44 * dir;
    prims.push(P([[x0, y], [x1 - 10 * dir, y], [x1, y + 8], [x1 - 10 * dir, y + 16], [x0, y + 16]], color));
    prims.push(T(x0 + 20 * dir, y + 9, label, 11, '#f3e2c2'));
  };
  arrow(322, mut('arrowFlip') ? -1 : 1, 'PASAR', '#2e7a8c');
  arrow(344, -1, 'KOPI', '#8c2e4a');

  // Parasol over the street musician; the twin repaints it.
  {
    const px = 338, py = 290;
    prims.push(L(px, py, px, 390, 3.4, '#5c3a22'));
    const canopy = mut('parasolColor') ? '#c93b9c' : '#1f9e9c';
    prims.push(E(px, py, 50, 16, canopy));
    // Cream wedges fanning from the crown to the rim.
    for (const [x0, x1] of [[-50, -26], [-9, 9], [26, 50]]) {
      prims.push(P([[px, py - 15], [px + x0, py + 6], [px + x1, py + 6]], '#f3e2c2', 0.92));
    }
    prims.push(E(px, py - 4, 50, 12, canopy, 0.35));
    for (let i = 0; i < 7; i++) {
      prims.push(C(px - 42 + i * 14, py + 11, 6.4, i % 2 ? '#f3e2c2' : canopy));
    }
    prims.push(L(px, py - 16, px, py - 25, 3, '#e8b84a'));
    prims.push(C(px, py - 27, 3.6, '#e8b84a'));
  }

  // People: a woman with a bag, a girl with an ice cream, the musician,
  // a man in a cap holding a lantern, a child with a balloon, and a dog.
  person(prims, 198, 386, 98, '#c94a6e', '#c98a5e', {
    pants: '#3a2a5e', bun: true, hair: '#241a33',
    bag: mut('bagColor') ? '#ffb03a' : '#2ec8b8', scarf: '#ffd95e',
  });
  {
    // Girl in a dress, ice cream held high.
    const gx = 258, gy = 388;
    prims.push(E(gx, gy + 2, 17, 4.4, '#000000', 0.3));
    prims.push(L(gx - 6, 368, gx - 8, gy, 6.5, '#c98a5e'));
    prims.push(L(gx + 6, 368, gx + 9, gy, 6.5, '#c98a5e'));
    prims.push(P([[gx - 11, 334], [gx + 11, 334], [gx + 18, 372], [gx - 18, 372]], '#ff7a9c'));
    prims.push(P([[gx - 18, 372], [gx + 18, 372], [gx + 15, 362], [gx - 15, 362]], '#e84a7a'));
    prims.push(L(gx - 10, 338, gx - 20, 356, 6, '#ff7a9c'));
    prims.push(C(gx - 21, 358, 4, '#c98a5e'));
    prims.push(L(gx + 10, 338, gx + 22, 330, 6, '#ff7a9c'));
    prims.push(C(gx + 23, 329, 4, '#c98a5e'));
    prims.push(C(gx, 322, 10, '#c98a5e'));
    prims.push(E(gx, 316, 10.5, 7, '#241a33'));
    prims.push(C(gx - 12, 320, 5.4, '#241a33'));
    prims.push(C(gx + 12, 320, 5.4, '#241a33'));
    prims.push(C(gx - 12, 314, 3, '#ffd95e'));
    prims.push(C(gx + 12, 314, 3, '#ffd95e'));
    const scoop = mut('iceCream') ? '#7ae8b8' : '#ff9ec4';
    prims.push(P([[gx + 17, 322], [gx + 29, 322], [gx + 23, 337]], '#c98d54'));
    prims.push(C(gx + 23, 316, 8.4, scoop));
    prims.push(C(gx + 20, 311, 3, '#ffffff', 0.55));
    prims.push(C(gx + 23, 307, 3.2, '#e83a3a'));
  }
  person(prims, 338, 388, 96, '#7a4ab8', '#a86a42', {
    pants: '#2a2a44', peci: '#33204a', armOut: true,
  });
  {
    // His guitar and the hat collecting coins.
    const body = mut('guitarColor') ? '#2ec8b8' : '#c98d54';
    prims.push(L(356, 344, 380, 320, 6, '#5c3a22'));
    prims.push(R(376, 312, 10, 12, '#5c3a22'));
    prims.push(E(348, 354, 18, 15, body));
    prims.push(E(340, 346, 12, 11, body));
    prims.push(C(348, 352, 6, '#33204a'));
    prims.push(Ring(348, 352, 8, 1.8, '#8a5a34'));
    prims.push(E(308, 386, 17, 5, '#33204a'));
    prims.push(E(308, 383, 10, 4.4, '#241a33'));
    for (const dx of [-6, 0, 6]) prims.push(C(308 + dx, 383, 2.4, '#ffd95e'));
  }
  person(prims, 408, 388, 104, '#2e7a8c', '#a86a42', {
    pants: '#2a2a44', cap: mut('hatShade') ? '#7a3a8c' : '#c93b4a', armOut: true,
  });
  lantern(prims, 446, 330, 9, 11, '#ffb03a', time); // lantern in his hand
  person(prims, 466, 388, 64, '#ffd95e', '#c98a5e', { pants: '#c93b4a', hair: '#241a33', armOut: true });
  {
    const bob = Math.sin(time * 1.3) * 2.5;
    const s = mut('balloonBig') ? 1.45 : 1;
    const bx = 496, by = 272 + bob;
    prims.push(L(486, 344, bx - 2, by + 21 * s + 6, 1.8, '#f3e2c2', 0.8));
    prims.push(E(bx, by, 17 * s, 21 * s, '#ff5e7a'));
    prims.push(E(bx - 7 * s, by - 10 * s, 6 * s, 9 * s, '#ffffff', 0.4));
    prims.push(P([[bx - 4, by + 21 * s], [bx + 4, by + 21 * s], [bx, by + 27 * s]], '#c93b5e'));
  }
  if (!mut('dogMissing')) {
    const wag = Math.sin(time * 6) * 4;
    prims.push(E(508, 386, 22, 4.4, '#000000', 0.3));
    prims.push(L(490, 362, 478, 346 + wag, 5, '#c98a5e'));
    prims.push(E(508, 368, 21, 12.5, '#c98a5e'));
    prims.push(E(500, 364, 10, 8, '#e8b88a'));
    for (const lx of [494, 504, 516, 524]) prims.push(L(lx, 376, lx, 387, 5, '#b87a4e'));
    prims.push(C(530, 356, 10.5, '#c98a5e'));
    prims.push(E(523, 349, 5, 9.5, '#8a5a34'));
    prims.push(E(540, 361, 6.5, 4.6, '#e8b88a'));
    prims.push(C(545, 359, 2.6, '#33204a'));
    prims.push(C(532, 353, 2, '#33204a'));
    prims.push(R(519, 362, 9, 5, '#e84a5e'));
  }

  // Drifting fireflies over everything.
  for (const f of fireflies) {
    const dx = Math.sin(time * 0.9 + f.ph) * 5;
    const dy = Math.cos(time * 0.7 + f.ph * 1.3) * 4;
    const glow = f.a * (0.55 + 0.45 * Math.sin(time * 2.6 + f.ph * 2));
    prims.push(C(f.x + dx, f.y + dy, 3.6, '#ffe98a', glow * 0.35));
    prims.push(C(f.x + dx, f.y + dy, 1.9, '#ffe98a', glow));
  }

  return { prims, diffs };
}
