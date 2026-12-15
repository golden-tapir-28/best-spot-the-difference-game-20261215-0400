// Twin Night Market — layout constants and level table.
// The whole frame is 1280x480: a HUD bar on top, two scene panels below.
export const FRAME_W = 1280;
export const FRAME_H = 480;
export const PANEL_W = 608;
export const PANEL_H = 392;
export const PANEL_Y = 70;
export const PANEL_X = [16, 656]; // left panel, right panel
export const HINT_BUTTON = { x: 1152, y: 8, w: 112, h: 42 };
export const OVERLAY_BUTTON = { x: 490, y: 356, w: 300, h: 52 };
export const MAX_MISTAKES = 8;
export const MISTAKE_TIME_PENALTY = 5; // seconds off the clock
export const FIND_POINTS = 100;
export const MISTAKE_POINTS = 25;
export const HINT_POINTS = 40;

export const LEVELS = [
  {
    name: 'LANTERN ROW',
    tag: 'LEVEL 1',
    seed: 1103,
    timeLimit: 120,
    hints: 3,
    palette: 0,
    blurb: 'Five bold changes hide in the lantern row.',
  },
  {
    name: 'PLUM DUSK',
    tag: 'LEVEL 2',
    seed: 2207,
    timeLimit: 150,
    hints: 2,
    palette: 1,
    blurb: 'Seven quieter changes as the plum dusk deepens.',
  },
  {
    name: 'MIDNIGHT FAIR',
    tag: 'LEVEL 3',
    seed: 3313,
    timeLimit: 180,
    hints: 2,
    palette: 2,
    blurb: 'Nine sly changes at the midnight fair. Good eyes!',
  },
];

export function gradeFor(score, mistakes, hintsUsed) {
  if (score >= 2600 && mistakes <= 3) return 'S';
  if (score >= 2200) return 'A';
  if (score >= 1700) return 'B';
  if (score >= 1200) return 'C';
  return 'D';
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
