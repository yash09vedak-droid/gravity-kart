import test from 'node:test';
import assert from 'node:assert/strict';
import { upFromBetaGamma, wheelAngle, steerCurve, normAngle, createTilt, TILT_RANGE, TILT_DEAD, TILT_OVER, STEER_TOP } from '../client/tilt.js';

const deg = (r) => (r * 180) / Math.PI;
// Gravity's "up" in device coordinates when the screen is held upright in the given orientation and the wheel turned
// clockwise by t degrees. Built straight from the geometry, independent of the beta/gamma maths.
const upright = (screenAngle, t) => {
  const a = (t * Math.PI) / 180;
  // device axes seen on screen: [screenUp, screenRight] in device coords, per screen angle
  const B = { 0: [[0, 1], [1, 0]], 90: [[1, 0], [0, -1]], 180: [[0, -1], [-1, 0]], 270: [[-1, 0], [0, 1]] }[screenAngle];
  // world-up on screen after turning the wheel clockwise by t: toward screen-left
  const sx = -Math.sin(a), sy = Math.cos(a);
  return [sx * B[1][0] + sy * B[0][0], sx * B[1][1] + sy * B[0][1], 0];
};

test('wheel angle: clockwise is positive in all four screen orientations', () => {
  for (const sa of [0, 90, 180, 270]) for (const t of [-40, -10, 0, 12, 33]) {
    const w = wheelAngle(upright(sa, t), sa);
    assert.ok(Math.abs(deg(w.theta) - t) < 1e-9, `angle ${sa}: wanted ${t}, got ${deg(w.theta)}`);
    assert.ok(Math.abs(w.upright - 1) < 1e-9);
  }
});

test('beta/gamma to gravity: upright portrait, flat, and rolling right', () => {
  const u = upFromBetaGamma(90, 0); assert.ok(Math.abs(u[1] - 1) < 1e-9);
  const flat = wheelAngle(upFromBetaGamma(0, 0), 0); assert.ok(flat.upright < 1e-9, 'flat phone has no readable wheel angle');
  const roll = wheelAngle(upFromBetaGamma(80, 20), 0); assert.ok(roll.theta > 0, 'right edge down is clockwise');
  const landscape = wheelAngle(upFromBetaGamma(0, -90), 90); assert.ok(Math.abs(landscape.theta) < 1e-9 && Math.abs(landscape.upright - 1) < 1e-9, 'landscape, held upright');
});

test('steering curve: proportional to the angle, dead zone, drift only when turned well past the range', () => {
  assert.equal(steerCurve(0), 0); assert.equal(steerCurve(TILT_DEAD * 0.9), 0); assert.equal(steerCurve(-TILT_DEAD * 0.9), 0);
  assert.ok(Math.abs(steerCurve(TILT_RANGE) - STEER_TOP) < 1e-9, 'full range is just under the drift threshold (0.95)');
  assert.equal(steerCurve(TILT_RANGE * (1 + TILT_OVER)), 1); assert.equal(steerCurve(3), 1); assert.equal(steerCurve(-3), -1);
  let prev = 0; for (let a = TILT_DEAD; a <= TILT_RANGE * 1.5; a += 0.01) { const s = steerCurve(a); assert.ok(s >= prev); prev = s; assert.equal(steerCurve(-a), -s); }
  // every in-between angle gives an in-between steering: no jump to the ends
  const deg = (d) => steerCurve(d * Math.PI / 180);
  for (const [d, lo, hi] of [[5, 0.03, 0.2], [10, 0.12, 0.35], [20, 0.35, 0.6], [30, 0.6, 0.85], [40, 0.9, 0.95]]) assert.ok(deg(d) > lo && deg(d) < hi, `${d} deg gave ${deg(d)}`);
  assert.ok(deg(20) / deg(10) > 1.6 && deg(20) / deg(10) < 2.6, 'double the angle, about double the steering');
});

// A phone as the page sees it: events with beta and gamma, and a screen that can turn
const bgFor = (u) => ({ beta: Math.asin(u[1]) * 180 / Math.PI, gamma: Math.atan2(-u[0], u[2]) * 180 / Math.PI });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function phone() {
  let listener = null;
  Object.assign(globalThis, { DeviceOrientationEvent: function () {}, screen: { orientation: { angle: 0 } }, addEventListener: (t, f) => { if (t === 'deviceorientation') listener = f; }, removeEventListener: () => { listener = null; } });
  return (u) => listener && listener(bgFor(u));
}
// landscape (screen angle 90) turned clockwise by deg: gravity in device coordinates
const land = (deg) => { const a = deg * Math.PI / 180; return [Math.cos(a), Math.sin(a), 0]; };
const hold = async (feed, u, n = 25, ms = 8) => { for (let i = 0; i < n; i++) { feed(u); await sleep(ms); } };

test('landscape controller: proportional both ways, and back to straight after every turn (no sticking)', async () => {
  const feed = phone(), T = createTilt(), en = T.enable();
  await hold(feed, land(0), 12, 90); assert.equal(await en, true);
  for (const d of [10, 20, 35, 0, -20, 0, 40, 0, -40, 0]) {
    await hold(feed, land(d));
    if (d === 0) assert.ok(Math.abs(T.steer) < 0.03, `back to straight after a turn: steer ${T.steer}`);
  }
  await hold(feed, land(20)); const s20 = T.steer; await hold(feed, land(-20));
  assert.ok(s20 > 0.35 && s20 < 0.6 && T.steer < -0.35 && T.steer > -0.6, `20 deg each way: ${s20} ${T.steer}`);
  T.disable();
});

test('auto-rotate flipping the screen mid-turn does not move straight', async () => {
  const feed = phone(), T = createTilt(), en = T.enable();
  await hold(feed, land(0), 12, 90); assert.equal(await en, true);
  await hold(feed, land(30)); const before = T.steer;
  screen.orientation.angle = 0; // the phone's auto-rotate turns the picture to portrait while the player is turning
  await hold(feed, land(30)); assert.ok(Math.abs(T.steer - before) < 0.02, 'same steering after the screen turned');
  await hold(feed, land(0)); assert.ok(Math.abs(T.steer) < 0.03, `straight again: ${T.steer}`);
  T.disable();
});

test('connecting in portrait, then turning the phone sideways: straight follows the new grip', async () => {
  const feed = phone(), T = createTilt(), en = T.enable();
  await hold(feed, [0, 1, 0], 12, 90); assert.equal(await en, true); // tapped Connect holding it upright
  await hold(feed, land(0), 40, 20);                                  // then turned it to landscape
  assert.ok(Math.abs(T.steer) < 0.03, `landscape, held straight: ${T.steer}`);
  await hold(feed, land(20)); assert.ok(T.steer > 0.35, 'steers after the re-grip');
  T.disable();
});

test('"Set straight" trims a slightly crooked grip but snaps to the landscape pose', async () => {
  const feed = phone(), T = createTilt(), en = T.enable();
  await hold(feed, land(8), 12, 90); assert.equal(await en, true);
  assert.ok(Math.abs(T.tilt()) < 1e-6, 'held 8 deg crooked becomes straight');
  await hold(feed, land(8 + 20)); assert.ok(T.steer > 0.35 && T.steer < 0.6);
  T.disable();
});

// landscape, screen tipped back by pitch p (controller grip; 90 = flat on a table), steering t: gravity along the long edge is sin t
const grip = (p, t) => { const P = p * Math.PI / 180, A = t * Math.PI / 180; return [Math.cos(P) * Math.cos(A), Math.sin(A), Math.sin(P) * Math.cos(A)]; };
test('controller grip and flat phone steer the same as upright (was 0% before the fix)', async () => {
  for (const p of [0, 45, 70, 88]) {
    const feed = phone(); screen.orientation.angle = 90; const T = createTilt(), en = T.enable();
    await hold(feed, grip(p, 0), 12, 90); assert.equal(await en, true);
    await hold(feed, grip(p, -39)); assert.ok(T.steer < -0.85, `pitch ${p}: -39 deg gave ${T.steer}`);
    await hold(feed, grip(p, 20)); assert.ok(T.steer > 0.35 && T.steer < 0.6, `pitch ${p}: 20 deg gave ${T.steer}`);
    await hold(feed, grip(p, 0)); assert.ok(Math.abs(T.steer) < 0.03, `pitch ${p}: back to straight ${T.steer}`);
    T.disable();
  }
});

test('screen angles outside the usual four snap to the nearest', () => {
  assert.equal(normAngle(-90), 270); assert.equal(normAngle(89), 90); assert.equal(normAngle(undefined), 0); assert.equal(normAngle(360), 0);
});
