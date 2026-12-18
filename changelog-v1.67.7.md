# v1.67.7: quick tubes, Wrecking Run with friends, balance over the finish ramp

## Dunk Dash: tube slides straight to the free spot (Yash: too much time lost in the tubes)
- `tubeRoute` in `shared/bridge.js` now goes straight to the target spot: down into the pool, across under the bridge once only if the spot is on the other side, up at the new spot. No more zig-zag through every spot in between.
- Faster: `TUBE_V` 24 -> 45 m/s, jump-in `TUBE_IN` 0.35 -> 0.15 s, and the slide never takes longer than `TUBE_MAX` 0.7 s however far (`tubeTime`). Next spot: 1.74 s -> 0.85 s; any spot further on: at most 0.85 s.
- The drawn tube chain is unchanged; on a long skip the shooter travels mostly under water.
- Test `tests/bridge.mjs` (tube route) updated.

## Dunk Dash: Wrecking Run in Play with friends (Yash: Wrecking Run only, not the full lap)
- Room option Course: Bridge | Wrecking Run (`bridge.course` in `BRIDGE_OPTS`, `#bCourse` in bridge.html; the Bridge length row hides for Wrecking Run).
- Server: `BridgeRun` (server/bridge.js) runs `createWrecking`/`stepWrecking` when `course: 'wreck'`; snapshots via `wreckSnap` (runner, attackers, wrecking balls, scores); results carry `course`.
- Input: attackers send `m` [ms, mx], `a` (aim) and their one button as counted presses (`j`, turned into `act` for one tick); runners also send taunts (`t`). `unpackBridgeIn` cleans the new fields.
- Client: `OnlineBridge` (client/bridge-net.js) mirrors a Wrecking Run (`showWreck` blends attackers and balls) and sends attacker input.
- Test: a whole online Wrecking Run match with the client mirror (`tests/bridge-online.mjs`). Browser check: room -> Wrecking Run -> start, runner gets splatted and sent back, no page errors.

## Gravity Karts: balance in the air over the finish ramp
- Yash: the tuck / sit-up balancing for a flat landing seemed missing. It works on the track jumps, but after the line the controls switched off, so over the finish ramp (the biggest jump) Shift did nothing and the level indicator was hidden.
- Now past the line the kart still coasts and brakes, but in the air the rider balances: a human's Shift (`k.airTuck`, set from input in `stepRace` and `predictKart`), bots use their own rule (`coast(k, tr)` in shared/core.js). The in-air level indicator shows over the finish ramp too.
- Over the ramp at 90 km/h: held tuck lands 33 deg nose-down, held upright 48 deg nose-up (both -50% speed), balanced lands flat (0%).
