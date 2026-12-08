# Chaos Club (Gravity Kart repo) — handoff (as of v1.39.1, 8 Dec 2026)

Paste this whole file into a new Claude chat to continue. It is written to be enough on its own.

## 0. Read first: what is on GitHub
- **origin/main (checked 8 Dec morning): … → v1.34.1 (4f965fa) → v1.37.0 (2152a69: pool, slingshots, water balloons, Blob Buddies).**
- v1.37.1, v1.38.0 and v1.39.0 were committed together as one commit (8054059, 8 Dec) on top of v1.37.0 (2152a69), then v1.39.1 (WebGL message). Check `git log origin/main` to see what is pushed.
- Push only from the repo folder (the Wall Crossing folder is not a repo).

## 1. What it is
**Chaos Club**, a party game pack for a friend group (Yash Vedak, Mumbai), one link for phone and PC. The pack name must keep the word "Chaos"; Gravity Karts is one game in it, not the pack name. Home page: 6 cards (Gravity Karts green, Bumpy Karts orange, **Bridge Basket Blast blue** (formerly "Wall Crossing"; card opens `/bridge`; card picture = real game screenshot from v1.37.1), 3 "Coming soon"); each game's menus use its card colour (`body[data-theme]`).
- **Gravity Karts**: downhill gravity-kart racing (no engine; gravity, brake, tuck, slipstream). Solo vs bots, or online in friends-only rooms (4-letter code). Modes: basic, water balloons, oil slicks, power-ups.
- **Bumpy Karts**: bumper-car sumo on a round platform; shove others off, last car in wins the round, best of N. Solo vs bots, or online in the same friends-only rooms (host picks the game in the lobby).
- **Bridge Basket Blast** (solo vs bots, own page `/bridge`): one runner crosses a girder bridge over a **pool**; everyone else fires **water balloons from slingshots** on the pool walkway. Shooters aim up/down/left/right and always fire at full power (v1.39). Characters are **Blob Buddies** (v1.36). Look follows Yash's pool-arena concept art (v1.37). Original design: `wall-crossing-design.md` (much changed since).

Owner rules (keep them): solo developer, keep scope tight and push back on creep; change only what's needed; `shared/*` sim files contain **no rendering code** so the server runs the same code; test physics headless in node before handing over; friends-only, no open voice chat (they use Discord), no loot boxes, no monetisation. Characters must be our own designs (Yash asked for a "Fall Guys"-like look: we made original Blob Buddies instead of copying).

## 2. Where things are
- **Repo (local, Windows):** `C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart`. GitHub: `yash09vedak-droid/gravity-kart`, branch `main`. Yash's working copy also shows `art/gravity-kart-models.blend` modified and an untracked `.blend1` backup: not part of any build, don't commit them (give him an explicit `git add <files>` list, not `git add -A`).
- **Live:** https://gravity-kart.onrender.com (Render free web service, Singapore, autoDeploy on push to `main`, `render.yaml`; build = `npm install && vite build`, start = `node server/index.js`). Free plan sleeps: open the site ~1 min before friends join. Bridge Basket Blast: https://gravity-kart.onrender.com/bridge
- **Size:** dist about 2.6 MB at v1.39 (buddy.glb 266 KB, bbb-props.glb 255 KB, card jpgs ~45 KB each). Server RAM about 80 MB idle of 512 MB.
- **Deploy:** commit, then in PowerShell `cd` to the repo and `git push origin main`. If git says a `.lock` file exists, delete the stale `.lock` files under `.git` and retry. "LF will be replaced by CRLF" warnings are harmless.
- The repo has `changelog-v1.22 … v1.39.md`.

## 3. Stack and layout
three.js 0.160, Vite (multipage: `client/index.html`, `client/pad.html`, `client/bridge.html`), Node `ws` server, `qrcode-generator`. Tests: `node --test tests/*.mjs` (210 pass at v1.39.1; about 8 minutes).
```
shared/  (simulation + protocol, runs on server and client, NO rendering)
  core.js      track build, kart physics 120 Hz, bots, jumps, revenge steering, makeRng
  tracks.js, protocol.js (COLORS, CHAR_COUNT…), balloons.js, oil.js, powers.js, awards.js
  rivals.js    ROSTER of 7 named racers (also Bridge Basket Blast bot names; their `char` = hat)
  arena.js     Bumpy Karts sim
  bridge.js    Bridge Basket Blast sim: runner (momentum, jump, double-tap dive → slide → get up), shooters ("cannons" internally) with yaw/pitch aim,
               full-power launchSling, pitchFor (low arc / high lob), flightTime, aimAtPoint; draw 0.6 s then release; balloon colour per shot (c.load);
               balloons burst on contact; pool falls; leapfrog spots; bot shooters (lead + arc choice + error) and people-like bot runners; scoring
server/  app.js (http + ws; `/bridge` serves bridge.html), room.js, race.js, sumo.js, pads.js, lag.js, index.js
client/
  index.html / game.js   Chaos Club home, Gravity Karts and Bumpy Karts menus, HUD, races, lobby glue, AU (sound)
  music.js, sfx.js       procedural music + game sounds for the home and kart games
  sumo.js, sumo-net.js   Bumpy Karts screen and online client
  bridge.html / bridge.js / bridge-audio.js   Bridge Basket Blast page: pool arena, slingshots with live amber tubes + leather pouch (spring physics), balloon tubs + pick-up reload,
               water balloons, splashes, camera behind the shooter (yaw + pitch tilt), pointer-lock mouse aim / WASD / touch drag + PULL button, dive pose;
               own menu loop 112 BPM + sounds (stretch, twang, pop, plop, splash, whoosh, slide…); menu shows your buddy; "Hat" picker = `wbHat`
  bridge-models.js   loads buddy.glb + bbb-props.glb; bakes moving parts into vertex-coloured meshes, instances repeated props; makeSling (TipL/TipR)
  buddy-physics.js   looks-only spring rig: squash/stretch, lean (incl. into acceleration), gait, arms, blink, hit wobble, tumble, respawn pop, dive tilt
  models.js, net.js, lobby.js, tilt.js, padlink.js, pad.html, pad.js, preview.js
  public/models/  kart.glb, riders.glb, bumper.glb, buddy.glb, bbb-props.glb      public/cards/  gravity.jpg, bumpy.jpg, bridge.jpg
art/
  gravity-kart-models.blend   karts + riders (Gravity / Bumpy)
  bbb_common.py (bm_tube uses parallel-transport frames: no twists), bbb_buddy.py, bbb_props.py   Blender scripts → buddy.glb, bbb-props.glb
  bbb_preview.py, bbb_scene_preview.py   Cycles previews; bbb-buddy.blend, bbb-props.blend saved Blender files
```
Coordinates: Blender Z up, characters and the bridge face +Y (glTF export → -z). Bridge sim: s (along the bridge) → world -z, x → x, y up; deck y 6, water 0 (|x| < 11), walkway top 1.0, slingshot spots x = ±13, pouch/muzzle at y 2.5 (fork 0.5 m toward the pool). Sim yaw: direction (ds, dx) = (cos yaw, sin yaw); three.js group rotation.y = -yaw.

## 4. What exists (by version, newest first)
- **v1.39.1** `client/public/boot-check.js` (plain script on `/` and `/bridge`): if the browser has no WebGL, the loader becomes a "Chaos Club can't start" box with fix steps (graphics acceleration, update/other browser, work laptop, open outside WhatsApp/Instagram, get.webgl.org) and a Refresh button; if the loader is still up after 25 s, it says "Still loading…" with Refresh.
- **v1.39.0** Shooters aim **yaw + pitch** at **full power only** (V_SHOT 24 m/s, pitch 0.6–1.4 rad, no flat shots; draw 0.6 s, early release cancels; input {yaw, pitch, pull}); camera right behind the shooter, tilting with pitch; first part of the arc shown as dots. Realistic Blender slingshot (forked branch, cord ties, paracord grip in player colour, sandbagged base); live amber tubes thin as they stretch, leather pouch drawn opposite the shot, snap-through spring and frame shudder; shooter holds the pouch with both hands. Runner momentum (ACCEL 9 / DECEL 14 / AIR_CONTROL 0.35, strafe acceleration) and **double-tap dive** (DIVE_TAP 0.35 s, push 2.2, slide 0.5 s, get-up 0.35 s, low hitbox DIVE_TOP 0.45). Bots: ~4–5 hits per run.
- **v1.38.0** Inflatable **balloon tub** beside every slingshot (6 colours); reload = turn, bend, pick a random balloon, carry it to the pouch (RELOAD 0.9 s); balloon colour chosen in the sim (seeded).
- **v1.37.1** Home card shows a real in-game screenshot (`client/public/cards/bridge.jpg`).
- **v1.37.0** Pool arena (water, tiled floor, piers on hazard-striped footings, life rings, walkway with yellow railing, banner towers, tents, flags, trees, mountains, day sky, finish arrow screen); slingshots + water balloons (r 0.24, burst with splashes); no landing rings for the runner; falls splash into the pool; people-like bot runners.
- **v1.36.0** Blob Buddies (original characters, 8 hats) + Blender scene + looks-only body physics.
- **v1.35.0** Chaos Club home page, per-screen sound, anthem; Bridge Basket Blast card opens `/bridge`.
- **v1.34.1** Runner moves only on input; one jump per press; phone move stick.
- **v1.34.0** Bridge Basket Blast solo vs bots: 60 m / 45 s (Long 100 m / 70 s), checkpoints every 20 m, shove 3.0, leapfrog shooters, points (finish 10 + seconds left / 1 per 10% crossed; hit 1, knock-off 3). Settings `wbBots`, `wbDiff`, `wbLen`, `wbHat`.
- **v1.33.0 and earlier:** anthem, home page, music engine, Bumpy Karts (online), Gravity Karts (online, modes, rivals, Blender karts/riders, tilt, phone controller, chat, spectate, replays).

## 5. Decisions already made
- Voice chat: stay on Discord.
- Music: original motifs, procedural Web Audio first. Yash is making an ElevenLabs vocal hook ("Chaos Club, oh Chaos Club") for intro / home loop / ringtone.
- Bridge Basket Blast: 1 runner vs everyone over a pool; the runner moves only on input (with momentum) and can double-tap to dive; shooters use slingshots at **full power only**, aiming up/down/left/right; distance comes from the angle; minimum ~34° so close targets need slow lobs; no landing rings for the runner; balloons from a tub (random colours). Solo vs bots first, online next.
- Characters: Blob Buddies, 1 body × 8 colours × 8 hats; physics looks-only. Bridge Basket Blast first.

## 6. Known gaps / untested
- Bridge Basket Blast v1.37.1–v1.39 not yet played by Yash. Needs tuning from real play (V_SHOT, PITCH_MIN, SHOVE, DIVE numbers, aim sensitivity AIM_X/AIM_Y in client/bridge.js). Bot runners rarely get knocked off. Pointer lock may need a second click in some browsers. Not yet seen on a real phone (frame rate, touch aim + PULL).
- Sounds and music not confirmed by ear (Claude can't hear audio).
- Real-phone checks for the kart games; no playtest night yet.

## 7. Suggested next steps (in order)
1. Play /bridge on PC and phone (v1.39); tune from feedback. Ask the friend with WebGL off to open the site and follow the new message.
2. Bridge Basket Blast online rooms (server runs shared/bridge.js; runner predicted locally, balloons from snapshots).
3. Blob Buddies in Gravity Karts / Bumpy Karts if wanted; graphics build for those games.
4. ElevenLabs intro / home loop when Yash has the files.
5. Playtest night with friends (Discord on).

## 8. Working notes for the next assistant
- Show diffs or changed functions, not whole files, unless asked. Keep shared/* render-free (the no-rendering test greps for three|document|window|canvas, so avoid those words even in names).
- Run tests: `node --test tests/*.mjs`. Browser checks: Playwright (playwright-core + /usr/bin/google-chrome, swiftshader) against `PORT=8787 node server/index.js` after `npx vite build`; `globalThis.__bbbInfo()` on /bridge gives draw calls/triangles. Swiftshader runs slower than real time: wait for the HUD timer before acting.
- Blender in the cloud workspace: `pip install --break-system-packages bpy` (Blender 5.3 module); Cycles CPU renders work headless.
- Commit identity: `Yash <yash09vedak@users.noreply.github.com>`. Yash runs `git push origin main` himself.
- Yash's machine is Windows; PowerShell opens in his home folder, so always `cd` to the repo first. **Give exact commands with real file names, never placeholders.** Use an explicit `git add` list. He saves builds into the Wall Crossing folder, sometimes unzipped into the repo folder (check before giving Expand-Archive paths; move stray zips/folders out of the repo).
