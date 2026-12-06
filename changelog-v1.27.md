# v1.27.0: live positions table, power-ups mode, bouncing balloons

## Live positions table
- A table on the right of the race screen (under the minimap on PC; smaller in its place on phones in landscape). It shows every racer in order: place, kart colour, name and metres behind the leader. Finished racers show ✓ and their time. Your row is highlighted. Updates 4 times a second, solo and online. In power-ups mode it also shows the power each racer is holding.

## Power-ups mode (online; pick "Power-ups 🎁" in the lobby)
- Inspired by combat racers like Blur, with our own water-park powers. Rows of three spinning yellow boxes every 170 m, each showing its power's icon, so you pick your lane for the power you want. Drive through one to hold it (one at a time). A taken box comes back after 5 s. Press **E** or the **🎁 button** to use what you hold. Bots collect and use powers too.

| Power | What it does |
|---|---|
| 🎯 Seeker | homing balloon that chases the nearest racer ahead (within 150 m) |
| 💦 Triple splash | three balloons in a fan; aim with the mouse; they bounce off the walls |
| 💥 Shockwave | knocks everyone within 9 m along and 5 m across sideways, slows them, wobbles their steering |
| ⚡ Zap | three zap domes on the road 35, 60 and 85 m ahead of the race leader. They arm in 0.8 s, last 5 s, and slow and daze whoever drives in (flying over is safe) |
| 🛢 Slick | oil slick behind you |
| 💨 Tailwind | a 2.1 s speed burst |
| 🛡 Shield | lasts 12 s, blocks the next hit of any kind (blinks before it runs out) |

- **Effects on screen:** a shield bubble around the kart, a ring for a shockwave, yellow domes for zaps, and toasts for pickups, hits and blocks.
- To try it alone: create a room, pick Power-ups, add bots and start.

## Balloons bounce and fly to the finish (balloon and power-ups modes, every track)
- A balloon now bounces off the side barriers instead of flying off the road, and keeps going until it hits someone or reaches the finish line, so on Straight Drop a balloon can ricochet down the whole track. Anyone who gets in its way is hit (not the thrower). At most 24 in the air; the oldest goes first. Clients draw the bounce between snapshots so balloons never pass through a wall.

## Layout
- The message box at top left (balloon, oil, power) moved up under the position box so the Air Drag panel no longer covers it on short screens.

## Files
`shared/powers.js` (new), `shared/balloons.js` (bounce, `flyBalloons`, `foldD`, shield block), `shared/protocol.js` (`MODES` + powers), `server/race.js`, `client/net.js`, `client/game.js`, `client/index.html`, `tests/powers.mjs` (new, 9 tests), `package.json` (1.27.0).

# v1.27.1: Q to use powers, five rows of boxes

- **Q uses your power** in power-ups mode (E and the 🎁 button still work too). Boost moves to **X** in this mode only; elsewhere Q still boosts. The HUD box says "press Q", and the menu's key list now names the online-mode keys.
- **Five rows of boxes per race**, spread evenly from about 90 m after the start to 120 m before the finish, on every track and length (10× tracks too). Before, there was a row every 170 m.

# v1.27.2: boxes show exactly what's inside

- **Bug:** each row's mix of powers was shuffled with a random-comparator sort. That isn't guaranteed to give the same order on every browser, so on some devices (Safari on iPhone especially) a box could show one power and give another. Now a Fisher-Yates shuffle with the track's seeded random generator, identical on every browser and the server.
- **Clearer boxes:** each power has its own colour: Seeker red, Triple splash blue, Shockwave orange, Zap violet, Slick charcoal, Tailwind teal, Shield green. The spinning cube is that colour, and the badge above it shows the icon in a coloured circle with the power's name written underneath (SEEKER, TRIPLE SPLASH…), bigger than before.
- Tests: each row holds three different powers; every power has a unique colour.
