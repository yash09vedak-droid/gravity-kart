# v1.66.1: the basics lesson starts on its own

Yash opened the game and the basics video did not start by itself. Two causes, both fixed in `client/intro.js`:
- **Already marked as seen.** Watching or skipping the old single intro (v1.65.0/1) saved `gk-intro-seen`, so the new basics lesson never opened. The "shown" flag now uses a new key, `gk-basics-shown`, so everyone, including people who saw the old intro, gets the basics lesson once.
- **Browsers block sound before a first tap.** It used to wait behind a big play button. Now it plays at once, muted (the captions carry it), with a pulsing "Tap for sound" button top-left; tapping it, or the video, turns the sound on. The big play button only shows if a browser blocks even muted video.
- Checked in Chrome with its normal autoplay rules and an old `gk-intro-seen`: the basics opens and plays muted, Tap for sound unmutes it, and it doesn't reopen on reload. No errors.
- Includes v1.64.0 to v1.66.0 (not confirmed pushed).
