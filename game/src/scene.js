// Twin Night Market scene painter.
// buildScene(level, side) returns a list of drawing primitives for one panel
// (608x392) plus the level's difference list. Side 0 is the original; side 1
// is the twin, identical except for the level's mutations. The same primitive
// list is painted by the browser canvas and by the offline screenshot
// rasterizer, so screenshots are true renders of the game's own code.
import { LEVELS, PANEL_W, PANEL_H } from './config.js';
import { makeRng, rngRange, rngPick } from './random.js';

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

const PALETTES = [
  { skyTop: '#131a4a', skyBot: '#4a2a6e', glow: '#b45a7a', ground: '#3d2f58', path: '#59446f',
    roof: '#1c1740', wall: ['#40263a', '#33244a', '#40263a'], wood: '#6b4226', woodDark: '#4c2c18',
    awning: [['#c93b4a', '#f3e2c2'], ['#1f8a8c', '#f3e2c2'], ['#e08a2e', '#f3e2c2']] },
  { skyTop: '#22103e', skyBot: '#66224f', glow: '#d97a4a', ground: '#4a2c50', path: '#663e60',
    roof: '#200f33', wall: ['#46203c', '#3a1c44', '#46203c'], wood: '#74452a', woodDark: '#52301c',
    awning: [['#8c3ba8', '#f6dfc0'], ['#c93b6e', '#f6dfc0'], ['#2e7ab8', '#f6dfc0']] },
  { skyTop: '#060c2c', skyBot: '#22306e', glow: '#7a4a8c', ground: '#2d2d52', path: '#424272',
    roof: '#0d1233', wall: ['#2c1e44', '#241a3e', '#2c1e44'], wood: '#5c3a22', woodDark: '#402814',
    awning: [['#b83a5e', '#ead9b8'], ['#2e6e8c', '#ead9b8'], ['#7a4ab8', '#ead9b8']] },
];
const BULB_COLORS = ['#ffc95e', '#ff7a9c', '#4ad8c8', '#ffe9b8', '#ff9a4a'];
const LANTERN_COLORS = ['#e84a4a', '#ffb03a', '#2ec8b8', '#ff7a9c', '#ffd95e'];
const FRUIT_COLORS = ['#ff9a2e', '#e84a5e', '#8cd84a'];
const CLOTH_COLORS = ['#2ec8b8', '#ff7a9c', '#ffd95e', '#7a5ee8', '#4a9ae8', '#e86a3a'];

// The differences, per level. x/y/r are panel coordinates: the click target.
// The mutation itself is applied in the drawing code below, keyed by id.
export const LEVEL_DIFFS = [
  [
    { id: 'moonColor', x: 534, y: 50, r: 38, label: 'the moon turned orange' },
    { id: 'bigLantern', x: 30, y: 200, r: 40, label: 'the big lantern changed colour' },
    { id: 'flagMissing', x: 558, y: 92, r: 34, label: 'the stall flag vanished' },
    { id: 'jarExtra', x: 356, y: 246, r: 36, label: 'an extra jar appeared' },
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

function lantern(prims, x, y, rx, ry, color) {
  prims.push(C(x, y, rx * 1.9, color, 0.16)); // glow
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

export function buildScene(levelIdx, side) {
  const level = LEVELS[levelIdx];
  const pal = PALETTES[level.palette];
  const diffs = LEVEL_DIFFS[levelIdx];
  const mut = (id) => side === 1 && diffs.some((d) => d.id === id);
  const rng = makeRng(level.seed);
  const prims = [];

  // Seeded scatter, generated unconditionally so both sides match exactly.
  const stars = [];
  for (let i = 0; i < 85; i++) stars.push({ x: rng() * PANEL_W, y: 4 + rng() * 150, r: 0.7 + rng() * 1.3, a: 0.35 + rng() * 0.6 });
  const cobbles = [];
  for (let i = 0; i < 70; i++) cobbles.push({ x: 8 + rng() * (PANEL_W - 16), y: 326 + rng() * 60, rx: 9 + rng() * 15, a: 0.1 + rng() * 0.16 });
  const fireflies = [];
  for (let i = 0; i < 22; i++) fireflies.push({ x: rng() * PANEL_W, y: 210 + rng() * 160, a: 0.3 + rng() * 0.6 });
  const windows = [];
  for (let i = 0; i < 26; i++) windows.push({ x: 10 + rng() * (PANEL_W - 20), y: 158 + rng() * 52, on: rng() > 0.35 });
  const bulbOffset = Math.floor(rng() * BULB_COLORS.length);

  // Sky, stars, moon, birds.
  prims.push(G(0, 0, PANEL_W, 268, pal.skyTop, pal.skyBot));
  prims.push(E(304, 270, 350, 76, pal.glow, 0.32));
  for (const s of stars) prims.push(C(s.x, s.y, s.r, '#fff6d8', s.a));
  if (!mut('starMissing')) {
    prims.push(C(128, 34, 3.2, '#fff6d8'));
    prims.push(L(118, 34, 138, 34, 1.8, '#fff6d8', 0.8));
    prims.push(L(128, 24, 128, 44, 1.8, '#fff6d8', 0.8));
  }
  const moonColor = mut('moonColor') ? '#ff9a3c' : '#f6e7b8';
  prims.push(C(534, 50, 44, moonColor, 0.14));
  prims.push(C(534, 50, 25, moonColor));
  if (!mut('moonCrater')) prims.push(C(526, 42, 6, '#000000', 0.13));
  prims.push(C(543, 58, 4.5, '#000000', 0.13));
  prims.push(C(536, 64, 3, '#000000', 0.11));
  const birds = [[118, 56], [166, 40], [212, 62]];
  birds.forEach(([bx, by], i) => {
    if (i === 1 && mut('birdMissing')) return;
    prims.push(L(bx - 11, by - 4, bx, by + 2, 2.6, '#14102e'));
    prims.push(L(bx, by + 2, bx + 11, by - 4, 2.6, '#14102e'));
  });

  // Ferris wheel silhouette behind the stalls.
  const fx = 304, fy = 104, fr = 80;
  prims.push(L(fx, fy, fx - 46, 244, 6, pal.roof));
  prims.push(L(fx, fy, fx + 46, 244, 6, pal.roof));
  prims.push(Ring(fx, fy, fr, 5, '#4a3d80'));
  prims.push(Ring(fx, fy, fr * 0.72, 3, '#4a3d80', 0.8));
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 4;
    const cx = fx + Math.cos(ang) * fr;
    const cy = fy + Math.sin(ang) * fr;
    prims.push(L(fx, fy, cx, cy, 2.6, '#4a3d80', 0.85));
    let cabin = BULB_COLORS[(i + levelIdx) % BULB_COLORS.length];
    if (i === 1 && mut('cabinColor')) cabin = '#7a5ee8';
    prims.push(L(cx, cy, cx, cy + 7, 2.4, '#2a2050'));
    prims.push(P([[cx - 11, cy + 15], [cx + 11, cy + 15], [cx, cy + 6]], '#2a2050'));
    prims.push(R(cx - 9, cy + 15, 18, 13, cabin));
    prims.push(R(cx - 5, cy + 18, 10, 7, '#fff3c8', 0.9));
  }
  prims.push(C(fx, fy, 8, '#ffd95e'));
  prims.push(C(fx, fy, 3.5, '#8c6a2e'));

  // Rooftops and the little tower.
  prims.push(R(0, 196, PANEL_W, 76, pal.roof));
  const houses = [[-10, 168, 92], [76, 182, 84], [158, 160, 78], [392, 164, 86], [472, 180, 80], [544, 166, 76]];
  for (const [hx, hy, hw] of houses) {
    prims.push(R(hx, hy, hw, 210 - hy, pal.roof));
    prims.push(P([[hx - 6, hy], [hx + hw + 6, hy], [hx + hw / 2, hy - 26]], pal.roof));
  }
  prims.push(R(24, 104, 36, 110, pal.roof));
  prims.push(E(42, 104, 24, 18, pal.roof));
  prims.push(L(42, 88, 42, 66, 3.4, pal.roof));
  prims.push(C(42, 63, 4, '#ffd95e'));
  prims.push(R(35, 128, 14, 20, '#ffd95e', 0.92));
  for (const w of windows) if (w.on) prims.push(R(w.x, w.y, 7, 9, '#ffca6a', 0.85));

  // String lights: two sagging swags.
  const swags = [
    { p0: { x: 6, y: 20 }, pc: { x: 304, y: 86 }, p1: { x: 602, y: 16 }, n: 17 },
    { p0: { x: 6, y: 84 }, pc: { x: 304, y: 150 }, p1: { x: 602, y: 80 }, n: 17 },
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
      prims.push(L(pt.x, pt.y, pt.x, pt.y + 5, 1.8, '#14102e'));
      prims.push(C(pt.x, pt.y + 10, 9, color, 0.18));
      prims.push(C(pt.x, pt.y + 10, 4.6, color));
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
      // stripe index 5 is a base-colour stripe; repaint it magenta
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
    // Hanging sign.
    const signW = si === 1 ? 92 : 66;
    prims.push(L(cx - signW / 2 + 8, 170, cx - signW / 2 + 8, 180, 2, '#14102e'));
    prims.push(L(cx + signW / 2 - 8, 170, cx + signW / 2 - 8, 180, 2, '#14102e'));
    prims.push(R(cx - signW / 2, 180, signW, 24, '#f3e2c2'));
    prims.push(R(cx - signW / 2, 180, signW, 24, '#000000', 0));
    prims.push(T(cx + (si === 1 ? 12 : 0), 193, stallNames[si], si === 1 ? 15 : 14, '#5c2e1e'));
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

  // Left stall: fruit piles in crates, banana bunch.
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
  for (let i = 0; i < 5; i++) {
    prims.push(E(176 + (i - 2) * 5, 224 + Math.abs(i - 2) * 3, 4.4, 13, '#ffd95e'));
  }
  prims.push(L(176, 206, 176, 214, 3, '#3a7a3a'));

  // Centre stall: a row of hanging lanterns, candle jars on the counter.
  [240, 272, 304, 336, 368].forEach((lx, li) => {
    let color = LANTERN_COLORS[(li + levelIdx) % LANTERN_COLORS.length];
    if (li === 1 && mut('lanternShade')) color = '#ffe9a8';
    lantern(prims, lx, 228, 13, 16, color);
  });
  [238, 266, 294, 322].forEach((jx, ji) => {
    prims.push(R(jx - 8, 240, 16, 20, '#3a4a6e', 0.9));
    prims.push(C(jx, 248, 4.6, BULB_COLORS[(ji + 1) % BULB_COLORS.length]));
    prims.push(C(jx, 248, 10, '#ffc95e', 0.18));
  });
  if (mut('jarExtra')) jar(prims, 356, 262, 0.85, '#2e8c8c', true);
  else if (side === 0 && diffs.some((d) => d.id === 'jarExtra')) {
    prims.push(E(356, 254, 13, 5, '#000000', 0.18)); // empty spot shadow
  }

  // Right stall: folded cloth stacks and hanging drapes.
  [448, 504, 556].forEach((sx, si2) => {
    for (let layer = 0; layer < 4; layer++) {
      let color = CLOTH_COLORS[(si2 * 2 + layer + levelIdx) % CLOTH_COLORS.length];
      if (si2 === 0 && layer === 2 && mut('clothColor')) color = '#3a5ee8';
      prims.push(R(sx - 20, 254 - layer * 9, 40, 9, color));
      prims.push(R(sx - 20, 254 - layer * 9, 40, 2.6, '#ffffff', 0.3));
    }
  });
  [428, 580].forEach((dx, di) => {
    const color = CLOTH_COLORS[(di * 3 + 2 + levelIdx) % CLOTH_COLORS.length];
    prims.push(P([[dx - 11, 176], [dx + 11, 176], [dx + 8, 232], [dx, 224], [dx - 8, 232]], color, 0.92));
    prims.push(L(dx, 180, dx, 222, 2, '#000000', 0.2));
  });

  // Big corner lanterns.
  lantern(prims, 30, 202, 16, 20, mut('bigLantern') ? '#2ec8b8' : '#e84a4a');
  lantern(prims, 578, 202, 16, 20, '#ffb03a');

  // Ground, path, cobbles, puddles, rug.
  prims.push(R(0, 322, PANEL_W, PANEL_H - 322, pal.ground));
  prims.push(P([[238, 322], [370, 322], [428, 392], [180, 392]], pal.path, 0.85));
  for (const cb of cobbles) prims.push(E(cb.x, cb.y, cb.rx, cb.rx * 0.32, '#ffffff', cb.a * 0.5));
  prims.push(E(120, 378, 44, 8, '#5e7ac8', 0.4));
  prims.push(E(492, 382, 52, 9, '#5e7ac8', 0.36));
  prims.push(L(104, 376, 136, 376, 2.4, '#ffe9b8', 0.55));
  prims.push(L(472, 380, 514, 380, 2.4, '#ffe9b8', 0.45));
  prims.push(P([[246, 346], [362, 346], [396, 392], [212, 392]], '#8c2e4a'));
  prims.push(P([[258, 354], [350, 354], [372, 388], [236, 388]], '#c93b5e'));
  for (let i = 0; i < 4; i++) {
    const dx = 268 + i * 26;
    prims.push(P([[dx, 362], [dx + 9, 372], [dx, 382], [dx - 9, 372]], '#ffd95e', 0.85));
  }

  // Foreground props: crate stack with cat, loose crate, barrel, jars, plants.
  crate(prims, 22, 336, 64, 44, pal.wood, pal.woodDark, !mut('crateMark'));
  crate(prims, 34, 306, 46, 32, '#7a4e2c', pal.woodDark, false);
  if (!mut('catMissing')) {
    const catX = 58, catY = 306;
    prims.push(E(catX, catY - 12, 15, 14, '#463362'));
    prims.push(C(catX + 9, catY - 28, 10.5, '#463362'));
    prims.push(P([[catX + 1, catY - 35], [catX + 4, catY - 45], [catX + 9, catY - 37]], '#463362'));
    prims.push(P([[catX + 11, catY - 37], [catX + 16, catY - 45], [catX + 18, catY - 34]], '#463362'));
    prims.push(L(catX - 13, catY - 4, catX - 26, catY - 16, 5, '#463362'));
    prims.push(L(catX - 26, catY - 16, catX - 24, catY - 30, 5, '#463362'));
    prims.push(C(catX + 6, catY - 29, 1.9, '#ffd95e'));
    prims.push(C(catX + 13, catY - 29, 1.9, '#ffd95e'));
    prims.push(R(catX + 2, catY - 20, 14, 4, '#e84a5e')); // collar
  }
  const looseX = mut('crateMove') ? 128 : 100;
  crate(prims, looseX, 346, 44, 34, '#7a4e2c', pal.woodDark, true);
  prims.push(E(looseX + 22, 344, 17, 9, '#c9a86a')); // sack on the loose crate
  prims.push(E(looseX + 22, 338, 8, 6, '#b8935a'));

  prims.push(R(520, 330, 34, 52, '#6b4226')); // barrel
  prims.push(E(537, 330, 17, 6, '#8a5a34'));
  prims.push(R(520, 342, 34, 5, '#3a3a4a'));
  prims.push(R(520, 364, 34, 5, '#3a3a4a'));
  jar(prims, 562, 386, 1.25, '#b85e3a', !mut('jarStripe'));
  jar(prims, 588, 386, 0.9, '#2e8c8c', true);

  const plant = (px, flowerColor) => {
    prims.push(P([[px - 14, 362], [px + 14, 362], [px + 10, 388], [px - 10, 388]], '#a84a32'));
    prims.push(R(px - 15, 356, 30, 8, '#c25e3e'));
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI / 2 + (i - 3) * 0.42;
      prims.push(L(px, 358, px + Math.cos(ang) * 26, 358 + Math.sin(ang) * 26, 5, '#2e7a4a'));
      prims.push(C(px + Math.cos(ang) * 27, 358 + Math.sin(ang) * 27, 4.6, flowerColor));
    }
  };
  plant(162, mut('flowerColor') ? '#f3e2c2' : '#ff7a9c');
  plant(446, '#ffd95e');

  // People: a woman with a bag, a man in a cap, a child with a balloon.
  person(prims, 198, 386, 98, '#c94a6e', '#c98a5e', {
    pants: '#3a2a5e', bun: true, hair: '#241a33',
    bag: mut('bagColor') ? '#ffb03a' : '#2ec8b8', scarf: '#ffd95e',
  });
  person(prims, 408, 388, 104, '#2e7a8c', '#a86a42', {
    pants: '#2a2a44', cap: mut('hatShade') ? '#7a3a8c' : '#c93b4a', armOut: true,
  });
  lantern(prims, 446, 330, 9, 11, '#ffb03a'); // lantern in his outstretched hand
  person(prims, 466, 388, 64, '#ffd95e', '#c98a5e', { pants: '#c93b4a', hair: '#241a33', armOut: true });
  prims.push(L(486, 344, 494, 296, 1.8, '#f3e2c2', 0.8));
  prims.push(E(496, 272, 17, 21, '#ff5e7a'));
  prims.push(E(489, 262, 6, 9, '#ffffff', 0.4));
  prims.push(P([[492, 292], [500, 292], [496, 298]], '#c93b5e'));

  for (const f of fireflies) prims.push(C(f.x, f.y, 1.9, '#ffe98a', f.a));

  return { prims, diffs };
}
