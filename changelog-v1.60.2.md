# v1.60.2: friends' room = the main menu; phones can scroll the results, 14 Dec 2026

Built on v1.60.0 (`4db8584`), together with v1.60.1 (never pushed). Yash: on a phone the results screen could not be scrolled, so the buttons under it were unreachable; and "Race with friends" must look exactly like the main menu.

- **Phone scrolling:**
  - The results box (`#res`) now has a height limit and scrolls with a finger (`overflow-y:auto; touch-action:pan-y`).
  - The page blocks touch gestures for steering, so every scrolling box now allows vertical swipes on its own: pop-ups, menus, panels.
- **Race with friends is now the main menu itself** (Gravity Karts page):
  - The same top bar, GRAVITY KARTS title, mascot + kart, 4 map cards and controls bar stay on screen. Only the right panel changes, from Race Setup to the room panel, in the same row style: icon, label, pill buttons, − / + steppers.
  - Before a room: your name, kart colour, look, Create room, Join with a code, Back.
  - In a room: room code, Copy WhatsApp link, racers, chat, track preview, Road, Karts, Race mode, Oil, Boosts, Bots, Devices, then Start race / I'm ready (pinned to the bottom of the panel) and Leave room.
  - **The map cards pick the room's map:** the host taps a group and a map; the others see the room's map on the cards and get "Only the host picks the map". The line under the title reads "Racing with friends · <map>". A new room starts on the map you had picked in the menu.
  - The mascot + kart still wear your colour and head item (from v1.60.1).
  - How it works: `lobby.js` moves `#lobby` into `#menu .kmain` (class `kset inmenu`) and toggles `#menu.room`, which hides the solo Race Setup. New lobby API: `isHost`, `roomTrack`, `setTrack`; options `getTrack`, `onRoom`. In game.js, `roomOn()` routes the map cards to the room.
  - Enter typed in the room chat no longer starts a solo race.
- **Bumpy Karts page:** the lobby keeps its own floating panel, now in the same row style.
- This replaces the two-panel lobby layout from v1.60.1.

Files: `client/index.html`, `client/lobby.js`, `client/game.js`, `package.json`.
Checks: `tests/lobby.mjs` + `tests/map-groups.mjs` pass (12). Headless browser at 1600x900 and 1366x768:
- create room, pick colour/look, host picks map by card (room map changes);
- chat Enter (no race starts), − / + bots, Leave + Back (solo menu returns);
- the results box on a phone is scrollable;
- no page errors.

Not yet tried on a real phone.
