# v1.31.0: music (drum and bass, theme C)

The friends' vote is leaning to demo C, drum and bass at 172 BPM, so that style is now built in. Everything is generated live with Web Audio: no audio files, nothing extra to download.

**Note:** the old demo page couldn't be opened, so the hook here is a new original tune in that style. If you want the exact tune your friends voted on, send the demo HTML or MP3 and only `THEME` in `client/music.js` changes.

## What plays when
- **Menus, home and lobby:** half-time groove, soft pad, the hook every other phrase. Chilled.
- **Pre-race talk (rivals):** stays on the menu groove.
- **Last 3 s of the countdown:** drums drop out, a noise riser sweeps up, with a blip on 3, 2, 1. The first bar of the race lands exactly on **GO**.
- **Race:** full drum and bass (2-step kick, ghost snares, a fill every 4th bar, a wobbling reese bass). The hook comes in every other 4-bar phrase, so it doesn't wear out on long tracks.
- **Last 200 m:** switches straight away to the final section: 16th hats, the hook every phrase doubled an octave up, filter wide open.
- **Crossing the line:** a chord stinger and crash, then a quiet outro under the results. Replays use the outro too.
- **Bumpy Karts:** the full groove.
- **Speed:** going faster opens the filter and lifts the hats; above about 90 km/h the hats double up.

## Settings (home page, saved on your device)
- **Music** slider (default 60%) and **Sound effects** slider (default 100%). **M** still mutes both.
- The music goes silent while the tab is hidden.

## Technical
- `client/music.js` (new): `createMusic(ctx, out, noise)` with a lookahead scheduler (0.3 s ahead, also pumped from the game loop so a slow frame on a phone doesn't drop notes). Pad and bass are persistent oscillators and drums and lead are short-lived nodes, so it stays cheap on phones. `pickSection()` is pure and tested. The tune is in `THEME` (chords, bass, hook, stinger).
- `client/game.js`: music bus next to the sound-effects bus, `AU.levels()`, `AU.score()` called each frame, sliders.
- `client/index.html`: two sliders on the home page.
- `tests/music.mjs` (5 tests).
- Checked: offline render in node (levels, riser, sections), and headless Chrome: menu, solo race and Bumpy Karts all schedule notes, sliders save, no errors.

## Next
- Real-ear check on phone and PC speakers: mix balance with the wind and wheel sounds.
- Swap in the voted tune if wanted (`THEME` only).
