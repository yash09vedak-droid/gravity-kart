# v1.41.7 — Live home screen from the game's own models, deeper blue pools

- Home screen ("Pick Your Chaos") background is now the game itself, not a picture: the real jungle track just past the START gate, the real gravity kart and the Blob Buddy (propeller hat) waving and bouncing beside it, with a slow camera sway. Nothing is shown that is not in the game, and it improves automatically when the game's models and scenery do.
  - `game.js`: `HOME` settings (positions, camera, where on screen the pair sits), `homeScene(on)`, `homeTick(t)`; the camera aims at the pair and a view offset keeps them right of the title (under it on phones). `showSection('home')` builds it; any other screen removes it and clears the view offset.
  - `bridge-models.js`: `makeBuddy` also returns `rest.bodyY` (for the bounce).
  - `index.html`: `#home.live` swaps the still picture for a see-through gradient; `home-hero.jpg` stays as the fallback.
- Pool water is a deeper, bluer colour in both games: Bumpy Karts caustic water and flat (Lite) water in `arena-art.js`; Bridge Basket Blast water and pool floor in `bridge.js`.
