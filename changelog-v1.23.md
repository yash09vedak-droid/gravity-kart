# v1.23.0 — Blender kart and eight riders, rider picker

## What changed
- **New 3D models made in Blender** (`client/public/models/kart.glb` 155 KB, `riders.glb` 681 KB, source `art/gravity-kart-models.blend`): a chunkier cartoon kart (about 4k triangles) and eight riders: Rex, Mochi, Zippy, Koa, Blaze, Pixie, Finn, Pom (about 3.7k triangles each).
- **Rider picker** before the race:
  - Solo: "Your rider" row in the menu (saved in settings as `char`). Bots get a spread of the other riders.
  - Online: "Your rider" row in the lobby. The choice goes to the server in the hello message, is stored on the player, shows in the lobby list payload and in the race start roster (`char`), so every screen shows the same rider. Bots get one from their colour slot. Unset players default to `colour % 8`. Characters may repeat (colours stay unique).
- **Fallback**: if the GLB files fail to load, the old procedural kart is used, so nothing breaks.
- Server serves `.glb` as `model/gltf-binary`.

## How the models plug into the animation (unchanged contract)
Node names the game finds: `Bar` (steering bar, rotates with steer), `Lever` (brake lever slides with brake), `Upper*` (rider body, pivot at the hip, leans and tucks), `Pupils*` (slides sideways with steer). Arms, number plate, shadow blob and the name label stay procedural. `Paint` material is re-coloured per racer. Low graphics swaps every material for a cheap matte one. Blender numbers repeated node names (`Upper001`...), so the loader looks them up by prefix.

## Files
`client/models.js` (new), `client/game.js`, `client/lobby.js`, `client/index.html`, `client/net.js`, `server/app.js`, `server/room.js`, `server/race.js`, `shared/protocol.js` (`CHAR_COUNT`, `cleanChar`), `tests/char.mjs` (new, 3 tests), `package.json` (1.23.0).

## Not done / next
- Real-phone check of frame rate with 8 karts using the new models (about 12 draw calls per kart; Low quality uses plain materials).
- No in-menu 3D preview of the riders yet; the picker is name buttons.
