# v1.22.0: phone tilt steering, phone-as-controller, drag and slipstream readouts

## Tilt steering (play on the phone, steer with the phone)
- Menu (touch devices): "Tilt steering" On/Off. iPhones ask for motion permission the first time.
- The wheel angle comes from where gravity points on the screen, not the compass, so it works in both landscape directions and portrait.
- "Straight" is set continuously during the countdown (hold the phone how you like), and the ⟲ button resets it any time.
- 2 degrees dead zone, full lock at 32 degrees, gentle curve near the middle, one light smoothing step (about one sensor event of delay).
- Code: `client/tilt.js` (maths is pure and tested), merged into `readInput` in `client/game.js`.

## Phone as a controller for a PC (or another phone)
- Menu: "Use a phone as controller" shows a QR code, a 5-digit code and a link. The phone page is `/pad.html`.
- Server (`server/pads.js`) only pairs the two pages and relays; one phone per code; wrong codes are counted and the connection is cut after 8; relay limited to 240 msgs/s per connection.
- Inputs go straight phone -> PC over a WebRTC data channel (unordered, no resends, so an old reading never blocks a new one). Until it opens, or if it cannot (some mobile networks), the server relay carries them. The phone shows "direct" or "via server" and the measured round trip.
- The phone sends on change plus a 100 ms heartbeat. If the PC hears nothing for 400 ms it lets go of every pad button, so a dropped phone cannot leave the brake stuck.
- The PC treats the phone like a keyboard, so prediction and netcode are unchanged. Steering assist is off while a pad is live (tilt is analog).

## Drag and slipstream readouts (HUD, left side; Stats button or G hides)
- Air drag in newtons: Upright, Tucked and Now, on one shared scale, live. Force = 95 kg x the sim's own drag deceleration (`dragForce` in `shared/core.js`; the sim uses the same `dragCoef`, so the HUD cannot drift from the physics). It grows with speed squared; tucking is -35%; a draft is up to -45% on top.
- Slipstream: % bar (full = 45%), plus a strip showing where the kart ahead sits left or right of yours with the 1.5 m draft zone in green, the gap, and a hint (close in / steer left / steer right / too close / in the draft). Guidance looks 34 m ahead and 4 m sideways (`draftTarget`). The bar shows the server's real slip value for your kart.
- Not in lanes mode (no slipstream there).

## Tests
- `tests/pad.mjs` (pairing, relay, one phone per code, lockout, rate limit), `tests/tilt.mjs`, `tests/drag-hud.mjs`.

## Not tested on real hardware
- Real phone sensors (axis signs were checked by maths and a four-orientation test, not on a phone), iPhone permission flow, WebRTC over mobile data, real Wi-Fi latency (the 25 to 117 ms seen in the headless browser test is the software-rendered PC page's frame time, not the network).

## v1.22.1: tilt steering is now proportional (fix)
- **Bug:** "straight" was set once when you tapped Connect (usually in portrait). Turning the phone to landscape shifted every reading by about 90 degrees, so steering sat at full left or full right until you tapped "Set straight".
- **Fix 1:** whenever the screen turns (portrait/landscape, either direction) the phone waits 0.35 s for you to settle and takes that pose as straight.
- **Fix 2:** during the PC's countdown the game tells the phone to re-take "straight" every 0.2 s, so straight is however you hold it at GO.
- **Fix 3:** the curve is proportional: 2 degrees dead zone, then the angle maps straight onto steering up to 40 degrees (= 0.94, just under the 0.95 where the sim forces a drift). Turning well past 40 degrees (up to 54) reaches 1.0 on purpose. Measured in a browser: 10/20/30/40 degrees gave 17/41/67/94% steering.
- The phone page shows the live wheel angle and steering percentage, and the wheel graphic turns with your real angle.
- New test: portrait -> landscape keeps steering centred, then 10/20/35 degrees give in-between values.
