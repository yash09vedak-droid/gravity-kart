# v1.49.0: Missions and coins (solo and online)

New
- Every finished race pays coins: Finish 10/25/39/71 for lengths 1/3/5/10, Win +20, 2nd +12, 3rd +6 (only with 3+ rivals), Clean race +5, +5 per award. No finish pays 0.
- 20 missions in 4 tiers (Rookie, Racer, Pro, Legend), 3,760 coins in all. A tier opens after 4 missions in the one before; finishing all 5 in a tier gives a title.
- Works in solo races and in online rooms. Missions button in the Gravity Karts menu (with the coin count) opens the list with progress.
- Results screen shows the coins earned and any missions finished.
- Coins and missions are saved on this device (gk-progress). Every change is also kept as an op in an outbox, ready for the shared wallet in v1.50.

Not in this version
- Nothing to spend coins on yet (the Garage is v1.51). Coins are looks-only later, nothing affects speed.
- Shared wallet across devices is v1.50 (needs the free Neon database).

Files: shared/missions.js, shared/progress.js, client/progress.js (new); client/game.js, client/index.html (hooks, Missions screen); tests/progress.mjs (12 tests).
Also includes v1.48.0 (smoother corners) and v1.47.2 (bot names) if not pushed yet.
