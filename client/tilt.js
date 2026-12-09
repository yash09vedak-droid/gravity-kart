// Steering by tilting the phone like a wheel. The angle comes from where gravity points on the screen
// (not from the compass), so it works in either landscape direction and in portrait.
const RAD = Math.PI / 180;
export const TILT_RANGE = 40 * RAD;  // wheel angle for full steering (just under the point where the kart is forced into a drift)
export const TILT_DEAD = 2 * RAD;    // ignored around the neutral position
export const STEER_TOP = 0.94;       // steering at TILT_RANGE: the sim forces a drift above 0.95, so only turning well past the range does that
export const TILT_OVER = 0.35;       // extra turn, as a share of the range, from STEER_TOP to 1 (deliberate over-steer)
export const TILT_SMOOTH = 0.8;      // share of each new reading used per sensor event: light, so it adds under a frame of delay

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
// cfg (v1.43.0, the phone settings): { range, dead } in radians; the defaults are the tuned values above.
export function steerCurve(rel, cfg = null) {
  const R = cfg?.range ?? TILT_RANGE, D = cfg?.dead ?? TILT_DEAD;
  const a = Math.abs(rel); if (a < D) return 0;
  const x = (a - D) / (R - D);
  const s = x <= 1 ? STEER_TOP * Math.pow(x, 1.1) : STEER_TOP + (1 - STEER_TOP) * Math.min(1, (x - 1) / TILT_OVER);
  return Math.sign(rel) * s;
}

// Steering angle = how far the phone's left-right edge is tipped, like phone racing games read it. Works held upright like a wheel,
// tilted back like a controller, or flat. "Left-right" is chosen from gravity when straight is set (landscape either way, or
// portrait), so the screen's own auto-rotate plays no part and cannot move "straight".
export const axisFor = (up, screenAngle = 90) => {
  const [ax, ay] = [Math.abs(up[0]), Math.abs(up[1])];
  if (Math.max(ax, ay) < 0.25) return BASIS[normAngle(screenAngle)][1]; // nearly flat: trust the screen's way round
  return ax >= ay ? [0, -Math.sign(up[0])] : [Math.sign(up[1]), 0];     // landscape (long edge across) or portrait
};
export const tipAngle = (up, axis) => Math.asin(Math.max(-1, Math.min(1, -(up[0] * axis[0] + up[1] * axis[1]) / (Math.hypot(...up) || 1))));
const REGRIP = 70 * RAD, REGRIP_MS = 400; // tipped this far for this long is not steering (full lock is ~54 deg): the phone was re-gripped
const TRIM_MAX = 30 * RAD;                // "Set straight" accepts a crooked grip up to this much
export function createTilt() {
  const T = { cfg: { range: TILT_RANGE, dead: TILT_DEAD, smooth: TILT_SMOOTH, invert: false }, on: false, steer: 0, theta: 0, neutral: 0, axis: null, up: [0, 1, 0], flat: false, lastAt: 0, supported: null, error: '', farSince: 0 };
  const screenAngle = () => (globalThis.screen?.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : globalThis.orientation || 90);
  const setNeutral = () => { T.axis = axisFor(T.up, screenAngle()); const t = tipAngle(T.up, T.axis); T.neutral = Math.max(-TRIM_MAX, Math.min(TRIM_MAX, t)); T.theta = t; };
  const onEvent = (e) => {
    if (e.beta == null || e.gamma == null) return;
    T.supported = true; T.lastAt = performance.now();
    T.up = upFromBetaGamma(e.beta, e.gamma);
    if (!T.axis) setNeutral();
    T.theta = tipAngle(T.up, T.axis);
    const rel = (T.theta - T.neutral) * (T.cfg.invert ? -1 : 1);
    if (Math.abs(rel) > REGRIP) { // far past full lock: the player changed grip (portrait to landscape, or flipped it)
      if (!T.farSince) T.farSince = T.lastAt;
      else if (T.lastAt - T.farSince > REGRIP_MS) { setNeutral(); T.farSince = 0; }
      T.steer *= 0.5; return;
    }
    T.farSince = 0;
    T.steer += (steerCurve(rel, T.cfg) - T.steer) * T.cfg.smooth;
  };
  // the phone settings: sensitivity (degrees of tilt for full lock), dead zone (degrees), smoothing (0..1 of each reading kept), invert
  T.configure = ({ rangeDeg, deadDeg, smooth, invert } = {}) => {
    if (rangeDeg) T.cfg.range = Math.max(15, Math.min(50, rangeDeg)) * RAD; // past 50 deg the over-steer would reach the re-grip angle
    if (deadDeg != null) T.cfg.dead = Math.max(0, Math.min(10, deadDeg)) * RAD;
    if (smooth) T.cfg.smooth = Math.max(0.15, Math.min(1, smooth));
    if (invert != null) T.cfg.invert = !!invert;
  };
  T.tilt = () => T.theta - T.neutral; // the wheel angle now, in radians, relative to straight
  T.calibrate = () => { setNeutral(); T.steer = 0; };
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
  T.disable = () => { removeEventListener('deviceorientation', onEvent); T.on = false; T.steer = 0; T.lastAt = 0; T.axis = null; };
  return T;
}
