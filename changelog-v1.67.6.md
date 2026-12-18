# v1.67.6: one curved finish ramp; simpler Racing lines lesson

## Finish ramp (Yash: like the GTA 5 ramp truck)
- The four kickers after the line are gone. One ramp now spans the whole road (`makeRamps` in `shared/core.js`), shaped like a plough:
  - along the road it curves up (height grows with u^2: flush at the front, steepest at the lip; `RAMP_L` 5 m, `RAMP_H` 1.0 m);
  - across it is a ridge, highest in the middle, faces sloping down to the sides (`RAMP_RIDGE` 0.6).
- `rampAt(r, s, d)` gives the surface height and slopes; the physics (`rideRamps`) and the drawing (`ramp()` in game.js) both use it.
- Riding it: the kart follows the surface; the curve pressing up pushes it down the side face, and over the lip the side face throws it outwards (`RAMP_THROW`). Speed is kept, only turned. Take-off vertical speed capped at `RAMP_VY` 7.5 m/s.
- Results at 25 m/s on Hillside: middle about 4.7 m high and straight; near an edge about 1.1-1.8 m high and thrown 10+ m sideways; crossing the line 0.2 rad off straight carries you 17-21 m to that side.
- Bots each pick their own spot on the ramp in the last 35 m (by id), so finishers still spread over the landing area.
- Look: yellow with black chevrons pointing up the ramp, steel back and side skirts (vertex colours, no texture).
- Tests: `tests/ramps-lanes.mjs` rewritten for the single ramp (middle vs sides, angled approach, spread in a full race).

## Racing lines lesson (Yash: smooth line, simpler pictures, no hard comparisons)
- The racing line is now one smooth circular arc: tangent to the outside going in and coming out, touching the inside at the apex.
- The lamp post / big field comparison is replaced by "it's like riding a bike" and a side-by-side demo: two karts, a SHARP TURN (brakes to a crawl, speed bar drops) and a GENTLE CURVE (keeps full speed). FAST! / SLOW... labels.
- No graphs: "speed lost" is now a kart scraping the wall with a game-style speed bar that drops at once and refills slowly; "fast exit" is two karts leaving a corner, the faster one reaching the next corner first (AHEAD!).
- Word "apex" dropped from the voice; label says INSIDE. Voice re-made for this lesson (same Kokoro blend). Length 1:14.
- Files: `client/public/intro/lines.mp4`, `art/intro/render.py`, `art/intro/script.py`, `art/intro/timing-lines.json`, lesson card text in `client/intro.js`.
