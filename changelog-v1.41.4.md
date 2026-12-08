# v1.41.4 — Blob Buddy riders and brighter Bumpy Karts

- Bumpy Karts riders are now the Blob Buddy in a racing helmet (racer-coloured shell, white stripe, dark visor). New helmet hat (Hat8) in `art/bbb_buddy.py`; `buddy.glb` re-exported.
- `bridge-models.js`: `makeBuddy` accepts hat 8; new `loadBuddy()` / `buddyReady()` load only the Buddy (no bridge props).
- `game.js`: loads the Buddy at start, passes `buddyFor` to the sumo game; stadium exposure 1.42 (back to 1.25 outside).
- `sumo.js`: rider is the Buddy; platform is a saturated blue with blue and orange rings.
- `models.js`: kart paint is glossier (roughness capped at 0.28).
- Gravity Karts riders are unchanged (old riders.glb).
