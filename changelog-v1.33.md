# v1.33.0: the Chaos Club anthem (home page music)

The council (composer, game-audio designer, psychologist, Web Audio engineer, brand storyteller, skeptic and a friend from the group) agreed on new home music that sounds like friends laughing and teasing each other. The racing drum and bass stays on the Gravity Karts menu, where the friends voted for it.

## The anthem
- **124 BPM, C mixolydian.** Bright and major, and the flat 7th (Bb) keeps it cheeky instead of sweet.
- **A desi party groove:** a synthesized dhol playing a bhangra-style chaal (low dagga and sharp tilli), claps on 2 and 4, and a bouncy octave bass.
- **Call and answer, like friends teasing:** a brassy lead "calls" for two bars, then a giggly voice answers with quick "ha-ha-ha" notes that slide up into pitch.
- **32 bars (about a minute) in four 8-bar parts,** so a long wait in the lobby keeps changing:
  - **A:** dhol groove with the call and answer
  - **B:** everyone in, the full hook, a friends' "whoo!"
  - **Break:** drums drop to dhol and claps, giggles, then the claps speed up into a build
  - **A2:** call and answer with the full kit and another "whoo!"
- Everything is still generated live (Web Audio), with no audio files. Its level was checked against the old home music, so it sits under the sound effects the same way.

## Unchanged
Gravity Karts menu (drum and bass), Bumpy Karts menu (fairground funk), no music in races or matches, and all the v1.32 game sounds.

## Files
- `client/music.js`: `THEMES.chaos` (a theme with a `form` of parts), new voices (dhol dagga and tilli, giggle "squeak", "whoop"), `playForm()`; `SECTIONS.home` uses it.
- `tests/music.mjs`: checks the anthem's parts and hooks.
