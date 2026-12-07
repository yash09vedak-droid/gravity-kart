# v1.34.1: Bridge Basket Blast — you choose when to move; cannons on the ground

Playtest feedback from Yash: the runner kept jumping, and players should walk, run, dodge and jump when they want to. Gunners should stand on the ground.

## Runner controls (no more auto-run)
- The runner stands still until you move.
- PC: **W / ↑ run**, hold **Shift** to walk, **S / ↓** step back, **A / D** dodge sideways, **Space** jump.
- Phone: a **move stick** on the left (small push = walk, full push = run, pull down = step back, sideways = dodge) and a **JUMP** button.
- **One jump per press:** holding Space no longer bounces you over and over. (Before, W was also jump, which is why the runner kept jumping.)
- Speeds: run 3.4 m/s, walk 1.6, back 1.2 (`RUN_V`, `WALK_V`, `BACK_V` in `shared/bridge.js`).

## Cannons on the ground
- No scaffold platforms. Cannons stand on yellow pads on the ground, 8.5 m out from the bridge, just outside the crash mat, and lob up onto the deck. When the runner passes, a cannon rolls to the next free pad ahead (leapfrog stays).
- Balls fall faster (their own gravity, `BALL_GRAV` 20), so lobs from the ground still come down onto the deck within 0.8–1.2 s.
- The barrel now points along the real launch angle. The gunner camera sits higher, behind your cannon, so you look along the bridge.

## Bots
- Bot runners walk, run or stop to dodge, re-think about as fast as a person reacts, and jump only when no move on foot avoids a ball (about 7 jumps a minute, was about 30).
- Bot runners are hard to knock off (they rarely fall); humans will fall more. Tune after playtests: `SHOVE` (3.0) and bot `think` time.

## Files
`shared/bridge.js`, `client/bridge.js`, `client/bridge.html`, `tests/bridge.mjs` (18 tests), `package.json`, `changelog-v1.34.1.md`. Full suite: 198 pass.
