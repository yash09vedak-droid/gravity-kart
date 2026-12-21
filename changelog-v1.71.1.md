# v1.71.1 (21 Dec 2026): course 3 stun fix (Yash: "constantly hit and stunned")

Step 1 of the council plan (`claude/council-course3-redesign.md`). The course layout is unchanged; the Lighthouse Siege
redesign is v1.72.0.

- `shared/climb.js`:
  - No hit at all for 1.2 s after a hit (`HIT_IMMUNE`, runner `immune`).
  - Dizzy 1.6 s -> 1.0 s; a second head hit knocks you off only within 4 s (was 6 s).
  - One stone in the air per thrower (`c.flying`): no new wind-up until your last stone has landed.
  - Throwers' towers 11 m out (`TOWER_X`, was 7.5 m); stones a little faster (`STONE_V` 16.5, was 15) so they still reach.
  - Bot throwers wait for their stone; aim error a little smaller (the towers are further away).
- `client/bridge.js` `stoneWarning`: when a stone will pass within 1.4 m of the runner in the next second, a whistle
  (once per stone) and a yellow "!" ring on the stone; off screen it sits at the screen edge on the stone's side.
  Pulses 2.5 times a second (under the 3-a-second rule).
- Bot sweeps (5 bot throwers, 10 seeds each): all finish; about 2.5-3 hits per climb (was about 9), mean 18-20 s.
- Tests: `tests/climb.mjs` 12 (head-hit test updated for the no-hit time; new test for towers, dizzy, one stone in the air).
  Full suite 377/377.
