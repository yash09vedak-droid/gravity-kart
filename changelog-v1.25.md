# v1.25.0: room text chat

- **Lobby:** a "Room chat" box under the player list. It shows the last 30 lines, and a friend who joins late sees the last 20.
- **During a race:** press **Enter** on PC, or the **💬** button (shown in online races) on phones, to open a message box. Enter sends, Esc closes. The message pops up as a speech bubble over your kart and a line in the chat feed at the top for everyone in the room. While the box is open your kart keeps rolling with no steering input, so send it on a straight. Game shortcuts are off while typing.
- **Results screen:** messages appear in the same feed.
- **Limits:** room members only, 80 characters, at least 0.9 s between messages and at most 5 per 10 s (the 6th gets "Slow down a little"). Control and text-direction characters are stripped. Names and text are always shown as plain text, never as HTML.
- No voice chat (that stays on Discord), no filter word list (friends-only rooms).
- Files: `shared/protocol.js` (`C2S.CHAT`, `S2C.CHAT`, `cleanChat`, limits), `server/app.js`, `server/room.js` (`chat`, `chatLog`), `client/lobby.js`, `client/net.js` (karts carry `pid`), `client/game.js`, `client/index.html`, `tests/chat.mjs` (new, 4 tests).
