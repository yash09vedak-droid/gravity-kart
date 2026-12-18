# v1.67.8: Dunk Dash online without the lag; no system cursor

## Your own runner / attacker moves at once online (Yash: movement laggy and late)
- Cause: online, your character only moved when the server's snapshot came back: send gap (up to 33 ms) + round trip to Render (about 250-350 ms from Mumbai) + the 100 ms drawing delay = about 0.4 s.
- Fix: client-side prediction in `OnlineBridge` (client/bridge-net.js), the same idea as Gravity Karts' own kart. Your runner (Bridge and Wrecking Run) or your Wrecking Run attacker is moved on your screen every 1/120 s with the same code the server runs (`moveRunner`, `moveAttacker`, the latter now exported from shared/wrecking.js), in a sandbox copy of the match so the mirror is untouched.
- Reconciliation: input messages carry a number `q`; the server keeps which one it is using and for how many ticks (`qn`) and sends them in every snapshot (`ak`). The client compares the server's position with where its own prediction was at that same moment and shifts the prediction by the difference; the picture eases over (fades in at 12/s) instead of jumping. Knock (kx), stagger, grace come from the server.
- The server still decides: a fall, a swim, a grab, a hit that throws you more than 3 m, a round change: the screen shows the server's state until you can move freely again.
- Others (bots, other players, balls) are still drawn 100 ms behind the newest snapshot, smoothly.
- Tests (`tests/bridge-online.mjs`): a 150 ms each-way line: the runner moves within 3 frames while the server has not heard yet, and settles within 0.25 m of the server's spot; the same for a Wrecking Run attacker.

## Cursor (Yash: no system pointer in the game; an in-game pointer for menus; Ctrl to toggle)
- In a match the mouse is captured (pointer lock): no arrow at all. It is captured when a click starts the match, or by the first click on the game (that click does nothing else, so it never fires, grabs or jumps by accident).
- **Ctrl** frees the mouse to click the on-screen buttons (the Chaos Club arrow shows); **Ctrl** again, or a click on the game, captures it again. Esc also frees it (browsers always do this). A one-time tip says so.
- Wrecking Run no longer releases the mouse at the start of every round (it did, because there are no slingshots there).
- Menus and results: the Chaos Club arrow (yellow, dark outline; aqua over buttons) via CSS in bridge.html, never the system pointer. Phones unaffected.
- Controls bar: `Ctrl Cursor` added.
- Not verifiable in the test browser (headless Chrome has no pointer lock): check on a laptop.
