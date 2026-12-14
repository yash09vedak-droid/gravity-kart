# v1.56.0: Dunk Dash balloon tubs, range markers and tube slides, 14 Dec 2026

Built on v1.55.2 (toy-beach world, not pushed yet, so this zip includes it). Yash's rules:

- **Tub of 6:** every slingshot spot has a tub of 6 water balloons. Each shot takes one and the tub empties as you shoot (no more refills). An empty tub means no more shots there.
- **Range markers:** every shooter has a stripe across the bridge deck (with a small flag) in their colour, 2 m past their slingshot (`MARK`). When the runner crosses it, the marker disappears and the shooter gets "MOVE UP! jump in the tube". An empty tub gives "TUB EMPTY!".
- **Tube slides:** the player must jump in (PC: **E**; phone: a pink **TUBE** button that appears). See-through tube channels run along both walkways, with crossings under the pool at s = 5, 15, 25 … and a pink tube mouth behind every slingshot. Your buddy slides feet first with hands up, and the camera rides along. You come out at the new spot with a full tub of 6, facing the bridge.
- **First come, first served:** jumping in books the nearest free spot ahead that will still be in front of the runner when you arrive (the time in the tube is allowed for). Two shooters can't book the same spot. If every spot ahead is taken: "every spot ahead is taken, keep shooting".
- **Bots** jump in after a short reaction (faster on Hard) and keep shooting if no spot is free.
- Online: the server sends each shooter's height, balloons left and move-up flag; the tube press reuses the jump-press counter, so a quick tap is never lost.

Constants (`shared/bridge.js` BRIDGE): `TUB 6`, `MARK 2`, `TUBE_X 15.5`, `TUBE_Y 2.2`, `TUBE_UNDER -1.4`, `TUBE_V 14` m/s, `TUBE_IN 0.35` s.

Files: `shared/bridge.js`, `server/bridge.js`, `client/bridge.js`, `client/bridge.html`, `client/bridge-net.js`, `tests/bridge.mjs` (4 new tests; the leapfrog test was replaced), `tests/bridge-online.mjs` (the mirror check now skips the moment a runner falls), `package.json`. From v1.55.2: `client/beach.js`, `changelog-v1.55.2.md`.

Checks: full suite 301 pass. 20 bot matches: 473 tube trips and every shooter arrived in front of the runner (at least 4 m). Headless browser: shooter told to move, E, slide under the pool, arrival; runner view shows markers and tubes; no errors.
Not checked: phone frame rate (the tubes add a few see-through meshes, merged into one draw).
