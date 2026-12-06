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
test('turning the phone from portrait to landscape does not leave steering stuck at one end', async () => {
  let listener = null;
  Object.assign(globalThis, { DeviceOrientationEvent: function () {}, screen: { orientation: { angle: 0 } }, addEventListener: (t, f) => { if (t === 'deviceorientation') listener = f; }, removeEventListener: () => { listener = null; } });
  const feed = (u) => listener(bgFor(u));
  const T = createTilt();
  const enabling = T.enable();
  for (let i = 0; i < 12; i++) { feed([0, 1, 0]); await sleep(90); }   // held upright in portrait while connecting
  assert.equal(await enabling, true);
  // the player turns the phone to landscape: the screen angle changes, gravity now lies along the device x axis
  screen.orientation.angle = 90;
  for (let i = 0; i < 30; i++) { feed([1, 0, 0]); await sleep(20); }
  assert.ok(Math.abs(T.steer) < 0.03, `landscape, held straight: steer ${T.steer} (was pinned to an end before the fix)`);
  const turn = (deg) => { const a = deg * Math.PI / 180; return [Math.cos(a), Math.sin(a), 0]; }; // clockwise by deg, landscape angle 90
  const at = async (deg) => { for (let i = 0; i < 25; i++) { feed(turn(deg)); await sleep(8); } return T.steer; };
  const s10 = await at(10), s20 = await at(20), s35 = await at(35), m20 = await at(-20);
  assert.ok(s10 > 0.1 && s10 < 0.35 && s20 > 0.35 && s20 < 0.6 && s35 > 0.7 && s35 < 0.95, `10/20/35 deg gave ${s10.toFixed(2)} ${s20.toFixed(2)} ${s35.toFixed(2)}`);
  assert.ok(m20 < -0.35 && m20 > -0.6, `anticlockwise mirrors it: ${m20}`);
  assert.ok(Math.abs(T.tilt() * 180 / Math.PI + 20) < 1, 'the live wheel angle is available');
  T.disable();
});

test('screen angles outside the usual four snap to the nearest', () => {
  assert.equal(normAngle(-90), 270); assert.equal(normAngle(89), 90); assert.equal(normAngle(undefined), 0); assert.equal(normAngle(360), 0);
});
