# v1.34.0: Bridge Basket Blast (solo vs bots), as its own page

The third Chaos Club game (formerly "Wall Crossing"), built to the approved one-page design (`claude/wall-crossing-design.md` in the Claude Project).

**Built on v1.31.0** (origin/main on 7 Dec 2026). v1.32.0 and v1.33.0 (Chaos Club home, per-screen sound, anthem) were never pushed, so the game lives on its own page and touches almost nothing shared. Hooking it to the home card's `#goWall` button is a small follow-up once v1.32 is in.

## Play it
- Local: `npm run build`, then `node server/index.js` and open http://localhost:8787/bridge (or `npm run dev` and open /bridge.html).
- Live, after pushing: https://gravity-kart.onrender.com/bridge

## The game
- One runner crosses a 60 m girder bridge (100 m on Long) to the FINISH gate in 45 s (70 s on Long). Everyone else has a basketball cannon on scaffold platforms on both sides.
- Runner: runs forward by itself; A/D or ◀ ▶ to step sideways, S/BRAKE to slow down, Space/JUMP to jump. A hit shoves you sideways. Go over the edge and you bounce on the crash mat, then restart at the last checkpoint (every 20 m) after 1.5 s, with 1 s where balls pass through you.
- Gunners: mouse aims a ring on the bridge and click fires (phone: drag to aim, let go to fire). A dotted arc shows the shot. 1.2 s reload. Basketballs bounce up to 2 times on the deck.
- Leapfrog: once the runner passes your platform, your cannon hops to the next free platform ahead (1.5 s, no firing while it moves).
- Fair warning: every ball in the air shows an orange ring where it will land.
- Points: finish = 10 + whole seconds left; not finished = 1 per 10% of the bridge crossed. Hit = 1, knock-off = 3 (a fall within 3 s of your hit). Everyone runs once; most points wins.
- Menu (blue theme): name, rider, bots 1–5, bot skill, bridge length, graphics Low/High. Saved in `gk-settings` (`wbBots`, `wbDiff`, `wbLen`; rider, quality and volumes shared with the other games).
- Sound: menu and final results have a short original 112 BPM loop; no music during rounds. Game sounds: cannon thoomp, bounces, hit thud, crash-mat boing + crowd "ooh", 3-2-1 beeps, whistle on GO, air horn and cheer at the finish.
- Look: sunset sky, girder bridge with chevrons and red edge lights, scaffold platforms, yellow cannons, crash mat with target rings (decoration only), floodlight towers. Runner and gunners are the existing riders on two little running legs. Static scenery is merged into a few meshes (about 80–105 draw calls). The page adds about 15 KB gzipped of code and no new models.

## Files
- New: `shared/bridge.js` (simulation, no rendering), `client/bridge.html`, `client/bridge.js` (screen), `client/bridge-audio.js` (sound), `tests/bridge.mjs` (16 tests).
- Changed: `vite.config.js` (adds the bridge page to the build), `server/app.js` (`/bridge` serves the page), `package.json` (version).

## Tuning (bots only, 8 seeds × 5 players each)
| Bot skill | Bot runners finishing | Hits per run | Falls per run |
|---|---|---|---|
| Easy | ~93% | ~10 | ~0.7 |
| Normal | ~80% | ~16 | ~0.9 |
| Hard | ~65–90% | ~20 | ~0.4–0.8 |

One hit in the middle of the bridge pushes you close to the edge but doesn't knock you off; a second hit or a hit near the edge does. Humans react slower than bots, so expect more falls in real play. Main knobs, all in `BRIDGE` in `shared/bridge.js`: `SHOVE` (3.0), `RELOAD` (1.2), `RUN_V` (3.2), `TIME` (45), `W` (1.4).

## Not yet
Online rooms (next build), home card hook-up, card art from the concept picture, tilt steering for the runner (touch buttons only for now), better characters and physics.
