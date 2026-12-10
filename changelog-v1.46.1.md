# v1.46.1: half-height walls, mirror on/off, chase-view look-back

Includes everything in v1.44.0 to v1.46.0.

## Launch Pad and Skyfall: walls cut to half height
- **New size:** the bobsleigh wall is now 2.1 m tall instead of 4.2 m. It is a 1.5 m quarter circle plus 0.6 m straight up, and still starts 22 m before each corner.
- **Brake in time or fly off.** Headless, on the first corner of Launch Pad (r ≈ 26 m): at 108 km/h, braking 60 m before the corner rides about 1.6 m up the wall and back down with no fall. Braking at 50 m or later goes over the top. With no brake and no steering, nothing survives the corner.
- **Bots** brake in time, so they are unaffected (race times unchanged, about 111 s).

## Rear-view mirror on/off
- **New setting:** a Mirror On/Off row in Race Setup (under Camera).
- **In a race:** press **V** to switch it on or off.
- **On phones:** Off overrides the Customize controls switch.

## Look back (B) in chase view
- **Chase view:** holding B swings the camera round in front of the kart, looking back at it, so you see the whole kart and rider and who is behind you. Letting go jumps straight back behind the kart.
- **Rider view:** B still looks back from the seat.

## Files
shared/core.js (RAMP_R 1.5, RAMP_WALL 0.6), client/game.js, client/index.html, tests/launch.mjs, package.json, plus the v1.44 to v1.46.0 files.
