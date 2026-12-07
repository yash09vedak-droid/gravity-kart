# v1.32.0: Chaos Club home page, and sound per screen

## The party pack is now called Chaos Club
- **New home page**, built from your mockup: a top bar (Chaos Club logo, Home / Games / How to Play / Settings, your name chip), a big **PICK YOUR CHAOS!** title, a **Play with Friends** button that opens the room screen, the **Game Collection** card row (‹ › pager on small screens) and the 4-feature strip.
- **Cards:** Gravity Karts (green), Bumpy Karts (orange), Wall Crossing (blue, "In development", built in a later step), and 3 grey **Coming soon** cards. The pictures are screenshots of our own game; the Wall Crossing card has a drawn picture.
- Gravity Karts is now just one game in the pack. The page title, loading screen and WhatsApp invite text say Chaos Club, and the Bumpy Karts arena floor says CHAOS CLUB / BUMPY KARTS / BUMP!.
- **Each game wears its card's colours:** the Bumpy Karts menu, match screens and Bumpy rooms turn orange; Gravity Karts stays green and yellow. Game titles use the same chunky italic font as the home page.
- Name, rider, graphics, tilt and the two volume sliders moved into **Settings** (gear button, or tap your name). **How to Play** explains rooms and both games.
- Works on PC, phone upright and phone sideways (the layout squeezes, and the cards scroll sideways).

## Sound per screen
- **Home:** the current drum and bass music, chilled half-time.
- **Gravity Karts menu:** the same tune as a full drum and bass groove.
- **Bumpy Karts menu:** new bouncy fairground-funk music (118 BPM, springy bass, brass stabs, woodblock).
- **No music during a race or a match.** Only game sounds play. The music comes back on the results screens.
- **Gravity Karts start:** start lights over the countdown. Each light goes red with a beep on 3, 2, 1, then all go green with an **air horn** on GO. The crowd cheers when you cross the line.
- **Bumpy Karts:** a **wrestling bell** (ding ding ding) on GO of every round and one ring when a round ends. Also new: rubbery bumper thuds with a boing (louder when you're in the hit, sparks on big ones), a whoosh on your dash, a falling whistle when a car drops off, a crowd murmur that cheers knock-outs, and your bumper car's electric motor whine.
- The home music starts on your first tap or key press, because browsers block sound before that.

## Files
- `client/index.html`: new `#home`, `#setBox`, `#howBox`, start lights in `#cd`, theme CSS.
- `client/game.js`: home wiring, theme per screen, sound hooks (lights, horn, cheer).
- `client/music.js`: rewritten to hold two tunes (`THEMES.dnb` and `THEMES.bumpy`) and the screen sections.
- `client/sfx.js` (new): bell, horn, beeps, crowd, bumps, dash, fall, motor.
- `client/sumo.js`: sound events, new floor text.
- `client/lobby.js`: `open()` can return to home; invite text.
- `client/public/cards/`: card pictures.
- `tests/music.mjs`: updated.

## Next
Build 2: graphics for both games (tracks, arena, karts and riders, effects). Build 3: Wall Crossing design, then build.
