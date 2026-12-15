# Twin Night Market — Spot the Difference

[![make.fun](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![make.fun rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/golden-tapir-28/best-spot-the-difference-game-20261215-0400/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![make.fun reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/golden-tapir-28/best-spot-the-difference-game-20261215-0400/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)

Entry for [make.fun — Make the best spot the difference game](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400).

Two night markets stand side by side, near as twins — the same lantern
stalls, fruit piles, string lights, ferris wheel and moon. But the twin is
not quite identical. Hunt every change before the lanterns dim: a moon
turned orange, a kite flipped around, a price tag quietly repriced, a dog
that wandered off, a tower clock telling a different time.

## How to play

- **Click** a difference on either picture — a gold ring marks it on both,
  with a burst of sparks. A ring follows your mouse so you can line up a
  mark before committing.
- **Chain finds for combo bonuses**: consecutive finds pay +110, +120 …
  up to +150 each, with a combo badge straddling the two pictures and a
  chime that climbs the scale as your streak grows. A miss breaks the chain.
- Wrong clicks cost 5 seconds and a miss; eight misses and the market
  guards shoo you away. The clock is always ticking down.
- **H** or the HINT button rings the neighbourhood of one hiding change
  (limited per level, −40 points).
- **Arrow keys / WASD + Enter** move a keyboard cursor and mark with it;
  **Tab** switches picture. **P** pauses, **R** restarts the level,
  **M** mutes.
- **Five levels** from golden dusk to grand festival — Lantern Row (5 bold
  changes), Plum Dusk (7), Midnight Fair (9), Firework Night (11) and
  Grand Festival (13) — 45 differences in all, each level with its own
  palette and the last two under animated fireworks. Leftover time pays a
  bonus, and the final screen grades you D to S with accuracy, best combo
  and total time under a shower of confetti.

## What's inside

- The whole scene is drawn procedurally in code — gradient sky, twinkling
  stars, a shooting star, kite, hot-air balloon, ferris wheel with chasing
  rim bulbs, clock tower, three striped stalls (BUAH, PASAR, KAIN) with
  price tags, a menu board, bunting, hanging chilies, a wind chime, shirts
  on a rail, a street musician under a parasol, a girl with an ice cream,
  two cats, a dog, a signpost and drifting fireflies — no image or audio
  assets.
- The market is alive: stars twinkle, lanterns flicker, birds flap,
  fireflies drift, puddles shimmer and fireworks bloom. Both panels share
  one animation clock, so motion never creates a false difference.
- Differences come in many kinds: colour changes, vanished or extra
  objects, a slid crate, a bigger balloon, a mirrored kite, count changes
  (a candle jar, a lantern), text changes (5K → 9K, KOPI → SUSU), a path
  lantern switched off, pattern changes (stripes → spots), a tilted sign
  and changed clock hands.
- Seeded RNG makes every level's market reproducible; the twin differs
  only by the level's mutation list.
- Synthesized WebAudio: pentatonic find chimes that climb with your combo
  streak, a miss buzz, hint shimmer, level and win jingles.
- Source split by job: `config` (layout + levels), `random` (seeded RNG),
  `scene` (the market painter + differences), `game` (pure rules, combo,
  particles), `frame` (HUD, markers, overlays as primitives), `draw`
  (canvas painter), `audio`, `main` (DOM wiring). Screenshots are true
  renders of the same primitive list the browser paints.

Run locally with `node serve.ts`, then open http://localhost:8080.
Hand in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

MIT licensed.
