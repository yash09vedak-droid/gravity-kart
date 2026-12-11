# v1.49.1: fix the tall, mirrored barrier at jumps

Cause (my mistake in v1.48.0): each jump got a 4.2 m barrier along its landing, drawn with the sign texture running backwards over the extra height. Mirrored letters, wavy tunnel walls, hard to see the road. Hillside 3x/5x have 8 and 12 jumps, so it showed most there. Not caused by stitching: 3x/5x have been separate designed routes since v1.44.
Fix: jump barrier now 2.4 m (1.8 m let one bot land off-road on Straight Drop 5x) (physics and drawing), drawn as a plain concrete strip on top of the sign (client/game.js wall(), shared/core.js JUMP_WALL). Checked in a real browser at Hillside 3x jump 1. Strict soak: 0 off-road on every track.
