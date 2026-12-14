# Chaos Club (Gravity Kart repo): handoff (as of v1.60.0 built, deploy commands given, push NOT confirmed, 14 Dec 2026)

Paste this whole file into a new Claude chat to continue. It is written to be enough on its own. Per-version detail is in `claude/changelog-v*.md` in the Project "Chaos Club Party Game" (v1.48.0 to v1.50.0 are there).

## 0. Read first: what is on GitHub and what to ask Yash
- CrazyGames SDK and ads are in since v1.54.0 (CrazyGames builds only). Yash made `gravity-karts-crazygames.zip` but is NOT uploading to CrazyGames yet.
- **On `main`: v1.59.1** (`a53adeb`). **v1.60.0 (bright green Gravity Karts menu, 4 map groups) is built but not confirmed pushed**, zip `chaos-v1.60.0.zip`.
- **Mascot:** everyone plays as the Chaos Club mascot (`art/chaos_mascot.py` -> `buddy.glb`): body in the player's colour, 8 head items (Cap, Beanie, Crown, Propeller = the full mascot look and the default, Bunny, Curly wig, Pigtails, Afro) plus the kart helmet (hat 8, now unused). The kart games now use the player's head pick. More accessory slots (glasses, outfits) are NOT built: suggested as a later step. Docs: `claude/mascot-design.md`.
- **Next Dunk Dash steps:** Yash to playtest the tubs and tubes (v1.56.1), then course 3 (climb + rope swing) to continue the lap.
- **Decided 13 Dec:** keep ONE repo and ONE Render service for all three games (Claude's advice, Yash agreed); split later only if a game needs its own team/engine. One paid always-on server when going public.
- **Big change (13 Dec):** the pack is now **three separate games** for CrazyGames, each "Chaos Club presents …": **Gravity Karts** (`/`), **Bumpy Karts** (`/bumpy`), **Dunk Dash** (`/bridge`, formerly Bridge Basket Blast). No Chaos Club home page. `npm run pack` makes `dist-cg/<game>/` for upload. **Ads are now allowed, through the CrazyGames SDK only** (still no loot boxes or paid items). Gravity Karts is published first. v1.54.0 added the CrazyGames SDK in all three (`client/crazy.js`). Next: upload Gravity Karts to the CrazyGames Developer Portal and test with their QA tool; then "land directly in gameplay" for Full Launch. The server must be always-on for public play (Render free sleeps): Yash to decide hosting.
- **Not seen yet on a real screen:** Render deploy of v1.50.3 (16 maps), Razor/Slalom jerks, Misty Pass, map picker, chin cam, emotes, and now Wrecking Run on phone/PC with a real GPU.
- Workspace clone: re-clone `yash09vedak-droid/gravity-kart` (public) to `/home/claude/yash09vedak-droid/gravity-kart`. Claude cannot reach `gravity-kart.onrender.com`. A local headless Chrome + Playwright works for screenshots (see section 3).
- Build in ONE chat at a time. **Next version: v1.60.1 for fixes, v1.61.0 next** (shared progress moved to a later number).

## 0b. Current direction: the Hexagon Gauntlet (Bridge Basket Blast)
Six courses round a hexagon over the pool; one runner, everyone else attacks; whole lap timed. Docs in the Project: `claude/ninja-course-design.md`, `claude/course2-wrecking-run.md`, `claude/raft-escape-design.md`, `claude/council-hexagon-courses-4-6.md`.
1. Bridge crossing (exists). 2. **Wrecking Run (v1.51.0, attackers on foam ramps v1.52.0; standalone in the menu)**. 3. Short climb (climbing-animal style) with thrown stones (two head hits = fall) and a rope swing. 4. Soap Slide down to water level (throwers drop foam blocks; reuse Gravity Karts lane code). 5. Trapdoor Sprint (secret armed tiles that shake 0.4 s before dropping). 6. Raft Escape finale (paddle A/D, bail, lean; wave pumps, balloons, cannon; storm).
Build order (council): course 2 (done) → join bridge + course 2 as the start of the lap → 3 → 4 → 6 → 5. Open: per-course time caps, Quick (3 courses) vs Full lap, stones vs mud balls.

## 1. What it is
**Chaos Club**: a party game pack for a friend group and office colleagues (Yash Vedak, maker-educator, Mumbai; comfortable with React/Vite, three.js, ESP32). One link for phone and PC.
- **Gravity Karts**: downhill gravity-kart racing (no engine: gravity, brake, tuck, slipstream). Solo vs bots (0 to 7), or online in friends-only rooms (4-letter code, up to 8 racers). Modes: basic, water balloons, oil slicks, power-ups. Missions and coins.
- **Bumpy Karts**: bumper-car sumo in an indoor stadium with a water pool.
- **Bridge Basket Blast**: one runner crosses a bridge over a pool while the others fire slingshot water balloons (solo and online).
- **Phones:** landscape, tilt steering, Customize controls, fullscreen.

**16 maps** (v1.50.3; no more 3x/5x/10x buttons, every map is one fixed length). Ids, shortest first in the picker: Hillside 0 (1,184 m), Razor 2 (1,208 m), Slalom 4 (1,597 m), Straight Drop 3 (1,755 m), Launch Pad 5 (1,896 m, launch map), Skyfall 6 (1,916 m, launch map), **Misty Pass 12 (1,917 m)**, Long Haul 1 (3,218 m), **Switchback Ridge 7 (4,000 m)**, **Sheer Drop 9 (5,000 m, straight)**, **Grand Descent 8 (7,000 m)**, **Free Fall 10 (8,000 m, straight)**, **Terminal Velocity 11 (12,000 m, straight)**. Then three constant-slope straights (one slope all the way, no jumps, no bumps, 4 abreast, speed builds for about a minute then levels off at the drag limit): **Endless Slope 13 (10,000 m, 9%, 900 m drop, about 139 km/h top)**, **Endless Plunge 14 (10,000 m, 20%, 2,000 m drop, about 211 km/h)**, **Cliff Run 15 (8,000 m, 50%, 4,000 m drop, about 251 km/h)**. Their names are placeholders; a human keyboard player at 250 km/h on Cliff Run is untested (bots finish all three with no falls). The picker lists them by length, so Cliff Run sits with the 8 km maps. Launch maps have bobsleigh walls on the outside of corners (2.1 m); jumps are smooth rollers with throw physics. Scenery: Jungle, Snow Jungle or Coast (v1.58). Riders: the Chaos Club mascot (v1.57).

**Owner rules (keep them):**
- Solo developer: keep scope tight and push back on creep. Change only what's needed and show changed functions, not whole files.
- `shared/*` has **no rendering code** (a test greps for three|document|window|canvas). The server runs the same code.
- Test physics headless in node before handing over.
- No open voice chat (Discord/WhatsApp), no loot boxes, no paid items. **Ads only through the CrazyGames SDK (changed 13 Dec).** Our own character designs.
- Menu art comes only from in-game models and scenes. Phone changes must not disturb the PC interface.
- Model use: Opus for plans (netcode, architecture), Sonnet for building from a plan, Haiku for value, text and colour tweaks.
- Claude cannot push to GitHub; Yash runs the PowerShell lines himself.

## 2. Where things are and how to deploy
- **Repo (Windows):** `C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart`. GitHub `yash09vedak-droid/gravity-kart`, branch `main`.
- **Live:** https://gravity-kart.onrender.com. Render autodeploys `main` (build `npm install && vite build`, start `node server/index.js`). Free plan sleeps: open the site about a minute before friends join.
- **Deploy routine:** Claude builds and tests in the cloud workspace, zips every changed file (cumulative: an incomplete zip once broke a Render deploy) and sends it with `SendUserFile`. Yash runs these **from the repo folder**, ONE LINE AT A TIME:
```
cd "C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart"
Expand-Archive "C:\Users\Yash Vedak\Downloads\chaos-v1.60.0.zip" -DestinationPath . -Force
git add -A
git commit -m "v1.60.0: bright green Gravity Karts menu with 4 map groups"
git push
```
  If stray `.blend`/`.blend1` files show up, use an explicit `git add <file list>` instead of `-A`. "LF will be replaced by CRLF" warnings are harmless.
- **Never paste the Neon connection string into chat**; `DATABASE_URL` goes only into Render's environment settings.

## 3. Stack and layout
- **Stack:** three.js 0.160, Vite multipage (`client/index.html`, `pad.html`, `bridge.html`), Node `ws` server.
- **Running tests:** one file at a time: `node --test tests/<file>.mjs`. The full glob can stall; `others.mjs` takes over 2 minutes (skipped in the last full run). Last full run (v1.50.0): every file passes except that `lobby.mjs` was flaky once before a timing fix (now waits for the first track build).
- **Browser checks (if a browser tool reaches localhost):** Playwright at `/home/claude/.npm-global/lib/node_modules/playwright/index.mjs`, args `--use-gl=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; run against `PORT=8787 node server/index.js` after `npx vite build`.
- **Layout:**
```
shared/  core.js (kart sim in track coords s,d,psi,v,h,vy at 120 Hz; buildTrack, trackFor, stepRace, botControl; LEGACY flags),
         tracks.js (turtle route builder, TRACKS[16], chapters() for the long straight maps, switchbacks() for Hillside routes, minSeparation),
         trackstats.js (trackSummary/statLine/byLength/countTurns for the map buttons), missions.js, progress.js, wrecking.js (NEW v1.51: Wrecking Run sim),
         protocol.js (EMOTES etc.), balloons.js, oil.js, powers.js, awards.js, rivals.js, arena.js, bridge.js
server/  app.js, room.js, race.js, sumo.js, pads.js, lag.js, index.js
client/  game.js (world, HUD, cameras, races, settings S/DEF, buildTrackButtons), misty.js (Misty Pass dressing), emotes.js (emote art),
         bridge.js (Bridge Basket Blast page; runs both courses), wrecking-view.js (NEW v1.51: Wrecking Run look),
         models.js (kart.glb loading + legPieces/stripLegs), net.js, lobby.js, preview.js, scenery.js, progress.js, sumo.js, bridge.js, tilt.js, phone.js, music.js, sfx.js
tests/   about 47 files; new/changed in v1.50.0: kart-legs.mjs (new), lengths.mjs (rewritten), tracks.mjs, grid-jumps.mjs, soak.mjs, progress.mjs, driving-v148.mjs, lobby.mjs
```
- **LEGACY flags** (`shared/core.js`) keep the v1.2 parity tests valid: `{ headingLimit:false, heldKeyDrift:true, soft148:true, driftCap:true, coarseSpacing:false }`. Tests toggle them (parity sets `driftCap`; fall.mjs sets `driftCap=false`; line.mjs sets `coarseSpacing=true`).
- **Track data flow:** `TRACKS[id]` (name, blurb, ctrl, grade fn, minGrade, smooth, jumps, abreast, launch, **bridge**, **scenery**) -> `trackFor(id)` builds the centreline (`getSpacedPoints`, 1 m steps, exact arc length) and returns `tr` including `tr.bridge` and `tr.scenery`. The server and client clamp track ids by `TRACK_COUNT` (16). The old `length` plumbing is dormant: `lengthsOf` returns `[1]`, `ALL_LENGTHS=[1]`.

## 4. Recent versions (newest first; details in the changelogs)
- **v1.60.0:** Gravity Karts menu restyled after Yash's Bumpy Karts mockup, in bright glossy green + yellow (CSS block "v1.60" at the end of the style in index.html). The 16 map cards became 4 group cards (`#mapGroups`: Quick Runs, Big Air, Long Rides, Extreme; rule `groupOf`/`groupMaps`/`MAP_GROUPS` in `shared/trackstats.js`, test `tests/map-groups.mjs`); tapping a group opens its map list `#mapPick` above the cards. The live mascot + kart (`HOME` in game.js, dist 6.0, at [0.52, 0.5]) is now the centrepiece. Race Setup keeps preview, Road, Karts, Camera, Scenery, Bots; Rival bots (+ Reset rivalries), Mirror, Steering assist, Mouse look and Mouse speed moved to Settings (`#mMore` link opens it). Phone: `.kmain` no longer squeezed to one screen. Details: `changelog-v1.60.0.md`.
- **v1.59.1:** Scenery row (Jungle | Snow | Coast, `data-k="scene"`) added to Gravity Karts Race Setup; Yash could not find Coast in Settings. Details: `changelog-v1.59.1.md`.
- **v1.59.0:** GTA-style mouse camera everywhere (`client/mouselook.js`: `mouseDelta`, `createOrbit`): mouse right = look right, mouse up = look up; shared settings `mouseInv` (off/on = invert up/down) and `mouseSpd` (slow/normal/fast) in gk-settings. Fixed the reversed left/right of the Wrecking Run runner camera (`rcam`). New orbit camera in Gravity Karts (`mouseCam` in game.js, chase + rider views) and Bumpy Karts (`ctx.mouse` in sumo.js): click to capture, eases back after 1.5 s. Details: `changelog-v1.59.0.md`.
- **v1.58.0:** Gravity Karts scene **Coast** (`SCENES` in `client/scenery.js`: LOOK.coast, `coastTex` backdrop with the sea arc turned by `orientCoast`, `sea()` plane, `sandTex`); in `buildWorld` (game.js) `groundAt` drops toward the sea on the left of the start-to-finish line and past the finish, rises into mountains on the other side; road fades to sand over the last 70 m; plants mostly palms, sparse on the sea side. `?peek` URL adds `__gkPeek` for browser checks. Details: `changelog-v1.58.0.md`.
- **v1.57.0:** the Chaos Club mascot replaces the Blob Buddy in all three games (same node contract: Buddy/Body/EyeL/R/ArmL/R/LegL/R/HatAnchor/Hat0-8/Prop; Paint = player colour); head items renamed (HAT_NAMES, CHAR_NAMES); karts use `char` as the head item (buddyRider/seatedBuddy take a hat); lobby 'Your look' row shown; buddy.glb 477 KB (test cap 500). Details: `changelog-v1.57.0.md`.
- **v1.56.1:** tubes go through the pool: a zig-zag chain from each slingshot's mouth, under the water, across to the next slingshot on the other side (`spotNodes`, `tubeCross(S,k)` at least 2 m from the piers at s = 0, 10, 20 …, `tubeRoute(S,k,j,from)`); drawn as one mesh after the water (water `depthWrite:false`); `TUBE_V` 24. Details: `changelog-v1.56.1.md`.
- **v1.56.0:** Dunk Dash bridge shooters: tub of 6 balloons per spot (`ammo`), range marker on the deck `MARK` m past each slingshot (runner crosses it or tub empty = `c.go`, event `moveUp`), jump (E / TUBE button) = tube slide (`boardTube`, `freeSpot` first come first served and still ahead of the runner on arrival, `tubeRoute`/`alongRoute`: side channels at `TUBE_X`, crossings under the pool at s = 5, 15, 25 …); full tub on `arrive`. Old auto-leapfrog removed. Details: `changelog-v1.56.0.md`.
- **v1.55.2:** Dunk Dash toy-beach world (`client/beach.js`): left = sand, cartoon palms with coconuts, umbrellas, beach balls, turquoise sea, floats, islands; right = grassy island with four empty signed plots for Hexagon courses 3-6; brighter sky, puffy clouds. No buildings (Yash: the world must suit the Blob Buddies, not humans). Details: `changelog-v1.55.2.md`.
- **v1.55.1:** lap built as ONE world (bridge, 4 m corner, Wrecking Run at s offset 64; `S_OFF` in client/bridge.js, `OFF` in wrecking-view.js); Wrecking Run attacker camera free with the mouse while holding (A/D curve); attacker stands up after a swim (`respawn` kick on `aback`); runner mouse look (`rcam`). Details: `changelog-v1.55.1.md`.
- **v1.55.0:** Dunk Dash lap: `shared/lap.js` runs the bridge then Wrecking Run as one timed run per runner (corner = checkpoint, cut between worlds for now); menu Course: Bridge | Wrecking Run | Both (lap); split times. Next loop step: join both in one world, then the other four sides. Details: `changelog-v1.55.0.md`.
- **v1.54.0:** CrazyGames SDK v3 in all three games via `client/crazy.js` (no-op off CrazyGames): loading/gameplay events, happy time on wins, midgame ads only on results buttons, rewarded double coins in Gravity Karts (progress op `bonus`), muteAudio/disableChat, updateRoom/leftRoom/invite links/instant multiplayer. SDK script added by `tools/pack.mjs` only. Details: `changelog-v1.54.0.md`.
- **v1.53.0:** split into three games (`client/which-game.js` picks the game; one game per page and per room; "Chaos Club presents" branding; `tools/pack.mjs` CrazyGames builds with relative paths and per-game files; server URL baked in via `VITE_SERVER`). Details: `changelog-v1.53.0.md`.
- **v1.52.0:** Wrecking Run attackers move freely (WASD camera-relative, mouse camera, jump, one action button) on narrow multicolour-foam ramps and platforms over a big pool (`POOL_HALF` 18); slipping off = splash, 3 s swim, back on your last platform. Sim: `route`/`walkways`/`floorAt` in `shared/wrecking.js`. Details: `changelog-v1.52.0.md`.
- **v1.51.0:** Wrecking Run (course 2), solo vs bots, greybox. `shared/wrecking.js` (sim), `client/wrecking-view.js` (look), menu row Course: Bridge | Wrecking Run, `tests/wrecking.mjs`. `moveRunner` exported from `shared/bridge.js`. Timer shows mm:ss. Details: `changelog-v1.51.0.md`.
- **v1.50.1 to v1.50.3:** the three constant-slope maps above (`grade: () => 0.09 / 0.2 / 0.5` in `tracks.js`, `ctrl: line(m)`); tests `tracks.mjs` and `lengths.mjs` now expect 16 maps. Full suite passed at v1.50.2; the four affected files plus progress, lobby, parity, core-api passed after Cliff Run, and `vite build` is OK.
- **v1.50.0**
  - **Misty Pass** (id 12, 1,917 m, 9 turns, 160 m drop, min radius 34 m, no jumps), from Yash's Vietnam reference video: bridge section s 470 to 650 (green-tinted deck, curved steel-cable railing instead of the green boards; walls skip that range), trees with yellow-black hazard rings, poles with a "DON'T GET HURT" board, "No TREEsome" diamond signs, a "SLOW DOWN" board, hydrangea planters. All scenery stands **beside the road outside the walls (no collisions)**. Data in `tracks.js` (`bridge`, `scenery` lists: `[kind, s, side or 'out'/'in', text]`), drawn by `client/misty.js` via `buildMisty(ctx)` called in `buildWorld`.
  - **Fixed-length maps:** the Length rows are gone (menu `.seg[data-k=length]`, lobby `#lLen`). New dedicated maps ids 7 to 11. Names and blurbs are Claude's picks, rename freely. Ridge and Grand Descent reuse the Hillside switchback layouts scaled (`SCALE_4K=0.6747`, `SCALE_7K=0.5665`); the three straight maps use `chapters()` slope profiles.
  - **Map buttons** are generated from `TRACKS` in `buildTrackButtons()` (`game.js`) and the lobby `#lTrack` (`lobby.js`), shortest first, each with `statLine(id)` e.g. `1,184 m · 4 turns · ↓100 m`. Turns = separate bends of at least 35 degrees tighter than 125 m radius. CSS: `.ktrk small`; mobile picker scrolls sideways (`grid-auto-flow:column`).
  - **Kart legs removed:** black leg tubes and white boots were pieces of `kart.glb` (`Dark` and `White` meshes); `legPieces`/`stripLegs` in `models.js` drop them at load time.
  - **Rider view = chin GoPro:** `POV_CAM = { up:0.9, back:-0.3, pitch:2.0, roll:0.8, fov:90 }` in `game.js`; camera leans with the helmet (`upper.rotation.z`); `povArms(m)` runs after the camera is placed and draws each arm from a point behind and below the lens to the glove, so arms are never cut off. Tunable.
  - **Emotes:** `client/emotes.js` draws the six (wink-tongue, laugh-cry, cool, turtle, wave, sleepy) as bright vector art; sprites use `toneMapped:false, fog:false`; buttons `#emoBar` are coloured canvases. `EMOTES` in `protocol.js` is unchanged (ids and toasts).
  - **Coins and missions:** `kmCoins(km)` = round(10*max(0.5, km/1.2)^0.7) (10 at 1.2 km, 23 at 4 km, 50 at 12 km); `lengthCoins` kept as a wrapper. New mission condition `minKm`. Long Hauler = finish a race of 4 km or more; Full Field = win vs 7 rivals on Switchback Ridge or Grand Descent (`track:[7,8]`); Tourist and All-Rounder = 7 different tracks (`TRACK_TOTAL` stays 7). `shared/progress.js` now imports `TRACK_COUNT` from `tracks.js`.
- **v1.49.5:** the real cause of the scenery speed jerks: three.js `getSpacedPoints` used a 200-entry arc-length table, so "1 m" steps were really 0.15 to 5.8 m. Fix `curve.arcLengthDivisions = 24000` in `buildTrack` (and the base-length curve) behind `LEGACY.coarseSpacing` (false = fixed). Razor world/speedometer ratio went from 0.71..1.24 to 0.98..1.03.
- **v1.49.4:** drift scrub capped (`DRIFT_DECEL_MAX = 4.5` m/s^2) and gentler wall-glance loss (`WALL_LOSS = 0.5`, max 0.35), behind `LEGACY.driftCap`.
- **v1.49.1 to v1.49.3:** jump-wall fix, host "remove player", last-message popup animation, Bridge slingshot placement fix.
- **v1.49.0:** missions and coins (`shared/missions.js` 20 missions, `shared/progress.js`, `client/progress.js` with localStorage `gk-progress` + outbox for v1.52/S, Missions modal `#misBox`, button `#gMis`).
- **v1.48.0:** 30-name bot pool from 8 communities; eased Hillside hairpins (spirals); soft wall contact; taller barrier on jump landings; respawn camera blend.
- **v1.47.x and earlier:** held-key steering ramps to 1.8 (original feel); smooth drawing between physics steps; bobsleigh launch maps; designed long tracks; phones; Blob Buddy riders; Jungle/Snow scenery.

## 5. Plans and decisions
- **Missions/shop plan:** `claude/plan-missions-garage-v1.49-v1.51.md` (Opus). Order: M1 missions + coins (done, v1.49.0). Next: **S = shared progress** per player across devices (Neon free Postgres reached only by the server via `DATABASE_URL`; `/api/progress/sync|link-code|link`; link a device with a 6-letter code). **Yash must first create the Neon project and add `DATABASE_URL` in Render.** Then **M2 Garage** (kart Paint/White/Chrome, Buddy body/Belly/Shoe, the 8 Bridge hats, helmet colour): looks only, nothing random, no real money. M3 (new Blender items) only if friends use the Garage. Note the plan called these v1.50/v1.51; the track build took v1.50, so renumber (S = v1.51.0, Garage = v1.52.0).
- **Council (9 Dec, `claude/council-party-game-hits.md`):** freeze new content for 4 weeks; then 5 builds (counters, weekly cup, spectator chaos, highlight clips, crash comedy pass), then three playtest nights and the launch gate. Not started. The missions, Misty Pass and long maps were added after the freeze was raised, so keep new content small and say so.
- **Open, unanswered:** Yash asked about rebuilding in Unity 6. Claude advised against it for now (offered a small prototype or the playtest plan). He never replied.
- **Open ideas:** side-view progress strip with elevation profile; a Design artifact "Gravity Karts UI theme"; Bridge game Ninja-Warrior-style obstacle course after the finish (council not run).
- **Possible next steps for Misty Pass:** solid in-road obstacles (needs new collision code in `shared/core.js`, server-authoritative, bots must avoid them) only if Yash wants hazards that can actually be hit.

## 6. Known gaps and risks
- **Not seen on a real screen:** the 16-card picker layout (likely three rows on desktop, check 1366x768 and phone), the bridge railing and boards on Misty Pass (positions and facing of signs were reasoned, not viewed), the chin-cam framing and arms (gloves should sit in the lower corners; adjust `POV_CAM`), emote sprites in a race. Expect small visual fixes.
- Switchback Ridge and Grand Descent have the minimum lane clearance (26 m) and sharp hairpin lead-ins (curvature change about 10.7 per 1000 m per m). Bots finish them with no falls, but human keyboard play on long hairpin maps is untested.
- Turn counts on the buttons use a definition (35 degrees, radius under 125 m); Hillside shows 4 turns although it has more gentle wiggles. Change `MIN_K`/`MIN_ANGLE` in `shared/trackstats.js` if Yash wants different counts.
- Razor and Slalom were deliberately NOT eased (it would lengthen them 21% and 34%).
- Bots tip in tight hairpins about once per long race on report-only soak; keyboard held-key tips in tight hairpins are by design.
- Nobody has played v1.45 onward on a real phone, or the launch maps online.
- The "behind" others mode online is not smoothed by `moveOn`.
