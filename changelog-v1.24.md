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
