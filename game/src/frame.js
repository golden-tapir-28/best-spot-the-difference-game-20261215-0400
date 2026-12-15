// Twin Night Market — builds one full 1280x480 frame as primitives:
// HUD bar, the two scene panels, found markers, hint ring, flashes,
// keyboard cursor, message pill and overlay cards. The browser paints the
// list on canvas; the screenshot renderer rasterizes the same list.
import {
  FRAME_W, FRAME_H, PANEL_W, PANEL_H, PANEL_X, PANEL_Y,
  HINT_BUTTON, OVERLAY_BUTTON, MAX_MISTAKES, LEVELS, formatClock,
} from './config.js';
import { buildScene } from './scene.js';
import { diffsOf, foundCount, remainingCount, finalGrade } from './game.js';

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

function foundMarker(prims, cx, cy, r) {
  prims.push(Ring(cx, cy, r, 7, '#1a1430', 0.55));
  prims.push(Ring(cx, cy, r, 4.4, '#ffd95e'));
  prims.push(Ring(cx, cy, r - 4.6, 1.8, '#fff6d8', 0.9));
  const bx = cx + r * 0.72;
  const by = cy - r * 0.72;
  prims.push(C(bx, by, 10, '#2e9e5e'));
  prims.push(C(bx, by, 10, '#000000', 0));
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
  // Title block.
  prims.push(C(30, 24, 11, '#f6e7b8'));
  prims.push(C(36, 20, 9.4, '#241a44'));
  prims.push(T(50, 21, 'TWIN NIGHT MARKET', 17, '#ffe9b8', 'left'));
  prims.push(T(50, 45, level.tag + ' - ' + level.name, 14, '#b8a8e8', 'left'));
  // Found counter with progress dots.
  const total = diffsOf(state).length;
  const found = foundCount(state);
  prims.push(T(322, 22, 'FOUND ' + found + '/' + total, 25, '#ffffff', 'left'));
  for (let i = 0; i < total; i++) {
    const dx = 330 + i * 22;
    if (i < found) prims.push(C(dx, 46, 7.4, '#ffd95e'));
    else prims.push(Ring(dx, 46, 6.6, 2.2, '#8a7ab8'));
  }
  // Remaining pill — the counter the whole hunt hangs on.
  const left = remainingCount(state);
  prims.push(RR(540, 7, 158, 46, 12, left > 0 ? '#ffb03a' : '#2e9e5e'));
  prims.push(T(619, 24, left + ' LEFT', 27, '#33190a'));
  prims.push(T(619, 45, 'DIFFERENCES', 12, '#5c3410'));
  // Timer with pressure bar.
  const frac = Math.max(0, Math.min(1, state.timeLeft / level.timeLimit));
  const urgent = state.timeLeft <= 20 && state.screen === 'play';
  const blink = urgent && Math.floor(state.pulse * 2.4) % 2 === 0;
  prims.push(T(720, 22, 'TIME ' + formatClock(state.timeLeft), 23, blink ? '#ff5e5e' : '#ffffff', 'left'));
  prims.push(RR(726, 38, 172, 11, 5, '#33265c'));
  prims.push(RR(726, 38, Math.max(11, 172 * frac), 11, 5, urgent ? '#ff5e5e' : '#4ad8c8'));
  // Mistake dots.
  prims.push(T(928, 18, 'MISSES', 13, '#b8a8e8', 'left'));
  for (let i = 0; i < MAX_MISTAKES; i++) {
    const dx = 930 + i * 17;
    if (i < state.mistakes) {
      prims.push(C(dx, 42, 6.6, '#e84a4a'));
      prims.push(L(dx - 3, 39, dx + 3, 45, 2, '#ffffff'));
      prims.push(L(dx + 3, 39, dx - 3, 45, 2, '#ffffff'));
    } else {
      prims.push(Ring(dx, 42, 5.8, 2, '#6a5a9e'));
    }
  }
  // Score.
  prims.push(T(1100, 18, 'SCORE', 13, '#b8a8e8'));
  prims.push(T(1100, 42, String(state.score), 25, '#ffd95e'));
  // Hint button.
  const hb = HINT_BUTTON;
  const hintOn = state.hintsLeft > 0 && state.screen === 'play';
  prims.push(RR(hb.x, hb.y, hb.w, hb.h, 11, hintOn ? '#2e6e8c' : '#33265c'));
  prims.push(RRS(hb.x, hb.y, hb.w, hb.h, 11, 2.2, hintOn ? '#7ad8f0' : '#55487e'));
  prims.push(T(hb.x + hb.w / 2, hb.y + hb.h / 2 + 1, 'HINT x' + state.hintsLeft, 19,
    hintOn ? '#eafcff' : '#8a7ab8'));
}

function panels(prims, state) {
  const labels = ['ORIGINAL', 'THE TWIN'];
  for (let side = 0; side < 2; side++) {
    const px = PANEL_X[side];
    prims.push(RR(px - 5, PANEL_Y - 5, PANEL_W + 10, PANEL_H + 10, 8, '#8a5a34'));
    prims.push(RR(px - 5, PANEL_Y - 5, PANEL_W + 10, PANEL_H + 10, 8, '#000000', 0));
    const scene = buildScene(state.level, side);
    for (const prim of scene.prims) prims.push(translate(prim, px, PANEL_Y));
    // Panel label chip.
    const lw = textWidth(labels[side], 13) + 22;
    prims.push(RR(px + 8, PANEL_Y + 8, lw, 24, 7, '#170f30', 0.82));
    prims.push(T(px + 8 + lw / 2, PANEL_Y + 21, labels[side], 13, '#ffe9b8'));
  }
  // Found markers ringed on BOTH panels.
  const diffs = diffsOf(state);
  diffs.forEach((d, i) => {
    if (!state.found[i]) return;
    const r = Math.max(23, Math.min(37, d.r - 5));
    for (let side = 0; side < 2; side++) {
      foundMarker(prims, PANEL_X[side] + d.x, PANEL_Y + d.y, r);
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
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + state.pulse * 2;
        prims.push(C(cx + Math.cos(ang) * 42, cy + Math.sin(ang) * 42, 3.6, '#ffe98a', a));
      }
      prims.push(T(cx, cy - 48, '+100', 20, '#ffe98a'));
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
  prims.push(T(FRAME_W / 2, 138, title, 40, titleColor));
}

function overlayButton(prims, label) {
  const b = OVERLAY_BUTTON;
  prims.push(RR(b.x, b.y, b.w, b.h, 13, '#e08a2e'));
  prims.push(RRS(b.x, b.y, b.w, b.h, 13, 2.6, '#ffd95e'));
  prims.push(T(b.x + b.w / 2, b.y + b.h / 2 + 1, label, 22, '#33190a'));
}

function overlay(prims, state) {
  const level = LEVELS[state.level];
  if (state.screen === 'title') {
    overlayCard(prims, 'TWIN NIGHT MARKET', '#ffe9b8');
    prims.push(T(FRAME_W / 2, 176, 'SPOT THE DIFFERENCE', 22, '#ffb03a'));
    prims.push(T(FRAME_W / 2, 214, 'Two markets, near as twins. Click every change', 17, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 238, 'you spot - on either picture. Wrong clicks cost', 17, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 262, '5 seconds. Eight misses and the guards shoo you.', 17, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 298, 'LEVEL 1: 5 CHANGES    LEVEL 2: 7    LEVEL 3: 9', 16, '#7ad8f0'));
    prims.push(T(FRAME_W / 2, 326, 'MOUSE OR ARROWS + ENTER - H HINT - P PAUSE - M MUTE', 14, '#b8a8e8'));
    overlayButton(prims, 'START THE HUNT');
  } else if (state.screen === 'levelDone') {
    const next = LEVELS[state.level + 1];
    overlayCard(prims, 'LEVEL CLEAR!', '#7ae8a8');
    prims.push(T(FRAME_W / 2, 188, level.tag + ' - ' + level.name + ' SOLVED', 20, '#ffe9b8'));
    prims.push(T(FRAME_W / 2, 228, 'TIME BONUS  +' + state.levelBonus, 19, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 260, 'SCORE  ' + state.score, 24, '#ffd95e'));
    prims.push(T(FRAME_W / 2, 302, 'NEXT: ' + next.tag + ' - ' + next.name, 18, '#7ad8f0'));
    prims.push(T(FRAME_W / 2, 328, next.blurb.toUpperCase(), 14, '#b8a8e8'));
    overlayButton(prims, 'NEXT LEVEL');
  } else if (state.screen === 'win') {
    overlayCard(prims, 'MARKET MASTER!', '#ffd95e');
    prims.push(C(FRAME_W / 2, 212, 42, '#e08a2e'));
    prims.push(Ring(FRAME_W / 2, 212, 42, 4, '#ffd95e'));
    prims.push(T(FRAME_W / 2, 214, finalGrade(state), 52, '#33190a'));
    prims.push(T(FRAME_W / 2, 282, 'ALL 21 DIFFERENCES FOUND', 19, '#7ae8a8'));
    prims.push(T(FRAME_W / 2, 312, 'SCORE ' + state.score + '   MISSES ' + state.totalMistakes +
      '   HINTS ' + state.hintsUsed, 17, '#e8e0ff'));
    overlayButton(prims, 'PLAY AGAIN');
  } else if (state.screen === 'lose') {
    overlayCard(prims, 'SHOOED AWAY!', '#ff7a7a');
    prims.push(T(FRAME_W / 2, 196, state.loseReason.toUpperCase(), 16, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 240, 'FOUND ' + foundCount(state) + ' OF ' + diffsOf(state).length +
      ' ON ' + level.tag, 20, '#ffe9b8'));
    prims.push(T(FRAME_W / 2, 282, 'SCORE  ' + state.score, 24, '#ffd95e'));
    prims.push(T(FRAME_W / 2, 322, 'THE TWIN MARKET KEEPS ITS SECRETS - FOR NOW', 14, '#b8a8e8'));
    overlayButton(prims, 'TRY THIS LEVEL AGAIN');
  } else if (state.screen === 'paused') {
    overlayCard(prims, 'PAUSED', '#ffe9b8');
    prims.push(T(FRAME_W / 2, 210, 'THE LANTERNS WAIT FOR YOU', 18, '#e8e0ff'));
    prims.push(T(FRAME_W / 2, 252, remainingCount(state) + ' DIFFERENCES STILL HIDING', 18, '#7ad8f0'));
    overlayButton(prims, 'KEEP HUNTING');
  }
}

export function buildFrame(state) {
  const prims = [];
  prims.push(G(0, 0, FRAME_W, FRAME_H, '#1d1438', '#0d0820'));
  panels(prims, state);
  hud(prims, state);
  if (state.screen === 'play') messagePill(prims, state);
  if (state.screen !== 'play') overlay(prims, state);
  return prims;
}
