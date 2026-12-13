# v1.50.0: Misty Pass, fixed-length maps, chin-cam, bright emotes

**New map: Misty Pass** (1,917 m, 9 turns, 160 m drop), from your Vietnam reference video: a green-painted bridge deck with a curved steel-cable railing instead of the green boards, trees at the road edge with yellow-black hazard rings, poles with a "DON'T GET HURT" board, "No TREEsome" diamond signs, a "SLOW DOWN" board and hydrangea planters. All of it stands beside the road, outside the walls: scenery only, no new collisions (`client/misty.js`, data in `shared/tracks.js`).

**Endless Slope (map 14, last in the list): 10,000 m dead straight on one constant 9% slope** (900 m drop, no jumps, no bumps, 4 abreast). Bots finish it in about 4:40 with no falls. Speed rises quickly to about 130 km/h in the first minute, then levels off near 139 km/h because air drag catches up with gravity; a steeper slope raises that ceiling (`grade: () => 0.09` in `shared/tracks.js`).

**Endless Plunge (map 15, last): the same 10,000 m straight but on a constant 20% slope: a 2,000 m fall.** Bots finish in about 3:07 with no falls; top speed about 211 km/h, reached after roughly a minute (`grade: () => 0.2`).

**Cliff Run (map 16, last): 8,000 m straight on a constant 50% slope: a 4,000 m fall.** Bots finish in about 2:10, no falls, top speed about 251 km/h (`grade: () => 0.5`). Name is a placeholder.

**Maps are fixed lengths.** The 3x / 5x / 10x buttons are gone (menu and lobby). Dedicated maps instead: Hillside 1,184 m (unchanged), Switchback Ridge 4,000 m, Grand Descent 7,000 m, Sheer Drop 5,000 m, Free Fall 8,000 m, Terminal Velocity 12,000 m (the last three dead straight, in chapters of different slopes). Names are placeholders: rename in `shared/tracks.js`.

**Map buttons show length, turns and drop** (e.g. `1,184 m · 4 turns · ↓100 m`), shortest first. Turns = separate bends of 35 degrees or more tighter than a 125 m radius (`shared/trackstats.js`).

**Kart legs removed.** The black leg tubes and white boots moulded into `kart.glb` are filtered out when it loads (`legPieces` in `client/models.js`, `tests/kart-legs.mjs`).

**Rider view = chin GoPro.** Lower, 90 degree wide lens, leans with the helmet. Arms now start behind the lens and run to the gloves, so they are never cut off when leaning.

**Emotes** redrawn as bright cartoon art (`client/emotes.js`), shown without tone-mapping or fog, with coloured buttons.

**Coins and missions.** Finish coins now scale with distance (10 at 1.2 km, 23 at 4 km, 50 at 12 km). Long Hauler = finish 4 km or more; Full Field = win vs 7 rivals on Switchback Ridge or Grand Descent; Tourist / All-Rounder = 7 different tracks. Old saved length settings are ignored.

**Tests:** kart-legs (new), lengths (rewritten), tracks, grid-jumps, soak (all 13 maps, bots + keyboard driver: no bot falls or off-road), progress, driving-v148, lobby (waits for the first track build instead of guessing 40 ms). Full suite and `vite build` pass.

**Not checked:** I cannot open the game in a browser from here, so the look of the new picker, the bridge railing, the chin view and the emotes was not seen on screen (the emotes were rendered on their own and checked).
