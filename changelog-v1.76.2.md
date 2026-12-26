# v1.76.2 (26 Dec 2026): menu kart fix and a drone flight over each map

Includes v1.76.1 (not pushed separately): Ski Flying road on Jungle/Coast, results heading, phone menu overlap, phone Garage cards, phone crash text. See `changelog-v1.76.1.md`.

## Fixed
- **Menu kart and mascot sinking into the road:** they were placed on the track only when your look changed, so after picking another map they kept the old map's height. On steep maps (Ski Flying, Launch Pad, Switchback Ridge) they ended up under the road. They are now placed again whenever the map changes.

## New: drone flight over the map you pick
- Picking a map in the menu plays an 8-second flight: the camera lifts off the start line to a satellite view straight down on the whole layout, circles it like a drone, then glides back to your kart.
- Tap the scene, pick another map or press Start to skip. Turned off when the device asks for reduced motion.
- Nothing new is loaded: it is the same world the race uses. During the flight the fog and view distance open up, the sky's floor is hidden (it sat 62 m under the camera and covered the map) and the near distance grows with height so the road doesn't flicker into the ground.
- Tuning: `DRONE` in `client/game.js` (seconds per phase, heights, how far it circles, where on screen the map sits).
- Ski Flying looks pale from above (white snow under a white sky); the other maps read clearly.

## Checked
- Flights filmed on Hillside (Jungle, PC), Ski Flying (PC), Switchback Ridge (Coast, phone). No page errors.
- Map/theme sweep on Jungle and Coast: the drawn world matches the map after every pick.

## Files
`client/game.js`, `client/index.html`, `package.json`, `package-lock.json`, `HANDOFF.md`, `changelog-v1.76.1.md`, `changelog-v1.76.2.md`.
