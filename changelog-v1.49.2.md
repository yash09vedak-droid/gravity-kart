# v1.49.2: host can remove a player from the room

- Host sees a Remove button next to every other player in the lobby (asks to confirm). Only the host, only in the lobby (not during a race), never on themselves.
- The removed player gets an animated pop-up (pops in, shakes, glows; tap to close, closes itself after 6 s; no motion if the phone asks for reduced motion) and goes back to the menu.
- They cannot rejoin that same room with the code (their token is remembered for the room's life); they can make or join any other room.
- Files: shared/protocol.js (kick, kicked), server/room.js (kickTarget, banned), server/app.js, client/lobby.js, client/index.html (button style, #kickPop), tests/lobby.mjs (+2 tests).
