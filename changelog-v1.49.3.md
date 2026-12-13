# v1.49.3: Bridge Basket Blast, shooter not placed at the slingshot spot

Bug (online, from Yash's recording): at the start of a round the player who had just been the runner got no slingshot: no aiming, frozen camera, and the old "W run" hint. Cause: the round-change event could reach the screen up to half a tick BEFORE the mirrored match (B) had switched to the new round, so the screen built the old round's runner and slingshots. It depends on frame timing, so it hit some rounds and not others (3 of 10 in a jittered test).
Fix: client/bridge-net.js holds a 'round' event until B.round has reached that round. Test added to tests/bridge-online.mjs (uneven frame times at 30/45/60/75/144 fps): fails before, passes after.
