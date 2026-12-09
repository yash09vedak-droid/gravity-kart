# v1.42.5 — the Caller can be hit

- New `shared/caller.js` (render-free): the Caller's run, vault and hit physics in track coordinates, stepped at 120 Hz from race.time.
- A kart that touches him throws him. Hit from the kart's inner edge (kart between him and the middle) → he flies sideways and usually clears the wall into the bushes. Hit from the outer edge → he flies back across the road, lands flat, and karts behind can hit him again. After 1.6 s on the road he gets up and runs to the nearest wall.
- He bounces off the barrier if he's too low to clear it (wall top 0.55 m).
- Retimed for the 3.5 m/s GO push: he stands 6 m ahead of the front row and scrambles to the wall at 2.8 m/s after 0.3 s. Karts in their start lanes just miss him; a kart that swerves to his side hits him. Still racer-sized (0.85).
- Looks only: a hit never slows or moves a kart, so the server's race stays authoritative. Online, each player's game runs its own Caller from the karts it sees, so the flight can differ slightly between screens.
- Thump sound on every hit (louder when it's you), plus a small camera shake.
- Tests: `tests/caller.mjs` (5 cases: grid misses him, inside-edge hit over the wall, outside-edge hit then a second hit, gets up and escapes, deterministic).
- Files: shared/caller.js (new), client/game.js, tests/caller.mjs (new), package.json.
