# v1.67.3: sharper lesson videos; new default kart

Yash (17 Dec): the lesson background looked low quality; and "change our game's default car to exactly this one" (yellow kart picture).

## Default kart (free toy kart, `kart.glb`)
- Rebuilt in `art/gk_karts.py` as design `toy` (writes `client/public/models/kart.glb`; the old model is kept as `art/kart-toy-v1.64.glb`): yellow tub with a long open cockpit, high-back grey seat with stitched ribs and bolsters, black roll hoop, T handlebar with black grips (upright node `Bar`; `GripL`/`GripR` hand markers), twin white stripes, white chequered side decal, grey wrap-around front bumper with two amber light strips, grey side skirts, black tyres with grey 5-spoke rims. 7.5k triangles, 239 KB.
- New Garage picture `client/public/karts/toy.jpg`. `tests/kart-legs.mjs` passes (nothing mistaken for a leg; on the road; under 250 KB).

## Lesson videos
- Backgrounds recaptured from the game at 2560x1440 on High (`art/intro/still-menu2.png`, `still-grid2.png`). The old stills were 1280x720 shots taken while the game's automatic resolution drop had halved the picture, then enlarged.
- Lessons now render at 1920x1080 (`OS = 1.5` in render.py: drawn in 1280x720 units, rasterised at 1.5x) and encode at CRF 26 (was 1280x720 at CRF 31). All six lessons, stings included, re-rendered with the new default kart in the backgrounds.
