# v1.37.0: Pool arena, slingshots and water balloons (Bridge Basket Blast)

Built on v1.36.0 (Blob Buddies), which was never pushed, so this zip holds both. Based on Yash's concept pictures: a pool arena on a sunny day.

## The arena (props modelled in Blender, `art/bbb_props.py`)
- The crash mat is gone. The bridge now crosses a **big blue pool** with a tiled floor you can see through the water, drifting water ripples and floating **life rings** that bob.
- **Piers** stand in the pool on concrete footings with yellow and black hazard stripes.
- A **walkway around the pool** with a concrete wall, white coping, wall lamps and a **yellow railing**.
- Around it:
  - scaffold **banner towers** with "BRIDGE BASKET BLAST" banners (printed on both sides)
  - **floodlight towers**, orange **tents**, orange **flags**, round and pine **trees**
  - green and blue **mountains**
  - a bright **blue sky**
- The **finish gate** has a big screen with scrolling blue arrows above the FINISH sign.

## Slingshots instead of cannons
- Each shooter has a **wooden Y slingshot, 1.5 times a buddy's height**, with a grip in their colour and a real rubber band and pouch that stretch back as you pull.
- **Controls:**
  - **PC:** aim with the mouse, **hold left click** to pull the band (full in 1 s; the power bar shows how far), and **let go** to fire. Space also works for pulling.
  - **Phone:** touch and hold, drag to aim, and lift to fire.
  - The **harder the pull, the farther** the balloon flies. The launch angle is fixed (about 52°); only the pull sets the distance.
  - A tiny tug does nothing. After a shot, you load the next balloon in 0.9 s.
- **Your shooter** leans back and holds the pouch with both arms out. The band snaps forward and wobbles after the shot, and the slingshot turns to where you aim.

## Water balloons
- They are **80% the size of the old basketball** (radius 0.24 m), glossy, in the **shooter's colour**, and wobble in flight.
- They **burst** on whatever they hit: the runner, the deck, the pool or the walkway. Each burst makes a splash of droplets, with a ripple on the water. They no longer bounce.
- Sounds: band creak while you pull, twang on release, pop on a burst, plop in the water.

## Fairness changes
- The **runner no longer sees landing rings**: they have to read the balloons in the air.
- Shooters stand **13 m out** on the pool walkway (was 8.5 m), so balloons fly for 1.1 to 1.6 s and are harder to land.
- **While pulling, the shooter sees only the first part of the arc**, not where it lands. Judging the pull is the skill.
- Bot runners now judge balloons like people do: they react after a short delay and misjudge where a balloon will land by up to about a metre.

## Falling
- You **splash into the pool**: a big splash with droplets and a ripple. You sink a little, bob up, and are back at the checkpoint after 1.6 s.
- The camera watches from the side.

## Numbers (`BRIDGE` in `shared/bridge.js`)
- `BALL_R` 0.24, `PULL_TIME` 1.0, `RELOAD` 0.9
- `V_MIN` 12 and `V_MAX` 28 m/s, `LAUNCH_ANG` 0.9 rad
- `PLAT_X` 13, `WALK_Y` 1.0, `MUZZLE_Y` 2.5, `POOL_HALF` 11
- `RANGE` 25, `FALL_TIME` 1.6

Bots only, 8 seeds × 5 players per row:

| Bot skill | Runners finishing | Hits per run | Shots that hit |
|---|---|---|---|
| Easy | 100% | ~4 | ~11% |
| Normal | 100% | ~8 | ~17% |
| Hard | 100% | ~4 | ~9% |

On Hard, the bot runners also dodge better, which is why hard shooters land fewer hits. Real players will be hit more because they don't get rings. Knock-offs are rare with bots; tune `SHOVE` after a playtest if friends want more of them.

## Files
- **Changed:**
  - Simulation: `shared/bridge.js` (slingshot pull and fire, balloons that burst, pool, bot shooters and runners)
  - Screen: `client/bridge.js` (arena, slingshots, balloons, splashes, controls, cameras), `client/bridge-models.js` (`makeSling`), `client/bridge-audio.js` (stretch, twang, pop, plop, splash), `client/bridge.html` (texts)
  - Home page: `client/index.html` (Bridge Basket Blast card and How to Play text)
  - Models: `art/bbb_props.py`, `art/bbb_scene_preview.py`, `art/bbb-props.blend`, `client/public/models/bbb-props.glb` (199 KB), `art/preview-scene.png`
  - Tests: `tests/bridge.mjs` (18 tests, rewritten for slingshots and the pool), `tests/buddy-physics.mjs`
- **Removed from the models:** the cannon, cannon pad and crash-mat tile.

## Size and speed
- A round is about 55–95 draw calls and 80–105k triangles. The models total about 465 KB (buddy 266 KB + props 199 KB).
- Not yet checked on a real phone: try Low quality first.
