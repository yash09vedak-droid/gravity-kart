# v1.49.4: no more sudden slow-downs in bends

**What you saw** (screen recording, Slalom 1x): speed climbs to 63-71 km/h, then drops 6-17 km/h within 0.3 s in a bend, then climbs again. The race clock matched real time, so it was not lag. Each drop had "Hand-brake drift: losing speed" on screen, and the player was only holding a steer key.

**Cause:** holding full steering ramps past 1 (a forced drift, since v1.47.1). The drift swings the kart into the outer wall, and a wall glance took up to 60% of the speed. The drift scrub itself was uncapped.

**Changes (shared/core.js)**
- `DRIFT_DECEL_MAX = 4.5` m/s^2: a drift can take at most this much off the speed.
- Wall glance: loss is now `min(0.35, sin(angle) * 0.5)` (was `min(0.6, sin(angle) * 0.9)`), roughly half for a normal scrape.
- Both sit behind `LEGACY.driftCap` (true = new). `tests/parity.mjs` and `tests/fall.mjs` switch it off to keep proving the rest is still v1.2.

**Tests:** new drift-cap test in `tests/driving-v148.mjs`; all other files pass.
