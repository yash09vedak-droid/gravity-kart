import test from 'node:test';
import assert from 'node:assert/strict';
import { upFromBetaGamma, wheelAngle, steerCurve, normAngle, TILT_RANGE, TILT_DEAD } from '../client/tilt.js';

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

test('steering curve: dead zone, full lock, symmetric, never beyond 1', () => {
  assert.equal(steerCurve(0), 0); assert.equal(steerCurve(TILT_DEAD * 0.9), 0); assert.equal(steerCurve(-TILT_DEAD * 0.9), 0);
  assert.equal(steerCurve(TILT_RANGE), 1); assert.equal(steerCurve(-TILT_RANGE), -1); assert.equal(steerCurve(3), 1);
  let prev = 0; for (let a = TILT_DEAD; a <= TILT_RANGE; a += 0.01) { const s = steerCurve(a); assert.ok(s >= prev); prev = s; assert.equal(steerCurve(-a), -s); }
  assert.ok(steerCurve(TILT_RANGE / 2) < 0.5, 'gentle near the middle for fine corrections');
});

test('screen angles outside the usual four snap to the nearest', () => {
  assert.equal(normAngle(-90), 270); assert.equal(normAngle(89), 90); assert.equal(normAngle(undefined), 0); assert.equal(normAngle(360), 0);
});
