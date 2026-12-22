# v1.76.0 (22 Dec 2026): Short climb as a ring round the pool

After the v1.75.0 playtest ("not getting the hit of fun", "don't show the balloon trajectory", "more challenging").

## What changed
- **New layout:** the Short climb runs as a ring of foam obstacles round the pool (radius 15 m) and rises 10 m. The attackers stand on a **lift in the middle** that rises like a hydraulic lift at every checkpoint.
- **Stages:** 6 skipping foam boxes (two wobble), 3 bounce pads, the soapy wall track (4 puffy walls with gaps), the climbing wall with heart holds, the rope swing, a backward-moving conveyor ramp (walk and it carries you back, run to beat it), then the top where the Soap Slide will start.
- **Walls:** one balloon tilts a wall and it springs back. A second hit within 1 s knocks it flat the way the balloon flew, and it stays down.
- **Soap:** the track runs with soapy water. One hit pushes you towards the edge; a quick second hit dunks you.
- **Every hit slows you** for a moment.
- **No landing shadows** on this course; you only hear the whistle. On PC the camera now follows behind you round the ring, as on phone.
- **Shooters** walk round the lift to face you, spread out; if a wall hides you they hit the wall.
- A fall puts you back at the start of that part (6 checkpoints).

## Files
- `shared/mount.js` rewritten (ring blocks, lift, walls, soap, belt, checkpoints); `shared/hill.js` hit slow-down and block-map slide threshold.
- `client/tier-view.js` rewritten for the ring; `client/hill-view.js`, `client/bridge.js`, `bridge.html` small changes (no shadows on the ring, camera follow, new messages and sounds, hints).
- `tests/mount.mjs` rewritten (14 tests). Full suite 406/406.

## Checked
- Scripted run under fire, 6 seeds each: Easy 26 s / 0.3 hits, Normal 40 s / 3.7 hits, Hard (5 shooters) 59 s / 6.8 hits; everyone reaches the top.
- Browser (headless Chrome), PC and phone size: every stage, a wall knocked flat, rope, belt, finish; no page errors.
