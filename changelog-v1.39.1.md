# v1.39.1: a clear message when WebGL is off

A friend's browser showed only the green "CHAOS CLUB..." loader forever. The cause was WebGL (3D graphics) being turned off in his browser, not a bug in the game, but the game gave no hint.

## What changed
- New `client/public/boot-check.js`, a small plain script that runs before the game on the home page (`/`) and on Bridge Basket Blast (`/bridge`).
- **No WebGL:** the loader is replaced by a "Chaos Club can't start" box that explains how to fix it:
  - Chrome or Edge on a PC: Settings → System → turn on "Use graphics acceleration when available" → Relaunch.
  - Update the browser, or try another one (Chrome, Edge, Firefox).
  - Work laptop: the company may block it; use a personal profile or the phone.
  - Phone: open the link in Chrome or Safari, not inside WhatsApp or Instagram (this tip comes first when the page is opened inside those apps).
  - Test page: get.webgl.org should show a spinning cube.
  - A Refresh button.
- **Loader still showing after 25 seconds:** "Still loading… This can take a while on slow mobile data", with a Refresh button. It disappears by itself if the game finishes loading.
- `client/index.html` and `client/bridge.html`: one line each to load the script.

## Checked
- Headless Chrome with WebGL disabled: both pages show the message.
- Headless Chrome with WebGL (swiftshader): both pages load as before; the loader hides.
- `node --test tests/*.mjs`: 210 pass. Build size unchanged (about 2.6 MB; the script is 3 KB).
