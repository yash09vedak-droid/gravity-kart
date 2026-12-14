# v1.60.1: "Race with friends" gets the new menu look, 14 Dec 2026

Built on v1.60.0 (`4db8584`). Yash: the friends' room still had the old dark single panel; it should match the new Gravity Karts menu.

- **Same bright green glossy look** as the menu, on the Gravity Karts page (class `gk` on `#lobby`). The Bumpy Karts page keeps its own lobby look.
- **Two panels with the mascot in between:**
  - **Left:** title, your name, kart colour, your look, then the room: big room code, Copy WhatsApp link, racers, chat (`#lRoomInfo`).
  - **Right "Race Setup"** (`#lRoom`, shown once you are in a room): track preview, track, road, karts, race mode, oil, boosts, bots, devices allowed, Start race / I'm ready, Leave room.
- **Your own mascot and kart in the middle:** they now take your kart colour and head item, and change the moment you pick another (`lobby.look()`, `homeScene(on, look)` in game.js). Before, the lobby always showed the yellow default mascot.
- **Map groups in the room too:** Quick Runs | Big Air | Long Rides | Extreme tabs above the map list, as on the menu. The tabs only change which maps are listed; the host still picks the map.
- **Phone:** the two panels stack and scroll; the colour dots keep a sensible size.

Files: `client/index.html`, `client/lobby.js`, `client/game.js`, `package.json`.
Checks: `tests/lobby.mjs` and `tests/map-groups.mjs` pass (12). Headless browser: host and guest in one room (each sees their own colour and look), map group tabs, host map pick, desktop 1600x900 and 1280x720, phone 844x390. No page errors.
