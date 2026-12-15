// Twin Night Market — DOM wiring: canvas, mouse, keyboard, sound, loop.
// All rules live in game.js; all drawing is frame.js primitives.
import { FRAME_W, FRAME_H, PANEL_W, PANEL_H, PANEL_X, PANEL_Y, HINT_BUTTON, OVERLAY_BUTTON } from './config.js';
import { createGame, startLevel, markAt, useHint, tick, advance, togglePause } from './game.js';
import { buildFrame } from './frame.js';
import { paintPrims } from './draw.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const state = createGame();
const sound = new SoundBank();
// Show level 1 behind the title card so the market is visible at once.
startLevel(state, 0);
state.screen = 'title';
state.message = '';
state.messageT = 0;

function playEvent(event) {
  if (event === 'found') sound.find(state.streak);
  else if (event === 'miss') sound.miss();
  else if (event === 'hint') sound.hint();
  else if (event === 'levelDone') { sound.find(state.streak); sound.levelClear(); }
  else if (event === 'win') { sound.find(state.streak); sound.win(); }
  else if (event === 'lose') sound.lose();
  else if (event === 'start' || event === 'resume') sound.click();
}

function framePoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * FRAME_W,
    y: ((event.clientY - rect.top) / rect.height) * FRAME_H,
  };
}

function inside(pt, box) {
  return pt.x >= box.x && pt.x <= box.x + box.w && pt.y >= box.y && pt.y <= box.y + box.h;
}

canvas.addEventListener('click', (event) => {
  sound.ensure();
  const pt = framePoint(event);
  if (state.screen !== 'play') {
    if (inside(pt, OVERLAY_BUTTON)) playEvent(advance(state));
    return;
  }
  if (inside(pt, HINT_BUTTON)) {
    playEvent(useHint(state));
    return;
  }
  for (let side = 0; side < 2; side++) {
    const lx = pt.x - PANEL_X[side];
    const ly = pt.y - PANEL_Y;
    if (lx >= 0 && lx <= PANEL_W && ly >= 0 && ly <= PANEL_H) {
      state.cursor.active = false;
      playEvent(markAt(state, side, lx, ly));
      return;
    }
  }
});

// A soft ring follows the mouse over either picture, so players can line
// up a mark before committing to the click.
canvas.addEventListener('mousemove', (event) => {
  if (state.screen !== 'play') return;
  const pt = framePoint(event);
  for (let side = 0; side < 2; side++) {
    const lx = pt.x - PANEL_X[side];
    const ly = pt.y - PANEL_Y;
    if (lx >= 0 && lx <= PANEL_W && ly >= 0 && ly <= PANEL_H) {
      state.cursor.panel = side;
      state.cursor.x = lx;
      state.cursor.y = ly;
      state.cursor.active = true;
      return;
    }
  }
});

const MOVE_KEYS = {
  ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16],
  a: [-16, 0], d: [16, 0], w: [0, -16], s: [0, 16],
};

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'Tab') {
    event.preventDefault();
    state.cursor.panel = 1 - state.cursor.panel;
    state.cursor.active = true;
    return;
  }
  if (MOVE_KEYS[key] && state.screen === 'play') {
    event.preventDefault();
    sound.ensure();
    const [dx, dy] = MOVE_KEYS[key];
    state.cursor.active = true;
    state.cursor.x = Math.max(8, Math.min(PANEL_W - 8, state.cursor.x + dx));
    state.cursor.y = Math.max(8, Math.min(PANEL_H - 8, state.cursor.y + dy));
    return;
  }
  if (key === 'Enter' || key === ' ') {
    event.preventDefault();
    sound.ensure();
    if (state.screen !== 'play') playEvent(advance(state));
    else if (state.cursor.active) playEvent(markAt(state, state.cursor.panel, state.cursor.x, state.cursor.y));
    return;
  }
  if (key === 'h' || key === 'H') {
    sound.ensure();
    playEvent(useHint(state));
  } else if (key === 'p' || key === 'P' || key === 'Escape') {
    playEvent(togglePause(state));
  } else if (key === 'm' || key === 'M') {
    state.muted = !state.muted;
    sound.muted = state.muted;
    state.message = state.muted ? 'SOUND OFF' : 'SOUND ON';
    state.messageT = 1.6;
  } else if (key === 'r' || key === 'R') {
    if (state.screen === 'play' || state.screen === 'paused' || state.screen === 'lose') {
      state.score = state.levelStartScore;
      startLevel(state, state.level);
      sound.click();
    }
  }
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const event = tick(state, dt);
  if (event !== 'none') playEvent(event);
  ctx.setTransform(canvas.width / FRAME_W, 0, 0, canvas.height / FRAME_H, 0, 0);
  paintPrims(ctx, buildFrame(state));
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
