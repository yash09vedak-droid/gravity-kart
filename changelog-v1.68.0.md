# v1.68.0: ten playable characters (Yash's "Playable Characters" sheet)

Lighting (was planned as v1.68.0) moves to v1.69.0.

## The characters
Bolt, Beats, Checkers, Bow, Froggy, Ace, Pixel, Blaze, Stella, Frost: the Chaos Club mascot dressed as each character on Yash's sheet.
- Same mascot body, face, gloves, skeleton and node names, so every animation (running, kart seat, Bumpy seat, Dunk Dash) works unchanged.
- Each adds hair/headwear (spiky hair, goggles, caps, headphones, chequered bands, bow and long hair, frog bucket hat, aviator cap and ponytail, cat-ear headphones, space buns, ski goggles), an outfit (varsity jacket over a tee with a badge, or Pixel's hoodie with a controller), sleeves, trousers and their own sneakers; Bow, Ace and Stella have lashes; Beats has headphones round the neck, Froggy a backpack.
- Colour (Yash: "you decide"): the body wears the player's colour; hair, headwear and outfit keep each character's own colours. If it looks wrong, switch the preview colours in.
- Free for everyone (Yash: characters free, other perks can be bought later).

## Files
- `art/chaos_characters.py` (Blender, `python3 art/chaos_characters.py [ids] [--preview out.png] [--thumb]`): builds on `art/chaos_mascot.py` (run in-process via runpy; new env `MASCOT_NO_BLEND` skips saving its .blend). Writes `client/public/models/char-<id>.glb` (113-127 KB each, slimmed to about 5,500 triangles by a decimate pass) and `client/public/chars/<id>.png` (128 px picker pictures, about 8 KB each).
- Each glb holds six groups that hang on the mascot: `CharHead` -> HatAnchor, `CharBody` -> Body, `CharArmL/R` -> ArmL/R, `CharLegL/R` -> LegL/R.
- `shared/protocol.js`: `CHARACTERS` (id, name), `CHAR_BASE` 10, `isCharacter`; `cleanChar` accepts 0-7 (classic head items) and 10-19 (characters).
- `client/bridge-models.js`: `loadChar`, `loadAllChars(first)` (background, one after another, the player's own first), `charLoaded`, `onCharLoaded`; `makeBuddy` dresses the mascot (hides the base shirt, necklace, backpack, sleeves, shoes and head items, grafts the six groups, bakes, undoes). Until a character's file has loaded its wearer shows the classic mascot with the propeller.
- Pickers: Gravity Karts / Bumpy Karts "Your look" (`#lChars`, from `LOOKS` in client/models.js; characters with pictures), Dunk Dash "Pick your look" (`#mRider`, 18 buttons). Menus redraw when your character arrives.
- All `% 8` look clamps replaced by `cleanChar` (game.js, sumo.js, bridge.js, server/bridge.js). Bots keep the classic head items.
- Tests: `tests/characters.mjs` (10 files, six groups at the origin, under 140 KB, no Paint, pictures), `tests/char.mjs` updated.
- Download: about 1.2 MB more in total, loaded in the background after the game is ready, never blocking the start.
