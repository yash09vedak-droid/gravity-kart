# v1.64.0: bumper car like the mockup, smoother gravity kart (build 2 of 3)

Replaces the Codex test build of the same number (that one was never pushed and is dropped).

## Bumpy Karts: new bumper car (`art/bumpy_kart.py` -> `client/public/models/bumper.glb`, `art/bumpy-kart.blend`)
- Matches `art/refs/Chaos_Club_Bumper_Kart_Arena.png`: a low, soft toy tub (pieces fused with a voxel remesh, then smoothed) sitting in a much fatter black rubber ring (tube radius 0.30 m, was 0.23), no tyres.
- Big ball knobs on the backrest corners, front fender bulbs, black seat pad, white side stripes, white headlights, pink tail lamps.
- **Glowing rim lights:** 30 small warm bulbs round the top edge of the tub (material `RimLight`, emissive; Low quality shows them as plain yellow dots).
- Pole at the rear with a glowing ball.
- **Fix:** the ball (`Cap`) now has its pivot at its own centre. Before, its pivot was at floor level, so when `sumo.js` scaled it 2.4x during a dash, the ball also jumped about 4 m up the pole.
- Same contract: `BumpRoot`, `Cap*`, `Seat` (now at z 0.81, rider seated correctly in the browser check), `Paint`. 8.2k triangles, 156 KB (was 106 KB).

## Gravity Karts: smoother kart (`art/gk_kart_toy.py` -> `client/public/models/kart.glb`, `art/gk-kart-toy.blend`)
- The yellow body pieces (tub, nose, cowl, side pods, rear deck) are fused into one soft shell (voxel remesh 18 mm, smooth, decimate to about 2.6k triangles); the thin wing end plates stay separate.
- Curved mudguards now wrap all four wheels (front and rear), like the jungle mockup, instead of flat slabs.
- **Fix:** the script now also removes the old `Light` mesh before rebuilding, so re-running it no longer doubles the headlights.
- Same contract: `KartRoot`, `Body` (Paint), `Bar`, `Lever`, wheel spots unchanged. 7.7k triangles, 215 KB (was 196 KB).

## Tests and checks
- New `tests/bumper-model.mjs`: nodes, Paint, triangle and size caps, Cap pivot on the ball, Seat height, car standing on the floor.
- `kart-legs.mjs`, `bumper-model.mjs`, `arena.mjs` (11), `sumo-online.mjs` (9) pass. `vite build` and `npm run pack` pass: Gravity 2.11 MB, Bumpy 2.47 MB, Dunk Dash 1.41 MB.
- Browser (Chrome, swiftshader, 1366x768): Bumpy Karts match and Gravity Karts race start look right; riders seated; karts on the road.
- Models built headless with Blender 5.3 in the workspace (same scripts open in Yash's Blender 5.2).

## Next
- v1.65.0 = build 3: bright in-game lighting and colours for all three games (sky fill, warm sun, saturation), bloom on High only.
