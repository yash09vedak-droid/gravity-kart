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

# v1.23.1: tilt no longer sticks, landscape controller

- **Bug:** holding the phone like a wheel, auto-rotate flipped the screen at about 45° of tilt. The old code re-took "straight" on every screen flip, so the tilted pose became straight and steering stuck until you tilted the other way.
- **Fix:** the wheel angle is now measured against the phone body (gravity in device coordinates), so screen rotation plays no part. "Straight" is the nearest held pose (landscape either way, or portrait) plus a trim of up to 30° from "Set straight". If the phone is turned more than 70° for half a second (full lock is about 54°), that counts as a re-grip and straight follows the new grip, so connecting in portrait and then turning sideways just works.
- **Landscape controller:** on Connect, Android goes full screen and locks to landscape. iPhone can't lock, so in portrait the page asks you to turn the phone sideways (Rotation Lock must be off), with a "Use it upright anyway" button. New layout: Brake under the left thumb and Tuck under the right, with Boost and Throw above them like shoulder buttons and the wheel in the middle.
- Tests: `tests/tilt.mjs` now covers back-to-centre after every turn, auto-rotate mid-turn, a portrait-to-landscape re-grip and the trim.

# v1.23.2: simpler air drag box

- The Air Drag box now shows the status (Tucked or Upright) and below it one live force bar in newtons, which includes speed, tuck and slipstream. The separate Upright and Tucked rows are gone. The slipstream part is unchanged.

# v1.23.3: faster tilt steering, works in a controller grip

- **Bug:** holding the phone tilted back like a controller, or near flat, gave 0% steering (for example "-39° · steer 0%"). The old code only read the angle when the phone was upright like a wheel.
- **Fix:** steering is now how far the phone's left-right edge is tipped, the way phone racing games read it. It works upright, tilted back or flat. Which edge counts as left-right is set from gravity when straight is set, so auto-rotate still plays no part.
- **Faster response:** tilt and phone-controller input carry an `analog` flag (input slot 7). The sim then lets the steering follow the hand (rate 14/s instead of 3.5/s), so half steer arrives in about 40 ms instead of about 150 ms. Keys keep their gentle ramp. Old clients without the flag behave as before. The tilt filter is lighter (0.8 instead of 0.55 of each reading).
- **Link hint:** the phone shows "same Wi-Fi as the PC is faster" when it is relayed through the server with a round trip over 120 ms.
- Tests: `tests/analog.mjs` (new), plus controller and flat grip cases in `tests/tilt.mjs`.
