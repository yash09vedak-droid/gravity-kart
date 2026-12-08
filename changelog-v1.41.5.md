# v1.41.5 — Seated riders, new bumper car, bright stadium

- Riders sit in the car: the Buddy's legs go forward under the hood and its hands reach for the wheel, it is a bit smaller (0.82) and it sits on the cushion (`BUDDY_SIT` in `game.js`).
- New bumper car modelled in Blender (`art/bumpy_kart.py` -> `bumper.glb`, `art/bumpy-kart.blend`): glossy body in the racer's colour, a seat with a backrest, a white racing stripe, an inflated bumper ring in a deeper shade of the racer's colour, a wheel on a column, glowing pole ball. Same node names (BumpRoot, Cap, Seat).
- `models.js`: new `PaintDark` material, recoloured per racer to a deeper shade.
- Stadium palette brightened in `art/arena_stadium.py` (royal-blue steel, light walkways, turquoise pool tiles, blue/pink seats, brighter gold); `arena-stadium.glb` re-exported. Brighter ceiling, background and fog.
- Platform floor is near-white with blue and pink rings so the cars stand out.
