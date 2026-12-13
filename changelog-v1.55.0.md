# v1.55.0: Dunk Dash lap (Bridge + Wrecking Run as one timed run), 13 Dec 2026

Built on v1.54.0 (`50982a3`). Yash chose the smaller step: join courses 1 and 2 now; the full six-side loop comes later. A fall on course 2 restarts course 2 (the corner is a checkpoint).

## What changed
- **Menu, Course row: Bridge | Wrecking Run | Both (lap).** Solo vs bots (Play with Friends still plays the Bridge).
- **`shared/lap.js` (new):** each runner does the bridge (60 m, 45 s), reaches the corner, then Wrecking Run (60 s) straight after a 1.2 s GO. Everyone runs once. The two courses keep their own rules and attackers.
- **Scoring:** attackers keep what they score on each course. Runner: finish both = 10 + 1 per 2 s under 105 s; otherwise up to 10 points for how far they got (half for the bridge, half for Wrecking Run).
- **HUD:** "ROUND 1 / 2 · COURSE 2 / 2"; at the corner "COURSE 2: WRECKING RUN, corner split 0:17 · lap 0:17"; the round result shows the lap time and both splits.
- **For now the corner is a cut:** the world switches from the bridge to Wrecking Run. Joining them in one world (and the other four sides) is the next loop step.

## Files
`shared/lap.js` (new), `tests/lap.mjs` (new, 4 tests), `client/bridge.js`, `package.json`.

## Tests
lap 4/4, bridge 22/22, wrecking 15/15, bridge-online 9/9. Bot laps (4 players, 5 seeds each skill): every runner reaches the corner and finishes; median lap 64 s easy, 57 s normal, 42 s hard. Headless browser: a full 2-player lap match (runner and attacker), corner message, results; no errors.
