# v1.78.0 (26 Dec 2026): a whole world around the track in the map preview

Yash: the empty land beside the track felt lonely in the drone shot. The preview now has a full scene around every map. It is built when the flight starts and removed when it ends, so it is never in a race.

## New (map preview only)
- **Jungle = hill station:** villages with streets and a road out, tea gardens, lakes, wooded hills, a tower, and a toy train with smoke on a loop.
- **Snow = ski resort:** chalet villages, a ski hill with a moving chairlift, frozen lakes, rocky peaks, pine forest.
- **Coast = seaside:** lighthouse, villages, beach umbrellas, sailing boats, islands with palms, a lake.
- Each map always gets the same scene. Nothing is built on the track or the landing area.
- Phones and Low graphics get far fewer trees (1,700 instead of 6,200).

## Fixed
- **Ground steps from the air:** the preview eases the race's ground into smooth land from 70 m beside the road, so cliffs, wedges and spikes no longer show. The race's own ground is put back after the flight.
- **Memory growing with every map pick** (older than this version): parts of the old map, and the old menu kart and Buddy, were left in memory. Picking maps now stays level.
- If a preview ever fails to build, it is skipped and the menu carries on.

## Not changed
Track layouts, physics, and everything drawn in a race. No new pictures or models to download: the scenes are made in code (27 KB before compression).

## Checked
- Filmed on PC size: Hillside, Straight Drop, Launch Pad (Jungle); Ski Flying, Skyfall, Razor (Snow); Hillside, Switchback Ridge, Grand Descent (Coast). On phone size: Launch Pad, Terminal Velocity (Jungle); Ski Flying, Straight Drop (Snow); Hillside, Misty Pass, Cliff Run (Coast).
- Every map in all three themes picked in turn, plus theme changes and short races. Skipping, quick picks and Start during a flight. A preview broken on purpose.
- Full suite 406/406.
- At most about 1.8 million triangles in the filmed flights.
- Not tested on a real graphics card or phone. Building the scene adds a short pause when a map is picked, longest on the longest maps.

## Files
`client/preview-scene.js` (new), `client/game.js`, `package.json`, `package-lock.json`, `HANDOFF.md`, `changelog-v1.78.0.md`.
