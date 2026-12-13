# v1.53.0: three separate games, "Chaos Club presents …", CrazyGames packages, 13 Dec 2026

Built on v1.52.0 (not yet pushed when this was made, so the zip includes v1.52.0 too). Decided by Yash: one repo, three games built separately; drop the Chaos Club home page; publish on CrazyGames (ads through the CrazyGames SDK only, coming in v1.54.0); Gravity Karts goes first; third game named **Dunk Dash** (Yash's pick).

## What changed
- **One game per page, no home page.** Our site: `/` = Chaos Club presents Gravity Karts, `/bumpy` = Chaos Club presents Bumpy Karts, `/bridge` (or `/dunk`) = Chaos Club presents Dunk Dash. Each opens straight on its own menu. The game is chosen by `client/which-game.js` (address, or baked into a CrazyGames build).
- **Branding:** the CHAOS CLUB logo now reads "CHAOS CLUB presents" and is no longer a link; page titles are "Chaos Club presents …". Bridge Basket Blast is renamed Dunk Dash on its page, HUD, banners and invite text.
- **Rooms:** each page makes and joins only its own game's rooms (the lobby's Game row is hidden). Joining a room of the other game says which game it is and leaves. Invite text names the game.
- **CrazyGames packages:** `npm run pack` (tools/pack.mjs) builds `dist-cg/gravity`, `dist-cg/bumpy`, `dist-cg/dunk`, each with `index.html` at the top, relative paths, and only the files that game needs. They connect to our server (`https://gravity-kart.onrender.com`; set `GAME_SERVER` to change). Sizes: Gravity 1.81 MB (8 files), Bumpy 2.12 MB (11), Dunk Dash 1.19 MB (6). CrazyGames limits: 50 MB, 1500 files.
- Gravity Karts no longer downloads the Bumpy Karts arena and bumper car. The hidden home page no longer loads its card pictures.
- The phone controller (QR) always points to our server, so it also works from a CrazyGames build.

## Not yet (v1.54.0)
CrazyGames SDK: loading and gameplay events, ads between rounds (mute during ads), optional rewarded ad (Gravity Karts: double coins), happy time on a win, mute and disable-chat settings, instant multiplayer and invite links. Also: the server must be always on (Render free sleeps after 15 minutes).

## Files
`client/which-game.js` (new), `tools/pack.mjs` (new), `client/game.js`, `client/index.html`, `client/lobby.js`, `client/models.js`, `client/net.js`, `client/padlink.js`, `client/bridge.html`, `client/bridge.js`, `client/bridge-lobby.js`, `client/bridge-models.js`, `server/app.js`, `vite.config.js`, `package.json`, `.gitignore`.

## Tests
balloon, boost, bridge-online, char, kart-legs, lobby, music, online, pad, powers, predict, sumo-online, tracks, wrecking, hud-layout, chat, emote, others: all pass. `vite build` and `npm run pack` OK. Headless browser: all six (three on our server, three CrazyGames packages served from their own folders) open on the right menu with the right title and no errors.
