# v1.65.0: tuck on Shift, Gravity Karts intro video

## Tuck is Shift only
- W and the Up arrow no longer tuck (they made it feel like an engine throttle; there is no engine). Shift (left or right) tucks.
- Updated the bottom controls bar, the All controls list, How to Play and the in-race drag hint. Phone Tuck button and gamepad (RT or A) unchanged. Bumpy Karts and Dunk Dash keys unchanged.
- Note: on Windows, pressing Shift 5 times quickly can open the Sticky Keys prompt; holding Shift (the normal way to tuck) does not.

## Intro video (`client/public/intro/gk-intro.mp4`, 5.3 MB, 2 min 37 s)
- Voice: Kokoro TTS, voice `af_heart` (Apache 2.0, free for commercial use). Captions burnt in, so it works with the sound off.
- Nine parts, all in plain language with everyday comparisons: no engine (ball rolling down a hill; W does nothing), the three controls, air drag (hand out of a car window; twice the speed = four times the push; upright = a big sail), tuck (cyclist crouch: about a third less drag, but steering drops by nearly half because your arms are pinned and you can't lean into the turn), corners and tipping (bus taking a sharp turn, centrifugal force; upright = weight high like a tall stack of books and tips over; tucked = weight low and gentle steering, much harder to tip), slipstream (walking behind a tall friend in the wind; within about 14 m, up to almost half less drag, about two thirds less with tuck), momentum and the slingshot overtake (a rolling cricket ball keeps rolling).
- Every number in it matches shared/core.js: TUCK_CUT 0.35, tuck steering x0.6, DRAFT 1.5 to 14 m and up to 45%, drag grows with speed squared. In the game the tip-over limit (TIP_G 1.35 g) is the same tucked or upright; tucking prevents falls because the weaker steering can't turn hard enough. The video says both: low weight and gentle steering.
- `client/intro.js`: first visit to Gravity Karts shows a small card ("Watch the intro" / "Skip"; localStorage `gk-intro-seen`). How to Play has "Watch the intro video". Full-screen player with controls, "Skip intro" button and Esc; while it is open, keys don't reach the menu. The menu music pauses during the video. Not shown in Bumpy Karts or Dunk Dash.
- The file loads only when someone presses play. `tools/pack.mjs` leaves it out of the Bumpy and Dunk Dash builds.
- `server/app.js`: serves .mp4 as video/mp4 with byte ranges (needed by Safari/iPhone and for seeking).
- Source to re-make it: `art/intro/` (script, voice, render, README).

## Checks
- Chrome: card shows on first visit, video plays and seeks, Enter doesn't start a race behind it, Esc closes, card doesn't return, How to Play button works, nothing on /bumpy. Range requests: 206 with correct sizes.
- Tests pass: lobby, online, pad, core-api, kart-legs, bumper-model, map-groups. `npm run pack` OK (Gravity 7.13 MB incl. the 5.3 MB video).
- Includes v1.64.0 and v1.64.1 (not pushed yet).
