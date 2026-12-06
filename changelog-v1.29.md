# v1.29.0: two games on one home page, Bumpy Karts options, Blender bumper kart, cartoon wobble

Council (design review, 16 seats) verdict: a home page with two big cards, separate menus, five Bumpy Karts options that change how a round plays, "physics-based cartoon" done as springy motion first, a proper Blender bumper kart, and no character remodel until the wobble is judged.

## Home page
- Opens on **Gravity Kart: Two games, one link**, with two big cards: **Gravity Karts** (green; downhill racing, solo or with friends) and **Bumpy Karts** (orange; bumper sumo, solo vs bots).
- The things that belong to you in both games live here: your name, your rider, graphics quality and tilt steering.
- Each game has its own menu with a **← Home** button. The Gravity Karts menu is the old race menu (all tracks, modes, online play, phone controller). Leaving a Bumpy Karts match returns to the Bumpy Karts menu.
- Room invite links (`…/#ABCD`) still skip the home page and open the lobby.

## Bumpy Karts options (saved on your device)
- **Arena size:** Small (9 m radius: chaos), Medium (13 m), Large (17 m: room to plan). The shrink speed scales with the size.
- **Shrinking ring:** on or off.
- **Rounds to win the match:** 1, 2 or 3.
- **Floor:** normal, or **icy**: grip drops from 7 to 1.8, so everyone slides and shoves carry much further. The floor turns pale blue with frost scratches so you can see it's ice.
- **Bot difficulty:** Easy, Normal or Hard. This changes how sharply bots aim, how loosely they weave, how well they time a dash and how early they notice the edge, never their speed.
- **Bots:** 1 to 7.
- In the simulation these are parameters of `createArena({ options })` (`arenaConfig` in `shared/arena.js`), ready for the server later.

## Blender bumper kart (`client/public/models/bumper.glb`, 189 KB, about 5k faces; source in `art/gravity-kart-models.blend`)
- Chunky cartoon proportions with soft, pillowy surfaces (subdivided): a fat round black rubber ring and floor pan, a short tall tub, a raised nose that hides the legs, a backrest with round knobs, a white side stripe and nose patch, a seat, a big steering wheel, emissive headlights and tail lights, and the chrome pole with a glowing spark cap (dims while the dash recharges).
- The body colour (`Paint`) is re-coloured per racer, and a `Seat` marker places the rider. If the file can't load, the code-built car is used.

## Cartoon physics wobble (both games)
- Riders sit on a spring-damper: speeding up tips them back, braking pitches them forward, turns and hits swing them sideways, and a hard bump or a landing squashes them (squash and stretch), then it all wobbles back.
- In Bumpy Karts the car shell also rocks and hops a little on hits. It's purely visual: physics and online sync are unchanged.

## Files
`client/index.html` (home page, Bumpy Karts menu, styles), `client/game.js` (navigation, Bumpy options, race wobble), `client/sumo.js` (arena size and icy floor, Blender car, wobble), `client/models.js` (`buildBumperModel`), `client/lobby.js` (room links skip home), `shared/arena.js` (options), `client/public/models/bumper.glb` (new), `tests/arena.mjs` (11 tests), `package.json` (1.29.0).

## Next
- Playtest. If the riders still don't read as "physics cartoon" with the wobble, remodel the 8 riders in Blender with rounder, squashier shapes.
- Online Bumpy Karts if friends like it.
