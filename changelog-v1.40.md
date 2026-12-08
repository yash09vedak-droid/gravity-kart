# v1.40.0: Jungle and Snow Jungle for Gravity Karts (graphics build, step 1 of 4)

The grey cone mountains and the flat pines are gone. Every Gravity Karts track now runs through a dense jungle, with a Snow Jungle version to choose from. Plan: `claude/plan-graphics-v1.40-v1.43.md`. Client only: nothing in `shared/` or `server/` changed.

## What changed
- **Jungle** (default) and **Snow Jungle**: new setting "Scenery" in Settings. It is cosmetic and local: each player sees their own choice, even in the same online race. Grip and speed do not change in snow. It also colours the sky behind Bumpy Karts until the v1.41 stadium.
- **18 new Blender props** (`art/gk_jungle.py` -> `client/public/models/gk-jungle.glb`, 157 KB): two big jungle trees (with simpler far versions), palm, slim tree, two ferns, broad leaves, red hibiscus, pink flowers, hanging vines, two mossy rocks, START gate, FINISH arch with a timing screen, marshal hut, tyre wall.
- **New `client/scenery.js`**: bakes each prop into one coloured mesh and draws the plants as instanced meshes in 96 m chunks along the track, so only the stretch you can see is drawn. Placement is seeded per track.
  - Three bands by distance from the road: ferns, flowers and rocks close to the barriers; big trees, palms and vines behind them; simple trees further back.
  - Painted jungle backdrop (two rings of canopy that follow the camera) instead of the cone hills.
  - Jungle floor texture and darker soil by the road; the ground by the road is 1 m lower than the road (was 2 m), so the plants reach barrier height.
  - Sun through the leaves: one soft see-through shade layer along the road, on every tier.
  - Gates: START and FINISH are now real gantries with painted boards. Huts use the new hut. Tyre walls sit on the outside of the four sharpest bends. If the model file fails to load, the old flat banner and box huts are used.
  - Snow Jungle: the same models with frosted crown colours and snow on every upward face; white ground; falling flakes (150 / 300 / 450 on Low / Medium / High, none on Lite).
- **New quality tier: Lite** (for weak phones such as the Redmi A2). Screen render scale 0.7 (the automatic resolution drop can still go lower), no shadows, no reflections, no mirror, no wind streaks, effects at 20%, close fog, fewer plants (about 22% of High), no far trees, no snow. **30 fps cap** by default on Lite (setting "Lite frame rate": 30 fps or Max); the 120 Hz simulation is not affected.
- **"Running slow? Switch to Lite" toast**: if Low stays under about 33 fps for 6 seconds in a race (after the automatic resolution drop), a button offers Lite. It never switches by itself.
- Quality tiers now set fog, draw distance and plant density together (see the table in `scenery.js`). Changing quality or scenery rebuilds the world.
- The rear-view mirror draws only nearby plants (it is a 384 px picture).
- `globalThis.__gkInfo()` for browser checks: draw calls, triangles, geometries, instance counts per band, quality, scene.
- Version 1.40.0 in `package.json`. References saved to `art/refs/`. Previews: `art/preview-gk-*.png`.

## Measured (headless Chrome with swiftshader, 1280x720, Hillside, start of a race)
Real frame rates cannot be measured this way. Numbers are per frame, with the mirror included on some frames.
| Tier | Draw calls | Triangles |
|---|---|---|
| Lite | about 60 to 100 (64 of them are the 8 karts) | about 135k to 160k |
| Low | about 170 | about 300k |
| Medium | about 310 to 410 | about 0.73M to 1.0M |
| High | about 290 to 350 (435 on a mirror frame) | about 0.86M to 1.0M (1.5M on a mirror frame) |
Download: dist 2.79 MB (was 2.6 MB).

## Checked
- `node --test tests/*.mjs`: 210 pass, 0 fail.
- Browser: Jungle and Snow Jungle on Lite, Low, Medium and High; Hillside, Razor, and the 10x long track; switching scene, quality and track live; no script errors, no failed requests; Bumpy Karts still plays.

## Not done yet / known gaps
- Light beams through the canopy (High only) were planned and are not in this version.
- Real-phone check on a Redmi A2: not done. Please play one race on Lite and Low there and say how smooth it is.
- Karts and riders are still the old ones (helmeted Blob Buddies come in v1.42); Bumpy Karts keeps its old arena until v1.41.
- Spectators are still the capsule people.
