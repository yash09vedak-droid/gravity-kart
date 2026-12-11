# v1.48.0: glitch-free driving, part 2 (includes the v1.47.2 bot names)

## Bot names (was v1.47.2)
- 30 names from 8 communities in `POOL` (`shared/rivals.js`). `pickRivals(n)` draws one name from each of n different communities, with distinct riders and colours (never player orange).
- Solo (`setupRivals`) and online (`server/race.js`, so every player sees the same bots) use it. Bumpy Karts and Bridge still use the old fixed seven.

## What the test drive showed (v1.47.1 baseline, soak test)
- Every bot tip was a deliberate "went in hot" mistake at full lock, not a track fault: with mistakes off, bots tip 0 times on every track.
- The keyboard test player tipped because a held key ramps to 1.8 and oversteers; a player who lets go of the key does not tip. Not a curvature jump.
- The only real fault: a bot nudged off line before a jump at 140 km/h flew over the 0.55 m barrier and landed outside (Straight Drop 10x).

## Changes
1. **Eased hairpins** (`tracks.js`, Hillside 3x and 5x only): turns of 90 degrees or more get a spiral lead-in and lead-out (curvature rises in a straight line over up to 28 m). Peak radius unchanged. Routes are about 7% longer (3x: 4251 m, 5x: 7224 m); straights shortened a little to compensate; closest the road comes to itself is 29.7 m (was 28.0). Chicane wiggles and the launch maps are unchanged (easing the wiggles cost too much road separation).
2. **Soft wall contact** (`core.js` `wallHit`): the bounce is spread over about 0.1 s. In a 20 m/s test the biggest one-tick speed drop fell from 10.4 to 1.9 m/s and the biggest one-tick turn from 0.81 to 0.15 rad.
3. **Taller barrier along each jump's landing** (`wallTopAt`, 4.2 m for 130 m after the crest, eased in and out; not on launch maps). Boards are drawn to the same height (plain concrete above the sign board).
4. **Respawn camera blend** (`client/game.js`): after a fall the chase camera glides to the kart for about 0.9 s instead of whipping round.
5. **Strict soak test** (`tests/soak.mjs`): a second pass with no mistakes, and a keyboard player who releases the key; no bot may tip or leave the road on any track or length. The first pass (held key) stays report-only.
- `LEGACY.soft148` (default true): false restores the old wall bounce and the 0.55 m barrier, so the parity test against v1.2 still passes.

## Tests
New `tests/driving-v148.mjs`. All 45 test files pass (run one at a time).

## Known
- Held-key steering in tight hairpins still tips a player who never lets go (Hillside 5x: 15 tips in the report pass). That is the restored v1.47.1 steering, not the track; waiting on Yash's feel feedback.
- Taller boards and the respawn camera were not seen in a real browser with a jump; the software renderer was too slow to reach one.
