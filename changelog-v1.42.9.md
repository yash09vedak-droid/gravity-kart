# v1.42.9 — the Chaos Club Anthem on the home page

- The home page (and the Play with Friends room opened from it) now plays "Chaos Club Anthem" by Hans De Zara (Treblo) instead of the procedural synth anthem.
- File: client/public/music/chaos-club-anthem.mp3, re-encoded from 320 kbps to 128 kbps (4.2 MB to 1.7 MB, 1 min 45 s, loops). It streams, so the page doesn't wait for it.
- Starts on your first tap or key press (browsers block sound before that). Fades out when you open Gravity Karts or Bumpy Karts (their own menu music plays), pauses, and resumes from the same spot when you come back. Pauses when the tab is hidden or sound is muted. The Music slider controls it.
- If the file can't load, the old procedural anthem plays instead.
- Files: client/music.js (recorded-track support), client/game.js (one line), client/public/music/chaos-club-anthem.mp3, package.json.
- The zip also carries every file changed since v1.42.4, so it's safe even if a push was skipped.
