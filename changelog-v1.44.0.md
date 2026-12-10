# v1.44.0 — designed long tracks, and two "brake or fly" launch maps

## Stitching is gone
The 5x / 10x length option used to copy the track end to end and flatten the slope, which made seams and a constant terminal speed. Removed. Every longer version is now its own drawn route with its own slope, and the Length row only shows lengths the chosen track really has.

- **Hillside**: Normal, **3x** (3.9 km, 3 acts) and **5x** (6.7 km, 5 acts). Switchback lanes that step sideways, wide at the top, tight near the bottom, slope a little steeper act by act. The old "Hillside 3x" track is replaced by the length option.
- **Straight Drop**: Normal, **5x** (9 km) and **10x** (18 km). Dead straight, built from 1.8 km chapters (Steps, Chute, Washboard, Cliff, Rollers), blending through a medium slope at every seam. 10x ends in a steady plunge. 10 and 18 jumps.
- Other tracks keep Normal only.

## Two new maps: Launch Pad and Skyfall
Long steep straights into tight corners. The outside edge of every corner is a curved yellow and black ramp with no barrier. Slide onto it and you are thrown up and over the edge; you only respawn once you land.
- Faster means higher and further (about 19 m up and 80 m out at 26 m/s). Brake hard and you only hop a little, so you land quickly and respawn sooner.
- Landing outside the road costs the usual 2.6 s, and you are put back well inside the ramp so you are not thrown again.
- Brake about 60 m before a corner when you are at top speed.
- Launch maps keep their own road: the Road row is hidden, narrow and lanes are ignored.
- Menu now shows seven track cards; the lobby has the two maps and a 1x/3x/5x/10x length row that follows the track.

## Fixes
- Room refusal said "mid-match" instead of "mid-race" for a kart race in progress.

## Files
shared/tracks.js, shared/core.js, server/room.js, server/race.js, client/game.js, client/lobby.js, client/preview.js, client/index.html, tests/lengths.mjs (rewritten), tests/launch.mjs (new), tests/tracks.mjs, tests/grid-jumps.mjs, package.json.

## Also
- Removed the red/white/blue crash padding from the outside of corners on every map (it sat on top of the new launch ramps). The yellow arrow boards stay.
