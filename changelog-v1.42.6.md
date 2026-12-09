# v1.42.6 — home backdrop: all three games in action

- Left: a little Bumpy Karts rink (the game's own painted floor and gold edge) with three bumper cars and their Buddies. Two meet head-on every 4 s from a new direction, BUMP and bounce back; the third circles the edge.
- Middle: the Bridge Basket Blast pool and bridge, unchanged (runner, slingshots, balloons).
- Right: a 95 m stretch of Gravity Karts road (the game's concrete, yellow-black kerbs and green GRAVITY KART boards) on an earth bank, with four karts and helmeted Buddy riders racing down toward the camera, changing lanes and swapping places. A Buddy at the bottom waves them through.
- New head-on camera so all three fit on desktop; phones get their own higher, wider view (they used to show only the bridge).
- Removed: the parked kart and the two bumper cars on the walkway; moved a tent, a banner tower, a light tower and a flag out of the road's way; trees kept clear of the road and the rink.
- `floorTex` moved out of `createSumo` and exported from client/sumo.js, so the rink reuses the real arena floor. The Bumpy game is unchanged (checked).
- Files: client/home-scene.js, client/game.js, client/sumo.js, package.json. The zip also carries shared/caller.js and tests/caller.mjs from v1.42.5, in case that wasn't pushed yet (game.js needs them).
