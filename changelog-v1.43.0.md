# v1.43.0 — Chaos Club on phones: landscape, a clean race screen, tilt settings and Customize controls

Everything here is for touch devices only (body.touch). The PC screen is unchanged: no touch class, no editor, no new buttons.

## Landscape
- Android: tapping Play (or Play Bumpy Karts, Start race, I'm ready) goes full screen and locks landscape.
- Held upright during a race or match, a "Turn your phone sideways" screen covers the game. A solo Gravity race waits behind it.

## Gravity Karts race screen on phones
- One ☰ button top right replaces Camera / Restart / Tuning / Stats / Menu; its sheet also has "Steering: Buttons / Tilt" and "Customize controls".
- Compact position and time (one line), smaller speed, standings showing only the leader, you and your neighbours.
- Air drag panel starts hidden (Stats shows it). Overtakes, map and mirror hidden by default.
- One 😀 button fans out the six emotes. Bot and room chat sit low on the left, clear of the gap messages.
- Buttons scale with screen height and are slightly see-through.

## Customize controls (Gravity Karts)
- ☰ > Customize controls: drag any button or panel; tap one for Size (50–160%), Opacity (20–100%), Shape (circle, rounded, square) for buttons, Show/Hide, and Near me / All for the standings.
- Overlapping items glow red. Steering, Brake and ☰ can't be hidden. Reset item, Reset all, Cancel, Save.
- The race waits while you edit (online races keep going). Saved on the phone; positions are shares of the screen so the layout fits any phone.

## Tilt (gyro) steering settings
- Settings > Tilt steering now has Sensitivity (full turn at 20–50°), Dead zone (0–8°), Smoothing (Fast / Normal / Steady) and Invert. Defaults are the previous tuning.
- Straight is still set automatically during the countdown; ⟲ re-centres any time.

## Bumpy Karts and Bridge Basket Blast on phones
- Bumpy: the round banner fits short screens; no keyboard hint on Dash; Dash button text sized right.
- Bridge: the how-to hint sits small under the round counter and fades after 6 s.

## Files
New: client/phone.js, client/hud-layout.js, tests/hud-layout.mjs. Changed: client/index.html, client/game.js, client/tilt.js, client/bridge.html, client/bridge.js, package.json.
Tests: hud-layout 6, tilt 9, music 4, caller 5 passing. Checked headless at 800×360, 667×375, 915×412 and 360×800 (portrait), plus PC 1280×720.
