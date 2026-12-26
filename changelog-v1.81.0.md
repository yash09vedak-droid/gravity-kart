# v1.81.0 (26 Dec 2026): race with friends on CrazyGames

The CrazyGames build of Gravity Karts now has friends' rooms. They run on our own server, the same one the website uses.

## CrazyGames build
- **Race with friends** is back in the menu. A room holds up to 8 racers on phones and PCs together; bots fill the empty seats.
- **Invite link:** "Copy invite link" gives a crazygames.com link that opens the friend straight in the room: no menu, no first race, no code to type. Invites also work while the game is already open.
- CrazyGames is told which room you are in and whether it can be joined (not while racing, not when full). Its instant multiplayer option makes a room at once.
- **Names:** friends see your CrazyGames username (up to 20 letters). Guests get a made-up name such as "TurboMango42", with New name and Log in buttons. Nothing a player types is shown to others.
- **No typed chat,** only the six emotes.
- Privacy note in Settings > You now says what goes through our server. How to Play explains rooms.

## Everywhere
- **Arriving during a race:** an invited friend waits and joins by itself when the race ends.
- **Room panel in a better order:** before a room: name, Create, Join. In a room: code, invite and players first, with Start or I'm ready always in view. Colours, looks and options follow.
- **"With friends"** button on the results of a solo race: makes a room on the same map.
- If the server can't be reached it tries twice, then says so plainly and suggests racing the bots.
- A closed room or wrong code gets a clearer message.
- Removing a player asks with a second tap ("Sure?") instead of a browser pop-up, which CrazyGames' page would block.
- An invited new player gets steering assist.

## Build check
- `npm run pack -- gravity` allows the address of our game server, but still stops at any link to a page on our website.
- For a local test: `GAME_SERVER=http://localhost:8787 npm run pack -- gravity`.

## Files
- New: `shared/guest.js`, `tests/friends-cg.mjs`.
- Changed: `client/lobby.js`, `client/crazy.js`, `client/cg.js`, `client/game.js`, `client/index.html`, `shared/protocol.js`, `server/app.js`, `tools/cg/rules.mjs`, `tools/pack.mjs`, `tests/lobby.mjs`.

## Checked
- Three players in the CrazyGames build with a stand-in for their SDK: host at 800 x 450, a friend on a phone by invite, a third arriving mid-race; race, results, rematch, remove, new name, logging in later. Nobody had page errors.
- Our own site: solo race, With friends, server switched off and on again.
- The full test suite, with 5 new tests.

## Not checked
- The real CrazyGames page and SDK, a real phone on mobile data, Safari.
- Needs this version on Render first: older servers cut names at 12 letters.
- On Render's free plan the server sleeps, so the first room can fail for about a minute. The always-on plan is needed before submitting.
