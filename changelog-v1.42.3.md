# v1.42.3: the Caller starts the race (no more start lights)

Client only. `shared/` and `server/` are untouched, so solo, online and the 210 tests are not affected. Looks only for now: karts pass through him.

## What you see
- The three start lights are gone. A green Blob Buddy, the Caller, stands on the track just ahead of the front row, scared: big wide eyes, an open mouth, sweat drops running down his body, trembling hands and knocking knees.
- During the last seconds his arms creep up. When the race starts (GO) he swings his arms down.
- A quarter of a second later he runs for the nearer wall, vaults it with a tucked jump (one arm out) and lands outside the track, then holds his hands up in relief.
- Which wall he runs to comes from the race seed, so every player sees the same one online.
- The 3-2-1 numbers and the beeps and horn stay as the start cue, now smaller and under the mirror so they don't hide him.

## Changed code
- `client/game.js`: new `callerSpawn`, `callerTick`, `callerReset`, `placeAt` (about 75 lines). Spawned in `showRace`, removed in `toMenu` and when Bumpy Karts starts. Driven by `race.time`. `disposeBuddy` now imported.
- `client/index.html`: `#lights` hidden, `#cd` numerals smaller and moved down.

## Next (not built)
- Physics: karts hit him, he flies and falls on or off the track depending on the edge, karts behind can hit him again. Needs the Caller inside `core.js` so the server can run it (phase 2), then the online sync (phase 3).
- Known: the landing spot outside the wall is in thick undergrowth, so he is partly hidden behind leaves.
