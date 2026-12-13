# v1.51.0: Wrecking Run (course 2 of the Hexagon Gauntlet), 13 Dec 2026

Built on v1.50.3 (`4b9b932`). Solo vs bots, greybox look. Designs: Project docs `claude/course2-wrecking-run.md`, `claude/ninja-course-design.md`.

## What's new
- **Bridge Basket Blast menu:** new row **Course: Bridge | Wrecking Run**. Play with Friends still plays the Bridge.
- **Wrecking Run:** a 40 m path over the pool, 8 foam wrecking balls on ropes from yellow gantries, alternating left and right.
  - Every attacker holds a ball pulled out to the side with both hands and lets go **once**. No reload.
  - After letting go they climb down and **run along their own side** (fixed sides) to the next free ball. Attackers run a bit faster than the runner (4.0 vs 3.4 m/s).
  - **Any touch** of a moving ball knocks the runner into the pool in the direction the ball was going; they restart at the start. Used balls are **not** reset.
  - A missed ball **keeps swinging** and stays dangerous until it is winched up (9 s). Below 1.5 m/s it only nudges.
  - **Curve:** mouse or A/D (phone: drag) pushes the ball along the path as you let go, so it swings round in a curve and crosses up to about 2 m from its station. An orange ring, seen only by the thrower, shows where it will cross.
  - Runner: same controls as the bridge, plus **T** (phone: 😜 button) to taunt. Bluff by stepping in and out.
  - 60 s limit. Scoring: knock-off = 3 to the thrower; runner finish = 10 + 1 per 2 s left; otherwise 1 per 10% crossed.
  - Bots: attackers run to the next free ball, wait for the runner to commit and lead them (easy bots are fooled more and aim worse); runner bots bait at the edge of a ball's reach, react to throws, and sometimes commit to a dash.
- Timer now shows minutes (01:00).

## Files
- `shared/wrecking.js` (new): simulation (spherical pendulum, stations, attackers, hits, bots, scoring). No drawing.
- `shared/bridge.js`: `moveRunner` is now exported (reused by Wrecking Run). No behaviour change.
- `client/wrecking-view.js` (new): gantries, towers, balls and ropes, attackers, aim ring, attacker cameras.
- `client/bridge.js`: course choice, Wrecking Run inputs, events, sounds, HUD hints, camera hook.
- `client/bridge.html`: Course row, taunt button, how-to text.
- `tests/wrecking.mjs` (new, 13 tests).

## Tests
- `wrecking.mjs` 13/13, `bridge.mjs` 22/22, `bridge-online.mjs` 9/9, `buddy-physics.mjs` 9/9, `hud-layout.mjs` 6/6, `lobby.mjs` 10/10, `core-api.mjs` 6/6. `vite build` OK.
- Browser (headless, desktop 1280x720 and 960x540): menu, attacker on platform and walkway, used balls winched up, results screen; no errors. A player who just runs straight on Normal got knocked off 5 times and did not finish: expect to tune after a playtest.
- Not checked: phones, real GPU frame rate, the runner's own camera during a knock-off.

## Tuning knobs (shared/wrecking.js `WRECK`)
`ROPE` and `HOLD_ANGLE` (swing speed: about 1.3 s to cross now), `PUSH_MAX` (curve), `LIVE` (how long a missed ball stays dangerous), `A_RUN`, `TIME`, `V_MIN`.
