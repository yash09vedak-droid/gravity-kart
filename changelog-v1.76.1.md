# v1.76.1 (23 Dec 2026): Gravity Karts test pass and fixes

Yash saw karts floating above or sinking into the track on Ski Flying with the Jungle or Coast theme. Claude reproduced it, fixed it, then tested every map, theme and screen on PC and phone.

## Fixed
- **Ski Flying on Jungle / Coast:** picking a map that changes the scene (Ski Flying is always snow) only changed the sky and kept the last map's road and ground, so karts raced on Ski Flying physics over the wrong road (floating or sunk). Leaving Ski Flying back to Jungle/Coast had the same problem. `setTrack` now always rebuilds the world. Covers menu picks, map-group cards, online rooms and going back to the menu.
- **Results heading hidden:** the race buttons (Camera, Restart, Tuning, Stats, Menu) sat on top of the Results card on laptops. They hide while the results card is open (it has its own Again and Menu).
- **Phone menu:** the Race options tab covered the end of "Race with friends" on landscape phones; it now sits under the profile button.
- **Phone Garage:** cards were squeezed to just the picture (no name, price or "need N more"). Cards keep their full height and the list scrolls.
- **Phone crash text:** said "Press R for a fresh kart"; phones now read "Tap New kart".

## Test helpers (browser checks only, with `?peek`)
- `__gkInfo()` now reports `worldOk` (the drawn world belongs to the current map and scene), `track`, `scene`, `state`.
- `__gkTurbo(n)`: runs the race clock n times faster, so headless Chrome can finish races.

## Checked
- Every map (17) picked in turn on Jungle, Snow and Coast, plus theme changes on Ski Flying and a normal map: world matches every time (the same sweep fails on the old code).
- Full races to the results, replay and Again: Ski Flying (Jungle, and Coast on phone), Hillside (Coast, Snow), Launch Pad (Jungle), Misty Pass (Snow), Straight Drop (Coast, Jungle). No page errors.
- Online room: host on Coast (PC), guest on Jungle (phone), host picks Ski Flying: both draw the snow road.
- Every screen on PC and phone: lessons, every setting, Missions, Garage, profile, map groups, race buttons, cameras, tuning, stats, restart, lobby. No page errors.
- Phone sizes 667x375, 780x360, 844x390, 915x412.
- Full suite 406/406 (includes the soak test: every map and length, bots plus a player, no NaN, teleports, wall clipping or stuck karts).

## Files
`client/game.js`, `client/index.html`, `package.json`, `package-lock.json`, `HANDOFF.md`, `changelog-v1.76.1.md`.
