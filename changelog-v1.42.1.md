# v1.42.1: Gravity Karts and Bridge Basket Blast menus in the Bumpy Karts style

Client only. `shared/` and `server/` are untouched.

## Gravity Karts menu (`client/index.html`, `client/game.js`)
- Same layout as Bumpy Karts: top bar (logo, chip, Play / How to Play / Settings, player chip), big slanted GRAVITY KARTS title, tagline, and a Race Setup panel on the right.
- The six tracks are now cards with a small map of each track (drawn by the game's own `drawPreview`). The selected card glows gold.
- The Race Setup panel holds road, length, ghost karts, rival bots, camera, steering assist, a bots stepper, Start Race, Race with friends and the phone-controller button. "All controls" folds the old key list.
- The live START-gate scene (real track, real kart, Buddy) shows through. It is centred between the title and the panel (`HOME.at = [0.5, 0.42]`).
- Every old id is kept (`menuBack`, `menuTrack`, `menuBlurb`, `pvMenu`, `pvMenuInfo`, `start`, `mOnline`, `mPad`, `rvReset`, `botR`, `botN`, seg `data-k` buttons). New: `gPlay`, `gHow`, `gSet`, `gWho`, `gName`, `botM`, `botP`.
- Phones: the setup panel sits below a gap so the kart and Buddy stay visible.

## Bridge Basket Blast menu (`client/bridge.html`, `client/bridge.js`)
- Same layout: top bar, big BRIDGE BASKET BLAST title, hat cards along the bottom, keys strip, Match Setup panel (name, bots, bot skill, bridge, graphics, Play) and a folded "How to play".
- The live bridge scene and your Buddy (wearing the chosen hat) now stand in the middle (`menuCamera` uses `setViewOffset`; cleared when a match starts).
- All ids and `seg()` wiring kept.

## Not changed
- In-game Gravity Karts riders are still the old `riders.glb` characters (that is v1.42.0, next).
- Full 210-test suite not run; headless Playwright checks (desktop High, phone Low) show no JS errors, track and bot buttons work, and Start Race and Play both start.
