// v1.61: menu music fades after 3 minutes with no input and comes back on input or when new music starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createIdleFade, idleTarget, IDLE_MS } from '../client/idle-fade.js';

const fakeCtx = () => ({ currentTime: 0, createGain: () => ({ gain: { value: 1, target: 1, setTargetAtTime(v) { this.target = v; } } }) });

test('the target is full volume until 3 minutes of no input, then silence', () => {
  assert.equal(IDLE_MS, 180000);
  assert.equal(idleTarget(0), 1); assert.equal(idleTarget(179999), 1); assert.equal(idleTarget(180000), 0);
});
test('fades after the limit and comes back on wake', () => {
  let t = 0; const f = createIdleFade(fakeCtx(), { now: () => t, win: null });
  t = 60000; f.check(); assert.equal(f.level(), 1); assert.equal(f.node.gain.target, 1);
  t = 181000; f.check(); assert.equal(f.level(), 0); assert.equal(f.node.gain.target, 0);
  f.wake(); assert.equal(f.level(), 1); assert.equal(f.node.gain.target, 1);
  t = 300000; f.check(); assert.equal(f.level(), 1, 'the timer restarted at wake');
});
