# Course 6: Raft Escape (design v2, 13 Dec 2026)

Copied from the claude.ai Project doc of the same name. Finale of the Hexagon Gauntlet (Dunk Dash). Chosen by Yash on 13 Dec over Warped Wall. Nothing is built.

## Decided (Yash, 13 Dec)
- Paddle with A and D for now; change after playtests if it feels complex.
- No wrecking balls on this course. Instead a **cannon** fires a heavy ball into the pool.
- Stick to the council's build order.

## Pitch
The runner paddles a small round inflatable raft across open water from the end of course 5 to the finish island and slaps the giant buzzer. Every attacker attacks the whole time: wave pumps all the way, then balloons and cannons, then a storm. About 120 seconds for a good runner.

## The water
- 60 m of open pool in three zones of 20 m. Buoys at 0, 20 and 40 m: checkpoints (capsize or sink = swim back to the last buoy), trigger the next zone's weapons, split times.
- A gentle current pushes back toward the start (stronger in zone 3). Finish island with a dock and the buzzer.

## Runner (the raft)
- **Paddle:** A = left stroke, D = right stroke; alternating drives forward; two strokes on the same side = weaker stroke that turns. Best rhythm a stroke every 0.35-0.5 s; mashing gives no extra speed.
- **Bail:** hold S (no paddling while bailing). **Lean:** Q and E against wave tilt.
- **Water in the raft** 0-100%: heavier and slower; 100% sinks. **Capsize:** tilt past about 45 degrees or a direct cannonball hit.
- **Finish:** paddle into the dock, Space to leap onto the island, slap the buzzer (air horn, crowd, confetti).
- **Phone:** two big paddle buttons, tilt to lean, Bail and Jump buttons.

## Attackers
- **Wave pump (all zones):** hold to charge (0.5-2 s), let go to send a ring wave; side-on tips the raft, head-on bumps; splashes water in. Reload 3 s.
- **Zone 2 adds:** water balloons (each in the raft adds water; a hit on the runner stops one stroke) and a **cannon**: a heavy ball in a high arc; its landing throws a ring wave pushing the raft away (closer = harder shove, more water); a direct hit capsizes. A shadow shows the landing in the last second. Reload about 6 s.
- **Zone 3 storm:** rain fills the raft, current doubles, the buzzer island bobs, reloads halved.

## Scoring
Runner: lap time (split shown). Attackers: tipping or a direct cannon hit = 3; sinking it by water = 3 (last water added); other hits = 1. Time cap 150 s.

## Proposed numbers
Course 60 m; raft top speed about 1.0 m/s over the current; current 0.15 m/s (zones 1-2), 0.3 (zone 3); water per balloon 8%, rain 1%/s, side wave 3-10%, near cannonball up to 20%; cannonball push strong within 4 m, gone by 10 m; bail 20%/s; capsize 45 degrees; swim back about 5 s.

## Code plan
- `shared/raft.js` (no rendering, seeded, 120 Hz): raft as a 2D body on the water; waves as expanding rings; balloons reuse `shared/bridge.js`.
- `client/raft.js`: water plane moved by the live wave rings (Low: flat water with ring decals), raft and paddle animation, cannon and shadow, HUD (water gauge, stroke rhythm light, distance).
- Bots: runner paddles in rhythm, bails above 50%, leans into waves, avoids cannon shadows; attacker bots time waves side-on and lead the cannon.
- `tests/raft.mjs`: rhythm vs speed, same-side turn, side-on tips more, cannon push and direct-hit capsize, sinking, swim back, bot finishes on easy, determinism.

## Build order
1. Zone 1 as "Raft practice" (paddle, lean, bail, bot wave attackers). 2. Zones 2-3, cannon, scoring, bots. 3. Online, art, join to the hexagon.
