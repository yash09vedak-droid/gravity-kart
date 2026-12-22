# v1.73.0 (22 Dec 2026): Climb gym (course 3 redesign, step 1)

A movement test, no attackers: is running and climbing freely fun? Dunk Dash > Course > **Climb gym**. Plan: `docs/council-course3-mountain.md`.
Yash's answers: gym first; no stamina; keep the rope swing for the real course; if it isn't fun, one tuning round, then decide.

- **Free runner:** WASD relative to the camera, the buddy turns to face where it runs, Shift sprint, Space jump, double tap to dive. The mouse
  (phone: drag anywhere) turns an orbit camera that stays out of the rock.
- **The hill:** 10 m, made from a height map. A path winds up it with two gaps to jump; or climb straight up anywhere.
  Colours show the slope: grass and sand = walk, orange rock = climb, blue-grey = too smooth to hold.
- **Climbing:** hold Space (phone: hold JUMP) against steep rock, WASD moves on the face, let go to slide, hold again to catch yourself.
- The pool brings you back to the last flat spot. A clock runs to the flag; R (phone: the round arrow) starts again.
- New: `shared/hill.js` (simulation, no drawing), `client/hill-view.js`, `tests/hill.mjs` (13 tests). `client/bridge.js` / `bridge.html`: menu entry, keys, HUD.
- The Bridge, Wrecking Run, Climb and Lap runners are unchanged. Solo only.
- Also adds the handoff docs that were not on `main` yet.
