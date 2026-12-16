# v1.66.0: bigger jumps, pitch in the air, landing physics, jumps lesson

## Bigger jumps (road unchanged)
- Track layout, design and elevation are exactly as before: same jump positions, lengths, turns and drops on all 16 maps (checked against GitHub).
- Jumps launch at a steeper angle instead: when a kart leaves the road at a jump it gets an extra upward kick, `JUMP_KICK` = 0.06 (about 3.5 degrees steeper lip). About twice the height: 1.5 m and 1.1 s of air at 100 km/h (was 0.8 m, 0.8 s), about 3 m at 130 km/h. Karts still land on the landing slope at race speeds.
- Straight Drop, Sheer Drop, Free Fall and Terminal Velocity keep their old jumps (`jumpKick: 0` in tracks.js).

## Pitch in the air (shared/core.js, runs on the server too)
- New kart state `att` (pitch, nose up +) and `attV`, plus a `fly` flag that stays on from take-off until the wheels touch (the old check could miss a landing when the last tick before touchdown was under 5 cm).
- At take-off the kart keeps 30% of the crest's nose-down spin (`PITCH_INHERIT`). Then the rider's weight tips it at `PITCH_ACC` = 0.7 rad/s^2: tucked (Shift, weight forward) the nose drops; upright (weight back) the nose rises. Capped at about 55 degrees nose-down and 45 nose-up (no flips).
- Landing: speed lost by how far off parallel to the road it comes down (`landingLoss`): nothing within 5 degrees, growing with the angle, nose-down digs in 15% worse, at most half the speed. The old hard-impact rule is unchanged.
- Examples at 100 km/h on a normal jump: hold tuck the whole way, about 37 degrees nose-down, -50%; press nothing, 12 degrees nose-up, -8%; tuck and sit up to stay level, no loss. Small slow jumps are forgiving.
- Bots fly level (tuck when the nose is high or rising, sit up when low); in a Switchback Ridge race every bot landing during the race was clean.
- Online: `att`, `attV` and the fly flag travel in snapshots (older snapshots read as level and on the road).

## On screen
- The kart model now tilts with the physics pitch in the air.
- In the air a small level appears under the mirror: your kart against the slope you will land on, red when off, green "LEVEL: hold it" when within 5 degrees, with a hint ("Nose up: tuck (Shift)" / "Nose down: sit up").
- After a flight of half a second or more: "Clean landing! No speed lost", or "Nose-down landing: -23% speed" with a camera shake.

## Lesson 5: Jumps & landing (1:00, 2.0 MB)
- "Let's understand how to land your jumps, without losing speed." Your weight tips the kart in the air (tuck = nose down, sit up = nose up), like a seesaw; nose-first, tail-first and flat landings side by side; the on-screen level swinging into green. Same title sting and music as the other lessons. Listed in How to Play and on every lesson's end screen.

## Tests
- New `tests/air-pitch.mjs` (6 tests). `jumps-smooth.mjs`: the landing test now flies level. Every test file passes (others.mjs not re-run: long and unrelated).
- Includes v1.64.0 to v1.65.3 (not pushed yet).
