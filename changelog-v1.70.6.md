# v1.70.6 (21 Dec 2026): landing text and jump-distance pop-up in friends' rooms

Online-only fix, follows v1.70.5.

- `client/net.js`: `DRAWN` now also copies `landN`, `landMis`, `landLoss`, `landDist`, so the HUD sees your landings online
  (landing toast "Clean landing" / "Nose-down landing: -x% speed" on every map, and the ski map's distance pop-up).
- `client/net.js` `Predictor.step`: each snapshot replays your recent inputs, so a landing was being replayed (and counted)
  again on every snapshot. A landing within `LAND_SAME` (30 ticks, 0.25 s) of one already counted is now the same landing.
  Without this a single landing showed about 4 times.
- `client/game.js` `airHud`: online your kart's crash arrives with the next snapshot (the prediction never crashes by itself),
  so a ski landing more than `CRASH_MIS` off the slope is treated as a crash at once: no "-50% speed" toast or pop-up before
  the CRASH banner.
- Test: `tests/ski.mjs` 'online (v1.70.6): each landing is counted once...' (client prediction against a server kart 14 ticks
  behind, snapshots every 6 ticks, over the first two jumps). Fails with 8 shown for 2 landings without the fix.

Known gap: if the server says you landed before your own prediction did (a big correction mid-flight), that landing shows
no text. Rare; leave unless seen.
