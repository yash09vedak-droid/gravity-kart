# Chaos Club: full handoff (v1.85.0, 29 Dec 2026)

**Paste this whole file into a new Claude chat (or a new Claude Project's instructions) to continue.** It is written to stand on its own: the new account has none of the old Project docs or memory. Everything needed is either here or in the repo (`docs/`, `changelog-v*.md`).

---

## 1. Who and what

- **Owner:** Yash Vedak (Mumbai), solo developer, maker-educator. Comfortable with React/Vite, three.js, ESP32. Plays and tests on a Windows laptop, Chrome and an Android phone.
- **Chaos Club:** a browser party game pack for his friend group and office colleagues. One link for phone and PC; online friends-only rooms (4-letter code, up to 8 players). The name must keep the word "Chaos".
- **Three games, one repo, one server** (each is "Chaos Club presents …"; one colour per game):
  - **Gravity Karts** (`/`, green): downhill gravity kart racing (no engine: gravity, brake, tuck, slipstream). 17 maps including the Ski Flying snow map (track 16). Solo vs bots (0-7, Bot level 1-10) or online. Modes: basic, water balloons, oil slicks, power-ups. Missions, coins, Garage (5 karts for coins, toy kart free), 10 characters, tyres (heat, wear, bursts), kart rub, lessons (4 short videos).
  - **Bumpy Karts** (`/bumpy`, orange): bumper-car sumo in an indoor stadium with a pool.
  - **Dunk Dash** (`/bridge`, aqua; formerly Bridge Basket Blast): one runner, everyone else attacks, over a big pool. Courses 1 (Bridge, slingshot water balloons, tubes between slingshot spots) and 2 (Wrecking Run, one-use wrecking balls, attackers run freely on foam ramps) work solo and online. Course 3 is being redesigned (section 5).
- **Everyone plays the Chaos Club mascot** (a yellow bean buddy, `art/chaos_mascot.py` -> `buddy.glb`): body in the player's colour, 8 head items, 10 character outfits.
- **CrazyGames:** `npm run pack -- gravity` makes the rules-safe build of Gravity Karts in `dist-cg/gravity/` (v1.79.0) and stops if a banned feature is in it. Store title "Gravity Karts: No Engine", developer name Chaos Club, with friends' rooms since v1.81.0. NOT uploaded yet. Bumpy Karts and Dunk Dash packs are not rules-safe yet. Plan: `claude/council-crazygames-launch.md` in the Project; v1.80.0 = a better first minute, then covers, videos and text.

## 2. Owner rules (always follow)

- **Keep scope tight.** Solo dev: push back on feature creep, suggest the smallest version first. Before big or ambiguous builds, give the plan and ask the key questions first.
- **Change only what's needed.** In chat, show diffs or changed functions, not whole files, unless asked.
- **`shared/*` has NO rendering code** (the server runs the same simulation at 120 Hz; a test greps `shared/` for three|document|window|canvas, so even a word like "window" in a constant name fails it).
- **Test physics and logic headless in node before handing over.**
- Friends-only: **no open voice chat** (they use Discord/WhatsApp), **no loot boxes, no paid items**. Ads only through the CrazyGames SDK.
- Keep the download small (about 5 MB budget for game code and models; lesson videos are extra) and check phone frame rate; Low quality must stay light.
- **No Unity.** Don't run "gamedev-toolkit" style audit lists; keep to our plan.
- **Gravity Karts: don't change track layout, design or elevation** (that is a big build). Bigger jumps were done as a launch kick (`JUMP_KICK`), not by reshaping roads.
- Lessons and briefings: simple for young, non-technical players (no graphs; show karts doing it; smooth curves for racing lines).
- **Phone changes must not disturb the PC interface (and the reverse).**
- Sound: no music during races and rounds, only game sounds; music on menus and results. Nothing flashes more than 3 times a second; no streaks, countdown pressure or guilt messages.
- Our own character designs only (no copies of known cartoon characters).
- Plain, clear English; short answers; lead with the result.
- **Security: never paste the Neon `DATABASE_URL` into chat.** It goes only into Render's environment settings.
- **Claude cannot push to GitHub.** Claude zips the changed files; Yash pushes himself (section 3).

## 3. Repo, deploy and the delivery routine

- **GitHub:** `yash09vedak-droid/gravity-kart` (public), branch `main`. Clone it to work: `git clone https://github.com/yash09vedak-droid/gravity-kart`.
- **Yash's PC:** `C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart`
- **Live:** https://gravity-kart.onrender.com (Render free plan, autodeploys `main`; build `npm install && vite build`, start `node server/index.js`; sleeps after about 15 minutes idle, first open takes about a minute).
- **Commit identity:** `Yash <yash09vedak@users.noreply.github.com>`.
- **Always fetch `origin/main` first and build on the latest commit** (another chat or tool once pushed in parallel). Build in ONE chat at a time.
- **Delivery:** build and test in the workspace, then send a zip of every changed file with its folders (made against `origin/main`; make it cumulative if an earlier zip may be unpushed: an incomplete zip once broke a deploy). Give these PowerShell lines; **Yash runs them one line at a time**:
```
cd "C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart"
git pull origin main
Expand-Archive "C:\Users\Yash Vedak\Downloads\chaos-v1.82.1.zip" -DestinationPath . -Force
git status
git add -A
git commit -m "v1.82.1: <one line of what changed>"
git push origin main
```
  List the files `git status` should show. If stray `.blend`/`.blend1` files appear, use `git add <file list>` instead of `-A`. "LF will be replaced by CRLF" warnings are harmless.
- **Every build:** bump `package.json` version, write `changelog-vX.Y.Z.md` at the repo root, and update this `HANDOFF.md` (section 9 "Current state").
- **Version numbers:** next is **v1.85.1** for small fixes, **v1.86.0** for the next feature build.

## 4. Hosting (status 22 Dec)

- **Render free (Hobby) limits:** 750 instance hours/month, 5 GB bandwidth, 500 build minutes. On 21 Dec usage was about 85 h, 2.05 GB (HTTP 1.43 GB, WebSocket 640 MB), 28 build min, 2 services. Limits were NOT the problem.
- **The free instance got stuck twice on 21 Dec:** dashboard said "Live" but the site gave 502 with no logs. **Restart did not fix it; a fresh deploy did** (push a commit, or Manual Deploy > Deploy latest commit). Tell Yash this first if the site is down.
- **Keep-awake (optional, not set up):** a cron-job.org ping to the site every 10 minutes. Check first that 2 services kept awake stay under 750 h (one always-on service uses about 744 h a month; two would go over, so ping only the game service or only at play times).
- **Laptop backup (works):** on Yash's PC, `npm install`, `npx vite build`, `node server/index.js` (port 8787), then `cloudflared tunnel --url http://localhost:8787` gives friends a temporary https link.
- **Oracle Cloud Always Free (Mumbai):** setup scripts are in the repo (`deploy/oracle/setup.sh`, `update.sh`, `README.md`: swap, Node 22, systemd service `chaos-club`, Caddy with https on `<ip>.sslip.io`, an updater every 3 minutes that pulls `main`, rebuilds, and reverts and skips a commit whose build fails). **On hold: Oracle needs a credit card and Yash doesn't have one.**
- **Vercel is not suitable** for the game server (WebSocket functions are cut off by a max duration).
- **Size:** a first visit downloads about 5 MB; the lesson videos (about 26 MB in total) load only when opened (v1.80.0).

## 5. Course 3 of Dunk Dash (start here)

### History (both versions failed Yash's playtest)
- **v1.71.0 "Climb + stones + rope swing":** a straight climb up foam blocks, throwers on towers beside it. Yash: "just a straight climb and walk", stunned constantly. v1.71.1 added 1.2 s no-hit after a hit, shorter dizzy, one stone in the air per thrower, towers further out.
- **v1.72.0 "Lighthouse Siege" (live now, solo vs bots, greybox):** the route spirals round a hollow lighthouse (Yash's idea: throwers inside, run up helix stairs, step out onto 5 balconies + top gallery, 10 shared stones per balcony, 6 on top, one carried at a time, "WHO WASTED THE STONES?!" when a pile empties), runner climbs foam slabs outside (hold Space to grab ledges, hang, pull up, shimmy), then the rope swing to a landing pad.
- **Yash's verdict on v1.72.0 (21 Dec): "Didn't have fun at all."**
  1. Throwing stones has no pull-back feel: go back to **slingshots and water balloons**.
  2. Running up the tower stairs looks odd.
  3. No freedom: the runner only faces the obstacle and can't turn; attackers are restricted too.
  4. The runner climbs faster than attackers can reach the next balcony: unfair.
  5. Wants fun and fair, **real climbing physics, uneven obstacles like climbing a mountain**.

### Council verdict (21 Dec night; full text `docs/council-course3-mountain.md`)
Root cause: **the runner is still the bridge runner on a rail.** Fix the runner first.
1. **Step 1, a "movement gym", no attackers:** a free third-person runner (mouse-orbit camera, phone: drag on the right half; WASD relative to the camera; the buddy turns to face where it runs; walk / Shift sprint / Space jump / double-tap dive as now) on a small rocky **height-map** hill. Over about 50 degrees you can't walk up and slide down unless you **hold Space against the rock to climb** (WASD moves on the face). Ledges and flatter spots are rests; several routes. Yash plays it 10 minutes; go on only if it feels good.
2. **Step 2, the course:** a rocky island mountain (about 18 m) in the pool, 2-3 routes, rope swing finale if it fits. Attackers: the bridge's **slingshots + water balloons**, free movement on walkways and ramps around the mountain (Wrecking Run attacker controls), **tubes** up a level (faster than climbing, so attackers keep up). A balloon makes the rock **slippery for a few seconds** (a hit while climbing can send you sliding). Keep HIT_IMMUNE 1.2 s.
3. **Drop:** stones, carrying, the lighthouse, stairs.
4. **Time box:** if the gym isn't fun after one playtest, **park course 3 and build course 4, Soap Slide** (reuses the Gravity Karts lane physics).
- Build the free runner as a **separate mode**; don't change the bridge / Wrecking Run runner until it is proven.
- Bots on a height map: follow a precomputed gentlest-climbable path. Online later (predict like the Wrecking Run attacker, v1.67.8).

### Yash's answers (22 Dec)
1. Build the movement gym first: **yes** (built as v1.73.0). 2. **No stamina.** 3. **Keep the rope swing**, but in the real course, not the gym. 4. If the gym isn't fun: **one more tuning round, then decide** (then Soap Slide).

### The gym as built (v1.73.0, waiting for Yash's 10-minute playtest)
- Dunk Dash > Course > **Climb gym**. Solo, no bots, always the same hill (seed 7), a clock and "best so far", R (phone: the round arrow) restarts.
- `shared/hill.js`: `HILL` config (all the feel numbers), `makeHill(seed)` (64 x 64 height map, a goat path winding up with 2 gaps to jump), `heightAt` / `slopeAt`, `moveFree` (modes ground, air, slide, climb, mantle, swim), `createHill` / `stepHill`. World x, z, y; no rendering.
- `client/hill-view.js`: hill mesh coloured by steepness (grass / sand = walk, orange = climb, blue-grey over 80 deg = too smooth), orbit camera, poses. Hooks in `client/bridge.js` are marked v1.73.0 (`isHill`).
- `tests/hill.mjs` (13). A scripted runner sprinting straight up takes about 10 s; round the path about 18 s.
- **Tuning knobs for the one tuning round** (`HILL`): `CLIMB_V` 1.2, `STEEP` 50, `RUN_V` / `WALK_V` (bridge speeds), `JUMP_V`, `SLIDE_MAX` 7, `SLIDE_MU`, `SLIP_STOP`, `AIR_ACC`; camera distance and easing in `hill-view.js`.
- **Yash's verdict (22 Dec): he liked the freedom of movement.** So the free runner stays.

### The plan now (22 Dec): read `docs/dunk-dash-plan-short-long.md`
Dunk Dash Short and Long; six courses in order: Bridge, Wrecking Run, Climb, Soap Slide, Raft, Paintball Arena (Trapdoor Sprint dropped); play one course or a chain of neighbours. The climb's top is the slide's mouth.

### v1.74.0 playtest (22 Dec, Yash's screen recording): 43.8 s, 5 hits on Easy
The rocky face felt like corridors (narrow grooves, grey walls), one hit near the top lost 5 m, the camera got squeezed in the grooves.
Yash: drop the hill look; build it like the Bridge and Wrecking Run: sprint-and-jump blocks, stones and walls to hide behind, ramps, lots of chaos, eye-catching.
Look agreed from a ChatGPT picture (candy foam blocks, puffy purple cover, heart handholds, striped ramp, rope swing).
Decided: one tier is 10 m; **Short = 1 tier, Long = 3 tiers (30 m) for now**; rope swing in every tier (hit = keep hold, lose a third of the swing, pushed the way the balloon flew); chaos extras first: wobbly block, topple-able cover; shooters in front and at the ends.

### v1.75.0 playtest (22 Dec): "not getting the hit of fun"
Yash: don't show where balloons will land (no warning shadows), make it more challenging. New layout: **a ring course round the pool** that rises as you go, attackers on a **lift in the middle** that rises like a hydraulic lift at every checkpoint.
Agreed stages: 6 skipping foam boxes (some wobbly), bounce pads, soapy wall track (4 walls, gaps between), climbing wall with heart holds, rope swing, backward conveyor ramp, then the top (Soap Slide start).
Wall rule: one balloon tilts a wall and it springs back; a second hit **within 1 s** knocks it flat and it **stays down**. Soap: one hit pushes you out, a quick second hit dunks you; any hit slows you for a moment.

### Short climb as built (v1.76.0 ring, waiting for Yash's playtest)
- Course > **Short climb** (key `climb`). Solo, runner only, 1-5 bot shooters standing on the lift.
- `shared/mount.js`: ring R 15 m round the pool from 100 deg; `makeBlocks()` returns oriented boxes `{kind, cx, cz, a, hu, hw, top, slope, wobble, disc, cp, soap, belt}` (local u along the ring, +w inward). Stages: start, 6 boxes (1 and 4 wobble), platform, 3 pads (discs), soap track 20 m with 4 walls, climbing wall 70 deg, ledge, rope gap 4.4 m, landing, belt 8 m (runs down at `BELT` 1.7 m/s: walking loses, running wins), top at 10.6 m.
- Checkpoints 0-5 (`cp`): a fall puts you back at the start of that part; each new checkpoint raises the lift (`LIFT_Y`, `LIFT_V`).
- Walls: `wallHit` tilt / topple (`WALL_GAP_T` 1 s), falls the way the balloon flew. Soap: `SOAP_IMMUNE` 0.3 s so a quick second hit counts; hits slow you (`HIT_SLOW`, `HIT_SLOW_T`, used in `hill.js`). Rope anchor is `B.ra` (any direction now).
- Shooters walk round the lift to face you (`GUN_OFF` spread); if a wall hides you they shoot the wall. No landing shadows on the ring (only the whistle); PC camera follows behind you round the ring like on phone.
- `client/tier-view.js` rewritten for the ring (turned boxes, pad targets that squash, tilting/falling walls, heart holds, scrolling belt chevrons, rope frame, lift column and deck).
- `tests/mount.mjs` (14). Scripted run 26 s clean; under fire (6 seeds): Easy x4 26 s / 0.3 hits, Normal x4 40 s / 3.7 hits, Hard x4 46 s / 4.5 hits, Hard x5 59 s / 6.8 hits (worst 12); all reach the top; 1.7-2.3 walls knocked down.
- **Tuning knobs** (`MOUNT`): `LIFT_Y`, `GUN_OFF`, `WAIT`, `SOAP`, `HIT_SLOW`, `WALL_GAP_T`, `BELT`, `BOUNCE_H`, `WOBBLE_*`, `ROPE.*`, `STREAK_CALM`; layout in `makeBlocks`.
- **Next if fun:** the Long climb (30 m, 2 rope swings), then the paintball test. Plan: `docs/dunk-dash-plan-short-long.md`.

## 6. Course 3 code as it is (v1.72.0), in case parts are reused
- `shared/climb.js` (535 lines): config `CLIMB` (extends BRIDGE). Course coordinates s along / x across / y up (pool water y = 0) are bent round the lighthouse by `wrap(S,s,x,y)` (R_PATH 12.5, straight after S_EXIT 51); `toCourse` is the inverse; `frameAt(S,s)` gives the heading. `BLOCKS` = 20 slabs (start, blocks, beams, rest ledges = checkpoints, top, landing pad). Runner: `moveClimber` (ledge grab GRAB_DELAY 0.12, mantle under 1.0 m, hang/pull-up PULL_T 0.55/shimmy, rope pendulum PUMP 1.3, dive). Throwers: stairs (`stairU`, `stairPos`), balconies, piles (`refillPiles`), `aimWorld`, `stoneTime`, line of sight `clearView`. Hits: HEAD_Y 0.9, DIZZY 1.0, two head hits within HEAD_GAP 4 s = knocked off, HIT_IMMUNE 1.2. Misses are counted per thrower (for a future "Butterfingers" award). `stepClimb` runs a round.
- **Worth keeping for the mountain:** ledge grab / hang / pull-up logic, rope pendulum, checkpoint + swim-back, hit immunity, bot runner re-plan logic (`press()` wrapper; bots must re-press jump), per-thrower miss counts.
- `client/climb-view.js` (158 lines): greybox drawing (`bentBox`). `client/bridge.js` handles all Dunk Dash courses (climb branches: `cvW`, `climbEvent`, `stoneWarning`, hints).
- Tests: `tests/climb.mjs` (14).
- Reusable from course 1 and 2: `shared/bridge.js` (`moveRunner`, slingshot `launchSling`, `pitchFor`, `landing`, tubes `tubeRoute`/`tubeTime`), `shared/wrecking.js` (`moveAttacker`, `walkways`, `floorAt`: free attackers on ramps).

## 7. The bigger Dunk Dash plan (the Hexagon Gauntlet)
Six courses round a hexagon over one pool; one runner, everyone else attacks; whole lap timed. 1 Bridge (done), 2 Wrecking Run (done), 3 Climb (redesign), 4 Soap Slide, 5 Trapdoor Sprint, 6 Raft Escape (finale). `shared/lap.js` currently joins only Bridge + Wrecking Run. Details: `docs/hexagon-gauntlet-plan.md`, `docs/raft-escape-design.md`.

## 8. Stack, layout and how to test

- **Stack:** three.js 0.160, Vite multipage (`client/index.html` Gravity Karts + Bumpy, `client/pad.html`, `client/bridge.html` Dunk Dash), Node 22 `ws` server (`server/index.js`, `PORT` default 8787). Music and sound are procedural Web Audio (`client/music.js`, `client/sfx.js`).
- **Layout:**
```
shared/  core.js (kart sim at 120 Hz, track coords s,d,psi,v,h,vy; buildTrack, trackFor, stepRace, botControl, LEGACY flags),
         tracks.js (TRACKS[17]), trackstats.js, missions.js, progress.js, garage.js, awards.js, protocol.js,
         balloons.js, oil.js, powers.js, rivals.js, arena.js (Bumpy), bridge.js, wrecking.js, climb.js, hill.js (free runner, climb gym), mount.js (Short climb tier), lap.js
server/  index.js, app.js, room.js, race.js, sumo.js, pads.js, lag.js
client/  game.js (Gravity Karts world, HUD, cameras, settings), net.js (online Predictor; DRAWN = fields copied to the drawn kart),
         lobby.js, bridge.js (Dunk Dash page, all courses), wrecking-view.js, climb-view.js, hill-view.js, tier-view.js, models.js, scenery.js,
         misty.js, emotes.js, intro.js (lessons), tilt.js, phone.js, music.js, sfx.js
art/     Blender scripts (pip install bpy works headless): chaos_mascot.py, chaos_characters.py, gk_karts.py, ski_kart.py, bumpy_kart.py
tests/   65 files, 406 tests
docs/    plans and council notes (this handoff's companions); HANDOFF-history.md = the long per-version history up to v1.72.0
```
- **Tests:** full suite `npm test` (about 8-10 minutes; last full run 406/406 at v1.76.0). One file: `node --test tests/<file>.mjs`. `others.mjs` alone takes over 2 minutes.
- **Browser checks:** `npx vite build`, `PORT=8787 node server/index.js`, then headless Chrome via Playwright with `--use-gl=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; screenshot and look; check for page errors. `bridge.html?peek` exposes `globalThis.__bbbPeek()`; Gravity Karts `?peek` exposes `__gkPeek`. A Google Fonts 404 in a sandbox is harmless.
- **Online prediction note:** fields shown on the drawn kart must be in `DRAWN` (client/net.js). v1.70.5 and v1.70.6 were both bugs of missing fields; replayed events need de-duping (`LAND_SAME`).

## 9. Current state

- **v1.85.0 (29 Dec): Wrecking Run teases and real jumps.** Six teases with Yash's stickers (`client/public/teases/tease-1..6.webp`, `teasePose()` and `sticker()` in `client/wrecking-view.js`; keys 1-6, phone 😜 opens `#hTease`). The runner can jump across a zigzag corner (`offPath()` in `shared/bridge.js`: only coming down off the path is a fall). Attackers need a real jump to reach the bridge (no more aimed leap; `A_COYOTE`, `A_TRIP`); bots steer with `airSteer()`. The "Too hot" floor move is our own cartoon version; no song audio in the game.
- **v1.84.0 (29 Dec): camera jump fixed, Wrecking Run runner turns.** `createSteady()` in `client/mouselook.js` drops Chrome's false half-window mouse jumps (all three games). Dunk Dash cameras you turn yourself now circle round you (`orbit` in `client/bridge.js`). The Wrecking Run runner runs any way, relative to the camera (`inp.free`, `moveFreely()` in `shared/bridge.js`; online it sends `m`). Zigzag doubled (`ZIG_X` 2.4 = 50 % on Yash's scale; `crossing()` follows the path; `PUSH_MAX` 5 so neighbouring balls can still meet). Legs run at full speed on the soap. NEXT: the sliding rope (`docs/council-sliding-rope.md`), waiting for Yash's yes.
- **v1.83.0 (29 Dec): Dunk Dash gets tougher (Yash's list).** Bridge: `SHOVE` 4.6 (a hit in the middle knocks you off unless you steer back). Wrecking Run: attackers' ramps are straight; the runner's path zigzags (`S.ZIG`, `midAt()`, `halfAt()` in `shared/bridge.js`; drawn by `zigzag()` in `client/wrecking-view.js`); attackers jump or step off toward the path and always land on it (`leapTo`), can't block or fall off, spring back up by jumping toward their own side, four teases (`tease` 1-4, wire field `e`, event `tease`); balls knock each other (`knockBalls`, event `clack`). Short climb (`shared/mount.js`): ring R 20; 7 small boxes (4 wobble), 5 zigzag pads, 30 m soap with grip 0.14 and 6 fixed walls 0.87 m wide, conveyor 24 x 8.4 m on a straight chord with 5 bars (`barAt`), hits are a momentum collision along the touch normal (`pushDir`, `HIT_SHARE`), a dive lets balloons pass over. Fixed: the runner was invisible on the rope (NaN position in `client/hill-view.js`).
- **v1.82.0 (29 Dec): Hillside's jump has a low ramp.** `kicker: { L, H }` on a track in `shared/tracks.js` puts one at each jump (`tr.kickers`, same physics and drawing as the finish ramp, no ridge); `landMax` caps the landing loss. Only Hillside uses them; Yash approved this one change to the map. Also: `drawMirror` stays off in the first race (its picture showed at the bottom left since v1.80.0).
- **v1.81.0 (26 Dec): friends' rooms in the CrazyGames build.** Lobby on in `CG`; names from the SDK (`crazy.userName`, `userReady`, `signIn`) or `shared/guest.js`; `crazy.disableChat` is always true in CG (emotes only); invites, instant multiplayer and the join listener go to `lobby.joinCode` / `instant`; `tellCrazy()` reports the room and whether it can be joined; a mid-race join retries every 4 s (it matches the server's words mid-race / mid-match). `NAME_MAX` 20. Panel order by CSS `order` and class `inroom`. `resPals` = With friends on solo results. pack.mjs passes SERVER to the rules check. Needs the always-on Render plan before submitting.
- **v1.80.0 (26 Dec): the first minute.** New players (no race, no lesson, no `gk-first` in localStorage) start straight on Hillside behind one card: `firstRace()` / `endFirst(place)` in game.js, rules in `shared/first.js`, card, tips and calm screen in `client/first.js` (body classes `first`, `firstWait`). 5 bots at level 1, steering assist on; afterwards Bot level 4, 3 or 2 by result. Results show the next kart (`#resNext`) and a sticky Race again. `rescue()` frees a stuck kart in solo races (it used to be stuck for good when stopped sideways). No lesson opens by itself. To see it again: clear the site's storage.
- **v1.79.0 (26 Dec): CrazyGames rules build of Gravity Karts.** Build-time switches `CG` and `ADS` in `client/which-game.js` (set in vite.config.js when PACK is gravity; `CG_ADS=1` for Full Launch); both leave our own site as it was. With CG on: no fullscreen button or F key, no friend rooms, chat, phone-controller QR, Tuning or Stats, no ad buttons, no server connection, device type from their SDK (`crazy.device`). `client/cg.js` holds that build's texts, privacy note, rider list with the ten characters, and the compact race screen for small windows. `tools/pack.mjs` adds local fonts (`tools/cg/fonts`), removes the manifest and runs `tools/cg/rules.mjs`; tests in `tests/cg-rules.mjs`. Before Full Launch: take the midgame ad off the results Menu button, block input while an ad is requested, save progress with the Data module, CrazyGames name and avatar.
- **v1.78.0 (26 Dec): worlds in the map preview.** New `client/preview-scene.js`: `createPreview({ kind, seed, low, D0, c, right, up, clear, height, seaY, finish })` builds a hill station (jungle), ski resort (snow) or seaside (coast) round the track, only during the menu's drone flight; `droneStop` removes it. Never call it from a race. Sizes scale with the map (`k = D0/700`); `place()` keeps clear of the track; `sheet()` gives lakes, fields and hills a smooth base. In game.js `droneStart` also swaps the race tiles' colours and heights for smooth ones (originals in `m.userData.col/pos`, put back by `droneStop`); `droneFly` skips a preview that throws. Memory: `clearWorld` now frees parts inside groups, and `homePlace` moves the menu pair on a map change instead of rebuilding it. `?peek` `__gkInfo()` has `mem`, `sceneKids`, `groundOk`.
- **v1.77.1 (26 Dec): drone flight rebuilt** after Yash's recording showed it glitching. `DRONE`, `droneStart/Stop/Cam`, `droneDist` (camera distance fitted to the track every frame), `droneSafe` (free part of the screen), `droneRibbon` (route line), `droneGround` (smooth ground past the tiles) in game.js; `SC.setAerial` in scenery.js (whole forest, thinned to 1.2 M triangles). Everything it changes (fog, sky, backdrop, exposure, ground material) is put back in `droneStop`. Replaces the v1.76.2 flight.
- **v1.77.0 (26 Dec): Option B menu panels.** Settings (tabs: You, Graphics, Races, Controls, Sound), Missions (tier tabs with progress, ticks and coin rewards), Garage (showroom: big picture + one button, 3x2 grid) and How to Play (key cards + lesson grid) in the asphalt style Yash picked: dark slate panel, yellow-black kerb stripe, red title ribbon, red close, yellow chips, green only for done/owned. Styles: `.modal.pB` block in index.html; code: `setTab`, `drawMissions` (`misTier`), `drawGarage` (`garSel`) in game.js. Design canvas "Gravity Karts menu panels redesign". Next UI ideas offered: in-race HUD, results podium, friends lobby, pause menu in the same style.
- **v1.76.2 (26 Dec): menu fixes + drone flight.** The menu kart and mascot are placed again when the map changes (they kept the last map's height and sank into steep roads). Picking a map in the menu plays an 8 s drone flight: up to a satellite view of the whole layout, a circle round it, back to your kart (`DRONE` constants, `droneStart`/`droneCam` in game.js; tap the scene to skip; off with reduced motion). 
- **v1.76.1 (23 Dec): Gravity Karts fixes** from a full test pass: Ski Flying drew the previous map's road on Jungle/Coast (karts floated or sank), results heading hidden by the race buttons, phone menu overlap, phone Garage cards squeezed, crash text said "Press R" on phones. Browser checks: `__gkInfo().worldOk` (drawn world matches the map) and `__gkTurbo(n)` (race clock n times faster) with `?peek`.
- **v1.76.0 (22 Dec): Short climb rebuilt as a ring round the pool** with the attackers' lift in the middle (section 5), delivered as a zip; check `git log origin/main`. Before it, `main` was at v1.75.0 (184670c).
- **Recent builds:** v1.70.6 online landing text + ski jump pop-up in friends' rooms; v1.71.0 course 3 first version + walk by default / Shift sprint in all Dunk Dash courses; v1.71.1 stun fix; v1.71.2 Oracle hosting scripts; v1.72.0 Lighthouse Siege. Details in `changelog-v1.7*.md`.

## 10. Open items (lower priority, ask before doing)
1. The Short climb playtest (section 5): **first**.
2. Gravity Karts lighting build: bright in-game lighting and colours for all games (sky fill, warm sun, saturation), bloom/glow on High only.
3. "WHO WASTED IT?!" quick chat + Butterfingers award (misses already counted): only if course 3 keeps shared ammo.
4. Keep-awake ping for Render (section 4); Oracle only if Yash gets a card.
5. Older unanswered: should S lean-back in the air work on maps other than Ski Flying? Phone HUD vs the Android status bar. Which map/device feels low on grip? A friend's laptop drawing glitch (needs a screenshot). CrazyGames upload not done. Shared progress across devices (Neon Postgres via `DATABASE_URL`, server only) not set up.
6. Not yet seen on a real phone: much of v1.45 onward; Wrecking Run with a real GPU.

## 11. Working with AI tools
- Music prompts for AI tools: no real artist or song names; remind Yash to check the tool's licence for public use. Claude can analyse audio files but can't hear them: taste is Yash's and his friends'.
- Image prompts (e.g. ChatGPT illustrations) are a good way to agree on a look before building.
- Model use: the strongest model for plans (netcode, architecture), a mid model for building from a plan, a small one for value, text and colour tweaks.
