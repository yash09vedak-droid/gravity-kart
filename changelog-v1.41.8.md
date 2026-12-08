# v1.41.8 — Chaos Club home scene with all three games; start-gate scene moves to the Gravity Karts menu

- Home screen ("Pick Your Chaos") has its own live scene with all three games, built only from the games' own models (new `client/home-scene.js`):
  - Bridge Basket Blast: the pool, girder bridge, walkways, finish gate, life rings, towers, tents, trees and hills. A Buddy jogs across the bridge and hops, and two slingshot Buddies lob water balloons at it (splash rings on the water, the runner flinches when hit).
  - Bumpy Karts: two bumper cars with helmeted Buddies drive at each other on the walkway, BUMP, bounce back wobbling (4 s loop).
  - Gravity Karts: the gravity kart parked on the walkway with a propeller-hat Buddy waving.
  - The jungle track is hidden while the home scene is up. Settings: `HOME_VIEW` in `home-scene.js` (camera, look point, where on screen the scene sits).
- Gravity Karts menu now shows the start-gate scene (Buddy waving beside the kart at the START gate) that was on the home screen in v1.41.7. It also comes back after a race when you return to the menu.
- `bridge-models.js`: `loadProps()` / `propsReady()` load just the bridge props (261 KB) for the home screen. If they fail to load, the home screen keeps its picture.
- `game.js`: `seatedBuddy()` is now a named function (the bumper car rider), used by Bumpy Karts and the home scene. Fix: going Home after the Bumpy menu no longer leaves the jungle world floating in the sky.
