# Gravity Kart — handoff (as of v1.30.0, 7 Dec 2026)

Paste this whole file into a new Claude chat to continue. It is written to be enough on its own.

> **Latest (7 Dec 2026): v1.34.0 Bridge Basket Blast** (third Chaos Club game, formerly "Wall Crossing"), solo vs bots, on its own page `/bridge` (`client/bridge.html`, `client/bridge.js`, `client/bridge-audio.js`, sim `shared/bridge.js`, tests `tests/bridge.mjs`). Built on v1.31.0 because v1.32.0/v1.33.0 (Chaos Club home + anthem) were never pushed; see `changelog-v1.34.md`. The fuller, newer handoff is `claude/HANDOFF.md` in the Claude Project "Chaos Club – Party Game Pack". Next: hook the page to the home card (`#goWall`) once v1.32 is in, then online rooms for Bridge Basket Blast.

## 1. What it is
A browser game for a friend group (Yash Vedak, Mumbai), one link for phone and PC, two games behind a home page:
- **Gravity Karts**: downhill gravity-kart racing (no engine; gravity, brake, tuck, slipstream). Solo vs bots, or online in friends-only rooms (4-letter code). Modes: basic, water balloons, oil slicks, power-ups.
- **Bumpy Karts**: bumper-car sumo on a round platform; shove others off, last car in wins the round, best of N. Solo vs bots, or **online in the same friends-only rooms** (host picks the game in the lobby).

Owner rules (keep them): solo developer, keep scope tight and push back on creep; change only what's needed; `shared/core.js` (and other `shared/*` sim files) contain **no rendering code** so the server runs the same code; test physics headless in node before handing over; friends-only, no open voice chat (they use Discord), no loot boxes, no monetisation.

## 2. Where things are
- **Repo (local, Windows):** `C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart` (the folder name says v1.7; the code inside is v1.29.0). GitHub: `yash09vedak-droid/gravity-kart`, branch `main`.
- **Live:** https://gravity-kart.onrender.com (Render free web service, Singapore, autoDeploy on push to `main`, `render.yaml`; build = `npm install && vite build`, start = `node server/index.js`). Free plan sleeps: open the site ~1 min before friends join.
- **Deploy:** commit, then in PowerShell `cd` to the repo and `git push origin main`. If git says a `.lock` file exists, delete the stale `.lock` files under `.git` and retry.
- **Unpushed at handoff:** v1.30.0 (delivered as a patch; apply it, then `git push origin main`).
- Claude Project "Gravity Kart – Online Racing Game" has changelogs `claude/changelog-v1.4 … v1.29.md`.

## 3. Stack and layout
three.js 0.160, Vite (multipage: `client/index.html`, `client/pad.html`), Node `ws` server, `qrcode-generator`. Tests: `node --test tests/*.mjs` (175 pass at v1.30.0; about 8 minutes).
```
shared/  (simulation + protocol, runs on server and client, NO rendering)
  core.js      track build (Catmull-Rom, track coords s,d), kart physics 120 Hz, bots, jumps (3 per race, capped 1 m air), revenge steering (k.foe/k.aggro)
  tracks.js    6 tracks (Hillside, Long Haul, Razor, Straight Drop, Slalom, Hillside 3x), lengths 1x/5x/10x
  protocol.js  message types, packInput (slot 7 = analog flag), pad codes, chat limits (cleanChat), MODES ['basic','balloon','oil','powers'], CHAR_COUNT
  balloons.js  balloons: bounce off side walls, fly to the finish, Seeker homing, shield block (flyBalloons, foldD)
  oil.js       oil slick mode
  powers.js    power-ups mode: 5 rows of 3 pads per race (Fisher-Yates seeded by track), 7 powers, bots use them
  rivals.js    solo rival bots: 7 named racers, memory/grudges, lines (English, cheeky, no swearing)
  arena.js     Bumpy Karts sim: circle cars with motor (driveCar), collisions, dash, shrinking ring, rounds, bots, options (arenaConfig), packCar/packMatch for snapshots
  awards.js
server/  app.js (http + ws, MIME incl .glb), room.js (lobby, settings.game kart|bumpy, chat relay + rate limit + backlog), race.js (RaceRun: authoritative race, modes), sumo.js (SumoRun: authoritative Bumpy match), pads.js (phone-controller pairing relay), lag.js, index.js
client/
  index.html   all UI: home page (#home), Gravity Karts menu (#menu), Bumpy Karts menu (#bump), lobby, HUD, panels
  game.js      rendering, input, HUD, camera, audio, solo race, online race view, spectate, chat, power-ups visuals, rivals UI, positions table, Bumpy Karts glue (state 'sumo')
  sumo.js      Bumpy Karts screen: arena, cars (Blender or procedural), camera, HUD, wobble
  models.js    GLTF loading: kart.glb, riders.glb, bumper.glb; recolour 'Paint'; Low quality = Lambert
  net.js       online client: prediction for own kart, interpolation/extrapolation for others, snapshots
  sumo-net.js  online Bumpy Karts client: own car predicted (driveCar + replay), others carried forward by velocity, local bumps (bumpOwn)
  lobby.js     rooms, colours, rider choice, room chat
  tilt.js      phone tilt steering (edge-tip angle, works in controller grip, ignores auto-rotate)
  padlink.js, pad.html, pad.js   phone as controller (5-digit code, WebRTC direct with server relay fallback)
  preview.js   track previews
  public/models/  kart.glb, riders.glb, bumper.glb
art/gravity-kart-models.blend  Blender source (helpers in text blocks gk_helpers.py, gk_kart.py, gk_rider.py; BumpRoot = bumper car)
```
Coordinates: game y up, kart faces -z. Blender export Y-up; helper `G(x,y,z)` maps game to Blender `(x,-z,y)`. Model node contract: kart `Bar`, `Lever`, `Body`; rider `Upper*` (hip pivot), `Pupils*`; bumper `BumpRoot`, `Cap` (spark), `Seat` (rider anchor); material `Paint` is re-coloured.

## 4. What exists (by version, newest first)
- **v1.30.0** Bumpy Karts online rooms: host picks Gravity Karts or Bumpy Karts in the lobby; Bumpy menu has "Play with friends"; server runs arena.js at 120 Hz (SumoRun), own car predicted with local bumps (see changelog-v1.30.md for measured errors).
- **v1.29.0** Home page with two cards (Gravity Karts / Bumpy Karts); shared name, rider, graphics, tilt on home. Bumpy Karts menu: arena size S/M/L (9/13/17 m), shrinking on/off, rounds 1–3, floor normal/icy, bot difficulty easy/normal/hard (aim and timing only), bots 1–7, saved in settings (`bSize, bShrink, bRounds, bFloor, bDiff, bBots`). Blender bumper kart (pillowy cartoon, ~5k faces). Spring-damper "cartoon physics" wobble on riders in both games (accel pitch, turn/hit roll, squash on bumps/landings). Room links skip home.
- **v1.28.x** Bumpy Karts (Bumper Sumo) solo vs bots; steering fixed (steer +1 = right turn; heading h with forward (sin h, cos h), right is -x when facing +z).
- **v1.27.x** Live positions table (right side). Power-ups mode (online): 🎯 Seeker, 💦 Triple splash, 💥 Shockwave, ⚡ Zap, 🛢 Slick, 💨 Tailwind, 🛡 Shield; coloured cubes with named badges; **Q** uses power (boost moves to X in this mode); 5 rows of boxes per race. Balloons bounce off walls to the finish.
- **v1.26.0** Spectate racers still going after you finish (◀ ▶, auto in online).
- **v1.25.0** Room text chat (lobby, in race via Enter or 💬, results); 80 chars, rate limited, text nodes only.
- **v1.24.x** Rival bots (solo): Ananya, Priya, Meera, Sanya, Arjun, Kabir, Rohan; grudges saved in localStorage `gk-rivals`, 10 s pre-race talk, in-race taunts, revenge driving. Jumps: 3 per race, air capped at 1 m, gentler kicker (-3%). Four-wheel visual fit on the road; true speed in the air.
- **v1.23.x** Blender kart + 8 riders (Rex, Mochi, Zippy, Koa, Blaze, Pixie, Finn, Pom) and rider picker (solo + online). Tilt steering reworked; analog steering flag for faster response; simpler Air Drag box.
- **v1.22.x** Phone tilt steering, phone-as-controller pairing, live air drag + slipstream HUD (G key / Stats).
- Earlier: online multiplayer (server-authoritative 120 Hz, prediction, interpolation), lobby with colours, tracks, lengths, lanes/narrow/ghost, boosts, replays with photo finish, awards, league points.

## 5. Decisions already made
- Voice chat: **stay on Discord** (no in-game voice).
- Music: council chose an original motif + hook, procedural Web Audio first. Three 30 s demos (desi surf-funk 128 BPM / chiptune 140 / drum and bass 172), same original tune; test page artifact https://claude.ai/artifact/Cnr9Yq1WKa3AaJCoM21qLh and MP3s were sent to Yash for a friends' vote. **Not built into the game yet**; waiting for the vote.
- Bumpy Karts characters: "physics-based cartoon" done as motion first; full remodel of the 8 riders only if playtests say they still don't read as cartoons.
- Power names are our own (inspired by Blur, not copied).

## 6. Known gaps / untested
- Real-phone checks: tilt steering feel, iPhone permission, WebRTC direct link over mobile data ("via server" was ~306 ms RTT; same Wi-Fi as the PC should go "direct").
- Frame rate on phones with 8 Blender karts (Low quality uses plain materials).
- Bumpy Karts tuning (hit strength, shrink speed, bot difficulty) needs real play.
- Power-ups balance values are first guesses.
- No playtest night held yet (roadmap step 4: three nights, measure "one more race").

## 7. Suggested next steps (in order)
1. Push v1.29.0. Play both games; fix what feels off.
2. Playtest night with friends (Discord on): Gravity Karts online + power-ups, Bumpy Karts solo.
3. Music: build the winning style into the game (menu/countdown/race/final stretch/finish parts, Music and Sound sliders, reacts to speed and final 200 m).
4. Playtest online Bumpy Karts on real phones; tune `OWN_TAU`, `OTHER_TAU`, `AHEAD_MAX` in `client/sumo-net.js` if bumps feel off. Then finalise the 3 new party games (council picked Bomb Tag, Park It, Wall Ride; Wall Ride = 1 rider vs 10 cannons, 5 per side, leapfrogging ahead when passed).
5. Only if asked: remodel riders in Blender (rounder, squashier).

## 8. Working notes for the next assistant
- Show diffs or changed functions, not whole files, unless asked. Keep shared/* render-free.
- Run tests: `node --test tests/*.mjs` (or one file, e.g. `node --test tests/arena.mjs`). Browser checks were done with Playwright + headless Chrome (swiftshader) against `PORT=8787 node server/index.js` after `npx vite build`.
- Commit identity used: `Yash <yash09vedak@users.noreply.github.com>`. Yash runs `git push origin main` himself.
- Yash's machine is Windows; PowerShell opens in his home folder, so always `cd` to the repo first. Unzipped "changed files" folders are not repos: copy them into the repo (`Copy-Item -Path ".\*" -Destination "<repo>" -Recurse -Force`) before committing.
- Phone test artifact (solo only): https://claude.ai/artifact/1T34n2uuKpreM7bCWR2X3o (v1.23.0, old).
