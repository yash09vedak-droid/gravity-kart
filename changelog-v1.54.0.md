# v1.54.0: CrazyGames SDK and ads in all three games, 13 Dec 2026

Built on v1.53.0 (`fc8e429`). Ads come only through the CrazyGames SDK, and only in the CrazyGames builds (`npm run pack`). Our own site never loads the SDK, so it stays ad-free.

## What's in
- **`client/crazy.js` (new):** one small wrapper used by all three games. Without the SDK, or outside CrazyGames, every call does nothing and ads finish at once.
- **SDK script:** `tools/pack.mjs` adds `https://sdk.crazygames.com/crazygames-sdk-v3.js` to the head of each CrazyGames build.
- **Events:** loading start/stop around the first load; gameplay start/stop sent only when it changes (Gravity: during a race until the results; Bumpy: during a match until the end screen; Dunk Dash: during a match); **happy time** when you win a race (with rivals), win the Bumpy Karts match, or are the Dunk Dash champion.
- **Midgame ads only between rounds:** when you press Race again / Menu on the results (Gravity), Play again / Menu (Bumpy), PLAY AGAIN / Menu (Dunk Dash). Sound is off while the ad plays. CrazyGames decides how often (at most one every 3 minutes).
- **Rewarded ad (Gravity Karts):** on the results, "Watch an ad: double your race coins (+N)". Pays only if the ad finished, once per race (new progress op `bonus`, capped at 150 like a race).
- **Settings:** CrazyGames' mute setting silences the game; disable-chat hides typed room chat (preset emotes stay).
- **Friends rooms:** the room is reported to CrazyGames (`updateRoom`, `leftRoom`); the Invite / Copy link uses the CrazyGames invite link; opening an invite joins that room; "instant multiplayer" makes a room straight away; joining from CrazyGames' own invite button works too. All three games.

## Not yet
- "Land directly in gameplay" (needed for CrazyGames Full Launch): each game still opens on its menu.
- Always-on server for public online play.
- Real SDK not tested here (its site is not reachable from the build machine). Test with CrazyGames' QA tool / Developer Portal preview after uploading.

## Files
`client/crazy.js` (new), `tests/crazy.mjs` (new), `client/game.js`, `client/index.html`, `client/lobby.js`, `client/sumo.js`, `client/progress.js`, `shared/progress.js`, `client/bridge.js`, `client/bridge-lobby.js`, `client/bridge-audio.js`, `tools/pack.mjs`, `package.json`.

## Tests
crazy (new, 5), progress, lobby, online, sumo-online, bridge, bridge-online, hud-layout, chat, pad, music, wrecking, emote: all pass. Headless browser with a stand-in SDK: each CrazyGames build calls init, loadingStart, loadingStop, then gameplayStart when play begins (and gameplayStop on leaving, checked in Dunk Dash), with no errors; our own site loads no SDK.
