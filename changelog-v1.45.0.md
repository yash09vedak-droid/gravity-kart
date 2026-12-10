# v1.45.0: smooth jumps, real flight physics

Includes everything in v1.44.0 and v1.44.1.

## What the "slope glitch" was
It was the jumps, not the track itself. Each jump was a 6 m uphill kicker followed by a sharp lip into a 21% drop, with the slope changing by about 0.13 within 3 m. The road had a kink in it.
- Any kart over about 40 km/h was thrown off at the lip, on every jump. Hillside 3x has 8 jumps, so it happened constantly.
- Hitting the kicker jolted the kart upwards, and the camera jerked with it.
- The flight was capped: the kart could never rise faster than a throw that peaks at 1 m. Every jump looked the same, whatever the speed.

## The fix
**Jumps are now smooth rollers.** The road eases a little flatter, rounds over a crest into a steeper landing slope, then eases back to its normal slope. No section runs uphill, so a slow kart can't stall on a jump.

**Taking off is pure physics.** Over the crest the road bends away. A kart faster than about 58 km/h can't follow the bend, so it leaves the road like a thrown body. Slower karts roll over. Headless measurements on a Straight Drop jump:

| Speed | Air time | Height | Distance |
|---|---|---|---|
| 68 km/h | 0.24 s | 0.1 m | 5 m |
| 86 km/h | 0.6 s | 0.45 m | 14 m |
| 108 km/h | 0.9 s | 1.0 m | 27 m |
| 129 km/h | 1.2 s | 1.7 m | 41 m |

**Flying is a plain throw.** The 1 m cap is gone, and nothing pushes the kart. In the air it keeps its speed (only air drag slows it) and its heading, and it falls at g.

**Landing follows real contact physics.** The road stops the part of the motion going into the surface. On a downslope the rest of the fall becomes speed along the road, so you keep your momentum. Very hard landings still scrub some speed.

**Pitch has inertia.** On the road the kart pitches with the road. As it leaves a crest it keeps the pitch rate the crest gave it and noses over at that rate until it lands, then the springs settle it.

**A flat painted stripe marks each crest.** There is no raised lip any more.

**Razor has no jumps.** Its top speed (about 63 km/h) is too low to fly, so they would only be bumps.

## Tests
- New `tests/jumps-smooth.mjs`:
  - No track or length has a kink: the slope changes by at most 4% per metre and never runs uphill.
  - Below the take-off speed a kart stays down; above it, air time and distance grow with speed.
  - In the air the kart falls at g, only drag slows it, and its heading holds.
  - Landing on the downslope doesn't cost speed.
- Updated `tests/rivals.mjs`: air grows with speed and is 0.8–2 m at 119 km/h, replacing the old 1 m cap.
- Updated `tests/tracks.mjs` and `tests/grid-jumps.mjs` for Razor having no jumps.

## Files
shared/core.js, shared/tracks.js, client/game.js, tests/jumps-smooth.mjs (new), tests/rivals.mjs, tests/tracks.mjs, tests/grid-jumps.mjs, package.json, plus the v1.44.x files.
