# v1.77.1 (26 Dec 2026): the drone view over each map, rebuilt

Yash's recording showed the drone view glitching: pale rings and torn shapes, clouds over the map, half the forest missing, the camera going through a tree, a sudden turn, and the track cropped or hidden behind the map cards.

## Fixed
- **Pale rings and torn shapes:** the painted jungle backdrop surrounds the camera and cut through the ground from up high. The backdrop, sky and clouds are off during the flight.
- **Ground ending in torn edges:** it now carries on smoothly past the edge, and is drawn like a satellite picture (no light and shadow, which showed folds as dark stripes).
- **Missing trees:** the forest shows along the whole track, not only near the camera.
- **Through the tree tops:** the view fades to the satellite picture and back instead of flying up through the trees.
- **Sudden turn:** the camera now tilts and circles in one smooth move.
- **Cropped layout:** the distance is worked out from each track's own shape, so the whole map fits between the title and the Start button, on PC and phone. The map cards fade back during the flight and return when you point at them.
- **Tap to skip** did not work in v1.76.2 (the menu lies over the scene). It does now.
- Starting a race or changing scenery during a flight always restores the normal view.

## New
- A yellow line draws the route from the start (green dot) to the finish (red dot).
- Long thin maps only swing a little, so you never look at them end-on.

## Checked
- Filmed: Hillside, Razor, Straight Drop, Launch Pad, Skyfall, Misty Pass (Jungle), Ski Flying (snow), Switchback Ridge (Coast, PC and phone), Terminal Velocity (Coast, phone).
- Skip, quick map changes, scenery and graphics changes, and Start during a flight. Map sweep on Jungle and Coast. Full suite 406/406.
- At most about 1.5 million triangles in the filmed flights.
- Not tested on a real graphics card or phone.

## Files
`client/game.js`, `client/scenery.js`, `client/index.html`, `package.json`, `package-lock.json`, `HANDOFF.md`, `changelog-v1.77.1.md`.
