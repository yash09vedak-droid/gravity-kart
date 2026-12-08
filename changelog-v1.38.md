# v1.38.0: Balloon tubs and pick-up reloads (Bridge Basket Blast)

Includes v1.37.1 (the home card shows the real game).

## Balloon tub
- Every slingshot has a small **inflatable round pool** beside it (blue and white rings, modelled in Blender as `BalloonTub`), stocked with **water balloons in 6 colours**.
- **Reload = picking a balloon.** After a shot, the shooter turns to the tub, bends down, grabs a balloon, lifts it over and drops it into the pouch, then turns back. The empty spot in the tub refills with a fresh balloon a moment later.
- The pick takes the reload time, which is unchanged at 0.9 s, so balance is the same. `RELOAD` in `shared/bridge.js` can go up if the move looks rushed.
- The **colour is random** for every balloon, and it is chosen by the game rules from the match seed (`c.load`, `BALLOON_COLORS` = 6). Online play later will show the same colours on every screen.
- Balloons fly and splash in **their own colour**, not the shooter's.

## Shooter camera
- Now **over your right shoulder**: the bridge fills the top of the screen, and your slingshot, buddy and tub sit at the bottom.
- The camera follows the runner, never your own aim (the mouse aims through it).

## Files
- `shared/bridge.js` (balloon colour per shot)
- `client/bridge.js` (tub, balloons in it, pick-up animation, camera)
- `art/bbb_props.py`, `art/bbb-props.blend`, `client/public/models/bbb-props.glb` (BalloonTub)
- `tests/bridge.mjs` (+1 test)
- `package.json`
- From v1.37.1: `client/index.html`, `client/public/cards/bridge.jpg`

All 207 tests pass.
