# v1.47.0: glitch-free driving, part 1 (steering, smooth drawing, test drive)

Includes everything in v1.44.0 to v1.46.1.

## 1. Holding a steering key no longer forces a drift
- **Before:** any full steering (a held key, a full stick, full tilt) went past full lock after about a second. The kart was forced into a drift, scrubbing speed, building rider load and sometimes tipping over. That is why "Forcing the turn: losing speed" showed in nearly every recording.
- **Now:** full steering turns as hard as the tyres allow and stays there. Too fast for the corner, you slide wide; you no longer spin out on your own.
- **Drifting on purpose:** full steering plus the brake is a hand-brake drift. It turns tighter and costs speed, which is useful in hairpins. The balance bar says "Hand-brake drift: losing speed" while you do it.
- **How to Play** now mentions the hand-brake drift.
- **Same rule everywhere:** `applyInput` in shared/core.js, so the server and your phone's prediction stay identical. Bots are unchanged.

## 2. Smooth drawing between physics steps
- **The stutter:** the physics moves in steps of 1/120 s, but the screen draws at its own rate, so frames landed at uneven points between steps. The karts moved by uneven amounts from frame to frame, a fine stutter that was worst on phones at 30 fps and on 144 Hz screens.
- **The fix:** each kart is now drawn moved on by the time since its newest step, on its own speed, heading and (in the air) its throw. New shared helper `moveOn()`; client only, and the race itself is untouched.
- **Where it applies:** solo races (put back before the next physics step) and online, for your kart and the other karts when they are "carried ahead".
- **Measured (tests/smooth-draw.mjs), frame-to-frame unevenness of the drawn motion:**

| Frame rate | Before | After |
|---|---|---|
| 30 fps with jitter | 16.4% | 0.01% |
| 144 Hz | 60% | 0.01% |
| Uneven phone frames | 17.9% | 0.01% |

## 3. The test drive (tests/soak.mjs)
- **What it does:** every track and length is raced headless by 3 bots plus a keyboard player (the bots' own line, pressed as on/off keys). All 11 races take about 6 seconds.
- **It fails the build on:** a number going bad, a kart jumping, a kart through a wall, a kart stuck, or a held key drifting.
- **Today:** none of those happen.
- **It also prints a baseline for part 2:**

| Track | Result |
|---|---|
| Hillside 5x | 6 tip-overs in hairpins (bots and keyboard player) |
| Hillside 3x | 1 tip-over |
| Straight Drop 1x, 5x and 10x | 1, 1 and 2 karts land outside the road after a jump: at 110–150 km/h a kart near the edge flies higher than the barrier (0.55 m) and drifts over it |
| Everything else | Clean |

## Other changes
- **Online:** drawn karts now carry the "on the wall" flag, so they lean on bobsleigh walls.
- **Parity test:** `LEGACY.heldKeyDrift` (tests only) keeps the v1.2 test proving everything else is unchanged.
- **Tests updated:** core-api, predict, others (a forced turn now uses steer plus brake), parity.

## Next: v1.48.0 (glitch-free driving, part 2)
- Eased corner entries (transition curves) to remove the hairpin tip-overs.
- Softer wall contact.
- Taller barriers along jump landings, so a kart can't fly over them.
- A respawn camera blend.
- The test drive's tip and off-road counts should drop to 0.

## Files
shared/core.js, client/game.js, client/index.html, client/net.js, tests/soak.mjs (new), tests/smooth-draw.mjs (new), tests/core-api.mjs, tests/predict.mjs, tests/others.mjs, tests/parity.mjs, package.json, plus the v1.44 to v1.46 files.
