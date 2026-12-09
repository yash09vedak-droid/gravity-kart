# v1.43.2: Bridge Basket Blast online, tilt slider, mirror size

## Bridge Basket Blast: Play with Friends (online)
- New **Play with Friends** button on the Bridge page. Make a room (4-letter code) or type a friend's code. **Invite** shares a link (`/bridge#ABCD`) that opens the page and joins at once.
- Room list with ready ticks. The host picks bots (0 to 5, the room holds 6 in all), bridge length and bot skill, then starts once everyone is ready.
- The **server runs the match** (new `server/bridge.js` with the same `shared/bridge.js` rules as solo, 120 Hz, snapshots at 20 Hz). Every player runs once, the rest shoot. Scores and the results table are the server's.
- Your slingshot aim is shown at once; everything else is drawn about 100 ms behind with smooth blending (new `client/bridge-net.js`). Jump presses are counted, so a quick tap or a double-tap dive is never lost.
- Someone who leaves mid-match is replaced by a bot. After the results, **Back to room** keeps the group together.
- Bridge rooms and kart rooms are separate (the server knows which page you are on), so the codes can't be mixed up. Esc does nothing online; use the ✕ button.
- Not yet: emotes or chat in Bridge, a rejoin after dropping out, prediction for your own runner (on slow mobile data your runner reacts one round-trip late).

## Phones
- **Tilt sensitivity** slider in the ☰ sheet (shows when Steering is Tilt). Same setting as Settings, right = twitchier.
- **Rear-view mirror** is now an item in Customize controls: Show it, drag it, size 50 to 160 percent, opacity. It stays off by default (it draws the track a second time, so it costs speed on weak phones); when switched on it shows on any graphics setting.

Files: shared/protocol.js, server/bridge.js (new), server/room.js, server/app.js, client/bridge-net.js (new), client/bridge-lobby.js (new), client/bridge.js, client/bridge.html, client/hud-layout.js, client/game.js, client/index.html, client/phone.js, tests/bridge-online.mjs (new), package.json.
