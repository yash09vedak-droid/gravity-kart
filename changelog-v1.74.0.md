# v1.74.0 (22 Dec 2026): Short climb, under fire

Dunk Dash > Course > **Short climb**: the first zone of the mountain. You climb 10 m to the camp flag while bots on rock stacks fire
water balloons. Solo, runner only. The question for the playtest: is being shot at while climbing fun? Plan: `docs/dunk-dash-plan-short-long.md`.

- **The rock face:** orange rock can be climbed; blue-grey bands are too smooth, so you go round by a groove or walk up the ramp. Two ledges, boulders to hide behind.
- **Balloons:** 1 to 5 slingshot bots (menu: Bots, Bot skill). A shadow with a closing yellow ring shows where a balloon near you will burst, with a whistle.
- **Wet rock:** a burst wets the rock for 4 s. On it you slip down, so move sideways.
- **A hit while climbing:** you lose your grip and slide. Press Space again (phone: tap JUMP again and hold) to catch the rock. No second hit for 1.2 s, and the shooters pause after a hit.
- The clock and hits show at the camp; R (phone: the round arrow) starts again.
- The **Lighthouse Siege** is no longer in the menu (its code is still in the repo).
- New: `shared/mount.js`, `tests/mount.mjs` (8 tests). Changed: `shared/hill.js` (wet rock, losing your grip), `client/hill-view.js`, `client/bridge.js`, `client/bridge.html`.
- Bridge, Wrecking Run and Lap play as before.
