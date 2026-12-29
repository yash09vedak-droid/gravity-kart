# v1.82.0 (29 Dec 2026): Hillside's jump works, and a first-race picture bug is fixed

## Hillside
- **A low ramp at the jump** (5 m long, 0.45 m high, across the road, at 620 m). Karts reach that spot at 50 to 60 km/h after two bends, but the old crest needed about 66, so nobody ever took off. Now a beginner flies about 0.9 m high and a fast driver about 1.6 m.
- Tuck in the air to land flat and lose nothing. On Hillside a bad landing now costs at most a quarter of your speed (it was half).
- The road, its bends and its slope are unchanged. Race times change by less than half a second. Only Hillside has this ramp.

## Fixed
- **First race on a PC (Medium or High graphics):** a blurred box showed at the bottom left. It was the picture of the hidden rear-view mirror. In the game since v1.80.0.

## Files
- Changed: `shared/core.js` (`kickers`, `landMax`), `shared/tracks.js` (Hillside), `client/game.js` (draws the ramp, mirror fix), `tests/ramps-lanes.mjs`, `tests/air-pitch.mjs`, `tests/grid-jumps.mjs`, `tests/rub.mjs`.

## Checked
- All 424 tests: 422 passed at first. One expected the old launch on Hillside. One counted falls over too few races: over 240 Hillside races there were 204 falls without the ramp, 211 with it, and none near the ramp. Both tests were updated and pass.
- Every bot level flies the ramp and lands without losing speed, on normal and narrow roads.
- A new player's first race in a real browser: the ramp, the tuck tip and the "Nose up: tuck" sign show together, and the box is gone.
- Not checked: a real phone, Safari.
