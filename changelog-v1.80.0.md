# v1.80.0 (26 Dec 2026): the first minute of Gravity Karts

For new players, on our own site and in the CrazyGames build. People who have raced or watched a lesson before see their usual menu.

## New
- **Straight into a race.** A new player lands on the Hillside grid behind one card: "No engine. Just gravity." One click, tap or key and it starts. No menu, no video. A friend's room link still opens the room.
- **Three tips while rolling:** steer at the start, tuck on the first straight, brake before the first hard bend. Each ticks off when done, is skipped if the player already does it, and tuck and brake get a second chance further down. Phones: the button glows.
- **A calm first screen:** only place, time, speed, momentum, balance and Menu.
- **A fair first race:** 5 bots at level 1, steering assist on (it stays on until switched off in Settings), no 10-second grid talk.
- **Level that fits:** after it, Bot level becomes 4 for a win, 3 for 2nd or 3rd, otherwise 2 (it was 7 for everyone). The player can change it in the menu.

## Changed for everyone
- **Results:** a big yellow "Race again" that always stays in view, and the next kart to earn with its picture and coins ("90 of 500 coins"); a Garage button when it can be bought.
- **Stuck karts are rescued in solo races.** A kart that ended up sideways and stopped could never move again. After 2.5 s it is now set straight in the middle of the road with a small push. Not on the snow map, not online.
- Lesson videos no longer open by themselves. They are in How to Play. The first visit now downloads about 5 MB instead of about 10 MB.
- "Pooja fell" instead of "Bot 1 fell".

## Files
- New: `shared/first.js` (rules, no drawing), `client/first.js` (card, tips, calm screen), `tests/first.mjs`.
- Changed: `client/game.js`, `client/index.html`, `client/intro.js`, `client/phone.js`, `client/cg.js`.

## Checked
- Simulated beginners (late, jerky steering, no braking or tucking): place 2 to 3 on average at level 1 with assist; last at level 7.
- Played as a new player in a browser at PC 1366 x 768, phone 844 x 390, and the CrazyGames build at 800 x 450 and on a phone: card, tips, results, Race again, reload. No page errors.
- Room link, old player, lesson watcher and Bumpy Karts: no card, as before.
- The full test suite, with 7 new tests.

## Not checked
- Real first-time players, a real phone, Safari, the real CrazyGames preview.
- The basics lesson video still says "just gravity and your friends".
