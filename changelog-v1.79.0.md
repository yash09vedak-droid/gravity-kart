# v1.79.0 (26 Dec 2026): Gravity Karts, the CrazyGames rules build

`npm run pack -- gravity` now makes a build that follows the CrazyGames rules from the 26 Dec council audit. Everything below is only in that build. Our own site keeps fullscreen, friend rooms, chat, the phone controller, Tuning and Stats.

## Removed or hidden in the CrazyGames build
- Our fullscreen button, the F key and the "Add to Home Screen" tip (CrazyGames has its own fullscreen).
- Friend rooms and typed chat (solo first; rooms come in an update). The build connects to no server of ours.
- The phone-controller QR (it opened our website), and the Tuning and Stats buttons and keys.
- "Watch an ad" buttons: ads are off in Basic Launch, so they would do nothing. `CG_ADS=1` brings them back for Full Launch.

## Changed in the CrazyGames build
- **Small windows (from 800 x 450):** compact race screen, no overlaps, no interface text under 11 px, "Race again" always in view on the results.
- Phone or PC is decided by the CrazyGames SDK, so laptops with touch screens get the PC controls.
- Fonts are inside the game (Bungee, Barlow, Rubik; SIL Open Font License, licence files included).
- Privacy note in Settings > You. Menu texts no longer mention friends or our other games (the basics lesson video still says "just gravity and your friends"; to look at in v1.80.0).
- The ten characters can be picked in Settings > You (they were only in the friends' room panel).
- Page title: "Gravity Karts: No Engine". Inside the game it still says Chaos Club presents Gravity Karts.
- Sound comes back on a tap after a phone call or app switch.

## For all CrazyGames builds
- If their SDK does not answer within 5 seconds, the game starts without it.

## Safety check
- `npm run pack` reads the finished Gravity Karts build and stops with a list if anything forbidden is in it: fullscreen code, touch guessing, Google fonts, links to our site or app stores, dead ad buttons, absolute paths, missing SDK, or too many or too large files.

## Checked
- In a frame like theirs, with a stand-in for their SDK: 800 x 450, 907 x 510, 1077 x 606, 1366 x 768, a touch-screen laptop and a phone. Menus, all panels, countdown and racing; one full race to the results, Again and Menu at 800 x 450.
- No page errors, no connections outside except their SDK, gameplay start and stop events sent.
- Our own site: friend room, chat, fullscreen, Tuning and Stats still there.
- Full suite passes, with 4 new tests.
- Not tested: the real CrazyGames preview and SDK, Safari, a real phone, a 4 GB Chromebook.

## Files
New: `client/cg.js`, `tools/cg/` (rules.mjs, fonts), `tests/cg-rules.mjs`, `changelog-v1.79.0.md`. Changed: `client/game.js`, `client/which-game.js`, `client/crazy.js`, `client/phone.js`, `client/preview.js`, `tools/pack.mjs`, `vite.config.js`, `package.json`, `package-lock.json`, `HANDOFF.md`.
