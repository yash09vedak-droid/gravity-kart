# v1.30.0: Bumpy Karts online rooms

Bumpy Karts now works in friends-only rooms, the same rooms as Gravity Karts (4-letter code, WhatsApp link, chat, ready, bots fill the empty cars).

## How to play with friends
- **Bumpy Karts menu → Play with friends.** A room you create from there starts as a Bumpy Karts room, with your solo menu choices (arena size, shrinking ring, rounds, floor, bot difficulty, bots).
- In any room the host now picks the **Game: Gravity Karts or Bumpy Karts**. Bumpy rooms show the five Bumpy options instead of track, mode and boosts. Guests see every change.
- **Start match** → everyone drops into the arena together. At the end: **Back to the room** (marks you ready for a rematch) or **Leave room**. Esc or Menu during a match leaves the room.
- A lone player in a room always gets at least one bot. Up to 8 cars in total.

## How it feels online (the netcode)
- The server runs the real match: `shared/arena.js`, unchanged in behaviour, at 120 Hz, with snapshots at 20 Hz (`server/sumo.js`).
- **Your own car moves the instant you press**: it is predicted on your device with exactly the server's driving code (`driveCar`, pulled out of `stepArena`), restarted from every snapshot with the inputs the server has not used yet replayed on top, and any difference smoothed away over about 150 ms.
- **The other cars are drawn where they are now**, carried forward from their last snapshot by their velocity, not a round trip in the past.
- **Bumps are felt immediately**: your car bounces off those cars on your device (your half of the same impulse the server uses), and the server's answer wins a moment later.
- Measured headless with 4 bots, 5 matches, against the same thing without local bumps (worst 1% of prediction errors):

| Round trip | Local bumps | Without |
|---|---|---|
| 100 ms | 5 cm | 33 cm |
| 200 ms | 15 cm | 81 cm |
| 400 ms | 51 cm | 184 cm |

  Away from other cars the prediction is exact (median 0.0 cm).

## Files
- New: `server/sumo.js` (SumoRun), `client/sumo-net.js` (OnlineSumo: prediction, other cars, local bumps), `tests/sumo-online.mjs` (9 tests incl. a lag rig).
- `shared/arena.js`: `driveCar` extracted from `stepArena` (bit-for-bit the same results, checked on 6 seeded matches), `packCar`/`unpackCar`, `packMatch`/`unpackMatch`.
- `shared/protocol.js`: `GAMES`, `BUMPY_OPTS`, `cleanBumpy`, `packSumoIn`/`unpackSumoIn`.
- `server/room.js`: `settings.game` and `settings.bumpy`; Start runs a SumoRun for Bumpy rooms.
- `client/lobby.js`, `client/index.html`: game picker, Bumpy options, "Play with friends" on the Bumpy menu, Back returns to the menu you came from.
- `client/sumo.js`: online mode (`startOnline`), end panel buttons. `client/game.js`: glue.

## Not done yet (on purpose)
- No emotes or in-match chat in Bumpy Karts (room chat works in the lobby before and after).
- No night league points for Bumpy matches.
- Needs a real playtest on phones over mobile data: tune `OWN_TAU`, `OTHER_TAU`, `AHEAD_MAX` in `client/sumo-net.js` if bumps feel off.
