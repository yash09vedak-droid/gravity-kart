# v1.85.0 (29 Dec 2026): stickers, teases and real jumps in Wrecking Run

## Teases
- **Six teases with Yash's own stickers.** The sticker pops up over the character while the body does the move: 1 hands at the ears, 2 funny face, 3 rolling on the back laughing, 4 horns, 5 too hot (first standing: hand on the forehead, other arm out, hips swaying; then a floor flop: lying down, one arm out, the body rolling in a wave), 6 point and laugh.
- PC: keys 1 to 6 (a small bar on the left shows them while you are on the bridge). Phone: 😜 opens the six stickers, tap one.
- They work on the ramps and on the bridge, solo and online. Bots use them too.

## Fixed
- **The runner can jump across the zigzag corners.** The game used to drop you as soon as you left the path, even in mid-jump. Now you only fall if you come down off the path.

## Attackers
- **You have to jump properly to reach the bridge.** At a corner on your side a small hop is enough; from a platform you need a run-up. Stepping off, or jumping badly, drops you in the pool. A press just after the edge (0.12 s) still counts.
- Once on the bridge you still can't slip off, and jumping toward your own side still springs you back up.

## Files
- Changed: `shared/bridge.js`, `shared/wrecking.js`, `shared/protocol.js`, `client/bridge.js`, `client/bridge.html`, `client/wrecking-view.js`, `tools/pack.mjs`, `tests/wrecking.mjs`, `tests/bridge-online.mjs`. New: `client/public/teases/` (6 pictures, 126 KB together).

## Checked
- All 434 tests pass (the final arm positions were adjusted after that; they only change drawing and were checked in the browser).
- In a real browser on PC and phone size: all six teases, the picker, the key bar.
- Online with a 300 ms round trip (simulated): a jump pressed at the platform's edge lands on the bridge on the server too, and the tease reaches everyone.
- Not checked: a real phone.
