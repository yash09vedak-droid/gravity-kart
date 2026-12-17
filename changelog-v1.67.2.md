# v1.67.2: the five Garage karts rebuilt to match Yash's sheet

Yash (17 Dec): the v1.67.0 karts all looked built on the same body; they should be twins of the reference sheet.

- `art/gk_karts.py` rewritten. Each kart is now its own vehicle: own wheel size, track and wheelbase, ride height and body, built round the seated rider (mascot x ±0.37, y -0.96..-0.10, z 0.32..1.11). Bodies are lofts (rounded cross-sections swept front to back, `loft()`), with wheel wells and the cockpit cut out (`wells()`, `cut()`, boolean before the voxel smoothing). Off-roaders have a narrow tub between the wheels with flares.
  - Striker GT: low wide sports body, high rear haunches, swept amber headlights, twin white stripes, chequered haunch, wide black grille and splitter, tall wing. Wheels R 0.27.
  - Trailblazer: narrow yellow tub on big knobbly tyres (R 0.33), flat bonnet, round lamps, vertical grille, bull bar, roll cage just over the rider with a 3-lamp bar, mirror, mountain decal.
  - Comet X: low blue wedge, black cowl, purple neon lines, cyan slit lights, cyan glowing tyre rings with purple hub rings, big swept fins with neon edges. New material `Glow2`.
  - Classic Cruiser: rounded teal roadster, big round fenders and lamps, cream bonnet with gold star, chrome grille and bumpers, cream rims, purple seat, antenna.
  - Jungle Rhino: green tub on big tyres (R 0.34), two cream horns, fog lamps, orange rims, side stripes and roll bar.
- Steering wheel instead of handlebars: node `Bar` is tilted (local Z = the column) so game.js's `bar.rotation.y = steer` turns it about its column. Gloves `BarMitts` on the rim; empties `GripL`/`GripR` mark the hands. `Lever` (hand brake) is a child of KartRoot.
- `client/game.js` `glbKart`: if the model has `GripL`/`GripR`, the rider's arm ends (glove positions) come from them; the toy kart keeps the old positions.
- `client/models.js`: on Low graphics, emissive colours are kept (lamps and neon still glow).
- New Garage pictures (`client/public/karts/*.jpg`) rendered with the mascot seated. Sizes 210 to 271 KB, 7.7k to 9.4k triangles.
- `tests/garage.mjs`: models need Bar/Lever/Body/GripL/GripR, hands within reach of the shoulders, karts differ in height, files under 300 KB.
- Comparison renders: `/tmp/kc` in the workspace (tool `/home/claude/tools/render_kart.py` seats the mascot and matches the sheet's camera).
