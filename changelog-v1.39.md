# v1.39.0: Aim in all directions at full power, a realistic slingshot, weightier movement and the dive (Bridge Basket Blast)

Includes v1.37.1 (real home card) and v1.38.0 (balloon tubs), which were not pushed yet.

## Slingshot aiming: always full power
- How long you hold no longer changes the distance. **Every shot is full power** (`V_SHOT` 24 m/s).
- **Aim left/right and up/down:**
  - **PC:** move the mouse; it is captured on your first click, and Esc gives it back. W/A/S/D or the arrow keys also work.
  - **Phone:** drag on the screen to aim.
- **Hold left click** (Space, or the new **PULL** button on phones) to draw the band all the way back, which takes 0.6 s. The bar turns green when fully drawn; **let go** to fire. Letting go before it is fully drawn cancels the shot.
- Distance now comes from the **angle**. Aim lower (about 34°, the lowest allowed) for far, fast shots. Aim high for lobs: they land closer and take longer to arrive.
- **No flat shots:** straight across the pool you have to lob, which gives the runner time to dodge.
- You see the **first part of the arc** as dots; where it lands stays hidden. Bot shooters pick a low or high arc and aim the same way.

## Camera
- When you shoot, the camera is **right behind your buddy**: you see their back, the slingshot, the tub and the bridge.
- It turns with your aim and tilts up as you aim higher.

## The slingshot (Blender)
- A **natural forked branch** with bark, pale cut ends, cord ties where the tubes are tied, and a paracord grip in your colour. It stands on a weighted base with sandbags.
- **Amber rubber tubes and a leather pouch** are drawn live by the game:
  - The tubes **get thinner as they stretch**.
  - The pouch is drawn **straight away from the shot**: low and back for a high lob.
  - Your buddy **holds it with both hands** and leans back.
  - On release, the pouch **snaps forward through the fork and wobbles out** on a stiff spring, and **the frame shudders**.

## Runner movement
- **Momentum:**
  - Speeding up takes a moment; slowing down is quicker.
  - Sidesteps build up and stop with momentum.
  - You have less control in the air.
- **Body language:** the buddy leans into speeding up and back when braking, and squashes more after harder landings.
- **Dive:** **double-tap Space** (or double-tap JUMP on phones). The first tap jumps; the second, within 0.35 s, launches a forward belly-dive (+2.2 m/s, up to 5.8 m/s). You land in a 0.5 s belly slide, then take 0.35 s to get up.
  - While diving or sliding you lie low, so **balloons at chest height fly over you**.
  - You **can dive off the edge**.
  - It has its own whoosh and slide sounds.
- Bot runners don't dive.

## Numbers (`BRIDGE` in `shared/bridge.js`)
`V_SHOT` 24, `PITCH_MIN` 0.6, `PITCH_MAX` 1.4, `PULL_TIME` 0.6, `ACCEL` 9, `DECEL` 14, `AIR_CONTROL` 0.35, `STRAFE_ACC` 16, `STRAFE_STOP` 20, `STRAFE_AIR` 6, `DIVE_TAP` 0.35, `DIVE_PUSH` 2.2, `DIVE_MAX` 5.8, `SLIDE_TIME` 0.5, `GETUP` 0.35, `DIVE_TOP` 0.45.

Bots only: about 4–5 hits per run, all bot runners finish, and knock-offs are rare.

## Files
- **Sim:** `shared/bridge.js`
- **Screen:** `client/bridge.js`, `client/bridge.html`, `client/buddy-physics.js`, `client/bridge-audio.js`
- **Models:** `art/bbb_common.py` (tubes no longer twist), `art/bbb_props.py`, `art/bbb-props.blend`, `client/public/models/bbb-props.glb` (255 KB)
- **Tests:** `tests/bridge.mjs` (22 tests), `tests/buddy-physics.mjs`
- `package.json`

All 210 tests pass.
