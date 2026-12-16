# Gravity Karts intro (v1.65.1): conversational narration. One list per scene, one caption per line.
# A line can be (text, pause_after_seconds, speed) to shape the delivery; plain strings use the defaults.
SCENES = [
 ('title',   [("Hey! Welcome to Gravity Karts. Let's start with the basics.", 0.35, 1.0), ("Now, here's the thing. These karts have no engine. No pedal, no motor, nothing.", 0.25, 1.02), ("Just gravity... and your friends.", 0.7, 0.95)]),
 ('gravity', [("So what actually makes you move? Gravity!", 0.3, 1.04),
              ("The whole track runs downhill, and gravity keeps pulling you down the slope. Think of a ball rolling down a hill.", 0.3, 1.02),
              ("And the steeper the hill gets, the faster you go.", 0.3, 1.02),
              ("That's why pressing W does nothing here. There's simply no accelerator to press.", 0.7, 1.02)]),
 ('keys',    [("Which means you've only got three controls.", 0.25, 1.04), ("A and D, to steer.", 0.2, 1.0), ("S, to brake.", 0.2, 1.0), ("And Shift, to tuck.", 0.4, 1.0), ("That's all you need to start! Whenever you want the pro tips, check out the other lessons. Now go race!", 0.8, 1.04)]),
 ('drag',    [("Let's understand how air drag affects your kart. It's the thing that slows you down.", 0.3, 1.02),
              ("You know when you put your hand out of a moving car's window, and the air pushes it back? Yeah, that push is drag.", 0.3, 1.04),
              ("And it grows really fast. Go twice as fast, and the air pushes four times as hard!", 0.3, 1.04),
              ("So when you sit upright, your body's like a big sail, just catching all that wind.", 0.7, 1.02)]),
 ('tuck',    [("This is where tucking comes in. Hold Shift.", 0.25, 1.02),
              ("You crouch down low and small, like a cyclist racing downhill, and the air pushes about a third less.", 0.25, 1.04),
              ("So you hold on to more speed on the straights.", 0.3, 1.02), ("But... there's a catch.", 0.3, 0.96),
              ("Curled up like that, your arms are pinned in, and you can't throw your body into the turn. So your steering drops by nearly half.", 0.3, 1.04),
              ("Easy rule: tuck on the straights, sit up for the corners.", 0.7, 1.0)]),
 ('tip',     [("Let's understand what happens to your kart in the corners, and why it can tip over.", 0.3, 1.02),
              ("When you turn, your body still wants to go straight, so you feel thrown to the outside. It's like standing in a bus when it takes a sharp turn.", 0.25, 1.04),
              ("People call this centrifugal force.", 0.3, 1.0), ("Sitting upright, your weight is high up, like a tall stack of books.", 0.25, 1.02),
              ("So if you turn too hard... the kart and rider tip over, together!", 0.35, 1.02),
              ("Tucked down, your weight sits low and the steering's gentle, so you're much harder to tip. But, you can't make tight turns.", 0.3, 1.04),
              ("So, brake before the hairpins, sit up, and steer through.", 0.7, 1.0)]),
 ('slip',    [("Let's understand the slipstream, the pro trick for overtaking.", 0.3, 1.02),
              ("The kart in front pushes the air out of the way, and leaves a pocket of calm air right behind it.", 0.25, 1.04),
              ("It's like walking behind a tall friend on a windy day. They take the wind... and you just walk easy.", 0.3, 1.02),
              ("So stay right behind them, within about fourteen metres. The closer you get, the less air hits you. Up to almost half less!", 0.3, 1.04),
              ("And if you tuck while you're in there, the air pushes about two thirds less than riding alone.", 0.7, 1.04)]),
 ('pass',    [("Less drag means you keep picking up speed, while the kart in front is still fighting the wind.", 0.3, 1.04),
              ("The speed you carry is called momentum. Think of a cricket ball rolling down a slope. Once it's going, it keeps on going.", 0.3, 1.04),
              ("So, build up your momentum in the slipstream.", 0.25, 1.02), ("Then pull out to the side, and fly right past them, before the air catches up with you.", 0.3, 1.06),
              ("That's the slingshot overtake!", 0.7, 1.0)]),
 ('outro',   [("So, remember. Gravity is your engine.", 0.25, 1.0), ("Tuck on the straights. Sit up, and brake for the corners.", 0.25, 1.02), ("Ride the slipstream, and slingshot past.", 0.35, 1.02),
              ("No engine. Just gravity... and your friends!", 0.8, 0.96)]),
]

# v1.65.2: four separate lessons. The basics opens on a first visit; the rest are in How to Play and on the basics' end screen.
LESSONS = [
 ('basics', 'The basics', ['title', 'gravity', 'keys']),
 ('drag', 'Air drag & tuck', ['drag', 'tuck']),
 ('corners', 'Corners & tipping', ['tip']),
 ('slipstream', 'Slipstream & the slingshot', ['slip', 'pass', 'outro']),
]
