# v1.61.0: one colour per game, idle music fade, Dunk Dash phone fixes, 15 Dec 2026

Built on v1.60.2 (`930b7e0`). From the council of 15 Dec (colours, music and sound to attract players aged 10 to 40 without manipulative tricks) and Yash's Dunk Dash phone screenshots. Yash chose aqua for Dunk Dash and a music fade after about 3 minutes idle.

- **One bright colour per game, one shared kit:**
  - Gravity Karts green (v1.60), **Bumpy Karts orange** (burnt-orange panels so the yellow buttons stand out), **Dunk Dash aqua** (beach water).
  - Shared everywhere: yellow "go" buttons, white titles with a dark outline in the game's darkest shade, and a glossy yellow-to-orange second title word.
  - The Bumpy Karts friends' room panel (`#lobby.bk`) is orange too.
  - CSS blocks "v1.61" at the end of the styles in `client/index.html` (`#bump ...`) and `client/bridge.html` (`#menu ...`).
- **Labels no longer cut off** ("Cou", "Bridg", "Mous" in Dunk Dash; "Flo", "Arena Size" in Bumpy). Panels are a little wider on desktop (30vw), and a row's buttons move to the next line only if they really don't fit.
- **Menu music fades after 3 minutes with no input** and comes back on the next tap, click or key, or when a new screen's music starts. New `client/idle-fade.js`, used by `client/music.js` (Gravity and Bumpy) and `client/bridge-audio.js` (Dunk Dash). Test: `tests/idle-fade.mjs`.
- **Dunk Dash on upright phones:**
  - The menu scrolls as a page (Match Setup was squashed into a small box).
  - The aiming tip sits above PULL and the X, wraps, and fades after 6 s.
  - The TUBE button sits beside PULL instead of on top of it.
  - "GO!" and the round messages have a dark outline, readable against the sky.
- Not changed yet (council next steps): the Chaos Club sound logo, tap "pop" sounds, the 5-second test with players, phone-speaker check of the menu tunes.

Files: `client/index.html`, `client/bridge.html`, `client/lobby.js`, `client/music.js`, `client/bridge-audio.js`, `client/idle-fade.js` (new), `tests/idle-fade.mjs` (new), `package.json`.
Checks: idle-fade, music, lobby, map-groups and all bridge tests pass (52). Headless browser: Bumpy Karts and Dunk Dash menus at 1366x768, the Dunk Dash menu and a round on a 412x880 phone. No page errors.
