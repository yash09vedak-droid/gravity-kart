# v1.77.0 (26 Dec 2026): new menu panels (Option B)

Includes v1.76.1 and v1.76.2 (not pushed separately). See their changelogs.

The four Gravity Karts menu panels are rebuilt in the style Yash picked on the design canvas (Option B): a dark asphalt panel with a yellow-black kerb stripe along the top, the title on a red slanted ribbon, a red close button, yellow slanted chips for what is picked, and green only for done, owned or driving. The panels now stand out from the green jungle behind them, and the karts bring the other colours.

## Settings
- Tabs instead of one long list: **You** (name, rider), **Graphics** (graphics, scenery, Lite frame rate), **Races** (rival bots, slipstream box, mirror), **Controls** (steering assist, tilt steering on phones, mouse look and speed), **Sound** (music, effects).
- Each setting has a short line under its name saying what it does. Everything saves as before.

## Missions
- Coins, your title and a "Spend in the Garage" button at the top.
- Tiers are tabs with a progress bar; the panel opens on the tier you are working on.
- Each mission shows a green tick when done, or its coin reward. A locked tier says how to open it.

## Garage
- A showroom: the kart you pick is shown big with one button (Buy for N coins, Tap again to buy, Drive this, Driving, or Need N more coins). All six karts sit in a grid beside it with Driving / Owned / price.
- Buying still needs two taps, and coins show with commas.

## How to Play
- The Gravity Karts controls as key cards (Steer, Brake, Tuck, Hand-brake drift), each with the phone control.
- Lesson videos in a 3-column grid with a play button. Friends, Bumpy Karts and Dunk Dash sections follow.

## Checked
- 1366x768, 844x390 and 667x375 (phones): every panel and tab, no page errors, nothing sticking out. Settings save (picked Low, saved), the Garage buys a kart (1,918 -> 1,418 coins, now Driving), Missions opens on the current tier.
- Full suite 406/406.

## Files
`client/index.html`, `client/game.js`, `package.json`, `package-lock.json`, `HANDOFF.md`, `changelog-v1.76.1.md`, `changelog-v1.76.2.md`, `changelog-v1.77.0.md`.
