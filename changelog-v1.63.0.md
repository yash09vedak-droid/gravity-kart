# v1.63.0: Bumpy Karts and Dunk Dash menus like Yash's mockups (build 1 of 3), 15 Dec 2026

Built on v1.62.1 (not yet pushed; this zip carries v1.62.0, v1.62.1 and v1.63.0). Yash sent menu mockups for all three games ("Chaos_Club__Bumpy_Karts_Arena.png", "Dunk_Dash_Tropical_Game_Lobby.png", "Gravity_Karts_Race_Options.png") and asked for the menus, in-game colours and models to match. Agreed plan:
1. Menus (this build).
2. New bumper car and a smoother gravity kart, built in Yash's Blender.
3. Bright in-game lighting and colours, with glow on the High setting only.

Extra download kept to about 1 MB.

- **Bumpy Karts menu** (CSS block "v1.63" in `client/index.html`, `#bump`):
  - **Panels:** the top bar, player chip, Match Setup, mode cards and controls bar all get a glowing amber border; rounded pills; a faded chequered corner on Match Setup.
  - **Title:** BUMPY KARTS with a navy outline (KARTS glossy yellow-to-orange), an orange starburst behind it and a water splash; yellow underline under the tagline.
  - **Buttons:** "Bumpy Karts" chip is yellow with a bumper-car icon. "Play Bumpy Karts" has a yellow glow and chequered flags at both ends.
- **Dunk Dash menu** (CSS block "v1.63" in `client/bridge.html`):
  - **Panels:** deep teal with a glowing mint border; rounded rows and pills; faded chequered flags in the Match Setup header and the controls bar.
  - **Title:** DUNK DASH with a dark-teal outline and water splashes; yellow underline under the tagline.
  - **Buttons:** "Dunk Dash" chip is yellow with a water-drop icon. Play is yellow with chequered flags.
  - **"Pick your hat":** has a crown icon, and each hat button now shows a picture of the hat (new `client/hat-icons.js`: cap, beanie, crown, propeller, bunny ears, rainbow curly wig, pigtails, afro); the chosen hat has a yellow edge and a tick badge.
- Gravity Karts: unchanged since v1.62.1.

Files: `client/index.html`, `client/bridge.html`, `client/bridge.js` (hat pictures in `seg('mRider')`), `client/hat-icons.js` (new), `package.json`.
Checks: bridge, lobby and kart-legs tests pass (36). Headless browser at 1600x900 for both menus, no page errors.
