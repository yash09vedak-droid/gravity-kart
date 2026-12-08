# v1.41.6 — Live Bumpy Karts menu, black rubber bumpers

- Bumpy Karts menu is live: a bots-only bumper match runs in the stadium behind the menu (like the live bridge behind the Bridge Basket Blast menu). Slow orbiting camera, karts bump and splash into the pool, the crowd cheers, and a new match starts a moment after one ends. No HUD or engine sounds; only a quiet crowd.
  - `sumo.js`: `startDemo()` / `demoing()`; demo skips banners, toasts, end screen and the follow camera. Phones (portrait) use a further, higher camera with a view offset so the ring sits under the title.
  - `game.js`: `showSection('bump')` starts the demo; leaving the menu, Play, or going online stops it. The main loop and camera code treat the demo like a match.
  - `index.html`: `#bump.live` swaps the still picture for a see-through gradient (the JPG stays as the fallback).
- Bumper ring is black rubber again (`art/bumpy_kart.py`, material `Rubber`); `bumper.glb` re-exported. Body stays in the racer's colour.
