# v1.67.5: wheels roll and steer, no mouse camera in Gravity Karts, head items fixed

Yash (18 Dec): 1) remove the mouse camera (can't aim water balloons), keep B to look back; 2) wheels should rotate; 3) front wheels should visibly steer;
4) the propeller shows for everyone whatever head item they pick.

- **Mouse camera:** off in Gravity Karts (`createOrbit` in game.js is active only for Bumpy Karts now; the mouse no longer captures or turns the camera in a race). B (and the phone's look-back button) still looks behind. Settings label: "Mouse camera (Bumpy Karts and Dunk Dash)".
- **Wheels:** every kart model (`kart.glb` and the five Garage karts) now has its four wheels as separate parts with the pivot at the axle: `WheelFL/FR/RL/RR`; the front two sit inside `SteerL` / `SteerR` (`art/gk_karts.py` `wheel_node`). `buildKartModel` returns `wheels`, `steers` and the wheel radius (measured once per model). In game.js each frame: wheels spin by `v * dt / R` (freewheeling in the air too) and the front wheels turn with the steering (up to about 22 degrees).
- **Head items:** `makeBuddy` (bridge-models.js) dropped the spinning propeller only when it baked the hats; the separate `Prop` part came along for every hat. Now it is removed unless the head item is the Propeller. The menu mascot also always used the Propeller; it now uses your pick (`S.char`), and changing it rebuilds the menu scene (`homeKey`).
- **Default kart:** seat back lowered (was hiding your rider from the chase camera). New Garage picture.
- Model sizes 213 to 252 KB (wheels thinned separately). Tests: `tests/garage.mjs` checks every kart's four wheels pivot at their centre and the front ones sit in the steering nodes; `tests/kart-legs.mjs` checks the meshes the leg rule actually touches.
- Includes v1.67.4 (sit up to lift the nose; Straight Drop launches higher) in case it was not pushed yet.
