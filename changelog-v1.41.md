# v1.41.0 — Bumpy Karts indoor stadium

Client only. Nothing in `shared/` or `server/` changed; the simulation and online play are untouched.

## What's new
- **Indoor stadium** for Bumpy Karts: LED CHAOS CLUB screens, arrow boards, banners, pillars, floodlight banks, roof ring with neon strips, tiered stands with a cheering crowd, and a water pool around the platform.
- **Pool**: caustic-lit water (flat on Lite, static on Low, scrolling on Medium, extra shimmer layer on High). A car that falls in makes a splash (ring, water column, droplets); the crowd cheers on big bumps, knock-outs and round end.
- **Indoor look**: bright royal-blue room with gold trim (matches the Chaos_Club_Neon_Kart_Arena reference), warm floodlight, no sky. Leaving Bumpy Karts restores the chosen Gravity Karts scenery.
- **Second pass** (from the Neon Kart Arena reference): potted palms and three-star boards on a low gold-edged stage under each LED screen, gold-and-cream pillars, two glowing gold rings in the roof. Plants and star boards are off on Lite. Glb is now 89 KB.
- The Scenery setting no longer affects Bumpy Karts; the Quality tiers do.
- Props are one 70 KB glb (`arena-stadium.glb`), baked to a few instanced meshes. Without it the old plain arena is drawn.

## Files
- `client/arena-art.js` (new), `client/sumo.js`, `client/game.js`, `client/public/models/arena-stadium.glb` (new)
- `art/arena_stadium.py`, `art/arena_scene_preview.py`, `art/arena-stadium.blend`, `art/preview-arena-*.png`

## Checks
- `vite build` clean; Bumpy Karts screenshots at Lite/Low/Medium/High show no script errors.
- Tests: 210; two timing-based online tests flaked while the machine was busy and passed alone.
- Not tested: real phone frame rate (Redmi A2 Lite tier), splash sound (reuses the existing fall sound).

## Known gaps
Crowd is simple capsule people; helmeted Blob Buddy spectators and riders come in v1.42.0.
