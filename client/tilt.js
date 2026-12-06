// Steering by tilting the phone like a wheel. The angle comes from where gravity points on the screen
// (not from the compass), so it works in either landscape direction and in portrait.
const RAD = Math.PI / 180;
export const TILT_RANGE = 40 * RAD;  // wheel angle for full steering (just under the point where the kart is forced into a drift)
export const TILT_DEAD = 2 * RAD;    // ignored around the neutral position
export const STEER_TOP = 0.94;       // steering at TILT_RANGE: the sim forces a drift above 0.95, so only turning well past the range does that
export const TILT_OVER = 0.35;       // extra turn, as a share of the range, from STEER_TOP to 1 (deliberate over-steer)
const SETTLE_MS = 350;               // after the screen turns, wait for the phone to stop moving, then take that pose as straight
export const TILT_SMOOTH = 0.55;     // share of each new reading used per sensor event: light, so it adds under a frame of delay
const FLAT = 0.35;                   // phone lying nearly flat: no wheel angle can be read

// Screen "up" and "right" in device coordinates, for each way the screen can be turned
const BASIS = { 0: [[0, 1], [1, 0]], 90: [[1, 0], [0, -1]], 180: [[0, -1], [-1, 0]], 270: [[-1, 0], [0, 1]] };
const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
export const normAngle = (a) => ((Math.round((a || 0) / 90) * 90) % 360 + 360) % 360;

// Gravity's "up" in device coordinates from the browser's beta and gamma (degrees)
export const upFromBetaGamma = (beta, gamma) => {
  const b = beta * RAD, g = gamma * RAD;
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
};
// Wheel angle in radians (clockwise is positive) and how upright the screen is held (1 = vertical, 0 = flat)
export function wheelAngle(up, screenAngle = 0) {
  const [U, R] = BASIS[normAngle(screenAngle)];
  const x = up[0] * R[0] + up[1] * R[1], y = up[0] * U[0] + up[1] * U[1];
  return { theta: Math.atan2(-x, y), upright: Math.hypot(x, y) };
}
// From a wheel angle (already relative to neutral) to steering in -1..1. Proportional: half the angle is about half the steering.
// Up to TILT_RANGE it fills 0..STEER_TOP; turning further, up to TILT_RANGE * (1 + TILT_OVER), reaches 1 (a forced drift).
export function steerCurve(rel) {
  const a = Math.abs(rel); if (a < TILT_DEAD) return 0;
  const x = (a - TILT_DEAD) / (TILT_RANGE - TILT_DEAD);
  const s = x <= 1 ? STEER_TOP * Math.pow(x, 1.1) : STEER_TOP + (1 - STEER_TOP) * Math.min(1, (x - 1) / TILT_OVER);
  return Math.sign(rel) * s;
}

export function createTilt() {
  const T = { on: false, steer: 0, theta: 0, neutral: 0, flat: false, lastAt: 0, supported: null, error: '', settleAt: 0, lastAngle: null };
  const screenAngle = () => (screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : window.orientation || 0);
  const onEvent = (e) => {
    if (e.beta == null || e.gamma == null) return;
    T.supported = true; T.lastAt = performance.now();
    const sa = normAngle(screenAngle());
    // The screen turned (portrait <-> landscape, or flipped): every angle shifts, so the old "straight" means nothing.
    // Wait for the phone to settle, then take however it is held as straight.
    if (T.lastAngle !== null && sa !== T.lastAngle) T.settleAt = T.lastAt + SETTLE_MS;
    T.lastAngle = sa;
    const w = wheelAngle(upFromBetaGamma(e.beta, e.gamma), sa);
    if (T.settleAt) { T.steer = 0; T.theta = w.theta; if (T.lastAt < T.settleAt) return; T.settleAt = 0; if (!w.upright || w.upright >= FLAT) T.neutral = w.theta; }
    T.flat = w.upright < FLAT;
    if (T.flat) { T.steer *= 0.8; return; } // lying flat: ease back to straight
    T.theta = w.theta;
    const target = steerCurve(wrap(w.theta - T.neutral));
    T.steer += (target - T.steer) * TILT_SMOOTH;
  };
  T.tilt = () => wrap(T.theta - T.neutral); // the wheel angle now, in radians, relative to straight
  T.calibrate = () => { if (!T.flat) { T.neutral = T.theta; T.steer = 0; } };
  // Must be called from a tap: iPhones ask the player for permission, and only if it comes from a gesture
  T.enable = async () => {
    T.error = '';
    if (typeof DeviceOrientationEvent === 'undefined') { T.supported = false; T.error = 'This device has no tilt sensor.'; return false; }
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') { T.error = 'Tilt permission was refused. On iPhone: Settings > Safari > Motion & Orientation Access.'; return false; } }
      catch { T.error = 'Could not ask for tilt permission.'; return false; }
    }
    if (!T.on) { addEventListener('deviceorientation', onEvent); T.on = true; }
    T.supported = null;
    await new Promise((r) => setTimeout(r, 900)); // desktops report support but never send an event
    if (!T.lastAt) { T.supported = false; T.error = 'No tilt readings came in. Is this a phone?'; T.disable(); return false; }
    T.calibrate(); return true;
  };
  T.disable = () => { removeEventListener('deviceorientation', onEvent); T.on = false; T.steer = 0; T.lastAt = 0; };
  return T;
}
