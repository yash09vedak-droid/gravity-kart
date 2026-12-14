# v1.60.0: bright green Gravity Karts menu, 14 Dec 2026

Built on v1.59.1 (`a53adeb`). Yash asked for the Gravity Karts menu to look like his Bumpy Karts mockup, with bright, attractive colours. His choices: bright green + yellow, 4 big map groups, the live mascot + kart in the middle, and only the main rows in Race Setup.

- **New look:** glossy bright-green panels (top bar, name chip, Race Setup, controls bar), yellow buttons with a shine, a thicker dark-green outline on the title, and a glossy yellow-to-orange "KARTS".
- **4 map groups instead of 16 small cards:** Quick Runs (5 maps under 2 km), Big Air (2 jump maps), Long Rides (5 maps, 3 to 8 km), Extreme (4 maps, 10 km or huge drops). Each card has its own icon. The chosen group gets a yellow glow and a tick and shows the map name. Tap a group to open its map list above the cards; picking a map closes the list. A group remembers the last map you picked in it.
  - The grouping rule lives in `shared/trackstats.js` (`MAP_GROUPS`, `groupOf`, `groupMaps`), so a new map joins a group by itself.
- **Mascot + kart in the middle:** the live 3D mascot waving beside his kart (the game's own models, so no extra download) is now closer and sits between the title and the cards.
- **Race Setup is shorter:** preview, Road, Karts, Camera, Scenery, Bots, Start Race, Race with friends, phone controller. Rival bots (with Reset rivalries), Mirror, Steering assist, Mouse look and Mouse speed moved to **Settings** (link "More settings" at the bottom of the panel). The settings themselves are unchanged.
- **Phone fix:** on phones the menu now scrolls instead of squashing the cards and Race Setup into one screen.

Files: `client/index.html`, `client/game.js`, `shared/trackstats.js`, `tests/map-groups.mjs` (new), `package.json`.
Checks: `tests/map-groups.mjs` (every map in exactly one group). Headless browser at 1600x900 and on a phone (844x390): group tap, map list, map pick and the Settings link all work, with no page errors. Not yet seen on a real phone.
