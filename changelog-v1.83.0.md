# v1.83.0 (29 Dec 2026): Dunk Dash gets tougher

## Bridge
- A balloon pushes harder (4.6, it was 3.0). A hit in the middle now knocks you off if you do nothing; steering back quickly saves you.

## Wrecking Run (solo and online)
- **Attackers' ramps are straight.** The **runner's path zigzags** (same width, seven corners).
- **Attackers can go onto the bridge.** Jump or step off toward it and you always land on it. You pass through the runner and can't block them. You can't slip off; jump toward your own side to spring back up.
- **Four teases:** 1 wave, 2 dance, 3 laugh, 4 wiggle (phone: tap the 😜 button for the next one). Bots with no ball left come down and tease too.
- **Wrecking balls hit each other** and bounce off with real rope physics. A ball someone is holding stays put.

## Short climb
- **Fixed:** the character was invisible on the rope.
- Skipping boxes: 7 smaller ones with wider gaps, four of them wobble (it was 6, two wobbling).
- 5 trampolines in a zigzag (it was 3 in a curve).
- Soapy track: 30 m (it was 20), more slippery. Six fixed walls, a third as wide, that never fall and shield you.
- **Hits are real collisions:** the push goes from the point where the balloon touched you through your middle, and is added to your own speed. From the side you fly off diagonally; from the front you stop and slide back a little.
- Dive (double Space) keeps you low, so balloons can pass over you.
- Conveyor: 24 m long and 8.4 m wide (it was 8 x 2.8), with striped bars riding down it that you jump.
- The ring is bigger to fit all this, and the attackers' lift is wider.

## Files
- Changed: `shared/bridge.js`, `shared/wrecking.js`, `shared/mount.js`, `shared/hill.js`, `shared/protocol.js`, `server/bridge.js`, `client/bridge.js`, `client/bridge.html`, `client/bridge-net.js`, `client/wrecking-view.js`, `client/tier-view.js`, `client/hill-view.js`, `tests/bridge.mjs`, `tests/wrecking.mjs`, `tests/mount.mjs`.
- Gravity Karts and Bumpy Karts are not changed.

## Checked
- All 429 tests pass.
- Bots finish every Wrecking Run and every Short climb on all levels.
- A real online match between two browsers: the attacker jumped onto the bridge and teased, and the runner saw it.
- Not checked: a real phone, Safari, how hard it feels to real players.
