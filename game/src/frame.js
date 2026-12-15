// Twin Night Market — builds one full 1280x480 frame as primitives:
// HUD bar, the two animated scene panels, found markers, hint ring, click
// flashes, spark and confetti particles, combo badge, keyboard cursor,
// message pill and overlay cards. The browser paints the list on canvas;
// the screenshot renderer rasterizes the same list.
import {
  FRAME_W, FRAME_H, PANEL_W, PANEL_H, PANEL_X, PANEL_Y,
  HINT_BUTTON, OVERLAY_BUTTON, MAX_MISTAKES, LEVELS, TOTAL_DIFFS,
  COMBO_STEP, COMBO_CAP, formatClock, formatDuration,
} from './config.js';
import { buildScene } from './scene.js';
import { diffsOf, foundCount, remainingCount, finalGrade, accuracy } from './game.js';

const R = (x, y, w, h, c, a) => ({ t: 'rect', x, y, w, h, c, a });
const RR = (x, y, w, h, r, c, a) => ({ t: 'rrect', x, y, w, h, r, c, a });
const RRS = (x, y, w, h, r, lw, c, a) => ({ t: 'rrectStroke', x, y, w, h, r, w2: lw, c, a });
const G = (x, y, w, h, c1, c2) => ({ t: 'grad', x, y, w, h, c1, c2 });
const C = (x, y, r, c, a) => ({ t: 'circ', x, y, r, c, a });
const E = (x, y, rx, ry, c, a) => ({ t: 'ellipse', x, y, rx, ry, c, a });
const P = (pts, c, a) => ({ t: 'poly', pts, c, a });
const L = (x1, y1, x2, y2, w, c, a) => ({ t: 'line', x1, y1, x2, y2, w, c, a });
const Ring = (x, y, r, w, c, a) => ({ t: 'ring', x, y, r, w, c, a });
const T = (x, y, s, size, c, align) => ({ t: 'text', x, y, s, size, c, align: align || 'center' });

export function textWidth(s, size) {
  return s.length * size * (6 / 7) - size / 7;
}

function translate(prim, dx, dy) {
  const p = { ...prim };
  if (p.x !== undefined) p.x += dx;
  if (p.y !== undefined) p.y += dy;
  if (p.x1 !== undefined) { p.x1 += dx; p.x2 += dx; p.y1 += dy; p.y2 += dy; }
  if (p.pts) p.pts = p.pts.map(([x, y]) => [x + dx, y + dy]);
  return p;
}

function foundMarker(prims, cx, cy, r, pulse) {
  const rr = r + Math.sin(pulse * 3 + cx * 0.05) * 1.1;
  prims.push(Ring(cx, cy, rr, 7, '#1a1430', 0.55));
  prims.push(Ring(cx, cy, rr, 4.4, '#ffd95e'));
  prims.push(Ring(cx, cy, rr - 4.6, 1.8, '#fff6d8', 0.9));
  const bx = cx + rr * 0.72;
  const by = cy - rr * 0.72;
  prims.push(C(bx, by, 10, '#2e9e5e'));
  prims.push(L(bx - 4.6, by + 0.4, bx - 1.2, by + 4, 3, '#ffffff'));
  prims.push(L(bx - 1.2, by + 4, bx + 5, by - 4.2, 3, '#ffffff'));
}

function dashedRing(prims, cx, cy, r, color, phase) {
  for (let i = 0; i < 18; i++) {
    const a0 = phase + (i / 18) * Math.PI * 2;
    const a1 = a0 + 0.19;
    prims.push(L(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r,
      cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, 4, color, 0.95));
  }
}

function hud(prims, state) {
  const level = LEVELS[state.level];
  prims.push(G(0, 0, FRAME_W, 60, '#241a44', '#170f30'));
  prims.push(R(0, 58, FRAME_W, 2.4, '#c98d54'));
  // Title block with level pips.
  prims.push(C(30, 24, 11, '#f6e7b8'));
  prims.push(C(36, 20, 9.4, '#241a44'));
  prims.push(T(50, 21, 'TWIN NIGHT MARKET', 17, '#ffe9b8', 'left'));
  prims.push(T(50, 45, level.tag + ' - ' + level.name, 13, '#b8a8e8', 'left'));
  // Found counter with progress dots (spacing shrinks on later levels).
  const total = diffsOf(state).length;
  const found = foundCount(state);
  prims.push(T(328, 22, 'FOUND ' + found + '/' + total, total >= 10 ? 22 : 25, '#ffffff', 'left'));
  const step = Math.min(22, 176 / Math.max(1, total - 1));
  for (let i = 0; i < total; i++) {
    const dx = 336 + i * step;
    if (i < found) prims.push(C(dx, 46, 7.4, '#ffd95e'));
    else prims.push(Ring(dx, 46, 6.6, 2.2, '#8a7ab8'));
  }
  // Remaining pill — the counter the whole hunt hangs on.
  const left = remainingCount(state);
  prims.push(RR(548, 7, 154, 46, 12, left > 0 ? '#ffb03a' : '#2e9e5e'));
  prims.push(T(625, 24, left + ' LEFT', 27, '#33190a'));
  prims.push(T(625, 45, 'DIFFERENCES', 12, '#5c3410'));
  // Timer with pressure bar.
  const frac = Math.max(0, Math.min(1, state.timeLeft / level.timeLimit));
  const urgent = state.timeLeft <= 20 && state.screen === 'play';
  const blink = urgent && Math.floor(state.pulse * 2.4) % 2 === 0;
  prims.push(T(720, 22, 'TIME ' + formatClock(state.timeLeft), 23, blink ? '#ff5e5e' : '#ffffff', 'left'));
  prims.push(RR(726, 38, 172, 11, 5, '#33265c'));
  prims.push(RR(726, 38, Math.max(11, 172 * frac), 11, 5, urgent ? '#ff5e5e' : '#4ad8c8'));
  // Mistake dots.
  prims.push(T(926, 18, 'MISSES', 13, '#b8a8e8', 'left'));
  for (let i = 0; i < MAX_MISTAKES; i++) {
    const dx = 928 + i * 16;
    if (i < state.mistakes) {
      prims.push(C(dx, 42, 6.6, '#e84a4a'));
      prims.push(L(dx - 3, 39, dx + 3, 45, 2, '#ffffff'));
      prims.push(L(dx + 3, 39, dx - 3, 45, 2, '#ffffff'));
    } else {
      prims.push(Ring(dx, 42, 5.8, 2, '#6a5a9e'));
    }
  }
  // Score.
  prims.push(T(1104, 18, 'SCORE', 13, '#b8a8e8'));
  prims.push(T(1104, 42, String(state.score), 25, '#ffd95e'));
  // Hint button.
  const hb = HINT_BUTTON;
  const hintOn = state.hintsLeft > 0 && state.screen === 'play';
  prims.push(RR(hb.x, hb.y, hb.w, hb.h, 11, hintOn ? '#2e6e8c' : '#33265c'));
  prims.push(RRS(hb.x, hb.y, hb.w, hb.h, 11, 2.2, hintOn ? '#7ad8f0' : '#55487e'));
  prims.push(T(hb.x + hb.w / 2, hb.y + hb.h / 2 + 1, 'HINT x' + state.hintsLeft, 19,
    hintOn ? '#eafcff' : '#8a7ab8'));
}

// A combo badge straddling the gap between the panels while a streak lasts.
function comboBadge(prims, state) {
  if (state.screen !== 'play' || state.streak < 2) return;
  const bonus = Math.min(state.streak, COMBO_CAP) * COMBO_STEP;
  const w = 168 + Math.sin(state.pulse * 6) * 5;
  const x = FRAME_W / 2 - w / 2;
  prims.push(RR(x, 66, w, 36, 12, '#e86a3a', 0.96));
  prims.push(RRS(x, 66, w, 36, 12, 2.4, '#ffd95e'));
  prims.push(C(x + 22, 84, 9, '#ffd95e'));
  prims.push(P([[x + 22, 70], [x + 28, 82], [x + 22, 90], [x + 16, 82]], '#ff5e3a'));
  prims.push(T(FRAME_W / 2 + 12, 85, 'COMBO x' + state.streak + '  +' + bonus, 18, '#fff6d8'));
}

function panels(prims, state) {
  const labels = ['ORIGINAL', 'THE TWIN'];
  for (let side = 0; side < 2; side++) {
    const px = PANEL_X[side];
    prims.push(RR(px - 5, PANEL_Y - 5, PANEL_W + 10, PANEL_H + 10, 8, '#8a5a34'));
    const scene = buildScene(state.level, side, state.pulse);
    for (const prim of scene.prims) prims.push(translate(prim, px, PANEL_Y));
    // Panel label chip: ORIGINAL top-left, THE TWIN top-right, so the
    // combo badge straddling the centre gap never covers either label.
    const lw = textWidth(labels[side], 13) + 22;
    const lx = side === 0 ? px + 8 : px + PANEL_W - 8 - lw;
    prims.push(RR(lx, PANEL_Y + 8, lw, 24, 7, '#170f30', 0.82));
    prims.push(T(lx + lw / 2, PANEL_Y + 21, labels[side], 13, '#ffe9b8'));
  }
  // Found markers ringed on BOTH panels.
  const diffs = diffsOf(state);
  diffs.forEach((d, i) => {
    if (!state.found[i]) return;
    const r = Math.max(23, Math.min(37, d.r - 5));
    for (let side = 0; side < 2; side++) {
      foundMarker(prims, PANEL_X[side] + d.x, PANEL_Y + d.y, r, state.pulse);
    }
  });
  // Hint ring pulses around one unfound difference, on both panels.
  if (state.hintDiff >= 0 && state.hintT > 0) {
    const d = diffs[state.hintDiff];
    const r = 54 + Math.sin(state.pulse * 6) * 5;
    for (let side = 0; side < 2; side++) {
      dashedRing(prims, PANEL_X[side] + d.x, PANEL_Y + d.y, r, '#54d8ff', state.pulse * 1.6);
    }
  }
  // Click flash.
  if (state.flash) {
    const f = state.flash;
    const cx = PANEL_X[f.panel] + f.x;
    const cy = PANEL_Y + f.y;
    const a = Math.min(1, f.t * 1.6);
    if (f.kind === 'miss') {
      prims.push(L(cx - 13, cy - 13, cx + 13, cy + 13, 6, '#ff4040', a));
      prims.push(L(cx + 13, cy - 13, cx - 13, cy + 13, 6, '#ff4040', a));
      prims.push(T(cx, cy - 30, '-5s', 19, '#ff7a7a'));
    } else {
      const grow = 42 + (0.9 - f.t) * 46;
      prims.push(Ring(cx, cy, grow, 3.4, '#ffe98a', a * 0.85));
      // Keep the floating score text inside the panel it was found on.
      const tx = Math.max(PANEL_X[f.panel] + 74, Math.min(PANEL_X[f.panel] + PANEL_W - 74, cx));
      const ty = Math.max(PANEL_Y + 18, cy - 52);
      prims.push(T(tx, ty, '+' + state.lastPoints, 21, '#ffe98a'));
      if (state.streak >= 2) {
        // Below the ring normally; above the points text near the bottom
        // edge so it never hides behind the message pill.
        const comboY = cy + 58 > PANEL_Y + PANEL_H - 24 ? ty - 27 : cy + 58;
        prims.push(T(tx, comboY, 'COMBO x' + state.streak, 16, '#ffb03a'));
      }
    }
  }
  // Keyboard cursor.
  if (state.cursor.active && state.screen === 'play') {
    const cx = PANEL_X[state.cursor.panel] + state.cursor.x;
    const cy = PANEL_Y + state.cursor.y;
    prims.push(Ring(cx, cy, 17, 3, '#ffffff', 0.95));
    prims.push(L(cx - 26, cy, cx - 10, cy, 3, '#ffffff'));
    prims.push(L(cx + 10, cy, cx + 26, cy, 3, '#ffffff'));
    prims.push(L(cx, cy - 26, cx, cy - 10, 3, '#ffffff'));
    prims.push(L(cx, cy + 10, cx, cy + 26, 3, '#ffffff'));
    prims.push(C(cx, cy, 2.6, '#ffd95e'));
  }
}

function particles(prims, state, confettiOnly) {
  for (const p of state.particles) {
    if (Boolean(p.confetti) !== confettiOnly) continue;
    const fade = Math.max(0, 1 - p.t / p.life);
    if (p.confetti) {
      const ang = p.spin + state.pulse * 4;
      const w = p.r * 1.7;
      const h = p.r * Math.abs(Math.cos(ang)) + 1;
      prims.push(P([[p.x - w, p.y - h], [p.x + w, p.y - h * 0.4],
        [p.x + w, p.y + h], [p.x - w, p.y + h * 0.4]], p.c, 0.35 + 0.65 * fade));
    } else {
      const cx = PANEL_X[p.panel] + p.x;
      const cy = PANEL_Y + p.y;
      prims.push(C(cx, cy, p.r * 1.9, p.c, fade * 0.3));
      prims.push(C(cx, cy, p.r, p.c, fade));
    }
  }
}

function messagePill(prims, state) {
  if (state.messageT <= 0 || !state.message) return;
  const w = textWidth(state.message, 16) + 44;
  const x = (FRAME_W - w) / 2;
  prims.push(RR(x, 438, w, 34, 10, '#170f30', 0.88));
  prims.push(RRS(x, 438, w, 34, 10, 2, '#c98d54', 0.9));
  prims.push(T(FRAME_W / 2, 456, state.message, 16, '#ffe9b8'));
}

function overlayCard(prims, title, titleColor) {
  prims.push(R(0, 60, FRAME_W, FRAME_H - 60, '#0a0618', 0.58));
  prims.push(RR(330, 92, 620, 330, 18, '#1d1438', 0.97));
  prims.push(RRS(330, 92, 620, 330, 18, 3, '#c98d54'));
  // A string of little lanterns along the top of the card.
  const colors = ['#e84a4a', '#ffb03a', '#2ec8b8', '#ff7a9c', '#ffd95e'];
  for (let i = 0; i < 9; i++) {
    const lx = 386 + i * 64;
    prims.push(L(lx, 92, lx, 104, 1.8, '#8c6a2e'));
    prims.push(E(lx, 114, 9, 11, colors[i % colors.length], 0.92));
    prims.push(E(lx - 3, 110, 3, 5, '#ffffff', 0.35));
  }
  prims.push(T(FRAME_W / 2, 152, title, 40, titleColor));
}

// Shrink a font size until the text fits maxW at the shared advance width.
function fitSize(s, maxW, base) {
  let size = base;
  while (size > 9 && textWidth(s, size) > maxW) size -= 0.5;
  return size;
}

function overlayButton(prims, label) {
  const b = OVERLAY_BUTTON;
  prims.push(RR(b.x, b.y, b.w, b.h, 13, '#e08a2e'));
  prims.push(RRS(b.x, b.y, b.w, b.h, 13, 2.6, '#ffd95e'));
  prims.push(T(b.x + b.w / 2, b.y + b.h / 2 + 1, label, fitSize(label, b.w - 28, 22), '#33190a'));
}

function statBlock(prims, cx, cy, value, label, color) {
  prims.push(T(cx, cy, value, 27, color || '#ffd95e'));
  prims.push(T(cx, cy + 24, label, 12, '#b8a8e8'));
}

const SHORT_NAMES = ['LANTERN', 'PLUM', 'MIDNIGHT', 'FIREWORK', 'FESTIVAL'];
const LEVEL_COUNTS = [5, 7, 9, 11, 13];

function overlay(prims, state) {
  const level = LEVELS[state.level];
  if (state.screen === 'title') {
    overlayCard(prims, 'TWIN NIGHT MARKET', '#ffe9b8');
    prims.push(T(FRAME_W / 2, 186, 'SPOT THE DIFFERENCE', 22, '#ffb03a'));
    prims.push(T(FRAME_W / 2, 218, 'Two markets, near as twins. Click every change', 17, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 240, 'you spot - on either picture. Chain finds for combo', 17, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 262, 'bonuses. Wrong clicks cost 5 seconds; eight misses', 17, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 284, 'and the guards shoo you away.', 17, '#e8e0ff'));
    for (let i = 0; i < LEVELS.length; i++) {
      const cx = 404 + i * 118;
      prims.push(RR(cx - 54, 300, 108, 40, 9, '#2a1e52'));
      prims.push(RRS(cx - 54, 300, 108, 40, 9, 1.8, '#55487e'));
      prims.push(T(cx, 314, 'L' + (i + 1) + ' ' + SHORT_NAMES[i], 12, '#7ad8f0'));
      prims.push(T(cx, 331, LEVEL_COUNTS[i] + ' CHANGES', 12, '#ffe9b8'));
    }
    overlayButton(prims, 'START THE HUNT');
  } else if (state.screen === 'levelDone') {
    const next = LEVELS[state.level + 1];
    overlayCard(prims, 'LEVEL CLEAR!', '#7ae8a8');
    prims.push(T(FRAME_W / 2, 192, level.tag + ' - ' + level.name + ' SOLVED', 20, '#ffe9b8'));
    statBlock(prims, 470, 238, '+' + state.levelBonus, 'TIME BONUS');
    statBlock(prims, 640, 238, String(state.score), 'SCORE');
    statBlock(prims, 810, 238, accuracy(state) + '%', 'ACCURACY', '#7ad8f0');
    prims.push(T(FRAME_W / 2, 300, 'NEXT: ' + next.tag + ' - ' + next.name, 18, '#7ad8f0'));
    const blurb = next.blurb.toUpperCase();
    prims.push(T(FRAME_W / 2, 326, blurb, fitSize(blurb, 560, 14), '#b8a8e8'));
    overlayButton(prims, 'NEXT LEVEL');
  } else if (state.screen === 'win') {
    overlayCard(prims, 'MARKET MASTER!', '#ffd95e');
    prims.push(C(FRAME_W / 2 - 190, 216, 44, '#e08a2e'));
    prims.push(Ring(FRAME_W / 2 - 190, 216, 44, 4, '#ffd95e'));
    prims.push(Ring(FRAME_W / 2 - 190, 216, 36, 2, '#fff6d8', 0.8));
    prims.push(T(FRAME_W / 2 - 190, 218, finalGrade(state), 54, '#33190a'));
    prims.push(T(FRAME_W / 2 - 190, 278, 'GRADE', 13, '#b8a8e8'));
    prims.push(T(FRAME_W / 2 + 90, 186, 'ALL ' + TOTAL_DIFFS + ' DIFFERENCES FOUND', 20, '#7ae8a8'));
    statBlock(prims, 640, 228, String(state.score), 'SCORE');
    statBlock(prims, 790, 228, accuracy(state) + '%', 'ACCURACY', '#7ad8f0');
    statBlock(prims, 640, 288, 'x' + state.bestStreak, 'BEST COMBO', '#ffb03a');
    statBlock(prims, 790, 288, formatDuration(state.totalTimeUsed), 'TIME', '#e8e0ff');
    prims.push(T(FRAME_W / 2 + 90, 336, 'MISSES ' + state.totalMistakes +
      '    HINTS ' + state.hintsUsed, 14, '#b8a8e8'));
    overlayButton(prims, 'PLAY AGAIN');
  } else if (state.screen === 'lose') {
    overlayCard(prims, 'SHOOED AWAY!', '#ff7a7a');
    const reason = state.loseReason.toUpperCase();
    prims.push(T(FRAME_W / 2, 198, reason, fitSize(reason, 560, 16), '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 240, 'FOUND ' + foundCount(state) + ' OF ' + diffsOf(state).length +
      ' ON ' + level.tag, 20, '#ffe9b8'));
    statBlock(prims, 550, 284, String(state.score), 'SCORE');
    statBlock(prims, 730, 284, accuracy(state) + '%', 'ACCURACY', '#7ad8f0');
    prims.push(T(FRAME_W / 2, 332, 'TIP: COMPARE ONE STALL AT A TIME, TOP TO BOTTOM', 14, '#b8a8e8'));
    overlayButton(prims, 'TRY THIS LEVEL AGAIN');
  } else if (state.screen === 'paused') {
    overlayCard(prims, 'PAUSED', '#ffe9b8');
    prims.push(T(FRAME_W / 2, 212, 'THE LANTERNS WAIT FOR YOU', 18, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 252, remainingCount(state) + ' DIFFERENCES STILL HIDING', 18, '#7ad8f0'));
    statBlock(prims, 550, 296, String(state.score), 'SCORE');
    statBlock(prims, 730, 296, formatClock(state.timeLeft), 'TIME LEFT', '#7ad8f0');
    overlayButton(prims, 'KEEP HUNTING');
  }
}

export function buildFrame(state) {
  const prims = [];
  prims.push(G(0, 0, FRAME_W, FRAME_H, '#1d1438', '#0d0820'));
  panels(prims, state);
  particles(prims, state, false);
  particles(prims, state, true); // confetti behind HUD and overlay card
  hud(prims, state);
  comboBadge(prims, state);
  if (state.screen === 'play') messagePill(prims, state);
  if (state.screen !== 'play') overlay(prims, state);
  return prims;
}
