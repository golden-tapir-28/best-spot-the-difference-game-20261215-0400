// Twin Night Market — pure game state and rules. No DOM here, so the logic
// can be unit-tested in Node and driven by the screenshot renderer.
import {
  LEVELS, MAX_MISTAKES, MISTAKE_TIME_PENALTY,
  MISTAKE_POINTS, HINT_POINTS, findPoints, gradeFor,
} from './config.js';
import { LEVEL_DIFFS } from './scene.js';

export function createGame() {
  return {
    screen: 'title', // title | play | paused | levelDone | win | lose
    level: 0,
    found: [],
    mistakes: 0,
    totalMistakes: 0,
    totalFound: 0,
    hintsLeft: 0,
    hintsUsed: 0,
    score: 0,
    levelStartScore: 0,
    timeLeft: 0,
    timeUsed: 0,
    totalTimeUsed: 0,
    levelBonus: 0,
    streak: 0, // consecutive finds without a miss
    bestStreak: 0,
    lastPoints: 0,
    loseReason: '',
    message: '',
    messageT: 0,
    hintDiff: -1,
    hintT: 0,
    flash: null, // {panel, x, y, t, kind: 'found'|'miss'}
    particles: [], // {panel, x, y, vx, vy, t, life, r, c, confetti}
    rngState: 123456789,
    cursor: { panel: 0, x: 304, y: 196, active: false },
    muted: false,
    pulse: 0,
  };
}

// Small deterministic LCG for particles, so screenshot states reproduce.
function rand(state) {
  state.rngState = (Math.imul(state.rngState, 1103515245) + 12345) >>> 0;
  return state.rngState / 4294967296;
}

const SPARK_COLORS = ['#ffe98a', '#ffb03a', '#ff7a9c', '#4ad8c8', '#fff6d8'];

function burst(state, x, y) {
  for (let panel = 0; panel < 2; panel++) {
    for (let i = 0; i < 16; i++) {
      const ang = rand(state) * Math.PI * 2;
      const speed = 34 + rand(state) * 86;
      state.particles.push({
        panel, x, y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 46,
        t: 0, life: 0.65 + rand(state) * 0.5,
        r: 2 + rand(state) * 2.6,
        c: SPARK_COLORS[Math.floor(rand(state) * SPARK_COLORS.length)],
        confetti: false,
      });
    }
  }
}

function confetti(state) {
  for (let i = 0; i < 110; i++) {
    state.particles.push({
      panel: -1, // frame coordinates
      x: rand(state) * 1280,
      y: -20 - rand(state) * 260,
      vx: (rand(state) - 0.5) * 46,
      vy: 52 + rand(state) * 78,
      t: 0, life: 3.4 + rand(state) * 2.2,
      r: 3 + rand(state) * 3.4,
      c: SPARK_COLORS[Math.floor(rand(state) * SPARK_COLORS.length)],
      confetti: true,
      spin: rand(state) * 6.28,
    });
  }
}

export function diffsOf(state) {
  return LEVEL_DIFFS[state.level];
}

export function foundCount(state) {
  return state.found.filter(Boolean).length;
}

export function remainingCount(state) {
  return diffsOf(state).length - foundCount(state);
}

// Finds as a share of all marks made, as a whole percent.
export function accuracy(state) {
  const marks = state.totalFound + state.totalMistakes;
  if (marks === 0) return 100;
  return Math.round((state.totalFound / marks) * 100);
}

export function startLevel(state, levelIdx) {
  const level = LEVELS[levelIdx];
  state.level = levelIdx;
  state.found = diffsOf(state).map(() => false);
  state.mistakes = 0;
  state.hintsLeft = level.hints;
  state.timeLeft = level.timeLimit;
  state.timeUsed = 0;
  state.levelBonus = 0;
  state.streak = 0;
  state.hintDiff = -1;
  state.hintT = 0;
  state.flash = null;
  state.message = level.blurb;
  state.messageT = 3.2;
  state.levelStartScore = state.score;
  state.screen = 'play';
}

export function startGame(state) {
  state.score = 0;
  state.totalMistakes = 0;
  state.totalFound = 0;
  state.hintsUsed = 0;
  state.totalTimeUsed = 0;
  state.bestStreak = 0;
  state.particles = [];
  startLevel(state, 0);
}

// A click (or keyboard mark) at panel coordinates. Returns an event name the
// caller turns into sound: 'found' | 'miss' | 'levelDone' | 'win' | 'lose'
// | 'ignored'.
export function markAt(state, panel, x, y) {
  if (state.screen !== 'play') return 'ignored';
  const diffs = diffsOf(state);
  let best = -1;
  let bestDist = Infinity;
  diffs.forEach((d, i) => {
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist <= d.r && dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  });
  if (best >= 0 && state.found[best]) return 'ignored'; // already ringed
  if (best >= 0) {
    state.found[best] = true;
    state.totalFound += 1;
    const points = findPoints(state.streak);
    state.lastPoints = points;
    state.score += points;
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    const combo = state.streak >= 2 ? '  COMBO x' + state.streak + '!' : '';
    state.message = 'FOUND — ' + diffs[best].label + '  +' + points + combo;
    state.messageT = 2.6;
    state.flash = { panel, x: diffs[best].x, y: diffs[best].y, t: 0.9, kind: 'found' };
    burst(state, diffs[best].x, diffs[best].y);
    if (state.hintDiff === best) {
      state.hintDiff = -1;
      state.hintT = 0;
    }
    if (remainingCount(state) === 0) {
      state.levelBonus = Math.ceil(state.timeLeft) * 2;
      state.score += state.levelBonus;
      state.totalTimeUsed += state.timeUsed;
      state.screen = state.level === LEVELS.length - 1 ? 'win' : 'levelDone';
      confetti(state);
      return state.screen === 'win' ? 'win' : 'levelDone';
    }
    return 'found';
  }
  state.mistakes += 1;
  state.totalMistakes += 1;
  state.streak = 0;
  state.score = Math.max(0, state.score - MISTAKE_POINTS);
  state.timeLeft = Math.max(0, state.timeLeft - MISTAKE_TIME_PENALTY);
  state.message = 'NOT THERE — ' + MISTAKE_TIME_PENALTY + ' SECONDS GONE';
  state.messageT = 2.2;
  state.flash = { panel, x, y, t: 0.8, kind: 'miss' };
  if (state.mistakes >= MAX_MISTAKES) {
    state.loseReason = 'Eight wrong guesses — the market guards shoo you away.';
    state.screen = 'lose';
    return 'lose';
  }
  if (state.timeLeft <= 0) {
    state.loseReason = 'The lanterns dimmed before you found them all.';
    state.screen = 'lose';
    return 'lose';
  }
  return 'miss';
}

export function useHint(state) {
  if (state.screen !== 'play' || state.hintsLeft <= 0) return 'ignored';
  const open = diffsOf(state).map((d, i) => i).filter((i) => !state.found[i]);
  if (open.length === 0) return 'ignored';
  // Hint at the unfound difference nearest the middle of the scene first:
  // generous, but the ring only narrows the search to a neighbourhood.
  open.sort((a, b) => {
    const da = Math.hypot(diffsOf(state)[a].x - 304, diffsOf(state)[a].y - 196);
    const db = Math.hypot(diffsOf(state)[b].x - 304, diffsOf(state)[b].y - 196);
    return da - db;
  });
  state.hintDiff = open[0];
  state.hintT = 2.8;
  state.hintsLeft -= 1;
  state.hintsUsed += 1;
  state.score = Math.max(0, state.score - HINT_POINTS);
  state.message = 'HINT — SEARCH INSIDE THE BLUE RING  -' + HINT_POINTS;
  state.messageT = 2.6;
  return 'hint';
}

export function tick(state, dt) {
  state.pulse += dt;
  if (state.messageT > 0) state.messageT = Math.max(0, state.messageT - dt);
  if (state.hintT > 0) {
    state.hintT = Math.max(0, state.hintT - dt);
    if (state.hintT === 0) state.hintDiff = -1;
  }
  if (state.flash) {
    state.flash.t -= dt;
    if (state.flash.t <= 0) state.flash = null;
  }
  if (state.particles.length) {
    for (const p of state.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.confetti ? 26 : 190) * dt;
      if (p.confetti) p.x += Math.sin(state.pulse * 3 + p.spin) * 22 * dt;
    }
    state.particles = state.particles.filter((p) => p.t < p.life && p.y < 520);
  }
  if (state.screen !== 'play') return 'none';
  state.timeLeft -= dt;
  state.timeUsed += dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.loseReason = 'The lanterns dimmed before you found them all.';
    state.screen = 'lose';
    return 'lose';
  }
  return 'none';
}

// The overlay button / Enter key, per screen. Returns an event name.
export function advance(state) {
  if (state.screen === 'title' || state.screen === 'win') {
    startGame(state);
    return 'start';
  }
  if (state.screen === 'levelDone') {
    startLevel(state, state.level + 1);
    return 'start';
  }
  if (state.screen === 'lose') {
    state.score = state.levelStartScore;
    startLevel(state, state.level);
    return 'start';
  }
  if (state.screen === 'paused') {
    state.screen = 'play';
    return 'resume';
  }
  return 'ignored';
}

export function togglePause(state) {
  if (state.screen === 'play') {
    state.screen = 'paused';
    return 'pause';
  }
  if (state.screen === 'paused') {
    state.screen = 'play';
    return 'resume';
  }
  return 'ignored';
}

export function finalGrade(state) {
  return gradeFor(state.score, state.totalMistakes, state.hintsUsed);
}
