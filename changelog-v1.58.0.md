# v1.58.0: Gravity Karts "Coast" scene, 14 Dec 2026

Built on v1.57.0 (the mascot). v1.57.0 is not pushed yet, so the zip includes it. Yash: a scene with the sea and a beach on one side, mountains on the other, racing down the mountain to a finish on the beach sand.

- **New scene "Coast"** next to Jungle and Snow Jungle (Settings > Graphics > scene buttons). It works on all 16 maps and is purely visual: the physics are the same.
  - **Sea side:** to the left of the line from the start to the finish (fixed in the world, so hairpins don't swap it), and everywhere past the finish. That side falls away: gentle beach near sea level, steep green-to-sand slopes higher up, at most 50 m below the road. The camera-following floor is sea-blue, so the sea shows below the drop.
  - **Mountain side:** the land climbs up to about 170 m beside the road, going from green to bare rock high up.
  - **Backdrop:** one painted band round the horizon. The sea arc (with two small islands) faces the sea; bluish mountain ranges with snowy peaks and green hills fill the rest, stepping down to headlands at the water.
  - **Finish:** the last 70 m of road fade into sand (half from 70 m before the line, fully from 35 m before). The finish arch stands on the beach, with a real sea plane (gently moving ripples) at sea level just past it, 1.3 m under the finish line.
  - **Light:** bright tropical sky, warm sun, light sea haze, fog 1.5 times further than Jungle so the sea and mountains show.
  - **Plants:** about 80% of the trees become palms; the sea side keeps only a fifth of the plants, so the view stays open; nothing grows under the sea.
- **For browser checks only:** opening the game with `?peek` in the address adds `__gkPeek(s, side, up, back, yaw)`, which parks the camera anywhere on the track. It has no effect for players.

Files: `client/scenery.js`, `client/game.js`, `client/index.html`, `package.json` (plus the v1.57.0 files).
Checks: full suite 301 pass. Headless browser: Hillside and Sheer Drop with the Coast scene at High; sea side, mountain side and beach finish checked with `?peek`; no errors.
Not checked: phone frame rate on Coast (fog is 1.5 times further: a little more to draw), and every one of the 16 maps (tight maps like Hillside show the sea mostly near the bottom).
