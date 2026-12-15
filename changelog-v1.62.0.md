# v1.62.0: Gravity Karts menu in the scattered "ribbons and hexagon pads" style, 15 Dec 2026

Built on v1.61.0 (`0151d69`). Yash: the menus look boring and boxy; he wants special-shaped, attractive buttons in a scattered but minimal layout, like his Horizon Chase "Cup select" reference. His choices: Gravity Karts first as the template (then copy to Bumpy Karts and Dunk Dash), hexagon pads for the main choices, setup options in a slide-out drawer, pads drawn flat on the screen (light for phones).

- **Hexagon pads:**
  - The 4 map groups (Quick Runs, Big Air, Long Rides, Extreme) are hexagon pads scattered in an arc around the mascot and kart: two-tone yellow or aqua top with a coral rim, a slanted dark label ribbon, and the group icon gently bobbing above.
  - The chosen group glows yellow.
  - The pads are SVG prisms in the CSS (data URIs), so no download.
- **Picking a map:** tap a group and its maps pop up as a small honeycomb of hexagons in the middle; the picked map turns yellow and the honeycomb closes.
- **Map ribbon:** the chosen map shows top centre in a red slanted ribbon (map name), with a dark sub-ribbon (length, turns, drop) (`#menuTrack`, new `#menuTrackSub`).
- **Bottom ribbons:** START RACE is a big slanted yellow ribbon at the bottom; RACE WITH FRIENDS is a dark ribbon beside it (moved out of the setup panel).
- **Corner tabs:**
  - How to Play, Settings and Missions are slanted dark tabs at the top; the useless "Play" tab is hidden.
  - The player chip is a slanted tab.
  - The controls are a small strip, bottom left.
- **Race options drawer:** a "Race options" tab on the right slides out the old Race Setup panel (preview, Road, Karts, Camera, Scenery, Bots, phone controller, more settings) with a close button.
- **Friends' room:**
  - The room panel is the drawer, always open.
  - The title hides; the four pads sit as a 2×2 on the left; the mascot shifts slightly left.
  - The ribbon reads "Racing with friends · …".
  - The bottom ribbons hide (the room has its own Start race).
- **Landscape phones:** the title is hidden (the logo chip names the game), the pads are smaller, the tabs show icons only, Race options sits bottom right, and the drawer is half the screen.
- Only `#menu.hz` (the Gravity Karts menu) changed. Bumpy Karts and Dunk Dash are unchanged until Yash approves this look.

Files: `client/index.html` (class `hz` on `#menu`, markup moves, CSS block "v1.62"), `client/game.js` (`trackText` sets the ribbon, `optDrawer` for `#optTab`/`#optX`, `openPick` sets `#menu.picking` and `data-g`, room camera offset), `package.json`.
Checks: `tests/lobby.mjs`, `tests/map-groups.mjs`, `tests/idle-fade.mjs` pass (14). Headless browser at 1600x900 and an 844x390 phone:
- group pad → honeycomb → map pick;
- Race options drawer;
- create room, map picked by pad, Leave and Back (the solo menu returns);
- START RACE starts a race;
- no page errors.
