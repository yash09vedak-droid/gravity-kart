# v1.71.0 (21 Dec 2026): Dunk Dash course 3, Climb + stones + rope swing (solo vs bots, greybox); walk by default

Includes v1.70.6 (Gravity Karts online landing text). Design agreed with Yash: Project doc `claude/course3-climb-swing.md`.

## Controls (all Dunk Dash runners)
- W walks, **hold Shift to sprint** (was: W ran, Shift+W walked). `myInput` in `client/bridge.js`; hints and How to play text updated.
  Phones unchanged (small push walks, full push sprints).

## Course 3: Climb (menu: Course > Climb)
- `shared/climb.js` (sim, no drawing): `BLOCKS` = 13 foam towers from the 6 m start pad to the 22.4 m top platform (two gaps
  over the pool, blocks offset left and right, rest ledges = checkpoints), then an 8 m gap with a rope (`ROPE_S` 31.5,
  `ROPE_Y` 29, `ROPE_LEN` 6.5) to the landing pad (top 20.4 m, the finish). Time limit 90 s.
- Runner (`moveClimber`): walk/sprint/jump/double tap dive as on the bridge, over blocks of different heights (`supportAt`,
  `pushOut`; a block you come down onto is a floor). **Hold Space = hold on**: in the air for at least `GRAB_DELAY` 0.12 s
  (a quick tap is just a jump), an edge in front of your hands is caught (`ledgeInReach`; under `MANTLE` 1.0 m above the
  feet = quick climb over). Hanging: W pulls up (`PULL_T` 0.55 s), A/D along the edge, S or letting go of Space drops you
  onto whatever is below. No stamina. Hard landings (over 9 m/s) stagger. Pool = back to the last rest ledge.
- Rope: catch it in the air holding Space (`ropeInReach`); W/S pump (`PUMP` 1.3 rad/s^2), let go of Space to fly with the
  swing's speed; double tap in the air = dive. Sprint + jump reaches the rope; walk + jump does not (walk + jump + dive does).
  In the air you keep your momentum (only S slows you).
- Stones: towers in the pool on both sides (`SPOTS`, 10, each higher than the last), bucket of 6. Aim with the mouse, hold
  to wind up (0.45 s), let go to throw (15 m/s). Runner passes your tower or bucket empty: E (phone: LIFT) rides the rope
  lift to the next free tower (full bucket). Body hit: stagger, or drop if hanging (on the rope: a shake). Head hit: dizzy
  1.6 s (no pull-up, no pumping, half speed, stars). A second head hit while dizzy or within 6 s knocks you off.
  Points: hit +1, knock into the pool +3; runner points as on the other courses. Buckets refill when the runner falls in.
- Bots: runner bot follows the blocks (line up, step/jump/grab, pull up after a moment, run and jump the gaps holding on,
  back up for a run at the rope, pump in time with the swing, let go when the landing looks right, dive if short);
  thrower bot leads the runner, aims at the head 25-45% of the time.
  Sweeps (4 bot throwers, 10 seeds): every round finishes; mean 23.5 s easy, 24 s normal, 29 s hard; about 30% of stones hit.
- Look (`client/climb-view.js`, greybox): instanced foam towers with yellow grab edges and blue checkpoint lines, the rope
  on a gantry, the green landing pad with a FINISH sign, the throwers' towers with buckets and lift lines, tumbling stones,
  aim dots, dizzy stars. `client/bridge.js`: hanging / pull-up / rope poses, climb camera, HUD (stones left, LIFT), events.
  `buildWorld` skips the bridge, gate and tubes for this course.
- Test hook: `/bridge?peek` adds `__bbbPeek()` (returns the match) for browser checks.
- Tests: `tests/climb.mjs` (11). Full suite 376/376.

## Not in this build
- Course 3 in the lap (Lap is still Bridge + Wrecking Run), online rooms, art pass (models, foam textures, sounds of its own).
- Not seen on a real phone or a real GPU (checked in headless Chrome only).
