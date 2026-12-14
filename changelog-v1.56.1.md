# v1.56.1: Dunk Dash tube slides go through the pool, 14 Dec 2026

Built on v1.56.0 (`b093e30`). Yash: the slides went round behind the course; they should pass through the pool and come out on the other side at the next slingshot.

- **New tube layout:** a chain of see-through tubes zig-zags through the pool. Each slingshot has a pink mouth beside it. From there the tube curls over the pool edge, dives under the water and runs diagonally across to the next slingshot on the other side, then curls up out of the water. A trip of more than one spot follows the chain through the spots in between. The side channels and posts behind the walkways are gone.
- **Under the bridge:** each tube passes at least 2 m from a pier. Piers stand every 10 m, and their footings leave only 0.9 m above the pool floor (`tubeCross`, `PIER_CLEAR`).
- **Visible underwater:** the tubes are one merged mesh drawn after the water, which no longer writes depth, so the tubes and the sliding buddy show through the water.
- **Faster slide:** `TUBE_V` 14 → 24 m/s (about 1.7 s to the next slingshot), so the longer route through the pool doesn't cost shooting time. With 5 bots the shot count is close to v1.56.0.
- **Booking:** a spot only counts as free if a runner at full speed would not pass it before you arrive.

Sim: `spotNodes`, `tubeCross(S, k)` and `tubeRoute(S, k, j, from)` in `shared/bridge.js`. The `TUBE_X` and `TUBE_Y` constants were removed.
Files: `shared/bridge.js`, `client/bridge.js`, `tests/bridge.mjs`, `package.json`.
Checks: full suite passes (301). 20 bot matches: 480 tube trips, every shooter arrived at least 6.8 m ahead of the runner. Headless browser: slide through the pool, mouths beside the slingshots, no errors.
Not checked: phone frame rate (the tubes are one draw call).
