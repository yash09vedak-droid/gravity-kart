# v1.36.0: Blob Buddies and a Blender-built bridge (Bridge Basket Blast)

Yash asked for the whole scene and characters to be designed in Blender, with a fun party-game look and good physics. The characters are **our own original design** (not copies of any other game's characters).

## Blob Buddies (the new characters)
- A soft gumdrop body with a cream belly patch, big googly eyes sitting on top of the head, rosy cheeks, a small smile, noodle arms with mitten hands, and stubby legs in round sneakers.
- One body in each player's colour, plus **8 hats**: Cap (worn backwards), Beanie, Crown, Propeller (it spins), Bunny ears, Chef, Viking and Headphones. You pick yours in the menu ("Hat"); bots wear their own.
- Used for the runner and for the gunners standing behind their cannons.
- The menu shows **your** buddy on the start pad, wearing your hat, blinking and hopping.

## Body physics (looks only)
`client/buddy-physics.js`: springs, not a physics engine, so it's cheap on phones. Gameplay and the rules in `shared/bridge.js` are unchanged, so online play later sees the same game.
- **Running:** legs and arms swing, the body bobs and leans into the run, and sideways steps lean the body.
- **Jumping and landing:** stretches on take-off (arms fling up) and squashes on landing; the eyes bounce.
- **Getting hit:** the body is thrown sideways and wobbles back, the arms flail, and the gunner who hit you does a little cheer.
- **Falling off:** a floppy tumble with flailing arms and legs, a squash on the crash mat, then you pop back in at the checkpoint. The camera moves out to the side so you can watch yourself fall.
- **Idle:** breathing and blinking. Gunners lean back when they fire.

## Scene from Blender
- **Girder bridge:** 10 m segments with a chevron deck, yellow edges, side trusses, red edge lights and a pier every 10 m.
- **Crash mat:** puffy, quilted 4 × 4 m cushions.
- **Cannons:** chunky cartoon cannons on wheels, with a band in the gunner's colour. They aim and tilt to the real launch angle.
- **Also modelled:** the finish gate (with posts, lights, checker strip and crown), the floodlight towers and the cannon pads.
- **Kept from before:** the sky, the far hills, the checkpoint flags, the FINISH text and the basketballs.

## Size and speed
- Models: `buddy.glb` 260 KB (all 8 hats), `bbb-props.glb` 146 KB. This page no longer loads the kart riders.
- Each buddy and cannon is merged into a few meshes at load time, and repeated props are instanced. A full round is about 60–80 draw calls; triangles are about 57k on Low and 70k on High.

## Files
- **New:**
  - Blender sources: `art/bbb_common.py`, `art/bbb_buddy.py`, `art/bbb_props.py`, `art/bbb_preview.py`, `art/bbb_scene_preview.py`, `art/bbb-buddy.blend`, `art/bbb-props.blend`
  - Previews: `art/preview-buddies.png`, `art/preview-scene.png`
  - Models: `client/public/models/buddy.glb`, `client/public/models/bbb-props.glb`
  - Code: `client/bridge-models.js`, `client/buddy-physics.js`
  - Tests: `tests/buddy-physics.mjs` (9 tests)
- **Changed:** `client/bridge.js`, `client/bridge.html` (the "Rider" picker is now "Hat").

## Rebuilding the models
Blender 4.2+ (or the `bpy` Python module):
- `python3 art/bbb_buddy.py`
- `python3 art/bbb_props.py`

For previews, run `python3 art/bbb_preview.py` and `python3 art/bbb_scene_preview.py`.

You can also open the `.blend` files in Blender to tweak them, then export to glTF (`.glb`, +Y up), keeping the node names listed at the top of each script.

## Not in this build
- Blob Buddies in Gravity Karts and Bumpy Karts.
- Physics that changes gameplay (for example, stumbling that slows you).
- More outfits, patterns or face styles.
