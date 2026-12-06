# v1.24.0: rival bots, and calmer jumps on long tracks

## Rival bots (solo races)
- **Seven named racers** replace "Bot 1..7": Ananya, Priya, Meera, Sanya (girls), Arjun, Kabir, Rohan (boys). The names are invented, not real people. Each has a fixed rider, kart colour and temperament: hothead (Ananya, Arjun), cheeky (Priya, Sanya, Kabir) or calm (Meera, Rohan).
- **They remember you** (saved on your device in `gk-rivals` until **Reset rivalries** in the menu):
  - pinning a bot against the wall (you alongside on the road side, the bot squeezed into the barrier) adds the most grudge, more for a hothead;
  - ramming one from behind adds a little;
  - old grudges fade 30% each race, and a bot that pins you back or beats you cools down.
- **Talk before the race:** solo races now start with a 10-second countdown. Up to four bots speak, the one with the most to say first. For example: "Yash, last race you pinned me to the wall. Today it's your turn." Lines never repeat within a race.
- **Talk during the race:** speech bubbles over the kart plus a line in the race chat at the top. They speak when a bot passes you, pins you, gets pinned or rammed by you, when you pass it, and at the finish ("GG Yash, better luck next time 😏"). Rate-limited: at most one line every 2.5 s, and each bot waits 4–9 s between lines.
- **Revenge driving:** a bot with a grudge sits in your slipstream, comes alongside on the road side and leans you toward your nearer wall. Its grudge sets how much of each 8 s it spends hunting. Pinning it during the race raises that straight away. It gets no extra speed or grip, only a different line. Headless test: no grudge, 0 pins; medium grudge, about 5 pins over 3 races; full grudge, about 7 pins and nearly 3× your wall time.
- **Tone:** English, cheeky and sarcastic, no swearing, nothing about anyone's looks, family or background (a test checks the word list).
- **Your name:** set it in the new "Your name" field in the solo menu; it's shared with the lobby. If empty, the bots call you "rookie".
- Online races are unchanged: server bots keep their old names and driving.

## Jumps on long tracks
- **Three jumps per race** at any length. 10× tracks had 3 per copy, for example 27 on Hillside 10×.
- **Capped air:** a jump never lifts a kart more than 1 m (`JUMP_H_MAX`) above the road, about the barrier top. Instead of chopping the arc flat, the kart's rise is limited, so the jump still peaks smoothly. Before: up to 1.8 m (bots) on Hillside 10× at about 100 km/h, which made the kart float along the top of the wall and sometimes land beside the road. Finish ramps keep their big air.

## Files
`shared/rivals.js` (new), `shared/core.js` (jump count and cap, revenge line in `botControl`, only when `k.foe` and `k.aggro` are set), `client/game.js`, `client/index.html`, `tests/rivals.mjs` (new, 7 tests), `tests/lengths.mjs` (three jumps at any length), `package.json` (1.24.0).

## Not done / next
- Tune revenge with real play: too gentle or too mean?
- Rival bots online (server bots) only if friends like it solo.

# v1.24.1: karts sit on all four wheels, smoother jumps

- **Four-wheel fit (looks only):** each frame the game finds the road under all four wheels, banking included, and sits the kart on those points. It noses up a kicker and down a drop, rolls with camber changes, and its middle never sinks into a crest. Tilt changes are eased (about 0.05 s on the ground, softer in the air), so lips and landings never snap. The sim is still one point, so physics and online sync are unchanged.
- **In the air:** the nose now leans toward the slope it will land on (45% of the way from the flight path to the road), the way a real kart rotates off a lip, instead of staying level while the road drops away.
- **Gentler jump kicker:** the short uphill before each lip is now −3% instead of −9%. That uphill was what slowed the kart as the slope arrived. Speed lost over a jump drops from about 1.7 km/h to about 0.5 km/h, with 0.4–0.7 m of air still (capped at 1 m).
- **Speedometer:** in the air it shows true speed, falling included, so the needle no longer dips over a jump.
- Test `narrow road` now allows a 1 cm tolerance at the wall (a bump nudged a bot 0.6 mm past the line).
