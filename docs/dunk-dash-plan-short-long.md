# Dunk Dash plan: Short and Long, six courses, paintball finale (22 Dec 2026)

Replaces the course list and order in the Hexagon Gauntlet plan. Climb details: the claude.ai Project doc `claude/council-mountain-150s-slide-raft.md`.
**Built so far:** Bridge, Wrecking Run, the Climb gym (v1.73.0) and the Short climb as a ring course round the pool (v1.76.0, waiting for a playtest).

## Decided with Yash
- **Two versions:** Dunk Dash Short and Dunk Dash Long. Long uses more of the same building blocks as Short.
- **Order:** Bridge, Wrecking Run, Mountain Climb, Soap Slide, Raft, Paintball Arena. Trapdoor Sprint is dropped (not enough fun).
- **Play one course or a chain** of neighbouring courses, joined with one runner and one clock.
- The host picks and everyone sees it. The expected match time shows before starting.
- Draw only the current course and the next one, to keep phones fast. The other courses appear as the runner gets closer.
- The runner's free movement (gym) stays.
- **Climb:** a ring of foam obstacles round the pool that rises as you go; the attackers stand on a lift in the middle that rises at each checkpoint. Stages: 6 skipping boxes (some wobbly), bounce pads, soapy wall track (one hit tilts a wall, two within 1 s knock it flat for good; on the soap one hit pushes you out, a quick second dunks you), climbing wall with heart holds, rope swing, backward conveyor ramp, top. No landing shadows. Short = 10 m (one lap), **Long = 30 m for now** with 2 rope swings. The top is the Soap Slide's mouth; the slide ends in the raft pool; the raft docks at the paintball island.
- **Chaos extras:** wobbly blocks and cover that topples first; later maybe a spinning sweeper, moving platforms, soap patches.
- **Shooters** in front and at the ends. A hit pushes you the way the balloon flew.
- **Rope swing:** pump with forward/back in time with the swing, let go to fly across; too hard and you fly past the landing. A hit keeps you on the rope, costs a third of the swing and pushes you sideways (the wobble settles in a few swings).

## Paintball Arena
- **Goal:** the runner crosses to the finish with as few hits as possible, by any route.
- **Suit:** starts at 20 points and grows with the number of attackers. Head 3, body 2, legs 1; the shooter earns the same. What is left is the runner's bonus. Safe for 1 s after a hit. At zero the arena ends.
- **Steal:** when the runner hits an attacker, the runner takes 1 point and the attacker is out for 3 s. At most about 5 points stolen per attacker.
- **One canister** (paintballs and gas together): 10 shots. Refills appear at random spots for attackers. The runner's canister slowly refills itself.
- **Single shots only:** one press fires one paintball; holding the button does not keep firing.
- **Tunnels:** only the runner enters, for about 10 s at most; 3-4 mouths; the runner may leave by the mouth they came in; none leads to the finish. A dust puff shows at a mouth just before the runner comes out.
- **Colour smoke:** blocks the view about 4 s, no damage. Runner carries as many as there are attackers (at most 2 clouds at once); each attacker has 1. Smoke at one mouth can fake an exit.
- **Three finish gates,** with no attackers allowed close to them (stops camping).
- **Phones:** gentle aim help; paintballs slow enough to dodge.
- **Short / Long:** about 40 m and 60 s, or 70 m and 120 s.
- **3-4 maps** from one kit of blocks and one set of rules. Build, assess and improve the first map, then make the others. Own layouts, not copies of known maps. Ideas: Bunker Beach (first), Cargo Yard, Jungle Ruins, Toy Factory.

## Claude's proposals, not yet confirmed
- A pause of about half a second between shots, so fast clicking can't become a spray.

## Rough time per run (guesses, tune in playtests)
| Course | Short | Long |
|---|---|---|
| Bridge | 30 s | 50 s |
| Wrecking Run | 30 s | 50 s |
| Climb | 50 s | 150 s |
| Soap Slide | 8 s | 20 s |
| Raft | 50 s | 120 s |
| Paintball | 60 s | 120 s |
| All six | about 4 min | about 8.5 min |

## Build order
1. Short climb under fire: v1.74.0 (rocky face, not fun), v1.75.0 foam tier (not enough fun), rebuilt as a ring with the rising lift in v1.76.0. Playtest question: is the ring fun?
2. If yes: the Long climb (30 m, 2 rope swings).
3. Small paintball test: one little arena, runner against 3 bots; no tunnels, smoke or refills.
4. The rest of the climb, you as attacker, then slide, raft, the full arena, the course picker, online.

Stop and rethink after any step that isn't fun.

## Publishing
Gravity Karts, Bumpy Karts and Dunk Dash are published as three separate games.
