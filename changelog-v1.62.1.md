# v1.62.1: Gravity Karts menu exactly like Yash's mockup, new toy kart, no karts sinking into the road, 15 Dec 2026

Built on v1.62.0 (never pushed; this zip carries both). Yash sent a finished mockup ("Gravity_Karts_Race_Options.png"): "the current interface looks ugly, change it to exactly like this", plus "change the kart 3D model to exactly like the one in this picture, and don't let the kart glitch inside the road".

- **Menu, as in the mockup** (CSS block "v1.62.1" in `client/index.html`, `#menu.hz` only):
  - **Top bar:** one rounded dark-green bar with a glowing lime border: yellow play button, How to Play | Settings | Missions, separated by lines. The player chip is the same rounded style. The "Gravity Karts" chip is yellow with a kart icon.
  - **Title:** a green swoosh behind GRAVITY KARTS and a yellow underline under the tagline.
  - **Map ribbon:** red map ribbon under the START banner, dark stats bar below.
  - **Map groups:** slanted dark-green cards with a glowing lime border and the group icon on top; the chosen card turns dark navy with a yellow edge and gets a yellow ">>" button under it. Extreme sits on the right (behind the drawer when it is open, as in the mockup). A group's maps pop up as slanted cards in the same style.
  - **Bottom buttons:** START RACE is glossy yellow with a lime glow and a chequered flag; RACE WITH FRIENDS is dark green with a lime glow.
  - **Race options:** a rounded dark-green panel with a glowing lime border, a yellow icon, a red close button and rounded rows. The friends' room panel uses the same style.
  - **Controls:** a full-width bar along the bottom: keys, "1 – 8 Players · Solo vs bots or with friends" and a chequered flag.
- **New kart model** (`art/gk_kart_toy.py` → `client/public/models/kart.glb`, `art/gk-kart-toy.blend`):
  - A short, chunky toy kart: rounded nose with two headlights in chrome rims, front mudguards, low tub, slim side pods, black bucket seat with bolsters, rear wing on struts with body-colour end plates, front bumper, chrome exhaust, fat tyres with grey hubs.
  - It keeps the old steering bar and white knobs, so the mascot's hands still line up.
  - Body = Paint (each racer's colour), as before. 6,576 triangles, 196 KB (was 155 KB).
- **No more karts sinking into the road:**
  - In a race the kart leaned in corners by turning about its centre on the ground, so the inner side dipped into the road. It now leans on the outer wheel (`placeKart` in game.js).
  - The menu kart sat on one point, so a wheel could sink on the sloping start area. It now sits on all four wheels (`placeOnTrack` uses `wheelFit`).
- `tests/kart-legs.mjs` now checks the new kart: no piece cut away, `Bar`/`Lever`/`Body` present, the tyres touch the road and nothing goes below it, and the file stays under 250 KB.

Files: `client/index.html`, `client/game.js`, `client/public/models/kart.glb`, `art/gk_kart_toy.py` (new), `art/gk-kart-toy.blend` (new), `tests/kart-legs.mjs`, `package.json`; plus v1.62.0's `changelog-v1.62.0.md`.
Checks: kart-legs, lobby and map-groups tests pass (13). Headless browser at 1600x900 and 1280x720 (menu, map cards, Race options drawer, a race start with the new karts) and an 844x390 phone. No page errors.
