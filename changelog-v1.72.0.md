# v1.72.0 (21 Dec 2026): Dunk Dash course 3 "Lighthouse Siege" (solo vs bots, greybox)

Yash's idea + council (Project doc `claude/council-course3-redesign.md`): the straight climb becomes a spiral round a hollow
lighthouse; the throwers are INSIDE it. Target picture: Yash's ChatGPT lighthouse render.

## The runner
- `shared/climb.js`: the same runner rules (walk / Shift sprint, hold Space = hold on, W pull up, A/D along an edge, rope,
  dive) on a new route of 20 foam slabs (`BLOCKS`, bottoms `y0` = top - 1.2, beams 0.4) from 6 m to the 22.4 m top
  platform: grab steps, two gaps, three stepping pillars (0.8 m hops), two narrow beams (1 m wide, 4 m long; a hit can
  shove you off), two rest ledges (checkpoints), then the rope off the top to the landing pad (s 59-65). No flat stretch
  longer than 4 m (except the top platform's run-up).
- The route is bent round the lighthouse: course coordinates (s, x, y) as before, `wrap()` turns them into the world
  (radius `R_PATH` 12.5 m, about 2/3 of a turn up to `S_EXIT` 51, then straight on for the rope and pad);
  `toCourse()` goes back (for stones against blocks); `frameAt()` gives the route direction.
- `pushOut` ignores a slab above your head (blocks are slabs on poles now).

## The throwers (inside the lighthouse)
- Lighthouse wall radius 3.5 m (`LH_R`), blocks stones up to 28 m (`LH_TOP`): cover. Inside stairs (a helix) from 3 m at
  3.2 m/s (`STAIR_*`); five balconies at 8.5 / 11.5 / 14.5 / 17.5 / 20.5 m, each facing the stretch of route at its height,
  plus the top gallery (24.5 m) facing the rope and pad (`balconies()`).
- W/S (phone: the stick) up and down the stairs; one tap walks on to the next door; stopping at a door = out on that
  balcony (`stepThrower`). Out there: pick up a stone from the pile (0.8 s, `PICK_T`), carry ONE, wind up, throw.
  Piles are shared by everyone on that balcony: 10 each, 6 on the top gallery; every pile refills when the runner falls
  into the pool. Still one stone in the air per thrower (v1.71.1). Misses are counted per thrower (for the Butterfingers
  award, not built yet).
- Stones fly in world coordinates (`st.p`, `st.v`) and stop at the lighthouse wall, on blocks and in the water.
  Balcony to route: 8-10 m (test).
- Bot throwers pick the balcony that sees the runner (or will soon), has stones, is near the runner's height and has
  fewer throwers, run the stairs to it and throw (`pickBalcony`, `botThrower`); bot runner unchanged except lining up on
  narrow beams.
- Bot sweeps (5 bot throwers, 10 seeds): every round finishes; about 3 hits per climb on Easy, 5 on Normal and Hard
  (one every 5-6 s), mean climb 27-30 s for the bot runner.

## On screen (`client/climb-view.js`, `client/bridge.js`)
- Bent foam slabs (a box bent along the route), yellow grab edges, poles to the water, the lighthouse (striped wall, lamp
  room, roof), half-round balconies (about 70 degrees each) with rails, doors and stone piles that shrink stone by stone,
  the top gallery ring, the inside stairs, the rope gantry, the FINISH pad.
- Runner camera follows the bent route from a little outside it, so the lighthouse and its balconies stay in view.
- Thrower camera: out on a balcony from just inside the door (the wall is invisible from inside), facing the runner when
  you step out; on the stairs from outside with the wall see-through. Close name tags hidden.
- HUD: stone in hand / picking up, the pile on this balcony, "on the stairs", "you can't see the runner from here",
  "PILE EMPTY! WHO WASTED THE STONES?!". Phones: throwers get the stick (stairs) and PULL.
- Help text updated.

## Tests
- `tests/climb.mjs` 14: layout (gaps, pillars, beams, no long flat walk), the spiral (course <-> world both ways, 2/3 turn,
  8-10 m from balconies, the wall blocks the view), every balcony reaches what it sees, the stairs / doors / one tap to the
  next balcony / pick-up / shared pile / refill, the wall stops stones, plus the earlier runner, rope and head-hit tests.
- Full suite 379/379. Browser checked in headless Chrome (runner and thrower views); not on a real phone or GPU.

## Not in this build
- "WHO WASTED IT?!" quick chat, Butterfingers award, friends' rooms, the lap, the art pass.
