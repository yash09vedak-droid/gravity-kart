# v1.59.1: Scenery picker in Race Setup, 14 Dec 2026

Built on v1.59.0 (`45ca31b`). Yash couldn't find the Coast (beach) scene: it was only in Settings (gear) > Scenery.

- **Race Setup now has a Scenery row** (Jungle | Snow | Coast) under Camera. It is the same setting as Settings > Scenery; both stay in sync and the world rebuilds straight away.
- Race Setup's "Mouse look" label lost its small "click the game to use it" note, which squeezed the row.

Reminder: on Coast the beach and sea are at the **finish** (the race runs down the mountain to the sand). They show best on the long straight maps (Sheer Drop, Free Fall); on tight maps like Hillside the sea mostly appears near the bottom.

Files: `client/index.html`, `package.json`.
Checks: headless browser: Race Setup > Coast is saved, Settings shows Coast too, the race starts in the Coast look; no errors.
