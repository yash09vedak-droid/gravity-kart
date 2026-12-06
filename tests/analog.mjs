// Analog steering (tilt, phone controller) follows the hand; keys keep their gentle ramp. Server and client read the flag the same way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyInput, makeKart } from '../shared/core.js';
import { packInput, unpackInput } from '../shared/protocol.js';

const timeTo = (analog, target = 0.5) => { const k = makeKart(0, 0, 0, false, 1); let t = 0; while (k.steer < target - 1e-6 && t < 2) { applyInput(k, { steer: target, brake: 0, tuck: 0, analog }, 1 / 120); t += 1 / 120; } return t; };
test('analog input reaches half steer in under 50 ms; keys still ramp', () => {
  assert.ok(timeTo(true) < 0.05, `analog ${timeTo(true)}`);
  assert.ok(timeTo(false) > 0.12, `keys ${timeTo(false)}`);
});
test('the analog flag survives the wire, and old clients (no flag) stay keyboard-like', () => {
  assert.equal(unpackInput(packInput(3, { steer: 0.4, brake: 0, analog: true }), false).input.analog, true);
  assert.equal(unpackInput(packInput(3, { steer: 0.4, brake: 0 }), false).input.analog, false);
  assert.equal(unpackInput([3, 0.4, 0, 0, 0, 0, 0], false).input.analog, false);
});
