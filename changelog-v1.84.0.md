# v1.84.0 (29 Dec 2026): the camera jump is fixed, and the Wrecking Run runner turns

## Fixed
- **Camera jumping when you turn far left or right (all three games).** Chrome on Windows sometimes reports a false mouse move of about half a window when the hidden pointer reaches the edge. The game now ignores it. Fast flicks still work.
- **Dunk Dash:** on a fast turn the camera now circles round you. It used to cut straight across, through your slingshot.

## Wrecking Run
- **The runner runs and turns like in the Short climb** (solo and online): WASD runs where you push, seen from the camera; the mouse turns the camera; the body faces the way you run. Phone: the stick runs any way, drag turns the camera.
- **The path zigzags twice as much** (50 % on Yash's scale: corners 2.4 m out, they were 1.2 m). The orange aim ring, the bots and the jump back up follow the new path.
- **Throws curve further** (push 5, it was 3.6), so balls reach the wide corners and still crash into each other, about twice a run.
- Same speed in every direction. A dive goes the way you are running.

## Short climb
- On the soapy track the legs run at full speed while you slowly pick up speed.

## Files
- Changed: `client/mouselook.js`, `client/bridge.js`, `client/bridge.html`, `client/bridge-net.js`, `client/hill-view.js`, `client/wrecking-view.js`, `shared/bridge.js`, `shared/hill.js`, `shared/protocol.js`, `server/bridge.js`, `tests/mouselook.mjs`, `tests/wrecking.mjs`. New: `docs/council-sliding-rope.md`.

## Checked
- All 432 tests pass.
- In a real browser: a false jump of half a window no longer moves the aim; the runner turns with the mouse and with A / D.
- Not checked: the camera fix on Yash's own PC (the false jump can't be made to happen here, only imitated), a real phone.
