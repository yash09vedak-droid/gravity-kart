# v1.43.1: Fullscreen mode

Hides the browser address bar and tabs so the game fills the whole screen.

- **⛶ button** in the bottom-right corner of the home page, the game menus, the Gravity/Bumpy races and the Bridge game. It becomes ✕ while fullscreen. On PC it fades to 35% during a race and shrinks so it never covers the speedometer.
- **F key** toggles fullscreen on PC (not while typing in a box). Esc also leaves it.
- **Remembers your choice.** Going from the home page to the Bridge game reloads the page, which always drops fullscreen, so the first tap or key press on the new page puts it back. Leaving on purpose (✕ or Esc) turns the memory off.
- **Phones:** the ⛶ button is hidden during a race. Fullscreen is in the ☰ sheet instead ("Fullscreen" / "Exit fullscreen"), and the sheet now scrolls if a short screen can't fit all eight items. Android also still goes fullscreen and landscape on Play.
- **iPhone:** Safari has no web fullscreen, so the ⛶ button shows a tip: Share, then Add to Home Screen. A new `manifest.webmanifest` (fullscreen, landscape) plus the Apple meta tags make the installed icon open with no address bar. The ☰ entry is removed on iPhone.
- Already-installed app mode: no button (it is already fullscreen).

Files: client/fullscreen.js (new), client/public/manifest.webmanifest and cards/icon-192.png, icon-512.png (new), client/index.html, client/bridge.html, client/game.js, client/bridge.js, client/phone.js, package.json.
