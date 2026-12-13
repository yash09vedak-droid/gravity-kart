# v1.55.1: Dunk Dash fixes from Yash's play test, 13 Dec 2026

Built on v1.55.0 (`d57bf26`).

- **Lap in one world:** the bridge, a 4 m corner and Wrecking Run are built in a single world, so Wrecking Run's gantries and balls are visible ahead while you cross the bridge; course 2 is played in place (no world switch). Straight on for now; the hexagon turn comes with the full loop.
- **Wrecking Run, attacker holding a ball:** the mouse now turns the camera freely (further back, to see the whole course); A/D (phone: stick) curve the swing; the orange ring still shows where it will cross. On grabbing, the camera starts facing the path.
- **Wrecking Run, attacker after a fall:** stands upright again after swimming back (the tumble was never reset).
- **Wrecking Run, runner:** the mouse looks around (click to capture it); W still runs along the path; without the mouse the view drifts back behind you.

Files: `client/bridge.js`, `client/wrecking-view.js`, `package.json`.
Tests: bridge 22/22, wrecking 15/15, lap 4/4. Headless browser: full 2-player lap, Wrecking Run visible from the bridge, no errors.

Not in this build (needs a rules change, waiting for Yash's answers): bridge shooters with 6 balloons per tub and tube slides to the next slingshot.
