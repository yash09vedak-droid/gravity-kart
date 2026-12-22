# Dunk Dash: the Hexagon Gauntlet (plan v3, 13 Dec 2026; status updated 22 Dec)

Copied from the claude.ai Project docs `ninja-course-design.md`, `council-hexagon-courses-4-6.md` and `hexagon-park-scene.md` so a new account can read them from GitHub.

Six courses in a loop over one big pool. One runner, everyone else attacks. The whole lap is timed (split time per course).

## Status (22 Dec)
| # | Course | Status |
|---|---|---|
| 1 | Bridge crossing (water balloons, slingshots, tubes) | Built, works, online |
| 2 | Wrecking Run (one-use wrecking balls, attackers move freely on foam ramps) | Built, works, online (standalone) |
| 3 | Climb | Two versions failed Yash's playtest (v1.71 straight climb, v1.72 Lighthouse Siege). Next: see `docs/council-course3-mountain.md` |
| 4 | Soap Slide | Not built (reuses the Gravity Karts lane sim) |
| 5 | Trapdoor Sprint | Not built |
| 6 | Raft Escape (finale) | Not built, design in `docs/raft-escape-design.md` |
The lap (`shared/lap.js`) is Bridge + Wrecking Run only.

## Decided (Yash, 13 Dec)
- Courses do **not** need the same length: each course is as long as its idea needs.
- Courses 1 to 3 as Yash described; 4 = Soap Slide, 5 = Trapdoor Sprint, 6 = Raft Escape (replaced Warped Wall).
- Build order: council order, then join the courses into the loop.

## The loop (proposed sizes, tune in playtests)
| # | Course | Length | Height (start to end) | Attackers' weapon |
|---|---|---|---|---|
| 1 | Bridge crossing | 60 m | 6 to 6 m | water balloons (slingshots) |
| 2 | Wrecking Run | 40 m | 6 to 6 m | one-use wrecking balls, attackers on foam ramps |
| 3 | Climb (+ rope swing) | short | 6 to about 22 m | (being redesigned: slingshots + balloons) |
| 4 | Soap Slide | about 80 m | 22 to 1 m | foam blocks dropped in the lanes |
| 5 | Trapdoor Sprint | about 25 m | 1 m | secret trapdoors (shake 0.4 s first) |
| 6 | Raft Escape (finale) | about 60 m | water | wave pumps, balloons, cannon, storm |
Corners are platforms (checkpoints with split times); with unequal sides the corners absorb the difference.

## Council on courses 4-6 (13 Dec), chair's verdict
- **Course 4 = Soap Slide.** A twisting inflatable slide from the top of the climb down to water level. Runner steers, tucks to go faster, brakes. Throwers drop foam blocks into the lanes (3 each) that bounce the runner back and cost time. At the bottom a gap jump to the course 5 platform: if the throwers slowed you enough, you fall short into the pool. Reuses the Gravity Karts lane physics.
- **Course 5 = Trapdoor Sprint.** A tile grid. Each thrower secretly arms 2 tiles and chooses when to drop them, but a tile shakes for 0.4 s before it drops.
- **Course 6** became Raft Escape (Yash, 13 Dec).
- **Theme:** an inflatable water park over the pool.
- Agreed: one runner verb + one attacker verb per course, explained in one line; reuse code; attackers use one control idea everywhere (aim + one action button); the finale involves everyone at once.
- Clashes: trapdoors need the 0.4 s shake to be fair; long laps (Quick 3 courses vs Full lap option, per-course time caps); course 3 is overloaded (keep the climb short); stones vs mud balls (tone).
- Blind spots: bot runners per course are the biggest cost; idle attackers; six control schemes on phones; spectators need a minimap and split times.
- Open: per-course time cap (45 s?), Quick (3 courses) vs Full lap, scoring per course or whole lap.

## Hexagon Park scene (Blender concept, 14 Dec)
On Yash's PC: `C:\YASH VEDAK\Game development\GKO\Dunk Dash Hexagon Park\` (`build_hexpark.py`, `hexagon_park_v0.1.blend`, `hexagon_park_v0.1.png`). An equiangular hexagon (all corners 120 degrees, pink checkpoint pads): sides bridge 68, wreck 53, climb 48, slide 88, trapdoor 33, raft 68 m including pads. Beach with palms on the west, grass island with **Blob Buddy huts** (round jelly-bean houses, no copies of well-known cartoon homes) on the east. Courses follow our plan, not the reference picture's obstacles.
