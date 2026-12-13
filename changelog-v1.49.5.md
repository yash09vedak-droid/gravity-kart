# v1.49.5: the real cause of the speed jerks (uneven track spacing)

**What you saw** (Razor and Slalom recordings): the speedometer stays steady, but the scenery suddenly slows and then rushes, several times on Razor and twice on Slalom.

**Cause:** the track centreline is built with three.js `getSpacedPoints`, which uses a length table of only 200 entries. On a long or twisty route that table is far too coarse, so the "1 m apart" points were really 0.15-5.8 m apart. The sim moves a kart by track distance `s`, so wherever the points were stretched or bunched the kart's real speed through the world no longer matched its speedometer (Razor: -29% to +24% in bends). Curvature, tangents and bank are also computed assuming exactly 1 m spacing, so this likely fed the earlier slope and road glitches as well.

**Fix (shared/core.js, `buildTrack`):** `curve.arcLengthDivisions = 24000`. Every route now has 1.00 m steps (Hillside 5x: 98% of steps within 2%). Behind `LEGACY.coarseSpacing` (false = fixed) so `tests/line.mjs` can still prove the rest is v1.2.

**Measured, bot-like keyboard driver:** world speed / speedometer on Razor was 0.71..1.24 (5th..95th percentile), now 0.98..1.03; Slalom and Hillside 1.00.

**Side effects:** route lengths shift by a metre or two (exact now); `tests/ramps-lanes.mjs` tolerance 1.5 -> 3 m. New test: every route evenly spaced.

Includes v1.49.4 (softer drift and wall-glance loss).
