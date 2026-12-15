# Twin Night Market — Spot the Difference

[![make.fun](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![make.fun rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/golden-tapir-28/best-spot-the-difference-game-20261215-0400/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![make.fun reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/golden-tapir-28/best-spot-the-difference-game-20261215-0400/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)

Entry for [make.fun — Make the best spot the difference game](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400).

Two night markets stand side by side, near as twins — the same lantern
stalls, fruit piles, string lights, ferris wheel and moon. But the twin is
not quite identical. Hunt every change before the lanterns dim: a moon
turned orange, a cat slipped away, a bulb gone dark, a jar that was never
there.

## How to play

- **Click** a difference on either picture — a gold ring marks it on both.
- Wrong clicks cost 5 seconds and a miss; eight misses and the market
  guards shoo you away. The clock is always ticking down.
- **H** or the HINT button rings the neighbourhood of one hiding change
  (limited per level, −40 points).
- **Arrow keys / WASD + Enter** move a keyboard cursor and mark with it;
  **Tab** switches picture. **P** pauses, **R** restarts the level,
  **M** mutes.
- Three levels of rising difficulty: Lantern Row (5 bold changes),
  Plum Dusk (7 quieter ones), Midnight Fair (9 sly ones). Finds score
  100, leftover time pays a bonus, and the final grade runs D to S.

## What's inside

- The whole scene is drawn procedurally in code — gradient sky, ferris
  wheel, three striped stalls (BUAH, PASAR, KAIN), hanging lanterns,
  string lights, people, a cat, a balloon — no image or audio assets.
- Seeded RNG makes every level's market reproducible; the twin differs
  only by the level's mutation list (colour changes, vanished objects,
  an extra jar, a slid crate, a faded crater…).
- Synthesized WebAudio: pentatonic find chimes that climb as you hunt,
  a miss buzz, hint shimmer, level and win jingles.
- Source split by job: `config` (layout + levels), `random` (seeded RNG),
  `scene` (the market painter + differences), `game` (pure rules),
  `frame` (HUD, markers, overlays as primitives), `draw` (canvas
  painter), `audio`, `main` (DOM wiring). Screenshots are true renders
  of the same primitive list the browser paints.

Run locally with `node serve.ts`, then open http://localhost:8080.
Hand in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

MIT licensed.
