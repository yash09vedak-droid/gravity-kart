# Chaos Club (Gravity Kart repo) — handoff (as of v1.37.0, 7 Dec 2026)

Paste this whole file into a new Claude chat to continue. It is written to be enough on its own.

## 0. Read first: what is on GitHub
- **origin/main should be: v1.31.0 → v1.34.0 (Bridge Basket Blast) → v1.35.0 → v1.34.1 → v1.36.0 (Blob Buddies) + v1.37.0 (pool, slingshots, water balloons), delivered together in one zip.** (v1.34.1 was pushed after v1.35.0.) v1.35.0 rebuilds the never-pushed v1.32 + v1.33 (Chaos Club home page, per-screen sound, anthem) on top of v1.34, and links the home card to Bridge Basket Blast. If `git log` doesn't show v1.35.0, it hasn't been pushed yet.
- Yash also keeps a backup copy in `C:\YASH VEDAK\Game development\Wall Crossing\` (not a repo; push only from the repo folder).

## 1. What it is
**Chaos Club**, a party game pack for a friend group (Yash Vedak, Mumbai), one link for phone and PC. The pack name must keep the word "Chaos"; Gravity Karts is one game in it, not the pack name. Home page: 6 cards (Gravity Karts green, Bumpy Karts orange, **Bridge Basket Blast blue** (formerly "Wall Crossing"; card opens `/bridge`), 3 "Coming soon"); each game's menus use its card colour (`body[data-theme]`).
- **Gravity Karts**: downhill gravity-kart racing (no engine; gravity, brake, tuck, slipstream). Solo vs bots, or online in friends-only rooms (4-letter code). Modes: basic, water balloons, oil slicks, power-ups.
- **Bumpy Karts**: bumper-car sumo on a round platform; shove others off, last car in wins the round, best of N. Solo vs bots, or online in the same friends-only rooms (host picks the game in the lobby).
- **Bridge Basket Blast** (v1.34, solo vs bots, own page `/bridge`): one runner crosses a girder bridge over a crash mat; everyone else fires basketballs from cannons on the ground. Approved design: `claude/wall-crossing-design.md` (v1.34.1 changed two things: no auto-run, cannons on the ground instead of platforms).

Owner rules (keep them): solo developer, keep scope tight and push back on creep; change only what's needed; `shared/*` sim files contain **no rendering code** so the server runs the same code; test physics headless in node before handing over; friends-only, no open voice chat (they use Discord), no loot boxes, no monetisation.

## 2. Where things are
- **Repo (local, Windows):** `C:\YASH VEDAK\Game development\GKO\Claude downloads\gravity-kart-v1.7\gravity-kart`. GitHub: `yash09vedak-droid/gravity-kart`, branch `main`. Yash's working copy also shows `art/gravity-kart-models.blend` modified and an untracked `.blend1` backup: not part of any build, don't commit them (give him an explicit `git add <files>` list, not `git add -A`).
- **Live:** https://gravity-kart.onrender.com (Render free web service, Singapore, autoDeploy on push to `main`, `render.yaml`; build = `npm install && vite build`, start = `node server/index.js`). Free plan sleeps: open the site ~1 min before friends join. Bridge Basket Blast: https://gravity-kart.onrender.com/bridge
- **Size:** dist is about 2 MB (models 1 MB, JS 0.8 MB / 0.23 MB gzipped); server RAM about 80 MB idle of 512 MB.
- **Deploy:** commit, then in PowerShell `cd` to the repo and `git push origin main`. If git says a `.lock` file exists, delete the stale `.lock` files under `.git` and retry. "LF will be replaced by CRLF" warnings are harmless.
- Claude Project "Chaos Club – Party Game Pack" holds this handoff and the Bridge Basket Blast design docs. The repo has `changelog-v1.22 … v1.35.md`.

## 3. Stack and layout
three.js 0.160, Vite (multipage: `client/index.html`, `client/pad.html`, `client/bridge.html`), Node `ws` server, `qrcode-generator`. Tests: `node --test tests/*.mjs` (about 8 minutes).
```
shared/  (simulation + protocol, runs on server and client, NO rendering)
  core.js      track build (Catmull-Rom, track coords s,d), kart physics 120 Hz, bots, jumps, revenge steering, makeRng
  tracks.js    6 tracks, lengths 1x/5x/10x
  protocol.js  message types, packInput, pad codes, chat limits, MODES, COLORS, CHAR_COUNT
  balloons.js, oil.js, powers.js, awards.js
  rivals.js    solo rival bots: ROSTER of 7 named racers (also Bridge Basket Blast bot names), memory/grudges, lines
  arena.js     Bumpy Karts sim
  bridge.js    Bridge Basket Blast sim (see v1.34 notes below)
server/  app.js (http + ws; `/bridge` serves bridge.html), room.js, race.js, sumo.js, pads.js, lag.js, index.js
client/
  index.html / game.js   Chaos Club home (#home, #setBox, #howBox), Gravity Karts and Bumpy Karts menus, HUD (start lights in #cd), races, lobby glue, AU (sound) with AU.score() picking music per screen
  music.js     procedural music: THEMES dnb (172 BPM), bumpy (118), chaos (124, form-based anthem, playForm); SECTIONS home/gk/bk; pickSection()
  sfx.js       game sounds: beep, horn, bell, cheer, crowd bed, bump, dash, fall, motor
  sumo.js, sumo-net.js   Bumpy Karts screen and online client (sound events via ctx.sfx)
  bridge.html / bridge.js / bridge-audio.js   Bridge Basket Blast page (own menu loop 112 BPM + game sounds)
  models.js, net.js, lobby.js (open(code,{back}), game()), tilt.js, padlink.js, pad.html, pad.js, preview.js
  public/models/  kart.glb, riders.glb, bumper.glb      public/cards/  gravity.jpg, bumpy.jpg (card art)
art/gravity-kart-models.blend  Blender source
```
Coordinates: game y up, kart faces -z. Bridge sim uses s (along the bridge) → world -z, x → x (runner's right), y up; deck at y = 6, ground at 0, crash mat top at 0.5 (half width 6), cannons on the ground at x = ±8.5.

## 4. What exists (by version, newest first)
- **v1.37.0** Bridge Basket Blast: **pool arena** (water, tiled floor, piers on hazard-striped footings, life rings, walkway with yellow railing, banner towers, tents, flags, trees, mountains, day sky, finish arrow screen) and **slingshots + water balloons** instead of cannons: hold to pull the band (PULL_TIME 1 s, power = distance, fixed 52° launch), let go to fire; balloons (r 0.24) burst on contact with splashes. Shooters 13 m out on the walkway; the runner sees no landing rings; the shooter sees only the first part of the arc. Falls splash into the pool. See changelog-v1.37.md.
- **v1.36.0** Bridge Basket Blast: **Blob Buddies** (original characters modelled in Blender: gumdrop body, googly eyes, 8 hats picked in the menu as "Hat") and a Blender-built scene (girder bridge segments, puffy crash-mat tiles, wheeled cannons with a colour band, finish gate, floodlight towers, pads). Looks-only spring physics in `client/buddy-physics.js` (run/jump/land/hit/tumble/respawn/idle); `client/bridge-models.js` bakes each part into one vertex-coloured mesh and instances repeated props. Blender scripts in `art/bbb_*.py` rebuild `client/public/models/buddy.glb` (260 KB) and `bbb-props.glb` (146 KB). See changelog-v1.36.md.
- **v1.35.0** v1.32 + v1.33 rebuilt on top of v1.34: Chaos Club home page, per-screen sound, Chaos Club anthem. Home card renamed **Bridge Basket Blast** ("New!" ribbon, 1–6 players) and opens `/bridge`; How to Play explains it.
- **v1.34.1** Runner moves only on input: W run, Shift+W walk, S back, A/D dodge, Space jump (one jump per press); phone move stick (small push walk, full push run) + JUMP. Speeds run 3.4 / walk 1.6 / back 1.2. Cannons on the ground (yellow pads), lob up with ball gravity 20; higher gunner camera. Bot runners jump ~7 times a minute.
- **v1.34.0 Bridge Basket Blast** (solo vs bots, own page). 60 m bridge / 45 s (Long: 100 m / 70 s), checkpoints every 20 m, strafe 2.4, jump. Basketballs only, 1.2 s reload, flight 0.8–1.2 s, up to 2 deck bounces, orange landing rings. Shove 3.0. Fall = crash-mat bounce, back to checkpoint after 1.5 s, 1 s grace. Leapfrog cannons. Points: finish 10 + seconds left / else 1 per 10% crossed; hit 1, knock-off 3. Menu settings `wbBots`, `wbDiff`, `wbLen`.
- **v1.33.0** Home music "Chaos Club anthem": 124 BPM C mixolydian, synth dhol chaal + claps + bouncy bass, call (brass lead) and giggly answer (squeak), 32-bar form A / B / break / A2.
- **v1.32.0** Chaos Club home page (top bar, PICK YOUR CHAOS hero, Play with Friends → lobby, card row with pager, feature strip, Settings and How to Play panels). Sound per screen: Gravity menu = full drum and bass, Bumpy menu = fairground funk 118 BPM; **no music in races or matches**. Gravity start: red lights + beeps on 3-2-1, green + air horn on GO, crowd cheer at the line. Bumpy: wrestling bell on GO, bell between rounds, bumper thuds, dash whoosh, fall whistle, crowd bed and cheers, motor whine. Music returns on results screens.
- **v1.31.0** Music engine (Web Audio, procedural) + Music / Sound effects sliders.
- **v1.30.0** Bumpy Karts online rooms. **v1.29.0** home with two cards, Bumpy options, Blender bumper kart, cartoon wobble.
- **v1.28.x** Bumpy Karts solo vs bots. **v1.27.x** positions table, power-ups. **v1.26.0** spectate. **v1.25.0** room chat. **v1.24.x** rival bots. **v1.23.x** Blender kart + 8 riders. **v1.22.x** tilt steering, phone-as-controller. Earlier: online multiplayer, lobby, tracks, replays, awards.

## 5. Decisions already made
- Voice chat: stay on Discord.
- Music: original motifs, procedural Web Audio first. 5 alternative anthem options were rendered as previews (not in the build). Yash is making an ElevenLabs vocal hook ("Chaos Club, oh Chaos Club", 30 s; 8 s intro, 60 s loop) for intro / home loop / ringtone. A music-listening skill exists to check audio files.
- Bridge Basket Blast: 1 runner vs everyone; along the top of the bridge; the runner moves only on input; own cannon on the ground, drag to aim; basketballs only; solo vs bots first, online next.
- Bumpy Karts characters: motion-first cartoon; remodel only if playtests ask.

## 6. Known gaps / untested
- Bridge Basket Blast: only Yash has tried it. Tuning needs real play. No tilt steering for the runner. Its page has its own menu music and Settings (not yet sharing the home's sliders).
- Sounds and music not confirmed by ear (Claude can't hear audio).
- Real-phone checks: tilt, iPhone permission, WebRTC over mobile data, frame rate with 8 Blender karts.
- Bumpy Karts and power-ups tuning need real play. No playtest night yet.

## 7. Suggested next steps (in order)
1. Push v1.35.0; play all three games on PC and phone.
2. Bridge Basket Blast online rooms (server runs shared/bridge.js; runner predicted locally, balls from snapshots).
3. Build 2: graphics for Gravity Karts and Bumpy Karts (tracks, arena, karts and riders, effects).
4. Add the ElevenLabs intro / home loop when Yash has the files.
5. Playtest night with friends (Discord on).

## 8. Working notes for the next assistant
- Show diffs or changed functions, not whole files, unless asked. Keep shared/* render-free.
- Run tests: `node --test tests/*.mjs` (or one file). Browser checks: Playwright + headless Chrome (swiftshader) against `PORT=8787 node server/index.js` after `npx vite build`; `globalThis.__bbbInfo()` on /bridge gives draw calls.
- Commit identity: `Yash <yash09vedak@users.noreply.github.com>`. Yash runs `git push origin main` himself.
- Yash's machine is Windows; PowerShell opens in his home folder, so always `cd` to the repo first. **Give exact commands with real file names, never placeholders** (he types them literally). Use an explicit `git add` file list (his .blend file is modified locally).
