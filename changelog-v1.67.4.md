# v1.67.4: sit up to lift the nose; Straight Drop launches higher

Yash (17 Dec): letting go of tuck in the air on Straight Drop didn't lift the nose; make its ramps launch higher; sitting up before the jump should
add drag high up on the rider's body (the kart itself is sleek) and the weight sits at the back, so the nose rises: a way to tilt the kart forward or back.

- `shared/core.js` (server and client the same):
  - In the air, sitting up now pushes the nose up with the rider's weight at the back plus the body's air drag, which grows with speed squared: `pitchAcc(tuck, v)` = `PITCH_BACK + PITCH_DRAG * v^2` = 0.3 + 0.0008 v^2 rad/s^2 (0.8 at 90 km/h, 1.0 at 108 km/h), capped at `PITCH_UP_MAX` 1.6. Tucked is unchanged: nose down at `PITCH_ACC` 0.7.
  - Take-off: the posture you leave the lip in sets the first spin: sitting up adds `TAKEOFF_UP` 0.35 rad/s nose-up (full from 90 km/h), tucked adds `TAKEOFF_TUCK` 0.1 rad/s nose-down.
  - Measured on Straight Drop's first jump at 108 km/h (1.3 s of air): tucked all the way lands 44 deg nose-down; sitting up at the lip lands 23 deg nose-up; sitting up 12 m before the lip lands at the 45-degree stop. At 80 to 90 km/h, sitting up at the lip lands almost level.
- `shared/tracks.js`: Straight Drop now has the launch kick (`JUMP_KICK`, about 1.6x the old height); the road is unchanged. Sheer Drop, Free Fall and Terminal Velocity keep the old launch.
- Bots still fly level (their tuck rule reads the pitch); new test: 5 bots on Straight Drop land with under 3% average loss and all finish.
- `tests/air-pitch.mjs`: Straight Drop in the kick list; new tests for the speed-dependent sit-up push, the Straight Drop air gain and early vs late release, and bots on Straight Drop.
