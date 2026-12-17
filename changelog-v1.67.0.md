# v1.67.0: the Garage (five new karts for coins) and the Racing lines lesson

Points 1 and 2 of Yash's 17 Dec plan. Points 3 to 6 (parts/paint/decals, helmets, the kart design tool, the wind tunnel) wait until after CrazyGames: `claude/roadmap-garage-and-design-tools.md`.

## Garage (Gravity Karts only)
- Five karts from Yash's reference sheet, built in Blender by `art/gk_karts.py` (sources `art/gk-kart-<id>.blend`, models `client/public/models/kart-<id>.glb`): Classic Cruiser 500, Trailblazer 800, Striker GT 1,200, Jungle Rhino 1,500, Comet X 2,000 coins. The toy kart stays free and the default.
- Looks only: every kart drives exactly the same (core.js untouched). In a race the body (`Paint`) takes the racer's colour; the Garage pictures show the reference colours.
- Each kart keeps the toy kart's rig: same `Bar`/`Lever` subtree (rider's hands), same seat and wheelbase, stands on the road at the same height. 6.0k to 8.3k triangles, 161 to 228 KB each (heavy parts thinned with a decimate pass; off-road tyres lifted 3.4 cm so the tread sits on the road).
- `shared/garage.js`: `KARTS` catalogue, `cleanKart`, `shopItem('kart:<id>')`, `botKart(name)` (bots pick from their name, so everyone in a room sees the same).
- `shared/progress.js`: ops `buy` (`{ t:'buy', item:'kart:<id>', equip }`: price always from the catalogue, needs the coins, never twice, free kart not for sale) and `equip` (owned or free); `kartOf(p)` falls back to the toy kart. Uses the existing `owned` and `look` fields.
- `client/progress.js`: `buyItem`, `equipItem`, `myKart`.
- `client/models.js`: `loadKart(id)` loads a kart once (your own first, the rest 1.5 s after the main models); `buildKartModel(..., kartId)` falls back to the toy kart until it arrives.
- `client/game.js`: racers' karts via `kartIdOf` (you: equipped; bots: `botKart`; online: the roster's `kart`); the menu kart is yours (`homeKey` includes the kart and whether it has loaded); Garage window `#garBox` (cards with thumbnails `client/public/karts/<id>.jpg`, Buy needs a second tap within 8 s, "need N more" when short, Drive this / Driving).
- Nav: Garage button `#gGar` after Missions (hidden under 440 px wide, where the bar has no room; Missions has a "Spend coins in the Garage" button `#misGar`). Missions text now says coins buy karts and "nothing costs real money".
- Online: HELLO carries `kart` (lobby.js, all four places, plus `resendLook()` after a Garage change); server cleans it (`cleanKart` in app.js), keeps it on the client (`room.setProfile`), sends it in the lobby list and race roster (bots: `botKart(name)`); net.js copies it onto the karts.
- `tools/pack.mjs`: Bumpy Karts and Dunk Dash packs drop the Garage models and pictures.

## Lesson 6: Racing lines (1:10)
- Scene `line`: top-down right-hand corner. Too fast on the tight line = slides wide; lamp post vs big field; the racing line drawn outside, apex, outside; tight line vs racing line.
- Scene `flow`: speed lost comes back slowly; brake on the straight, roll through; fast exit vs slow exit; speed killers (sliding, wall scrape -35%, braking for nothing); "Smooth is fast!".
- Same voice (`af_heart+af_bella:0.6`), stings and 4% music bed as the other lessons. `client/public/intro/lines.mp4` (2.1 MB) + `lines.jpg`; entry in `LESSONS` (client/intro.js); source in `art/intro/` (script.py, render.py, timing-lines.json).

## Tests
- New `tests/garage.mjs` (catalogue, buy/equip rules, bot karts, the five models' rig/size/file limits) and one online test in `tests/online.mjs` (kart from HELLO to lobby and roster; bots bring theirs). Full suite: 319 pass.
- Browser (local build): bought Striker GT with 1,300 coins -> 100 left, menu kart changed; Bumpy and Dunk Dash pages clean with no Garage; How to Play shows six lessons; Racing lines plays.
