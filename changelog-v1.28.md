# v1.28.0: Bumper Sumo (solo vs bots)

- **New mode, from the menu: "Bumper Sumo 🎪".** Bumper cars on a round platform. Shove everyone else over the edge. The last car in wins the round; first to 2 rounds wins the match. You against up to 7 named bots (Ananya, Priya, Meera, Sanya, Arjun, Kabir, Rohan; the bot count comes from the Bots slider).
- **Controls:** W/↑ drive, S/↓ reverse, A/D steer, **Space** (or E/Q) dash, Esc leaves. Phones: Drive, Reverse, ◀ ▶ and a Dash button; tilt steering works too. Gamepad: RT drive, LT reverse, stick steers, A or X dashes.
- **Physics** (`shared/arena.js`, no drawing code, deterministic from a seed, ready for the server when we add online):
  - Each car is a 0.95 m circle with a motor: top speed 7.5 m/s, reverse 3.5 m/s. It turns even when nearly stopped, like real bumper cars.
  - Rubber bumpers bounce (restitution 0.85). A hard hit makes the car that was hit skid with little grip for 0.6 s, so a good shove carries it.
  - **Dash:** +7 m/s for 0.35 s, and you hit 2.2× as hard while it lasts; 3 s cooldown, shown by the Dash bar.
  - **Out:** a car is out once its centre is 0.35 m past the edge. Whoever hit it in the last 3 s gets the push-out.
  - **Shrinking ring:** after 20 s the ring shrinks 0.22 m/s down to 4.5 m (from 13 m). The red zone and the white line show the edge. A round lasts at most 90 s; if time runs out, the car nearest the middle wins.
- **Bots** pick the car easiest to push out (near the edge, near them), come at it from the middle's side, dash when lined up, and pull back toward the middle when they get near the edge themselves.
- **Look:** a polished round arena with GRAVITY KART SUMO painted on the floor, a yellow-black kerb rim, supports below and a long drop to the grass. Bumper cars have a thick black rubber ring, a glossy shell in each racer's colour, headlights, a seat, a steering wheel and the classic pole with a spark tip that lights up when the dash is ready. Each car carries the racer's chosen rider from the Blender models.
- **Screen:**
  - **HUD:** a racer list with round-win dots (●○), with knocked-out racers struck through; a round banner; countdown and GO!; "The ring is shrinking!"; toasts like "You pushed Priya out! 💪".
  - **Camera:** behind your car, and a slow orbit over the ring once you're out.
  - **End screen:** a results table (round wins, push-outs) with Play again or Menu.
- Files: `shared/arena.js` (new), `client/sumo.js` (new), `client/game.js` (menu button, input, state "sumo"), `client/index.html` (HUD, end screen, styles), `tests/arena.mjs` (new, 7 tests), `package.json` (1.28.0).
- Next: online Bumper Sumo with friends (server runs `shared/arena.js`), if solo play is fun.

# v1.28.1: sumo steering fixed

- **Bug:** in Bumper Sumo, A / left arrow turned right and D / right arrow turned left. The heading turned the wrong way for positive steer (the bots used the same flipped rule, so they looked fine). Now steer +1 (D, right arrow, stick right, the right touch button) is a right turn for you and the bots alike.
- Test: `tests/arena.mjs` checks that steer +1 moves a car facing ahead to its right.
