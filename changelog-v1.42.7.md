# v1.42.7 — Blob Buddy riders in Gravity Karts, and karts that can turn all the way round

## Buddy riders
- Every Gravity kart is ridden by the helmeted Blob Buddy in the racer's colour (sitting, legs forward under the hood). It sits in the old rider's spring, so braking, speeding up, bumps, landings, lean and tuck all move it as before; its eyes look the way you steer; the kart's arms still reach the steering bar.
- riders.glb (680 KB) is no longer loaded: models.js loads kart.glb only. Delete the file with `git rm client/public/models/riders.glb`.
- The "Your rider" picker (Rex, Mochi…) no longer changes the Gravity rider; your Buddy takes your kart colour.
- Bumpy Karts' fallback car also uses the Buddy.

## Turn round and roll backwards (shared/core.js)
- No heading limit: a kart can turn all the way round (the old limit was ±69°).
- Speed is signed along the kart's heading. Facing uphill, gravity rolls it backwards down the hill; rolling resistance, drag and the brake always oppose the motion, and the brake can hold it still on the slope.
- Rolling backwards, the steering works the other way round, like a real cart.
- Wall glances, bumps from behind and the fall slide all understand a kart that is turned round. Rolling back past the top of the hill stops it.
- The touch steering assist only straightens karts heading downhill, never one you turned round on purpose.
- Normal racing is unchanged: with the old heading limit switched back on (a test-only switch, `LEGACY.headingLimit`), 40 full races are still tick-for-tick identical to v1.2.

## Client
- The chase camera stays behind the kart whatever way it faces. Speedometer, wind, engine-less roll sound and effects use the speed either way.
- Online: other karts' headings blend the short way round (no spin when crossing ±180°); replays too.

## Tests
- New tests/reverse.mjs (6): rolls backwards facing uphill, the brake holds it, a full U-turn at rolling speed, reversed steering, normal runs never go negative, angle wrapping.
- tests/parity.mjs runs with the old heading limit on.
- Passing: reverse, caller, core-api, fall, parity, line, air, boost, offtrack, ramps-lanes, grid-jumps, tilt, analog, predict, others, online, rivals, aim-oil, drag-hud, lengths.

Files: shared/core.js, client/game.js, client/models.js, client/net.js, client/sumo.js, tests/reverse.mjs, tests/parity.mjs, package.json (plus v1.42.5–6 files in the zip in case they weren't pushed).
