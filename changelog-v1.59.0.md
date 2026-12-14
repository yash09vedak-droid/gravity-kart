# v1.59.0: GTA-style mouse camera in all three games, 14 Dec 2026

Built on v1.58.0 (`654f285`). Yash: the second course's mouse controls were inverted; he wants a GTA-style mouse camera option in all the games.

- **Bug fixed (Dunk Dash, Wrecking Run runner):** moving the mouse right turned the view left. It now turns right. The attacker camera and the bridge shooters' aim were already right: mouse right = right, mouse up = up.
- **One mouse rule everywhere** (`client/mouselook.js`): mouse right turns the view right, mouse up looks up, the way GTA does it.
- **New settings, shared by all three games** (stored in the shared `gk-settings`):
  - **Mouse look:** Normal or Invert up/down. Inverting flips only up/down, as GTA's invert option does.
  - **Mouse speed:** Slow (0.55x), Normal or Fast (1.7x).
  - In Gravity Karts and Bumpy Karts: Settings > Mouse look / Mouse speed. In Dunk Dash: two new rows under Graphics on the menu.
- **New: mouse camera in Gravity Karts and Bumpy Karts.** Click the game view during a race or match to capture the mouse (Esc frees it), then move the mouse to swing the camera round your kart: up to about 150 degrees each way, looking a little up or down. Like GTA driving, the camera eases back behind you about 1.5 s after the mouse stops. In Gravity Karts' Rider view the mouse turns your head. The mouse is given back automatically when the race ends. Phones and touch controls are unchanged.
- `__gkInfo()` (browser checks) now also reports the mouse camera's yaw and pitch.

Files: `client/mouselook.js` (new), `client/game.js`, `client/sumo.js`, `client/bridge.js`, `client/index.html`, `client/bridge.html`, `tests/mouselook.mjs` (new, 2 tests), `package.json`.
Checks: full suite 303 pass. Headless browser: mouse captured and camera swung right and up in Gravity Karts and Bumpy Karts; Wrecking Run runner turns right with the mouse; no errors.
Not checked: the feel on a real mouse (the speed and the 1.5 s return are tunable in `mouselook.js`: `MOUSE_SPEEDS`, `idle`).
