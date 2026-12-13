# v1.52.0: Wrecking Run attackers run free on foam ramps over a big pool, 13 Dec 2026

Built on v1.51.0 (`57d48fd`). From Yash's play test of v1.51.0: attackers jumped down to the poolside and "magically" back up; the ramps looked industrial; the pool should be big so attackers can fall in too.

## What changed
- **Big pool:** water now reaches 18 m each side of the path (was 11). The poolside towers, tents, flags and trees move out with it (the Bridge course is unchanged).
- **Attacker ramps:** each side has a start platform and one platform beside each of its wrecking balls, joined by narrow ramps (0.9 m) high over the pool. Each ramp leaves a platform straight, bends out over the water halfway, and comes back in straight.
- **Attackers move freely, like the runner:** WASD or arrows run the way the camera faces, the **mouse turns the camera** (phone: stick runs, drag turns the camera). Momentum, a jump, less control in the air. **Space or click** = grab the free ball on your platform, let go of the one you hold, or jump.
- **Attackers can fall in:** run off a ramp or platform and you drop into the pool (splash), swim for 3 s, then come back on the last platform you stood on. It costs time, not points.
- While holding a ball, the camera sits behind it as before and **mouse or A/D curves the swing** (orange ring shows where it will cross).
- **Look:** metal frames wrapped in multicolour foam: foam mats and edge rolls on the platforms, foam-block decks and edge rolls on the ramps, foam sleeves on every leg and gantry post, striped foam gantry beams. All foam pieces are instanced (3 draw calls).
- **Bots** follow the ramps, slow down for the bends, and on Easy wobble and now and then slip into the pool.
- HUD: the action button reads GRAB / LET GO / JUMP; hints say how far the next free ball is, and "SPLASH!" when you fall.

## Files
- `shared/wrecking.js`: ramps (`platformOf`, `route`, `walkways`, `floorAt`), free attacker movement, falls and swim-back, bots on ramps, `POOL_HALF: 18`.
- `client/wrecking-view.js`: foam-and-frame build, attackers drawn from their sim position and heading, follow camera.
- `client/bridge.js`: camera-relative attacker input, mouse camera, new events (afall, asplash, ajump), pool scenery follows the pool width.
- `client/bridge.html`: how-to text.
- `tests/wrecking.mjs`: 15 tests (new: falling off a ramp and swimming back; ramps join up and stay over water).

## Tests
- `wrecking.mjs` 15/15, `bridge.mjs` 22/22, `bridge-online.mjs` 9/9, `hud-layout.mjs` 6/6, `lobby.mjs` 10/10. `vite build` OK.
- Bot matches (5 players, 8 seeds): every runner finishes on every skill; attacker slips: about 1 in 4 attacker turns on Easy, none on Normal or Hard.
- Headless browser: attacker on the platform, running, slipping, splash and swim-back, runner view; no errors. Not checked on a phone or a real GPU.

## Tuning knobs (`WRECK` in shared/wrecking.js)
`RAMP_W` (0.9 m), `BEND` (2.2 m), `A_RUN`, `A_ACC`, `A_DEC`, `A_AIR`, `A_SWIM` (3 s), `POOL_HALF`.
