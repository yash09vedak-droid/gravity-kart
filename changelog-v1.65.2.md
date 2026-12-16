# v1.65.2: the intro is now four short lessons

| Lesson | Length | What it covers |
|---|---|---|
| The basics | 0:41 | No engine, gravity pulls you downhill, the three controls (A/D, S, Shift). Ends with "Now go race!" |
| Air drag & tuck | 0:45 | Hand out of a car window, twice the speed = four times the push, upright = a big sail; tuck cuts drag a third but steering drops by nearly half |
| Corners & tipping | 0:31 | Bus taking a sharp turn, centrifugal force, weight high vs low, brake before hairpins |
| Slipstream & the slingshot | 1:02 | Calm-air pocket, 14 m, up to 45% less (about two thirds with tuck), momentum (cricket ball), the slingshot overtake, then the recap |

- **First visit to Gravity Karts:** "The basics" opens by itself. If the browser blocks sound before a first tap, a big yellow play button shows; one tap starts it. Skip or Esc closes it. It doesn't open again once seen.
- **End screen:** when a lesson finishes, the other lessons show as cards (thumbnail, length, a tick if watched) plus "Start racing".
- **How to Play:** a "Learn the physics" section lists all four lessons with ticks (localStorage `gk-lessons`).
- Lines changed so each lesson stands alone: "So, what slows your kart down? Air drag.", "Let's talk about corners.", and a new closing line for the basics. Scene headers no longer carry the old 1 to 7 numbers.
- Files: `client/public/intro/{basics,drag,corners,slipstream}.mp4` (1.3, 1.4, 0.8, 2.5 MB = 6.0 MB) and `.jpg` thumbnails (15 to 30 KB each); `gk-intro.mp4` removed. Each video downloads only when played. `client/intro.js` rewritten (`LESSONS`, `playLesson`, `fillLessons`, end screen). `server/app.js` also serves .jpg as image/jpeg.
- Checked in Chrome: first visit opens the basics with the play button, it plays, the end screen shows 3 cards, a card starts that lesson, Esc closes, How to Play shows 4 cards with the basics ticked, no reopen on reload, nothing on /bumpy, no errors.
- Includes v1.64.0 to v1.65.1 (not pushed yet).
