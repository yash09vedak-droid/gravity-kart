# Council: course 3 rethink after the Lighthouse Siege playtest (21 Dec 2026, night)

**Yash's playtest of v1.72.0 (recording, 21:52):** "Didn't have fun at all."
1. Throwing stones gives no feel of pulling back to throw further: go back to water balloons and slingshots.
2. Running up the tower stairs looks odd.
3. No freedom of movement: the runner only faces the obstacle and cannot turn; attackers are restricted too.
4. The runner climbs before the attackers reach the next balcony: unfair.
5. Wants something fun and fair for all, real climbing physics, uneven obstacles like climbing a mountain.
Also seen in the recording: the thrower camera is often half-blocked by the lighthouse wall; the bot runner finishes in about 30 s.

**Seats (chosen for this question):** Party-game designer (asymmetric multiplayer), Level designer (climbing / traversal), Game-feel and animation designer, Character-physics engineer, Psychologist (fun and fairness), UI/UX designer (camera, phones), Software engineer (shared sim, server, scope), The Skeptic, End user advocate (a friend in the group).

## Chair's verdict
Two versions of course 3 failed for the same root cause: **the runner is still the bridge runner on a rail**. Fix the runner first, then build the course around it.
1. **Step 1, a "movement gym" (no attackers):** a free third-person runner. The camera orbits with the mouse (phone: drag); WASD moves relative to the camera; the buddy turns to face where it runs. Jump, dive and sprint as now. The gym is a small rocky hill made from a **height map**, not boxes:
   - You walk anywhere.
   - Steep rock (over about 50 degrees) can't be walked up; without holding on you slide down it.
   - **Hold Space against steep rock to climb it.** WASD moves you up and sideways on the face at climb speed. Let go and you drop or slide.
   - Ledges and flatter spots are natural resting places. Several routes up.
   - Yash plays it for 10 minutes. Only if it feels good do we go on.
2. **Step 2, the course:** a rocky island mountain (about 18 m high) in the pool, uneven, with 2-3 routes up, the rope swing kept as the finale if it still fits.
   - Attackers use **slingshots and water balloons** (the bridge's, which work).
   - They run freely on walkways and ramps around the mountain (Wrecking Run attacker controls), hop between slingshot stations, and ride tubes up a level (the bridge mechanic).
   - **Fairness:** the attackers' way up (tubes) is faster than the runner's climb. A balloon on the rock makes it **slippery for a few seconds**, so a hit while climbing can send you sliding (real physics, and funny). You get no repeat hits within 1.2 s (kept from v1.71.1).
3. **Drop:** stones, carrying, the lighthouse and its stairs.
4. **Time box:** if the gym isn't fun after one playtest, park course 3 and build course 4 (Soap Slide, which reuses the Gravity Karts lane physics we know works).

## Where the council agreed
- The rail runner is the problem, not the theme. Free movement and an orbit camera are needed for climbing and help every course later (bridge, Wrecking Run).
- Keep what already works: slingshot pull-back and balloon splashes (bridge), free attacker movement (Wrecking Run), tubes.
- The mountain should be a height map: cheap to store and to collide with on the server, naturally uneven, with routes falling out of the shape.
- Playtest the feel before adding attackers.

## Where it clashed
1. **Stamina while climbing.** The game-feel designer wanted a stamina bar (the climbing-game standard: makes routes matter). The psychologist and the player: another meter to watch; Yash earlier chose no stamina. **Chair:** no stamina. Steep rock is slower to climb than walking, and wet rock slips; revisit only if routes don't matter in the gym.
2. **Build the course or park it.** The Skeptic: two failures, so move to the Soap Slide now. The party designer: the climb is Yash's idea and the free runner is needed anyway. **Chair:** the gym first (it is needed for every course); park course 3 if the gym isn't fun.
3. **Real physics depth.** The physics engineer offered full capsule-against-mesh collision (overhangs, caves). The software engineer: too big for a solo dev and the server. **Chair:** a height map only (no overhangs); overhang-style moments can come from a few extra blocks later.
4. **Throw feel.** UI/UX wanted a power meter; the party designer: the slingshot's visible pull-back already gives the feel. **Chair:** reuse the bridge slingshot as it is.

## Blind spots from peer review
- The current runner camera, input and animation code is shared by the bridge and Wrecking Run: build the free runner as a separate mode first, then decide whether the older courses switch.
- Bots must climb a height map: route by following the gentlest climbable path (precomputed), not by scripted blocks.
- Online: free movement and climbing must be predicted like the Wrecking Run attacker (v1.67.8), so do solo first.
- Phones: climbing needs only the stick plus holding JUMP; camera drag on the right half.

## Next steps (cheapest first)
1. The movement gym (free runner, orbit camera, height-map hill, slide and climb), solo, no attackers: playtest.
2. Tune climb speed, slide angle and grip from the playtest.
3. The mountain course with slingshot stations, walkways, tubes, balloons and wet rock; bots; fairness numbers.
4. Then online, the lap, art.

## Open questions for Yash (NOT answered yet, 22 Dec)
- OK to build the movement gym first and play it before the attackers?
- No stamina (council pick), or a stamina bar like climbing games?
- Keep the rope swing at the top?
- If the gym isn't fun: park course 3 and do the Soap Slide?
