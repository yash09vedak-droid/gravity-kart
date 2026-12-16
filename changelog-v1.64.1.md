# v1.64.1: track layouts in the map list

- Opening a map group (Quick Runs, Big Air, Long Rides, Extreme) now shows each map's route from above inside its pill, with the name underneath: green dot = start, red dot = finish, the line turns orange then red where bends get sharp.
- The drawing is turned to fill its box, so long, nearly straight maps don't shrink to a thin sliver. (The Extreme maps really are straight, so they look alike.)
- `client/preview.js`: `drawPreview(canvas, id, length, routeOnly)`; routeOnly skips the height profile and picks the best rotation in 5-degree steps.
- `client/game.js`: map-button canvases are 240x130 and drawn route-only (`buildTrackButtons`, `drawTrackCards`).
- `client/index.html`: CSS block "v1.64.1" after the v1.62.1 pill rules: shows the canvas (unskewed) above the name; the pill grows to fit.
- Checked in Chrome at 1366x768, 1920x1040 and an 844x390 phone (Quick Runs and Extreme). No console errors. `map-groups.mjs` passes.
- Includes all of v1.64.0 (new bumper car, smoother kart), which had not been pushed yet.
