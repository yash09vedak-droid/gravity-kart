# v1.46.0: bobsleigh walls on Launch Pad and Skyfall

Includes everything in v1.44.0, v1.44.1 and v1.45.0.

## Why the kart wouldn't ride the curved ramp
1. **The game treated a kart on the ramp as airborne.** Once it was 5 cm up the ramp it lost its steering and brake and couldn't tip, as if it were flying.
2. **Nothing settled it on the wall.** The ramp turned the kart's sideways speed into height, but nothing damped the motion, so the kart swung up the wall like a pendulum. Corners start abruptly, so the swing peaked at about twice the "balanced" height and threw karts over the top even at moderate speed.
3. **The wall was short.** It was a 2.4 m quarter circle ending at a vertical lip at 2.4 m, it began only 8 m before each corner, and it was still growing at the corner entry.

## How a bobsleigh does it
In a bobsleigh the sled runs wide in a corner and climbs the curved wall. The wall pushes it round the corner, gravity pulls it down, and it settles at the height where they balance: tan(angle) = speed² × bend / g. The faster it goes, the higher it rides. The runners resist sliding up or down the wall, so the sled settles instead of swinging. At the exit, as the bend straightens, it slides back down.

## What changed
- **Riding the wall counts as being on the ground.** Steering, brake and gravity along the run all work, and the wall carries the cornering load, so no tipping on the wall.
- **Tyre side friction on the wall.** The wheels point along the run, so moving up or down the wall is sideways slip. Friction (0.35 × the load pressing into the wall) brakes that slip. That's what makes the kart settle like a bobsleigh, and scrubbing costs a little speed.
- **A proper wall.** The road curves up into a 3 m quarter circle, then goes straight up for 1.2 m (4.2 m tall). It starts 22 m before each corner, runs 12 m past it, and rises out of the road over 12 m at each end.
- **The kart leans with the wall.** The chase camera now stays inside the run, a little higher, instead of ending up behind the wall.
- **The "on the wall" flag is sent online** (flags bit 128), so prediction matches the server.

## What it does now (headless tests, first corner of Launch Pad, r ≈ 26 m; speeds are 60 m before the corner)

| Approach | Result |
|---|---|
| 54 km/h, no steering | Rides about 2.75 m up the wall and back down, no fall |
| 68 km/h, no steering | Rides about 3.3 m up, about 2.5 s on the wall, back down, no fall |
| 108 km/h, braking 40 m before the corner | Rides about 3 m up, no fall |
| 108 km/h, braking 60 m before | Rides about 1.1 m up |
| 100 km/h, steering into the bend | Rides about 1.9 m up, no fall |
| 86 km/h or more, no brake, no steering | Goes over the top and falls |

## Tests
`tests/launch.mjs` rewritten:
- The wall shape: flush with the road where it starts, vertical at the edge, 4.2 m tall.
- At a sensible speed the kart rides up, round and down with no fall, and stays in contact rather than flying.
- Faster rides higher, and the brake works on the wall.
- Flat out goes over the top, while braking in time or steering keeps it on.
- Respawn puts the kart on the flat floor inside the wall.

## Files
shared/core.js, client/game.js, tests/launch.mjs, package.json, plus the v1.44.x and v1.45.0 files.
