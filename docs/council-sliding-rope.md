# Council: a tougher rope on the Short climb (29 Dec 2026)

Standard mode, 7 seats, picked for this question. One model argued every role in turn, so treat this as a structured debate, not outside experts.

**Deciding:** how the rope is grabbed, how the player sees where to grab, and how the rope on a motorised rail behaves.
**Constraints:** solo developer, browser, PC and phone, balloons flying at the same time, no landing shadows or warning rings (Yash's rule), nothing flashes.
**Success looks like:** missing the rope feels like my own mistake, and a good swing feels earned.

## Measured first
| Question | Result |
|---|---|
| Run off the ledge anywhere and jump, no steering: caught? | 36% today, 9% with a 0.35 m reach (rope standing still) |
| Let go on the first swing with no pumping: lands? | 12 of 14 let-go points today, so pumping is not needed |
| The rope's own swing time | 3.5 s there and back |
| Rail 1.6 m each way, trip there and back in 4 / 5 / 6 / 8 s | rope end reaches 3.9 / 2.8 / 2.3 / 1.9 m |

A 4 s trip is close to the rope's own swing time, so the swing builds up and gets wild. 6 s is lively but readable.

## Chair's verdict
Put a **1 m striped foam grip** at the bottom of the rope and make it the only place you can hold, with a **0.4 m reach**. The grip **turns solid green while your hands can reach it**. Catching stays automatic inside that small area. The rail makes a **6 s trip, 1.6 m each way, and never stops**. The catch keeps little of your run-up speed and the gap gets wider, so you need **about two good pushes** before you can land.

### Where the council agreed
- The whole rope being grabbable is the main reason it is easy.
- The help must be on the rope itself, not text or a ring on the ground.
- Moving rail + small grip + a press at the right moment would be too much at once.

### Where it clashed
1. **Press Space to catch, or automatic?** Game designer and Skeptic: a timed press is a real skill. UI/UX designer and Player: a second Space press is already the dive, and phones add delay. **Ruling:** automatic inside the small grip. Add a press later only if it is still easy.
2. **Green grip or no help?** Skeptic: green tells you when to jump, so the skill is gone. UI/UX designer: it turns green only when your hands are already near, so it confirms and does not predict. **Ruling:** keep it. The stripes also vanish, so it does not rely on colour alone.
3. **Does the rail stop when you catch?** Mechanical engineer: a motor does not know you are there; keep moving. Psychologist: two things to time at once may frustrate. **Ruling:** keep moving, because the landing is wide.

### Blind spots the review found
- The camera must sit behind the runner and high enough to see the slider and the grip together.
- A balloon hit on a moving rope must not make a landing impossible.
- Every try should be different: the rail starts at a random place after a fall.

### Risks
| Risk | What we do |
|---|---|
| Too hard, people quit here | A fall costs only this stage; aim for a new player to pass within 3 or 4 tries |
| Rope looks stiff | A chain of 8 links that bends when free and pulls straight when you hang on it |
| Swing goes wild | Trip time kept well away from 3.5 s |

### Next steps
1. Yash confirms the drawing and the two choices. 2. Build, tune with a scripted runner (no pushes: never lands; two good pushes: lands). 3. Yash plays 10 tries and counts catches and landings.

## Opinions
- **Game designer** (high): One clear skill per obstacle. Here it is reading a moving target. Shrink the target, keep the button simple. *Risk:* luck instead of skill if the trip is too fast. *Asks:* can I see one whole trip before I jump?
- **UI/UX designer** (high): Show where hands go with shape first, colour second. A thick striped grip reads from 10 m; a thin rope does not. *Risk:* white stripes against white clouds. *Asks:* does it read on a 6 inch phone?
- **Psychologist** (medium): Players accept failure when they can say what they did wrong. A visible grip gives that. *Risk:* three misses in a row at the end of a long course. *Asks:* how far back does a miss send me?
- **Mechanical engineer** (high): Slider on a rail, constant motor, smooth slow-down at each end. The rope lags, then overshoots at the ends. Avoid trips near 3.5 s: that is resonance. *Risk:* a hard stop at the ends whips the rope. *Asks:* does the runner's weight slow the slider? (Here: no.)
- **Software engineer** (high): Small job. The rope end already swings freely from a point; move that point. Bending is a short chain. Solo course, so no online cost. *Risk:* chain jitter on slow phones; it runs at the fixed 120 steps. *Asks:* will this course go online later?
- **Skeptic** (medium): You also asked for tougher boxes, soap and bars. Everything harder at once may only make it longer. *What must be true:* people laugh when they miss. *Asks:* who besides Yash has finished it?
- **Player** (medium): I want to see the rope coming and think "now!". Don't make me read. If I grab it I want a second to breathe before balloons hit me. *Asks:* can I wait on the ledge without being pelted?
