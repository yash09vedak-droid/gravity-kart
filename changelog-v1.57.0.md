# v1.57.0: the Chaos Club mascot in all three games, 14 Dec 2026

Built on v1.56.1 (`961230a`). Yash: deploy the mascot in all 3 games. Everyone plays as it, the body takes the player's colour, and players pick a head item (hats, the propeller and cute wigs) to look different.

- **New character model** (`client/public/models/buddy.glb`, made by `art/chaos_mascot.py`, source `art/chaos-mascot.blend`). It replaces the Blob Buddy everywhere: Gravity Karts riders, Bumpy Karts drivers, Dunk Dash runners and shooters, the menus and the home scene.
  - Bean body in the player's colour (`Paint`), cream belly, big glossy eyes, pink cheeks, open smile with a tongue.
  - Open blue hibiscus shirt with flat pink/yellow flower and leaf patches, collar and trims, a shell necklace, an orange star backpack with straps.
  - Short arms with hibiscus sleeves, white gloves with cuffs, white sneakers with orange soles and stripes.
  - Same part names, pivots and size as the old Buddy, so all existing animations (squash, blink, arm flail, legs, spinning propeller) work unchanged.
- **Head items (8 to choose from, plus the kart helmet):** Cap, Beanie, Crown, **Propeller** (the full mascot look: dark cap, goggles, star headphones, propeller; the default for new players), Bunny ears, **Curly wig**, **Pigtails** (with bows), **Afro**. Curly wig, Pigtails and Afro replace Chef, Viking and Headphones (the headphones are now part of the Propeller look). Hat 8, the racing helmet, is redrawn: white shell, rim in the player's colour, dark visor, face clear.
- **Kart games use your pick now:** Gravity Karts and Bumpy Karts used to force the racing helmet. Now each racer wears their chosen head item (the `char` value, already synced in online rooms). Settings > Your rider, and the online lobby's "Your look" row (now shown), list the head items instead of the old rider names Rex/Mochi/etc. Labels come from `HAT_NAMES` in `client/bridge-models.js` and `CHAR_NAMES` in `client/models.js`.
- **Size:** about 10.5k triangles for the base plus 0.5k to 3.4k per head item; only the chosen item is drawn. buddy.glb is 477 KB, up from 298 KB; the whole site is 4.3 MB. The test cap went from 350 to 500 KB.

Files: `art/chaos_mascot.py` and `art/chaos-mascot.blend` (new), `client/public/models/buddy.glb`, `client/bridge-models.js`, `client/models.js`, `client/game.js`, `client/sumo.js`, `client/index.html`, `tests/buddy-physics.mjs`, `package.json`.
Checks: full suite (301 pass after the cap change). Headless browser: all three menus, a Gravity Karts race, a Bumpy Karts match and a Dunk Dash round with the mascot, no errors.
Not checked: phone frame rate with 8 mascots (each one is heavier than the old Buddy), and whether the backpack ever pokes through the kart seat in some camera angle.
The old Blob Buddy script `art/bbb_buddy.py` is kept for reference; running it would overwrite buddy.glb with the old character.
